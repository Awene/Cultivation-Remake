import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { crc32 } from 'node:zlib'
import { painting } from './cultivation-remake/ui/opening/paintings.mjs'
import { greeting, canStartOpening, isEntrance } from './cultivation-remake/src/entrance.mjs'
import { entryRevision, entryTemplate, previewEntry, mergeEntry, encodeEntryPng } from './cultivation-remake/src/entry-template.mjs'

test('更新只采纳未改的托管行，玩家删空、绑定和第三方字段保持原样',()=>{
  const current={...entryTemplate,name:'自用卡',creator_notes:'',tags:['自用'],
    extensions:{...entryTemplate.extensions,cultivation_remake_bound:false,custom:{x:1}}}
  const next={...entryTemplate,name:'新版',description:'新版介绍',extensions:{custom:{x:2}}}
  const before=structuredClone([current,next])
  const rows=previewEntry(entryTemplate,current,next)
  assert.deepEqual(Object.fromEntries(rows.map(r=>[r.key,r.status])),
    {description:'update',first_mes:'same',creator_notes:'local'})
  const merged=mergeEntry(entryTemplate,current,next,{name:'next',extensions:'next'})
  assert.deepEqual(merged,{...current,description:next.description})
  const chosen=mergeEntry(entryTemplate,current,next,{description:'current',creator_notes:'next'})
  assert.deepEqual(chosen,{...current,creator_notes:next.creator_notes})
  merged.extensions.custom.x=3
  merged.tags.push('已导出')
  assert.deepEqual([current,next],before)
})

test('逐项处理双改冲突，缺失上次官方值时不假定玩家同意覆盖',()=>{
  const previous={...entryTemplate,first_mes:'旧版首句',description:'旧版说明'}
  const current={...previous,first_mes:'自用首句',description:'自用说明'}
  const rows=previewEntry(previous,current)
  assert.equal(rows.filter(row=>row.status==='conflict').length,2)
  const row=rows.find(r=>r.key==='first_mes')
  assert.equal(row.previous,previous.first_mes)
  assert.equal(row.current,current.first_mes)
  assert.equal(row.next,greeting)
  assert.throws(()=>mergeEntry(previous,current,entryTemplate,{first_mes:'next'}))
  assert.throws(()=>mergeEntry(previous,current,entryTemplate,{first_mes:'next',description:'auto'}))
  assert.deepEqual(mergeEntry(previous,current,entryTemplate,{first_mes:'next',description:'current'}),
    {...current,first_mes:greeting})
  assert.throws(()=>mergeEntry(null,current))
  assert.deepEqual(mergeEntry(null,entryTemplate),entryTemplate)
  const missing={...current,first_mes:greeting}
  delete missing.description
  assert.equal(previewEntry(previous,missing).find(r=>r.key==='description').status,'conflict')
  assert.ok(!Object.hasOwn(mergeEntry(previous,missing,entryTemplate,{description:'current'}),'description'))
})

test('当前和旧版托管问候可用，手改卡面不构成新版授权，已有候选和进度不覆盖',()=>{
  assert.equal(entryRevision,'0.1')
  assert.equal(entryTemplate.first_mes,greeting)
  assert.equal(entryTemplate.extensions.cultivation_remake_bound,true)
  const ctx={characterId:0,characters:[{data:entryTemplate}]}
  const first={mes:greeting}
  assert.ok(isEntrance(ctx,[first]))
  assert.ok(canStartOpening(ctx,[{mes:'月下问道\n\n请点输入框上方的「自定义开局」。确认开篇后会另建聊天，保留旧档。'}]))
  const manual=mergeEntry(entryTemplate,{...entryTemplate,first_mes:'自改首句'})
  assert.equal(canStartOpening({...ctx,characters:[{data:manual}]},[{mes:manual.first_mes}]),false)
  for(const chat of [[first,{mes:'继续'}],[{...first,is_user:true}],[{...first,swipes:[greeting,greeting]}],
    ...['stat_data','remake_meta','remake_pending','remake_gzip','remake_expired'].map(
      k=>[{...first,variables:[{}, {[k]:true}]}])]){
    assert.equal(canStartOpening(ctx,chat),false)
  }
})

const jade=readFileSync(new URL('./art/'+painting.jade,import.meta.url))
// 使用与浏览器实现独立的 Node 读写器，检查分块边界、CRC 和打包入口读取的 V2 格式。
function chunk(type,contents){
  const payload=Buffer.from(type+contents,'latin1')
  const out=Buffer.alloc(payload.length+8)
  out.writeUInt32BE(payload.length-4)
  payload.copy(out,4)
  out.writeUInt32BE(crc32(payload),payload.length+4)
  return out
}
function unpack(bytes){
  assert.ok(bytes instanceof Uint8Array)
  const png=Buffer.from(bytes)
  const start=png.indexOf('tEXtchara\0')
  assert.ok(start>0)
  const end=start+4+png.readUInt32BE(start-4)
  assert.equal(png.readUInt32BE(end),crc32(png.subarray(start,end)))
  const base64=png.toString('latin1',start+10,end)
  const card=JSON.parse(Buffer.from(base64,'base64').toString('utf8'))
  const art=Buffer.concat([png.subarray(0,start-4),png.subarray(end+4)])
  return {card,art}
}
test('真实玉阙 PNG 导出 V2，重复导出只保留一份新卡元数据，其他块逐字节不变',()=>{
  const note=chunk('tEXt','Comment\0chara')
  const source=Buffer.concat([jade.subarray(0,-12),note,chunk('tEXt','chara\0old'),
    chunk('tEXt','ccv3\0old'),chunk('iTXt','Chara\0\0\0\0\0old'),jade.subarray(-12)])
  const before=Buffer.from(source)
  const expected=Buffer.concat([jade.subarray(0,-12),note,jade.subarray(-12)])
  const card=mergeEntry(entryTemplate,{...entryTemplate,creator_notes:'玩家 🐉'.repeat(12000)})
  const exported=encodeEntryPng(source,card)
  assert.deepEqual(source,before)
  assert.deepEqual(unpack(exported),{card:{spec:'chara_card_v2',spec_version:'2.0',data:card},art:expected})
  const updated=encodeEntryPng(exported.buffer,entryTemplate)
  assert.deepEqual(unpack(updated),{card:{spec:'chara_card_v2',spec_version:'2.0',data:entryTemplate},art:expected})
})

test('拒绝非 PNG、缺结尾、越界块、损坏图像，输入子视图不包含外侧字节',()=>{
  const copy=Buffer.concat([Buffer.from([1]),jade,Buffer.from([2])])
  assert.deepEqual(unpack(encodeEntryPng(copy.subarray(1,-1))).art,jade)
  const invalid=Buffer.from(jade)
  invalid.writeUInt32BE(0xffffffff,8)
  const broken=Buffer.from(jade)
  broken[64]^=1
  for(const png of [copy,jade.subarray(0,-1),invalid,broken]){
    assert.throws(()=>encodeEntryPng(png),/PNG/)
  }
})
