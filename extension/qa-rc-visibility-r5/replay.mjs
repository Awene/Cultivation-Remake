import {readFileSync,writeFileSync} from 'node:fs'
import assert from 'node:assert/strict'
import * as H from '../qa-story-r3/host.mjs'
import * as X from '../qa-live/fixtures.mjs'
import * as E from '../qa-story-r4/evidence.mjs'
import visibility from '../qa-story-r3/visibility.mjs'
import controls from '../qa-story-r3/controls.mjs'

const read=p=>JSON.parse(readFileSync(new URL(p,import.meta.url)))
const rows=[]
const {cases}=read('../qa-story-r4/live.json')
const {id,mask,secret}=H
const oldText=name=>cases.find(r=>r.name===name).syntheticText
const clean=surface=>surface.count===1&&!surface.known&&!surface.saved&&!surface.swipe&&!surface.card&&
  !surface.nameList&&!surface.rosterName&&!surface.background&&!surface.folioName&&!surface.archive&&!surface.chapters
function check(key,pass,detail){
  console.log(key,pass?'OK':'CHECK')
  rows.push({key,pass:!!pass,detail})
}
async function play(key,order,f,queue,expected){
  const result=await E.exercise(order,f,X.scripted(queue,H.models),H.models)
  const {row,disk,trace,consoleView}=result
  check(key,row.ok&&expected(result),{order:result.order,failure:row.failure,rejections:row.rejections,disk,trace,consoleView})
  return result.next
}
function anonymous({disk,trace,consoleView}){
  return disk.current&&clean(disk.current)&&!disk.publicName&&
    !trace.brief&&!trace.previous&&!trace.firstVisible&&!trace.finalScreen&&
    trace.writes.every(w=>!w.body&&!w.swipe)&&!Object.values(consoleView).some(Boolean)
}
// 原文中的 1 是场景。保留这个编号，初见面板使用新的独立编号。
const start=()=>[X.select(),['get_character',{id}],
  ['advance_scene',{mode:'local',step:1,specificPlace:'剑麓外山雪谷·谷口药铺',duration:{unit:'分',value:15}}],X.hand([],1)]
const leave=(label,quote,bye)=>X.settle({appearanceReviews:[{id,label,quote}],presenceReviews:[{id,status:'离场',quote:bye}]})
const departed=r=>anonymous(r)&&!r.disk.current.at&&r.disk.away==='离场'&&r.disk.current.kind==='first'&&
  r.disk.location==='剑麓外山雪谷·谷口药铺'
await play('R4-debut','debut',H.start(),[...start(),['prose',oldText('debut')],
  leave('蒙面女修','药柜前站着个蒙面女修','蒙面女修随即转身出了门，身影很快没入外头的雨雪之中。')],r=>departed(r)&&r.disk.current.label==='蒙面女修')
const quote='蒙面女医在柜台旁接过药包。',bye='蒙面女医转身离开。'
const first=await play('new-debut','debut',H.start(),[...start(),X.story('<panel id="1"/>'+quote+'<panel id="2"/>'+bye),
  leave(mask,quote,bye)],r=>departed(r)&&r.disk.current.label===mask)
const back=(text,ops)=>[X.select(),X.hand([id]),['prose',text],X.settle(ops)]
const revealed=r=>r.disk.current?.known&&r.disk.current.at&&r.disk.current.label===secret&&r.disk.current.saved&&
  r.disk.current.count===1&&r.trace.finalScreen&&clean(r.disk.first)
await play('R4-reveal','reveal',await E.initial('reveal'),back(oldText('reveal')),revealed)
const cold=await E.initial('cold')
const still=r=>anonymous(r)&&r.disk.current.at&&r.disk.current.kind==='return'&&r.disk.first.compressed&&clean(r.disk.first)&&r.disk.changedFields>0
for(const [k,review] of [['gesture',[{id,status:'在场',quote:'蒙面女医隔着面纱，也朝他轻轻点了一下头，动作不疾不徐。'}]],['skip',[]]])
  await play('R4-cold-'+k,'cold',structuredClone(cold),back(oldText('cold'),{presenceReviews:review}),still)
if(first){
  const open=await play('continue-reveal','reveal',first,back(oldText('reveal')),revealed)
  if(open)await play('continue-alias','pseudonym',open,E.local('pseudonym'),r=>
    r.disk.current.known&&r.disk.current.label==='秦霜'&&r.disk.current.count===1&&clean(r.disk.first))
}
if(process.argv.includes('--prior')){
  const past=read('../qa-story-r3/offline.json')
  const oldIds=new Set(past.filter(x=>!x.match&&/^[CHYRLFI]\d/.test(x.id)).map(x=>x.id))
  assert.equal(oldIds.size,31)
  const prior=(id,expected,actual)=>check('old-'+id,actual===expected,{expected,actual,originallyFailed:oldIds.has(id)})
  await controls(prior)
  await visibility(prior)
  assert.equal(rows.filter(r=>r.detail.originallyFailed).length,31)
}
writeFileSync(process.argv[2],JSON.stringify(rows,null,2)+'\n')
assert.ok(rows.length>=7)
const failed=rows.filter(x=>!x.pass)
console.log(rows.length,'red',failed.map(x=>x.key))
if(failed.length)process.exitCode=1
