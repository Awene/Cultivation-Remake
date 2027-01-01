import {join} from 'node:path'
import {pathToFileURL} from 'node:url'
import assert from 'node:assert/strict'
import {readFileSync,writeFileSync} from 'node:fs'
import {randomUUID} from 'node:crypto'
const base=process.argv[2],dir=join(base,'story/extension')
const read=f=>readFileSync(join(dir,f),'utf8')
const mod=f=>import(pathToFileURL(join(dir,f+'.mjs')))
globalThis.fetch=()=>assert.fail('offline only')
const A=await mod('qa-story-r6/stories'),X=await mod('qa-live/fixtures')
const H=await mod('qa-story-r3/host')
const {pinReference,makeBinding,bindSnapshot,stateHash,checkLineage}=await mod('cultivation-remake/src/snapshot')
const manifest=(await mod('cultivation-remake/src/bundled')).bundled.manifest
const {createPlanDTurnSession}=await mod('cultivation-remake/src/slice-session')
const {readStat}=await mod('cultivation-remake/src/history')
const {projectChat}=await mod('cultivation-remake/src/backup')
const {validateBackupChat}=await mod('cultivation-remake/src/backup-graph')
const {readMemoryBranch}=await mod('cultivation-remake/lib/memory/branch')
pinReference(Object.freeze(H.data),manifest)
const ref=(await mod('cultivation-remake/src/snapshot')).contentReference(H.data,manifest.rulesVersion)
const src=readFileSync(join(base,'checkout/extension/folio-delete.test.mjs'),'utf8')
writeFileSync(join(dir,'valley.mjs'),src.slice(0,src.indexOf('function fixture('))+'\nexport {seed,reply,hero,gear,han,li,item,held,stack,npc}\n')
const {seed,reply,hero,gear,han,li,item,held,stack,npc}=await mod('valley')
const cases=[]
async function prepare(name,rows,rest={}){
 let parent
 for(let i=rows[0].variables?.[0]?.remake_meta?0:2;i<rows.length;i+=2){
  const row=rows[i]
  for(const v of row.variables){
   const m=v.remake_meta
   assert.equal(m.revision??0,0)
   const data=await readStat(v)
   assert.equal(m.statHash,stateHash({...v,stat_data:data}))
   bindSnapshot(m,makeBinding(ref,parent,i?m.source:"opening"),randomUUID())
  }
  parent=row.variables[row.swipe_id??0].remake_meta
 }
 if(rows.length&&name!=='pending'){
  checkLineage(rows,rows.length)
  if(!rest.block)await validateBackupChat(projectChat(rows).chat,{load:async()=>H.data})
 }
 console.log(name,rows.length,rows.at(-1)?.variables?.length,readMemoryBranch(rows).archive.events.length)
 cases.push({name,rows,...rest})
}
const turn=[X.select(),['submit_plan_handoff',{elapsedSeconds:0,scene:{presentNpcIds:[han]},refs:{characters:[{id:han}]},
 beats:[{order:1,summary:'韩映雪在雪谷停下脚步。'}],stopAt:'等待下一步'}],X.story('韩映雪在雪谷停下脚步。'),X.settle()]
for(const name of ['mixed','contract','travel','task','battle','pending']){
 let s=seed()
 const h=hero(s)
 h.持有.傀儡.乘风=structuredClone(s.人物.厉无常.持有.傀儡.藏雪)
 h.本局校录={伙伴:{灵兽:{乘风:{称呼:'玉麒麟'}},傀儡:{乘风:{称呼:'铁甲鹤'}}}}
 s.人物.韩映雪.npc信息.称呼=s.人物.厉无常.npc信息.称呼='白衣客'
 s.人物.厉无常.npc信息.外貌='旧档独有的朱砂痣'
 s.人物.厉无常.持有.灵石=141414
 let block
 if(name==='mixed')s.人物.厉无常.寿元.年龄=s.人物.厉无常.寿元.寿命
 if(name==='contract'){s.天地灵宝={来源:'官方开局',规则:2,标识:'gu',受蛊人:li};block='问心蛊'}
 if(name==='travel'){s.人物.厉无常.npc信息.同行=true;block='同行'}
 if(name==='task'){s.历练={邀约:{人物ID:li,委托方:'厉无常'}};block='委托'}
 if(name==='battle'){
  const z=createPlanDTurnSession(H.data,{previousStat:s})
  z.execPlannerTool('create_battle',{battleType:'切磋',participants:['player',han].map((id,i)=>({id,team:i+1}))})
  z.execPlannerTool('advance_battle',{orders:['player',han].map(id=>({id,主要:{类型:'跳过'},额外:{类型:'跳过'}}))})
  s=z.exportRecoveryDraft().stagedSave
  assert.ok(s.战况)
  block='战斗'
 }
 const chat=[{mes:'雪谷'},{is_user:true,mes:'我在雪谷等人。'}]
 chat.push(reply(chat,s))
 if(name==='mixed'){
  chat.push({is_user:true,mes:'我停下脚步。'})
  chat.push(reply(chat,s,2))
 }
 if(name==='pending'){chat.at(-1).variables[0].remake_pending={pending:true};block='待'}
 const targets=[stack(3),npc(li)]
 await prepare(name,chat,{targets,block,gear,item,li,han,...(name==='mixed'?{order:'我停下脚步。',queue:turn.map(x=>[x])}:{})})
}
for(const name of ['ring','quiet','reveal']){
 const raw=JSON.parse(read('qa-story-r6/'+name+'.json')),f=await A.frame(name)
 const id=name==='ring'?A.idOf(f):han
 const prior=raw.requests.at(-1).calls?.[0]?.args?.memoryOps?.addEvents
 const mk=(summary,knownBy)=>({type:'见闻',summary,knownBy,participants:knownBy,keywords:['竹匾'],importance:'低'})
 const split=name==='ring'?[mk('谢云桥借魔戒隐身试图翻动竹匾。',['player']),mk('林弦发现空竹匾歪倒，磕地出声，随后将它摆正。',['player',id])]:
  name==='quiet'?[{...prior[1],knownBy:['player',li]}]:[]
 if(name==='ring'){
  delete raw.requests[2].calls[0].args.beats[0].panelId
  raw.raw=raw.raw.replace('<panel id="1"/>','')
 }
 const queue=raw.requests.map(r=>r.stage==='write'?[['prose',raw.raw]]:r.calls.map(({tool,args})=>[tool,args]))
 queue.push([X.settle(split.length?{memoryOps:{addEvents:split}}:{})])
 await prepare(name,f.chat,{order:raw.order,queue,id,han,li})
}
cases.push({name:'restored'})
writeFileSync(join(base,'r7-input.json'),JSON.stringify(cases))
