// One synthetic controlled branch and the same person without an order.
import assert from 'node:assert/strict'
import {join} from 'node:path'
import {pathToFileURL} from 'node:url'
import {readFileSync} from 'node:fs'
const root=join(process.argv[2],'packs',process.argv[3],'cultivation-remake')
const mod=p=>import(pathToFileURL(join(root,p+'.mjs')))
const {createPlanDTurnSession}=await mod('src/slice-session')
const {planFolioDelete}=await mod('src/folio-delete')
const {grantRelic,boundByGu}=await mod('lib/character/relics')
const {dataFiles}=await mod('src/release-context')
const data=Object.fromEntries(Object.entries(dataFiles).map(([k,v])=>[k,JSON.parse(readFileSync(join(root,'data',v+'.json')))]))
const newTurn=(playerInput,previousStat)=>createPlanDTurnSession(data,{previousStat,playerInput})
const state=s=>s.exportRecoveryDraft().stagedSave
const run=(s,k,a)=>{
 const x=s.execPlannerTool(k,a)
 assert.ok(x.accepted||x.postStatus,k+': '+x.error)
 return x
}
const han='npc_fj_04_002',player='player',skip=id=>({id,主要:{类型:'跳过'},额外:{类型:'跳过'}})
const save=state(newTurn(''))
save.presentNpcIds=[han]
delete save.人物.沈青舟.出战配置
grantRelic(save,'沈青舟','gu')
const encounter=newTurn('我和韩映雪切磋一轮。',save)
run(encounter,'create_battle',{battleType:'切磋',participants:[{id:player,team:1},{id:han,team:2}]})
run(encounter,'advance_battle',{orders:[skip(player),skip(han)]})
const cast=newTurn('我对韩映雪使用问心蛊。',state(encounter))
run(cast,'use_relic',{step:1,op:'施蛊',targetName:'韩映雪'})
const bound=state(cast)
assert.ok(boundByGu(bound,han))
const outcome=[]
for(const [command,text] of [[true,'我命令韩映雪停手。'],[false,'我不下命令，只在原地等她出招。']]){
 const s=newTurn(text,structuredClone(bound))
 assert.ok(!s.plannerTools.some(t=>t.function.name==='use_relic'))
 assert.match(s.buildPlanningUserMessage(),/自由|意识|性格/)
 const result=run(s,'advance_battle',{orders:[skip(player),{id:han,主要:{类型:'攻击',目标:player,方式:'近身'}}]})
 const action=result.roundReports[0].match(/主要. 韩映雪：[^\n]+/)?.[0]
 assert.ok(action,result.roundReports[0].slice(0,360))
 assert.equal(action.includes('跳过'),command,action)
 assert.ok(boundByGu(state(s),han))
 outcome.push({command,action:action.slice(0,47)})
}
const peace=structuredClone(bound)
delete peace.战况
const blocked=planFolioDelete(peace,[{kind:'npc',id:han}],{chatId:'R7',meta:{statHash:'gu'}})
assert.ok(!blocked.save&&blocked.plan.blockers.some(x=>x.includes('问心蛊')))
assert.ok(boundByGu(peace,han))
console.log(JSON.stringify({pack:process.argv[3],outcome,guard:blocked.plan.blockers}))
