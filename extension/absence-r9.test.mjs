import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {createPlanDTurnSession} from './cultivation-remake/src/slice-session.mjs'
import {settlePresence} from './cultivation-remake/lib/npc/absence.mjs'

const data=name=>JSON.parse(readFileSync(new URL('./cultivation-remake/data/'+name+'.json',import.meta.url)))
const seed=createPlanDTurnSession({rawGraph:data('fanjie_graph'),loreDomains:data('lore_domains'),hanPreset:data('preset_han'),
  hanLore:data('lore_han'),npcCatalog:data('characters')}).exportRecoveryDraft().stagedSave
const han=seed.人物.韩映雪.人物ID,li=seed.人物.厉无常.人物ID
const present=[han,li]
const run=(prose,quote,id=li)=>{
  const save=structuredClone(seed)
  save.presentNpcIds=[...present]
  const start={present,contacts:[],battle:[],baseline:{},location:save.地点,time:save.时间}
  const reviews=quote?[{id,quote,status:'离场'}]:[]
  settlePresence(save,{start,plan:{},reviews,prose,catalog:new Map(),dead:()=>false})
  return save
}
function stay(prose,wrong){
  const s=run(prose)
  assert.deepEqual(s.presentNpcIds,present,prose)
  assert.notEqual(s.人物.厉无常.npc信息.离场?.状态,'离场')
  if(wrong)assert.throws(()=>run(prose,wrong),/实际离场/,prose)
}
function depart(prose,quote){
  assert.throws(()=>run(prose),error=>error.message.includes('实际离场')&&error.reviewHint.includes(quote),prose)
  const s=run(prose,quote)
  assert.deepEqual(s.presentNpcIds,[han],prose)
  assert.equal(s.人物.厉无常.npc信息.离场.状态,'离场')
}
test('趁同伴走远私语只改变可听范围。替换主语或截去时间条件都不能申报离场',()=>{
 for(const who of ['他','沈青舟','我','你','']){
   const line=who+'趁着厉无常走远，略微放慢半步，凑到韩映雪耳边，压低声音说道：“到渡口再说。”'
   stay(line,'厉无常走远')
   stay(line,who+'趁着厉无常走远')
 }
 stay('我趁厉无常走远，靠近韩映雪耳边低声说话。三人依然同行。','厉无常走远')
})
test('短暂落后、让位、仍然同行或同游均不离场，不能截出离开的半句话',()=>{
 for(const [line,quote] of [
   ['厉无常暂时走远了。','厉无常暂时走远'],
   ['厉无常走远几步，替我让路。','厉无常走远'],
   ['厉无常离开座位，给我让座。','厉无常离开'],
   ['厉无常退到一旁让位。','厉无常退到一旁'],
   ['厉无常走远了，但仍与你同行。','厉无常走远了'],
   ['厉无常走远了。厉无常仍与我同游。','厉无常走远了']
 ])stay(line,quote)
})
test('末楼已折返时，不能截用先前走远的原句。再次明确离场仍可另报',()=>{
 for(const text of ['厉无常走远了。厉无常又折返回来。','厉无常走远了，随即转身折返。','厉无常走远后又折了回来。'])
   stay(text,'厉无常走远')
 const line='厉无常走远了。厉无常又折返回来。厉无常独自离开。'
 depart(line,'厉无常独自离开')
 assert.throws(()=>run(line,'厉无常走远了'),/实际离场/)
})
test('明确分道、相背走远与真正离场均须补报，旁人私语不撤销已经发生的分别',()=>{
 for(const quote of ['厉无常与你分道扬镳','我和厉无常就此分道扬镳','厉无常与我相背走远','厉无常转身离开','厉无常走远了'])
   depart(quote+'。',quote)
 depart('厉无常独自离开。你凑到韩映雪耳边说话。','厉无常独自离开')
 depart('趁着厉无常走远，沈青舟凑到韩映雪耳边说话。厉无常随后转身离去。','厉无常随后转身离去')
})
test('错身之后实际走向两端须报离场，单独错身、仍同路、假设、转述、第三人和换主语均不充当证据',()=>{
 const out='厉无常微微颔首，随后便错身而过，继续往前走去'
 const player='你转身朝另一头的山道迈开步子，两人的身影各自隐入风雪里。'
 depart(out+'。'+player,out)
 for(const text of [out+'。',out+'。你跟着他继续往前走。','如果'+out+'。'+player,
   '听说'+out+'。'+player,out.replace('厉无常','厉无常的弟子')+'。'+player,
   out+'。韩映雪转身朝另一头的山道迈开步子。','他说：“'+out+'。'+player+'”'])
   stay(text,text.slice(text.indexOf('厉无常')).split('。')[0])
 for(const line of ['厉无常打算与你分道扬镳','他提起厉无常与你分道扬镳','厉无常与韩映雪分道扬镳','厉无常没有与你分道扬镳'])
   stay(line+'。',line)
})
