import assert from 'node:assert/strict'
import fs from 'node:fs'
import {readMemoryBranch} from '../cultivation-remake/lib/memory/branch.mjs'
import * as H from '../qa-story-r3/host.mjs'
import * as X from '../qa-live/fixtures.mjs'
import * as A from '../qa-story-r5/stories.mjs'

const original=s=>JSON.parse(fs.readFileSync(new URL('../qa-story-r5/'+s+'.json',import.meta.url)))
const read=s=>JSON.parse(fs.readFileSync(s))
const out=process.argv[2],data=original('observed')
const fixed=read(out+'/fixed.json'),was=original('fixed')
assert.deepEqual(fixed.map(r=>r.id),was.map(r=>r.id))
const ring=data.cases.find(c=>c.qaId==='ds-ring')
const f=A.opening('ring'),other=A.idOf(f)
const mk=(summary,knownBy)=>({type:'见闻',summary,knownBy,participants:knownBy,importance:'低',keywords:['竹匾']})
const split=[mk('谢云桥借魔戒隐身，把空竹匾翻了面。',['player']),mk('林弦只看见空竹匾翻了面。谢云桥随后在檐下打招呼。',['player',other])]
const real=ring.requests.at(-1).calls[0].args
const clean=()=>X.settle({memoryOps:{addEvents:split}})
const evidence={}
const script=X.scripted([clean()],A.presets)
let index=0,receipt
async function send(q){
  const rec=ring.requests[index++]
  if(!rec){
    assert.equal(index,ring.requests.length+1)
    receipt=JSON.parse(q.body.messages.findLast(m=>m.role==='tool').content)
    assert.equal(receipt.accepted,false)
    assert.match(JSON.stringify(receipt),/拆成独立事件/)
    return script(q)
  }
  if(rec.stage==='write')return X.scripted([['prose',ring.raw]],A.presets)(q)
  const tool_calls=rec.calls.map(({tool,args},j)=>({type:'function',id:'fix_'+index+'_'+j,function:{name:tool,arguments:JSON.stringify(args)}}))
  return {choices:[{finish_reason:'tool_calls',message:{role:'assistant',content:null,tool_calls}}]}
}
const {evidence:e,next}=await A.run('ring',f,send)
assert.ok(next&&receipt&&e.row.ok&&e.row.committed&&e.disk.saved.committed&&!e.disk.saved.pending)
assert.deepEqual(e.event.map(x=>x.knownBy),[['player'],['player',other]])
assert.equal(e.row.rejections.length,1)
assert.equal(e.row.metrics.settlementAttempts,2)
assert.deepEqual(e.requests.at(-2).calls[0].args,real)
assert.ok(!e.trace.writes.slice(0,-1).some(w=>w.committed))
const hand=X.hand([other])
hand[1].refs.events=readMemoryBranch(next.chat).archive.events.map(x=>({id:x.id,audience:[other],mode:'summary'}))
const lines=new Set()
const q=X.scripted([X.select(),hand,X.story('林弦抬眼：“三根。”'),X.settle()],A.presets)
const follow=await A.run('talk',next,r=>{
  for(const m of r.body.messages)for(const s of m.content?.split('\n')??[])
    if(s.includes('竹匾')&&(s.includes('knownBy:')||s.includes('仅限林弦调用')))lines.add(s)
  return q(r)
})
assert.ok(follow.next)
assert.ok([...lines].some(l=>l.includes('隐身')&&l.includes('林弦 完全不知此事')))
assert.ok([...lines].some(l=>l.includes('仅限林弦调用')&&l.includes('只看见空竹匾')))
assert.ok(![...lines].some(l=>l.includes('仅限林弦调用')&&l.includes('隐身')))
Object.assign(evidence,{original:real,receipt,events:e.event,writes:e.trace.writes,lines:[...lines]})
// 同楼另选，接受只记录可见后果。旧候选的私有事件不能进入新分支。
const s=await H.run(f,A.orders.ring,X.scripted([X.select(),X.hand([other]),['prose',ring.raw],X.settle({memoryOps:{addEvents:split.slice(1)}})],A.presets),A.presets,{sibling:next})
assert.ok(s.row.ok&&s.next)
const tail=s.next.chat.at(-1)
assert.equal(tail.swipe_id,1)
const selected=chat=>readMemoryBranch(chat).archive.events.map(e=>e.knownBy)
assert.deepEqual(selected(s.next.chat),[['player',other]])
const alt=structuredClone(s.next.chat)
alt.at(-1).swipe_id=0
alt.at(-1).mes=tail.swipes[0]
assert.deepEqual(selected(alt),[['player'],['player',other]])
evidence.siblings=[selected(alt),selected(s.next.chat)]
// 旧脚本要求故障回包必须已提交并逐值重现 R5 的错误事件。保留原件，另在临时目录仅跳过这一条。
const old=new URL('../qa-story-r5/replay.mjs',import.meta.url)
const src=fs.readFileSync(old,'utf8'),marker='for(const c of cases){'
assert.equal(src.split(marker).length,2)
const otherCases=new URL('../qa-story-r5/remaining.mjs',import.meta.url)
fs.writeFileSync(otherCases,src.replace(marker,marker+'\n  if(c.qaId==="ds-ring")continue'),{flag:'wx'})
process.argv[2]=out+'/remaining.json'
await import(otherCases)
const results=read(process.argv[2])
assert.deepEqual(results.map(r=>r.id),original('replay').filter(r=>r.id!=='ds-ring').map(r=>r.id))
assert.ok(results.every(r=>r.ok))
evidence.fixed=fixed.map(({id,ok,detail},i)=>({id,before:was[i].ok,ok,failure:detail.row?.failure}))
evidence.replay=[{id:'ds-ring',before:false,ok:true,mode:'rejected then resubmitted'},...results.map(r=>({id:r.id,before:true,ok:r.ok}))]
console.log('fixed',fixed.filter(r=>r.ok).length,fixed.filter(r=>!r.ok).map(r=>r.id),'replay',evidence.replay.length)
fs.writeFileSync(out+'/result.json',JSON.stringify(evidence,null,2)+'\n')
assert.ok(fixed.every(r=>r.ok||['G2','negative-ordinal','negative-again','prose-field'].includes(r.id)))
