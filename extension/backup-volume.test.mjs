import test from 'node:test'
import assert from 'node:assert/strict'
import {gzipSync} from 'node:zlib'
import {boundedStat,sealBackup,openBackup,prepareBackupBlocks,BACKUP_LIMITS} from './cultivation-remake/src/backup-file.mjs'
import {volumeFixture} from './qa-backup-fixture.mjs'

const pack=s=>gzipSync(s).toString('base64')
const invalid={code:'INVALID_BACKUP'},over={code:'BACKUP_LIMIT'}
const ref=(...ids)=>({remake_gzip:ids})
const bundle=(blocks,ids)=>({blocks,source:'local',
  chat:[{mes:'问候',is_user:false,is_system:false,swipe_id:0,variables:[ref(...ids)]}]})

test('分块备份只按完整字节复用，重新解析，跨块重名、坏流、复用放大不放行',async()=>{
  const text='{"旧":"事"}'
  const blocks=[pack('{"旧":'),pack('"事"}')]
  const packet=await sealBackup(bundle(blocks,[0,1]))
  assert.equal(packet.version,2)
  const restored=await openBackup(JSON.stringify(packet))
  const budget={bytes:0,blocks:restored.blocks}
  const v=restored.chat[0].variables[0]
  const first=await boundedStat(v,budget)
  first.旧='新'
  assert.deepEqual(await boundedStat(v,budget),{旧:'事'})
  assert.equal(budget.bytes,Buffer.byteLength(text))
  assert.equal(budget.logical,2*budget.bytes)
  budget.logical=BACKUP_LIMITS.logical-1
  await assert.rejects(boundedStat(v,budget),over)
  await assert.rejects(boundedStat(v,{bytes:BACKUP_LIMITS.expanded-2,blocks}),over)
  const large=pack('x'.repeat(1024*1024))
  await assert.rejects(boundedStat(ref(...Array(17).fill(0)),{bytes:0,blocks:[large]}),over)
  for(const x of [[pack('{"a":1,'),pack('"a":2}')],[pack('{"__pro'),pack('to__":1}')],[blocks[0],'AAAA']])
    await assert.rejects(boundedStat(v,{bytes:0,blocks:x}),invalid)
  for(const ids of [[0,2],[1,'0'],[],[0],[1,-1],Array(129).fill(0)])
    await assert.rejects(sealBackup(bundle(blocks,ids)),invalid)
  packet.files.find(f=>f.path==='blocks.json').data.reverse()
  await assert.rejects(openBackup(JSON.stringify(packet)),invalid)
})

test('旧版同一压缩字节可以复用，预算不跨作业或跨候选信任自报 statHash',async()=>{
  const a=pack('{"a":1}'),b=pack('{"a":2}')
  const slot=remake_gzip=>({remake_gzip,remake_meta:{statHash:'same'}})
  const budget={bytes:0}
  assert.deepEqual(await boundedStat(slot(a),budget),{a:1})
  assert.deepEqual(await boundedStat(slot(a),budget),{a:1})
  assert.deepEqual(await boundedStat(slot(b),budget),{a:2})
  assert.equal(budget.bytes,14)
  assert.equal((await boundedStat(slot(a),{bytes:0})).a,1)
  await assert.rejects(boundedStat(slot(a),{bytes:BACKUP_LIMITS.expanded}),over)
})

test('2000 条目和大量人物按相邻片段复用，转义、顺序和兄弟独立性不变',async()=>{
  const body={人物:{沈青舟:{本局管理:{book:{name:'谷\\中',entries:Array.from({length:2000},
    (_,i)=>({id:i,text:'雪🌨️"\\\n'.repeat(10)})),version:'原版'}}}}}
  for(let i=1;i<=75;i++)body.人物['行人'+i]={事迹:'甲'.repeat(33000)}
  const left=JSON.stringify(body)
  body.人物.沈青舟.本局管理.book.entries[1000].text='改一条'
  const right=JSON.stringify(body)
  const a={remake_gzip:pack(left)},b={remake_gzip:pack(right)}
  // 足够多的真实字节触发分块，复用同两种压缩输入以降低单测开销。
  const chat=Array.from({length:16},()=>({variables:[{...a},{...b}]}))
  const blocks=await prepareBackupBlocks(chat)
  const [x,y]=chat[0].variables
  assert.ok(x.remake_gzip.length>1&&x.remake_gzip.length<=128)
  assert.equal(x.remake_gzip.length,y.remake_gzip.length)
  assert.equal(x.remake_gzip.filter((id,i)=>id!==y.remake_gzip[i]).length,1)
  const budget={bytes:0,blocks}
  const saved=await boundedStat(x,budget)
  assert.ok(JSON.stringify(saved)===left)
  saved.人物.沈青舟.本局管理.book.entries[0].text='不写入'
  assert.ok(JSON.stringify(await boundedStat(y,budget))===right)
  assert.ok(JSON.stringify(await boundedStat(x,budget))===left)
  assert.equal(budget.logical,2*Buffer.byteLength(left)+Buffer.byteLength(right))
  assert.ok(budget.bytes<Buffer.byteLength(left)*1.1)
})

test('未选候选状态损坏时导出明确告警，保全文件不能伪装成可玩备份',async()=>{
  const {service,sample}=await volumeFixture()
  const {chat}=sample(8,2,false)
  const bad=chat[2].variables[0]
  bad.remake_gzip=pack('{"a":3}')
  const source=service(chat,'A'),dest=service([],'B')
  const {file,issues}=await source.api.exportChat()
  assert.match(issues.join(''),/校验/)
  const result=await dest.api.inspectFile(JSON.stringify(file))
  assert.equal(result.canImport,false)
  assert.equal(dest.writes()+source.writes(),0)
})

test('超限冷候选导出、预检、手动保存均指明单份 16 MiB，原件不变',async()=>{
  const {service,sample}=await volumeFixture()
  const {chat}=sample(8,2,false),bad=chat[2].variables[0]
  const source=service(chat,'A'),dest=service([],'B')
  bad.remake_gzip=pack('a'.repeat(BACKUP_LIMITS.stat+1))
  const before=JSON.stringify(chat)
  const {file,issues}=await source.api.exportChat()
  assert.match(issues.join(''),/16 MiB/)
  const result=await dest.api.inspectFile(JSON.stringify(file))
  assert.equal(result.canImport,false)
  assert.match(result.issues.join(''),/16 MiB/)
  await assert.rejects(source.api.saveCurrent(),/16 MiB/)
  assert.equal(JSON.stringify(chat),before)
  assert.equal(dest.writes()+source.writes(),0)
})
