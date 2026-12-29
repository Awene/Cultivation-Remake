import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {runInNewContext} from 'node:vm'
import {搜刮意向} from '../../../extension/cultivation-remake/lib/inventory/loot.mjs'

const read=file=>readFileSync(new URL(file,import.meta.url),'utf8')
const cases=runInNewContext(read('样例.js')+'\nbattleCases')
const byId=id=>cases.find(c=>c.id===id)
const after=read('战后.js')
const intent=runInNewContext(after+'\npreviewIntent')
function title(c){
  return runInNewContext(read('拆招.js')+'\n'+after+
    '\nconst book=parseBattle(c),sequence=book.frames.map(f=>f.events); verdict()', {c})
}

test('求饶两种回应沿用同一待答，脱战和停战有不同结局',()=>{
  const request=byId('plea')
  assert.equal(title(request),'求饶待复')
  for(const id of ['mercy','refuse']){
    const next=byId(id)
    assert.deepEqual(next.previousPending,request.pending)
    assert.equal(next.pending,undefined)
    assert.match(next.panel.rounds.at(-1),/【战后技艺成长】/)
    assert.equal(next.panel.loot,undefined)
  }
  assert.equal(title(byId('mercy')),'求饶获准')
  assert.equal(title(byId('refuse')),'逃跑成功')
  assert.equal(title(byId('truce')),'停战')
  assert.equal(title(byId('chase')),'逃跑失败')
  assert.equal(byId('chase').ended,false)
  assert.equal(byId('escape').ended,true)
  assert.equal(byId('free').ended,false)
})

test('仅有终局清单的三份样例带遗留，俘后只读同时保留两名原主和损坏装备',()=>{
  assert.equal(cases.filter(c=>c.panel.loot).map(c=>c.id).join(','),'thunder,spoils,treasure')
  const loot=byId('spoils').panel.loot
  assert.equal(loot.只读,true)
  assert.equal(loot.条目.length,15)
  assert.equal(new Set(loot.条目.map(r=>r.原主)).size,2)
  assert.ok(loot.条目.some(r=>r.完整度===0))
  assert.equal(byId('spoils').pickup,undefined)
})

test('试阅意向与正式生成器一致，部分拾取对应实际的下一楼回执',()=>{
  const {panel:{loot},pickup}=byId('thunder')
  assert.equal(loot.只读,false)
  const all=loot.条目.map((row,i)=>[i+1,row.数量])
  for(const picks of [[],all,[[2,1]],pickup.picks]){
    assert.equal(intent(loot,picks),搜刮意向(loot,picks))
  }
  assert.equal(intent(loot,pickup.picks),pickup.input)
  assert.equal(pickup.panel.data.标题,'战后搜刮')
  assert.equal(pickup.panel.data.变化.join('、'),'厉无常 · 灵石 ×100、厉无常 · 丹曦塔盾 ×1、厉无常 · 沧浪活血丹 ×1')
})

test('四名原主合计 110 项，按品阶或器型改序后仍以回执原序号填写',()=>{
  const {panel:{loot}}=byId('treasure')
  assert.equal(loot.条目.length,110)
  assert.equal(loot.条目.filter(t=>t.类别==='装备').length,96)
  assert.equal(new Set(loot.条目.map(t=>t.原主)).size,4)
  assert.equal(new Set(loot.条目.map(t=>t.ref)).size,110)
  const all=loot.条目.map((t,i)=>[i+1,t.数量])
  const partial=loot.条目.flatMap((t,i)=>t.类别==='灵石'?[[i+1,100]]:t.品质==='玄'?[[i+1,1]]:[])
  for(const picks of [all,partial])assert.equal(intent(loot,picks),搜刮意向(loot,picks))
})

test('求饶改选只替换面板句子，反复点击不重复，撤回后保留玩家原文',()=>{
  const input={value:'先让乘风退下。',setSelectionRange(){},focus(){},dispatchEvent(){}}
  const mock={draft:input,notice:{},composer:{scrollIntoView(){}}}
  const context={c:byId('plea'),$:id=>mock[id],Event:class{}}
  const write=runInNewContext(after+"\ndrafts.set(c.id,{text:'',line:'',prefix:''});writeDraft",context)
  const yes='我接受韩映雪代表全队提出的求饶，同意停战。'
  const no='我拒绝韩映雪代表全队提出的求饶，继续战斗。'
  write(yes)
  write(yes)
  assert.equal(input.value,'先让乘风退下。\n'+yes)
  input.value+='\n我向后退了半步。'
  write(no)
  assert.equal(input.value,'先让乘风退下。\n'+no+'\n我向后退了半步。')
  write('')
  assert.equal(input.value,'先让乘风退下。\n我向后退了半步。')
  assert.equal(context.c.id,'plea')
  assert.equal(context.c.ended,false)
})
