import assert from 'node:assert/strict'
import fs from 'node:fs'
import * as H from '../qa-story-r3/host.mjs'
import * as X from '../qa-live/fixtures.mjs'
import * as A from './stories.mjs'
import {createPlanDTurnSession} from '../cultivation-remake/src/slice-session.mjs'

const read=n=>JSON.parse(fs.readFileSync(new URL('./'+n+'.json',import.meta.url)))
const reveal=read('reveal'),ring=read('ring'),report={}
const original=read('probe').find(t=>t.key==='reveal-original')
assert.equal(original.fail,'PAUSED_HARD_CONFLICT')
assert.equal(read('ring-probe').rows[0].stored,true)
const actual=ring.requests[1].calls[0]
assert.equal(actual.tool,'noncombat_check')
assert.equal(actual.args.scene,'盗取')
const init=A.opening('ring'),id=A.idOf(init)
const session=createPlanDTurnSession(H.data,{previousStat:init.initial,playerInput:ring.order})
const before=session.exportRecoveryDraft()
const denied=session.execPlannerTool(actual.tool,actual.args)
assert.equal(denied.accepted,false)
assert.match(denied.error,/盗取/)
assert.deepEqual({...session.exportRecoveryDraft(),updatedAt:before.updatedAt},before)
report.ring={input:ring.order,actual,original:ring.actualPanel.data.变化,denied}

// 保留工具组和同次并发查询，女医沿用 R6 实际规划与正文；原阻断处之后只提供固定补正。
async function replay(data,frame,prefix,patch){
  let i=0,feedback
  const supplement=X.scripted(patch,A.presets)
  const send=q=>{
    if(i===prefix&&data===ring){
      const line=q.body.messages.find(m=>m.role==='tool'&&m.content.includes(denied.error))
      assert.ok(line,'模型未收到盗取退回原因')
      feedback=denied.error
    }
    if(i>=prefix){i++;return supplement(q)}
    const rec=data.requests[i++]
    if(rec.stage==='write')return X.scripted([['prose',data.raw]],A.presets)(q)
    const tool_calls=rec.calls.map(({tool,args},j)=>({id:'r7_'+i+'_'+j,type:'function',function:{name:tool,arguments:JSON.stringify(args)}}))
    return {choices:[{finish_reason:'tool_calls',message:{role:'assistant',content:null,tool_calls}}]}
  }
  const result=await A.run(data.name,frame,send,A.presets,data.order)
  const e=result.evidence
  assert.ok(result.next&&e.row.committed&&e.disk.saved.committed&&!e.disk.saved.pending,JSON.stringify([e.row,e.requests.at(-1)]))
  assert.equal(i,prefix+patch.length)
  return {...result,feedback}
}

const first=await A.frame('reveal')
const known=await replay(reveal,first,reveal.requests.length,[X.settle()])
assert.equal(known.evidence.raw,reveal.raw)
const {first:early,current}=known.evidence.disk
assert.equal(early.known,false)
assert.equal(early.saved||early.swipe||early.card||early.rosterName||early.folioName,false)
assert.equal(current.count,1)
assert.equal(current.known,true)
assert.equal(current.kind,'return')
assert.ok(current.saved&&current.swipe&&current.prior.includes(H.mask))
for(const label of [current.roster,current.label,current.panelLabel])assert.equal(label,H.secret)
const follow=await A.fixed('follow',known.next,[X.select(),X.hand([H.id]),X.story('白秋禾点头，向你回礼。'),X.settle()],'我向白秋禾点头致谢。')
assert.ok(follow.next,JSON.stringify(follow.evidence.row))
const continued=follow.evidence.disk.current
assert.ok(continued.known&&continued.count===1&&continued.prior.includes(H.mask))
assert.deepEqual(follow.evidence.disk.first,early)
const sibling=await H.fixed(first,'我只向蒙面女医点点头，没有询问姓名。',H.back('蒙面女医站定，轻轻点头。'))
assert.ok(sibling.next,JSON.stringify(sibling.row))
const other=await H.surface(sibling.next.chat)
assert.ok(other.count===1&&!other.known&&!other.saved&&!other.rosterName&&other.label===H.mask)
report.reveal={input:reveal.order,actualRequests:reveal.requests.length,original:original.fail,added:'固定 OK 核验',early,current,continued,other}

const hand=X.hand([id])
hand[1].elapsedSeconds=120
hand[1].beats[0].summary='主角隐身翻面，林弦只看到竹匾翻了面。主角随后现身招呼。'
const fixed=await replay(ring,init,2,[hand,X.story('你借魔戒隐身，把空竹匾翻了个面。林弦看见竹匾翻了个面，疑惑地望着它。你在檐下现身向她招呼。'),X.settle()])
assert.equal(fixed.feedback,denied.error)
assert.doesNotMatch(JSON.stringify([fixed.evidence.panels,fixed.evidence.raw]),/盗取/)
assert.equal(fixed.evidence.saved.relic.标识,'ring')
for(const who of ['谢云桥','林弦']){
  const post=H.snapshot(fixed.next).人物[who],pre=init.initial.人物[who]
  for(const key of ['持有','技艺'])assert.deepEqual(post[key],pre[key])
}
report.ring.corrected={feedback:fixed.feedback,panels:fixed.evidence.panels,disk:fixed.evidence.disk.saved,body:fixed.evidence.raw}
fs.writeFileSync(process.argv[2],JSON.stringify(report,null,2)+'\n')
console.log('通名、重载、次轮、匿名分支、盗取原判与补正均通过')
