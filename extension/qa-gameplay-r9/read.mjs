import assert from 'node:assert/strict'
import {pathToFileURL} from 'node:url'
import {resolve} from 'node:path'
import {readFileSync} from 'node:fs'
import {hand,copy} from '../qa-gameplay-r7/cases.mjs'
const load=rel=>import(pathToFileURL(resolve(process.env.REMAKE_B_PACK,'cultivation-remake',rel+'.mjs')))
const {createPlanDTurnSession,RULES_VERSION}=await load('src/slice-session')
const {stateHash,checkLineage,contentReference}=await load('src/snapshot')
const {readMemoryBranch}=await load('lib/memory/branch')
const {data}=await import(pathToFileURL(resolve(process.env.REMAKE_B_FIXTURES,'host.mjs')))
export function readback(chat,probes){
  const msg=chat.at(-1),slot=msg.variables[msg.swipe_id],meta=slot.remake_meta,save=slot.stat_data
  assert.equal(meta.swipe,msg.swipe_id)
  assert.equal(meta.floor,chat.length-1)
  assert.ok(meta.commitVersion&&meta.candidateId&&!slot.remake_pending)
  assert.equal(meta.statHash,stateHash(slot))
  checkLineage(chat,chat.length,RULES_VERSION,contentReference(data,RULES_VERSION))
  const branch=readMemoryBranch(chat)
  assert.equal(meta.memoryParent,readMemoryBranch(chat,chat.length-2).key)
  const state=save.人物[save.玩家名]
  const people=save.presentNpcIds
  const audience=['player',...people]
  const view=()=>createPlanDTurnSession(data,{previousStat:copy(save),previousSchema:meta.saveSchema,previousPanels:meta.panels,
    previousProse:msg.mes,memoryArchive:branch.archive,memoryParent:branch.key,readFloor:branch.readFloor,baseCommitVersion:meta.commitVersion,
    playerInput:'我回想一下刚才的情况。',floor:chat.length+1})
  const next=view().buildPlanningUserMessage()
  const events=branch.archive.events.map(event=>{
    const line=next.split('\n').find(v=>v.includes(event.id)&&v.includes(event.summary))
    const who={}
    for(const id of audience){
      const session=view()
      const [tool,params]=hand(people)
      params.refs.events=[{id:event.id,mode:'summary',audience:[id]}]
      const result=session.execPlannerTool(tool,params)
      assert.ok(result.accepted,JSON.stringify(result).slice(0,180))
      const role=id==='player'?'主角':Object.keys(save.人物).find(k=>save.人物[k].人物ID===id)
      const exposed=session.getGeminiBriefText().split('\n').find(s=>s.includes('仅限'+role+'调用')&&s.includes(event.summary))
      if(probes)probes.push({floor:chat.length+1,event:event.id,audience:id,role,tool,params,accepted:result.accepted,actualBriefLine:exposed??null})
      who[id]=!!exposed
      assert.equal(who[id],event.knownBy.includes(id),event.id+' '+id)
    }
    return {id:event.id,summary:event.summary,knownBy:event.knownBy,who,planning:line}
  })
  return {floor:meta.floor,swipe:meta.swipe,revision:meta.revision,statHash:meta.statHash,fixtureRelease:meta.releaseId,
    people,clock:save.时间,gu:save.天地灵宝?.受蛊人,focus:state.资源池.常规状态.filter(s=>s.显示名==='凝神').map(s=>s.层数),
    nextTime:next.split('\n').find(s=>s.includes('时辰内')),newEvents:meta.memoryDelta?.newEvents?.length,events}
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)
  for(const f of process.argv.slice(2))console.log(JSON.stringify(readback(JSON.parse(readFileSync(f,'utf8')))))
