// 从冻结 B3 合成宿主进入实际包的 runFullTurn。只使用 scripted 回包。
import assert from 'node:assert/strict'
import test from 'node:test'
import {join} from 'node:path'
import {readFileSync} from 'node:fs'
import {pathToFileURL} from 'node:url'
import {select,debit,hand,story,settle,han,li} from '../qa-live/fixtures.mjs'
const fixtures=name=>import(pathToFileURL(join(process.env.REMAKE_B_FIXTURES,name+'.mjs')))
const pack=join(process.env.REMAKE_B_PACK,'cultivation-remake')
const read=path=>readFileSync(join(pack,path),'utf8')
const {manifest}=JSON.parse(read('src/bundled.mjs').trim().slice('export const bundled='.length))
assert.ok(manifest.releaseId.startsWith('official/'))
assert.equal(read('src/slice-session.mjs'),readFileSync(new URL('../cultivation-remake/src/slice-session.mjs',import.meta.url),'utf8'))
console.log(manifest.releaseId)
const {play,elapsed}=await fixtures('host')
const {setup}=await fixtures('r2-field')
const {readMemoryBranch}=await import(pathToFileURL(join(pack,'lib/memory/branch.mjs')))
const ids=[han,li],amounts=[3,5]
const order='我先付给韩映雪三枚灵石作茶钱，再另付给韩映雪五枚灵石作路费，两笔她都当面收下。'
const tag=i=>'<panel id="'+i+'"/>'
const line='韩映雪收下三枚灵石，又收下五枚灵石。'
const last=body=>JSON.parse(body.messages.findLast(m=>m.role==='tool').content)
const submit=(n,seconds=0)=>{
 const entry=hand(ids,n)
 entry[1].elapsedSeconds=seconds
 return entry
}
const broken=()=>{
 const h=submit(3)
 delete h[1].beats[0].panelId
 delete h[1].beats[1].panelId
 return h
}
const wait={step:3,mode:'wait',duration:{value:30,unit:'秒'}}
const from=chat=>JSON.parse(JSON.stringify(chat))
function expectCommit(b,r){
 assert.equal(r.committed,true,r.result.result?.errors?.join('|'))
 assert.ok(r.meta.verdict==='OK'&&r.step===2)
 assert.equal(elapsed(b.before,r.after),30)
 const delta=name=>r.after.人物[name].持有.灵石-b.before.人物[name].持有.灵石
 assert.deepEqual(['沈青舟','韩映雪','厉无常'].map(delta),[-8,8,0])
 assert.deepEqual(Object.keys(r.meta.panels).filter(k=>/^\d+$/.test(k)),['1','2','3'])
 assert.deepEqual(Object.values(r.meta.panels).filter(p=>p.payment).map(p=>p.payment),amounts.map(amount=>({id:han,amount})))
 assert.ok(r.chat.at(-1).mes.includes(line))
 assert.equal(r.chat.length,b.chat.length+2)
 assert.equal(r.chat.at(-2).mes,order)
 assert.ok(r.next)
 const confirm=r.log.find(x=>x.stage==='verify')
 assert.ok(confirm.messages.at(-1).content.includes(line))
 for(const text of [r.brief,JSON.stringify(r.chat),r.next,confirm.messages.at(-1).content])
   assert.ok(!text.includes('已执行的 panelIds'))
 const disk=from(r.chat)
 assert.equal(readMemoryBranch(disk).key,readMemoryBranch(r.chat).key)
 assert.deepEqual(disk.slice(0,b.chat.length),from(b.chat))
}
async function drive(b,mode){
 const entries=[select('物品交易'),debit(1,-3,'韩映雪'),debit(2,-5,'韩映雪')]
 let before,after,fix
 if(mode!=='panels'){
  entries.push(submit(2,30),body=>{
   before=last(body)
   return ['advance_scene',before.advance_scene??wait]
  })
 }else entries.push(['advance_scene',wait])
 if(mode==='retry')entries.push(['advance_scene',wait])
 entries.push(body=>{
  after=last(body)
  if(mode==='both'||mode==='panels')return broken()
  // 模拟模型明确按反馈重填交接，而非让控制器替模型补面板。
  const h=submit(3)
  h[1].beats.forEach((beat,i)=>beat.panelId=after.panelIds?.[i])
  return h
 })
 if(mode==='panels')entries.push(body=>{fix=last(body);return submit(3)})
 entries.push(story(line+tag(1)+tag(2)+'你稍候片刻。'+tag(3)),settle())
 const r=await play({...b,order},entries)
 if(mode!=='panels'){
  assert.equal(before.accepted,false)
  assert.deepEqual(before.panelIds,['1','2'])
  assert.deepEqual(before.advance_scene,wait)
  assert.match(before.error,/尚未计时/)
  assert.deepEqual(after.panelIds,['1','2','3'])
  assert.match(after.下一步,/elapsedSeconds 填 0/)
 }else{
  assert.equal(after.panelIds,undefined)
  assert.deepEqual(fix.panelIds,['1','2','3'])
 }
 assert.equal(after.panelId,'3')
 assert.equal(after.accepted,true)
 assert.equal(r.log.flatMap(x=>x.calls).filter(c=>c.name==='submit_plan_handoff').length,2)
 return r
}
for(const mode of ['time','panels','retry'])test('补齐后按 3+5 两笔和 30 秒结算一次 '+mode,async()=>{
 const b=setup()
 expectCommit(b,await drive(b,mode))
})
test('第二次仍仅交面板 3 则暂停，原父楼重读后重新规划，无残留扣款或追加楼',async()=>{
 const b=setup(),old=from(b.chat)
 const r=await drive(b,'both')
 assert.equal(r.result.result.status,'PAUSED_VALIDATION_FAILED')
 assert.equal(r.result.result.terminalAttempts,2)
 assert.match(r.result.result.errors[0],/panelId/)
 assert.ok(!r.committed&&!r.prose&&!r.step&&!r.chat)
 assert.ok(!r.log.some(x=>x.stage==='verify'))
 assert.deepEqual(from(b.chat),old)
 const reread={before:b.before,chat:from(old)}
 expectCommit(reread,await drive(reread,'time'))
})
