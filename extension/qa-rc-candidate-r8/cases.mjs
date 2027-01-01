// 五份合成档。使用在包内的施蛊和战斗工具，空选档另带一件同名普通物。
import {join,resolve} from 'node:path'
import {readFileSync,writeFileSync} from 'node:fs'
import {pathToFileURL} from 'node:url'
import assert from 'node:assert/strict'
const base=resolve(process.argv[2])
const root=join(base,'packs/regular/cultivation-remake')
const mod=f=>import(pathToFileURL(join(root,f+'.mjs')))
const {bundled:{manifest}}=await mod('src/bundled')
const {dataFiles}=await mod('src/release-context')
const {createPlanDTurnSession,createValleyState,RULES_VERSION}=await mod('src/slice-session')
const {grantRelic,boundByGu}=await mod('lib/character/relics')
const {readMemoryBranch}=await mod('lib/memory/branch')
const {hashText}=await mod('lib/settlement/mvu-commit')
const {pinReference,stateHash,bindSnapshot,checkLineage}=await mod('src/snapshot')
const {verifyRelicHistory}=await mod('src/relic-history')
const {validateBackupChat}=await mod('src/backup-graph')
const {projectChat}=await mod('src/backup')
const data=Object.freeze(Object.fromEntries(Object.entries(dataFiles).map(([key,f])=>[key,JSON.parse(readFileSync(join(root,'data',f+'.json')))])))
const ref=pinReference(data,manifest)
const session=(previousStat,playerInput)=>createPlanDTurnSession(data,{previousStat,playerInput})
function append(rows,states,swipes,name){
  const floor=rows.length,prev=rows.at(-2)?.variables?.[0]?.remake_meta
  const memoryParent=readMemoryBranch(rows,rows.length,{index:false}).key
  const variables=states.map((stat_data,swipe)=>{
    const m={floor,swipe,memoryParent,memoryDelta:{updatedEvents:[],newEvents:[]},panels:{},
      textHash:hashText(swipes[swipe]),commitVersion:hashText(name+'/'+floor+'/'+swipe),inputHash:hashText(rows.at(-1).mes)}
    const slot={stat_data,remake_meta:m}
    m.statHash=stateHash(slot)
    const candidateId='art-'+name+'-'+floor+'-'+swipe
    bindSnapshot(m,{...ref,source:'turn',candidateId,parentCandidateId:prev?.candidateId??null,parentRevision:prev?.bindingHash??null},candidateId+'-op')
    return slot
  })
  rows.push({mes:swipes[0],swipes,swipe_id:0,variables})
}
const cases=[]
for(const name of ['gu','none','furnace','ring','field']){
  const s=createValleyState(data)
  const han='npc_fj_04_002'
  s.presentNpcIds=[han]
  if(name!=='none')grantRelic(s,'沈青舟',name)
  else s.物品库['沈青舟/随身1'].名称='魔戒'
  const rows=[{mes:'雪谷'},{is_user:true,mes:'我抬头看向小径。'}]
  if(name==='field'){
    const turn=session(structuredClone(s),'我与韩映雪切磋。')
    const participants=['player',han].map((id,i)=>({id,team:i+1}))
    turn.execPlannerTool('create_battle',{battleType:'切磋',participants})
    turn.execPlannerTool('advance_battle',{orders:participants.map(({id})=>({id,主要:{类型:'跳过'},额外:{类型:'跳过'}}))})
    const battle=turn.exportRecoveryDraft().stagedSave
    assert.ok(battle.战况)
    // 只还原供查看的两张快照，战后楼沿用上一楼已推进的时刻。
    s.时间=structuredClone(battle.时间)
    append(rows,[battle],['你在和韩映雪切磋。'],name)
    rows.push({is_user:true,mes:'点到为止。'})
  }
  append(rows,[s],['韩映雪在小径边停下。'],name)
  if(name==='gu'){
    const input='我对韩映雪使用问心蛊。'
    const turn=session(structuredClone(s),input)
    const cast=turn.execPlannerTool('use_relic',{step:1,op:'施蛊',targetName:'韩映雪'})
    assert.ok(cast.accepted,cast.error)
    const bound=turn.exportRecoveryDraft().stagedSave
    assert.ok(boundByGu(bound,han))
    rows.push({is_user:true,mes:input})
    append(rows,[structuredClone(s),bound],['你尚未施蛊。','问心蛊已在韩映雪身上结契。'],name)
  }
  const actionSets=[]
  for(const [i,slot] of rows.at(-1).variables.entries()){
    const test=structuredClone(rows)
    Object.assign(test.at(-1),{swipe_id:i,mes:rows.at(-1).swipes[i]})
    checkLineage(test,test.length)
    await verifyRelicHistory(test,test.length,RULES_VERSION)
    await validateBackupChat(projectChat(test).chat,{load:async()=>data})
    const actions=session(slot.stat_data,'我查看行囊。').plannerTools.map(t=>t.function.name).sort()
    assert.equal(actions.includes('use_relic'),name==='gu'&&i===0)
    actionSets.push(actions)
  }
  cases.push({name,rows,actionSets})
}
writeFileSync(join(base,'art-input.json'),JSON.stringify(cases))
console.log(cases.map(c=>[c.name,c.rows.length,c.actionSets.map(a=>a.includes('use_relic'))]))
