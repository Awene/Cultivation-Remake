import assert from 'node:assert/strict'
import {H,show,beforePresence} from './offline.mjs'
const {settlePresence}=await import('../cultivation-remake/lib/npc/absence.mjs')
const {createPlanDTurnSession}=await import('../cultivation-remake/src/slice-session.mjs')

// 仅向出入场模块交付先前实测的计划、正文与在场补录，不接管私语核验。
const proof=JSON.parse(show('2ec21253a5dc92d6a86df26121d3f5cc08f9201d:extension/qa-story-r8/whisper.json'))
const input=proof.requests.flatMap(t=>t.calls??[])
const plan=input.filter(t=>t.tool==='submit_plan_handoff').at(-1).args
const reports=input.filter(t=>t.tool==='submit_settlement')
const initial=createPlanDTurnSession(H.data).exportRecoveryDraft().stagedSave
const present=proof.initial.at,id='npc_enemy_li'
assert.deepEqual(present,['npc_fj_04_002',id])
assert.deepEqual(plan.scene.presentNpcIds,present)
assert.equal(reports.length,3)
assert.ok(proof.raw.includes('他趁着厉无常走远')&&proof.raw.includes('三人一前一后'))
function check(prose,reviews){
  const s=structuredClone(initial)
  s.presentNpcIds=present.slice()
  const start={present,contacts:[],battle:[],baseline:{},time:s.时间,location:s.地点}
  settlePresence(s,{start,plan,reviews,prose,catalog:new Map(),dead:()=>false})
  assert.deepEqual(s.presentNpcIds,present)
  assert.notEqual(s.人物.厉无常.npc信息.离场?.状态,'离场')
}
for(const word of ['他','沈青舟']){
  const text=proof.raw.replace('他趁着厉无常',word+'趁着厉无常')
  for(const {args} of reports){
    assert.ok(!args.presenceReviews?.length)
    const run=()=>check(text,args.presenceReviews)
    if(beforePresence)assert.throws(run,e=>e.message.includes('实际离场动作')&&e.reviewHint.includes(word+'趁着厉无常走远'))
    else run()
  }
  check(text.replace('趁着厉无常走远','趁着厉无常走到前头'))
  if(!beforePresence)for(const quote of ['厉无常走远',word+'趁着厉无常走远'])
    assert.throws(()=>check(text,[{id,status:'离场',quote}]),/实际离场动作/)
}
console.log(beforePresence?'旧版在原文和具名主语上均误催离场':'原文和具名主语均继续同行，四次错误离场提议均被拒绝','仅回放在场检查')
