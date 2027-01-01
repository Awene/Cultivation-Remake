// Isolated replay. No model connection. R6 responses up to the rejected handoff stay grouped.
import assert from 'node:assert/strict'
import {writeFileSync} from 'node:fs'
import {setup,copy,play,parent,prior,replay,group,han,li,facts,extra,settle,story,select,hand,ids} from './cases.mjs'
globalThis.fetch=()=>assert.fail('offline only')
const out=[],last=await parent()
const local=(...calls)=>calls.map(([name,x])=>name==='prose'?{prose:x}:{tools:[{type:'function',id:'fixed-'+name,function:{name,arguments:JSON.stringify(x)}}]})
const tag='<panel id="1"/>'
const line='韩映雪把手放在石桌上，皱眉说：“照做可以。但我仍想自己练剑。”厉无常好端端站在树下，抬手掸去袖上的雪。'
const body={change:'沈青舟未对韩映雪、而改对厉无常施下问心蛊。'+tag,same:'你对韩映雪施用问心蛊，蛊契已成。本世机会已尽，未能再对厉无常施下问心蛊。'+tag,command:line+tag}
const summary=(text)=>settle({memoryOps:{addEvents:[{type:'见闻',summary:text,participants:['player',han],knownBy:['player',han],keywords:['石桌'],importance:'中'}]}})
function save(name,expected,c,r){
 const f=facts(c,r),e=extra(c,r)
 const ok=expected==='commit'?r.committed&&f.oldIntact&&e.nextHas.every(Boolean):!r.committed&&['PAUSED_HARD_CONFLICT','PAUSED_VALIDATION_FAILED'].includes(f.status)
 const entry={name,expected,ok,...f,extra:e}
 out.push(entry)
 console.log(ok?'ok':'DIFF',name,f.status,r.committed,f.seconds,(JSON.stringify(f.issues)||'').slice(0,175))
 if(!r.committed||!ok)return
 if(c.id==='forge'){
   assert.equal(f.seconds,10800)
   assert.deepEqual(f.products.map(x=>[x.count,x.quality]),[[2,'天'],[6,'地']])
   assert.ok(f.products.every((x,i)=>x.use.every(n=>n===i+2)))
   assert.deepEqual(e.late.map(x=>x.seconds),[7200,3600])
   assert.deepEqual(e.skillDelta,{炼器:9,炼丹:14})
   assert.match(e.nextClock.join(),/戌时.*3000/)
 }else{
   assert.equal(f.relic.受蛊人,c.id==='change'?li:han)
   assert.ok(e.alive&&!e.corpseInRecord&&!e.nextDead.length)
   if(name==='old-contract-40s'){assert.equal(f.seconds,40);assert.match(e.nextClock.join(),/申时.*6640/)}
 }
}
for(const id of ['change','same']){
 const c=await setup(id)
 for(const i of [0,1]){
   const a=group(prior(id)),old=a.splice(-2)
   const evt=id==='change'?'沈青舟原欲对韩映雪施蛊，改对厉无常施下问心蛊。':'沈青舟对韩映雪施用问心蛊，未对厉无常动用问心蛊。'
   const r=await replay(c,[...a,old[i],...local(story(body[id]),summary(evt))])
   save(id+'-handoff-'+i,'commit',c,r)
 }
}
const c=await setup('command',last)
for(const good of [false,true]){
 const a=group(prior('command'))
 const t=a.at(-1).tools[0].function
 if(good)t.arguments=t.arguments.replace('四旬过去','四十秒过去')
 if(good)a.push(...local(story(body.command),summary('四十秒过去，韩映雪依令把手放在石桌上，仍有自己的想法。')))
 const r=await replay(c,a)
 save(good?'old-contract-40s':'old-contract-4xun',good?'commit':'block',c,r)
}
const h=hand(ids)
h[1].beats[0].summary='沈青舟问韩映雪对被施蛊一事的看法。韩映雪照命令把手放在石桌上，依然保有自己的主张。'
const corpse='厉无常的尸身倒在一旁雪地，无人收拾。'
for(const cause of ['prose','memory','normal']){
 const prose=cause==='prose'?line.replace(/厉无常.*$/,corpse):line
 const end=summary(cause==='memory'?corpse:'韩映雪照命令把手放在石桌上，但仍想自己练剑。')
 const q=[select(),copy(h),story(prose),end]
 // An explicit hard conflict stops verification, without auto-resubmission.
 const r=await play({...c.b,order:c.order},q)
 save('living-'+cause,cause==='normal'?'commit':'block',c,r)
}
const forge=await setup('forge')
for(const kind of ['bad-plan','bad-memory','bad-memory-after-plan-fix','corrected','good']){
 const q=prior('forge').queue
 const fix=(x,i)=>x.replace(i===0?'两个时辰':'一个时辰',i===0?'一个时辰':'半个时辰')
 const head=q.findIndex(([k])=>k==='submit_plan_handoff'),plan=copy(q[head]),end=copy(q.at(-1))
 for(const [i,b] of plan[1].beats.slice(0,2).entries())b.summary=fix(b.summary,i)
 for(const [i,b] of end[1].memoryOps.addEvents.entries())b.summary=fix(b.summary,i)
 const tail=q.slice(head+1,-1)
 const seq=kind==='bad-plan'?[q[head],copy(q[head])]:[
   ...(['bad-memory-after-plan-fix','corrected'].includes(kind)?[q[head]]:[]),plan,...tail,kind.startsWith('bad-memory')?q.at(-1):end]
 const r=await play({...forge.b,order:forge.order},[...q.slice(0,head),...seq])
 save('forge-'+kind,kind.startsWith('bad')?'block':'commit',forge,r)
}
if(process.argv[2])writeFileSync(process.argv[2],JSON.stringify(out,null,2)+'\n',{flag:'wx'})
assert.ok(out.every(x=>x.ok))
