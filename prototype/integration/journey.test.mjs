// 蓝图 §10.2。一个隔离候选走完整条路径，使用临时登记的图谱及内核，绝不导入实际聊天。
import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {dataFiles,describeRelease,createReleases,planD} from '../../extension/cultivation-remake/src/release-context.mjs'
import {createValleyState,encodeStat,decodeStat} from '../../extension/cultivation-remake/src/save-codec.mjs'
import {makeBinding,stateHash,bindSnapshot,contentReference} from '../../extension/cultivation-remake/src/snapshot.mjs'
import {sealBackup,openBackup} from '../../extension/cultivation-remake/src/backup-file.mjs'
import {validateBackupChat} from '../../extension/cultivation-remake/src/backup-graph.mjs'
import {presetChoices} from '../../extension/cultivation-remake/ui/opening/choices.mjs'
import {hashText} from '../settlement/mvu-commit.mjs'
import {createNpcRegistry,installNpc} from '../npc/registry.mjs'
import {resolveWorkshop,switchContent,reopenWorkshop} from './workshop.mjs'
import {startTimeline,enableWorld,advance,cross,commitWorldStep,registerHolding,collectIncome,previewIncome,deadline} from './worlds.mjs'
import {lifeTrial} from './lives.mjs'
import {createRelicTrial} from './relic.mjs'
import {startStory,beforePlan,suggest,revise,stage,sceneReceipt,settleScene} from './story.mjs'

const read=name=>JSON.parse(readFileSync(new URL('../../extension/cultivation-remake/data/'+name+'.json',import.meta.url)))
const base=Object.fromEntries(Object.entries(dataFiles).map(([k,name])=>[k,read(name)]))
const from='loc_fj_04_001',home='river:ferry',pilot='river:pilot',day=86400
const river={id:'river',version:'1.0.0',places:[{id:home,name:'临水渡',from,brief:'渡船往来。'}],
  persons:[{id:pilot,name:'沈棹',home,role:'船师',manner:'话音爽利。',summary:'熟悉渡船。'}]}
const shade={id:'shade',version:'1.0.0',places:[{id:'shade:shore',name:'幽津',from,brief:'冥界落点。'}]}
const A=await resolveWorkshop(base,[shade]),B=await resolveWorkshop(base,[river,shade])
const select=(save,a,b)=>switchContent(save,a,b,{confirmed:true,safeNode:from})
// 试验预先登记两地的图谱供 S4 校验。正式插件未授权将作品登记成发行。
const manifest=await describeRelease(B.data,{implementation:'trial'}),next=await describeRelease(base,{generation:2})
const entry={manifest,engine:planD,load:async()=>B.data}
const old=createReleases({currentGeneration:1,initial:manifest.releaseId,entries:[entry]})
const updated=createReleases({currentGeneration:2,initial:next.releaseId,entries:[entry,{manifest:next,engine:planD,load:async()=>base}]})
const ref=contentReference(await old.load())
async function backup(save,dead=false) {
  const text=dead?'他在此地寿尽。':'查获了烧焦的字条。',input='稍作停留。'
  const m={floor:2,swipe:0,commitVersion:'trial',inputHash:hashText(input),textHash:hashText(text),verdict:'OK',
    memoryParent:null,memoryDelta:{newEvents:[],updatedEvents:[]},panels:{}}
  const slot={remake_meta:m,stat_data:encodeStat(save,1)}
  m.statHash=stateHash(slot)
  bindSnapshot(m,makeBinding(ref,null),'trial')
  const row=mes=>({mes,is_system:false,is_user:false,swipe_id:0})
  const chat=[row('起点'),{...row(input),is_user:true},{...row(text),swipes:[text],variables:{0:slot}}]
  return JSON.stringify(await sealBackup({source:'test',chat,manifests:[manifest]}))
}
async function restore(file) {
  const {chat}=await openBackup(file)
  const result=await validateBackupChat(chat,{load:updated.load})
  assert.equal(result.snapshots,1)
  const slot=chat.at(-1).variables[0]
  assert.equal(updated.describe(slot.remake_meta).releaseId,manifest.releaseId)
  assert.equal(updated.describe().releaseId,next.releaseId)
  return decodeStat(slot.stat_data,null,1)
}
async function afterDeath(source) {
  const death=structuredClone(source),p=death.人物.沈青舟
  p.寿元.年龄=p.寿元.寿命
  const trial=await lifeTrial(await backup(death,true),updated)
  for(const continuity of ['keep','reset']) {
    const {save:s}=await trial.branch({mode:'rebirth',continuity,choices:presetChoices(1)})
    assert.equal(s.诸界.offices?.宗主,continuity==='keep'?'shen':undefined)
    assert.equal(s.作品?.id,continuity==='keep'?B.id:undefined)
    assert.equal(s.剧情,undefined)
    assert.throws(()=>collectIncome(s,'field','new'),/领取权/)
  }
  assert.ok(source.人物.沈青舟.寿元.年龄<p.寿元.年龄)
}

test('总场景 S2–S8 途中停用、偏航、复启、两次试演轮回与升级后中断恢复互不串档',async()=>{
  const v=select(createValleyState(base),A,B)
  v.时间={年:30,月:1,日:1,时辰:'子时',秒:0}
  const reg=createNpcRegistry({catalog:B.data.npcCatalog,save:v,seed:'journey',outfit:()=>'',dead:()=>false})
  reg.execute('prepare_character',{id:pilot},v)
  installNpc(v,reg.drafts.get(pilot))
  const local=(id,世界,节点,节点名)=>({id,safe:{世界,节点,节点名,地域:'渡口',具体地点:节点名}})
  let s=startTimeline(v,{timelineId:'trial',lifeId:'shen',start:'base',fallback:'base',
    worlds:[{id:'base',safe:v.地点},{...local('school','试验界',home,'临水渡'),residents:[pilot]},
      local('shade','冥界','shade:shore','幽津')],
    links:[['base','school'],['school','base'],['base','shade'],['shade','base']]})
  s=cross(s,'school')
  s.诸界.offices={宗主:'shen'}
  s=registerHolding(s,{id:'field',worldId:'school',node:home,owner:'shen',manager:pilot,amount:10,policy:'clip'})
  s=deadline(s,{id:'warning',after:90*day,worldId:'school'})
  const stop=advance(s,120*day)
  assert.deepEqual(stop.events,['warning'])
  assert.equal(stop.remaining,30*day)
  const paid=collectIncome(stop.save,'field','rent')
  assert.equal(paid.receipt.amount,30)
  const relic=createRelicTrial(paid.save,'shen')
  const ruling=relic.commit('shen',{step:1,scene:'破解阵法',realm:'化神',stage:'后期',difficulty:'极难'})
  assert.equal(ruling.before.结果,'大失败')
  assert.equal(ruling.final.结果,'成功')
  s=startStory(relic.save,{branch:'journey',opponent:'npc_fj_04_002',investigator:relic.save.人物.厉无常.人物ID})
  s=revise(s,suggest(s,'DS','赴灵界'))
  const opts={opponentPresent:true,arenaOpen:true,alarm:stop.events.includes('warning')}
  const receipt=sceneReceipt(stage(s,opts),'trial/fire',true)
  const judge=x=>settleScene(x,opts,receipt)
  const money=x=>x.人物.沈青舟.持有.灵石
  await assert.rejects(commitWorldStep(s,judge,async()=>{throw Error('中断')}),/中断/)
  assert.equal(s.剧情.effects.length,0)
  const prior=await commitWorldStep(s,judge,async x=>restore(await backup(x)))
  const saved=await backup(prior)
  assert.equal(money(prior),money(s)+1)
  assert.equal(prior.剧情.lines[0].status,'paused')
  const residents=structuredClone(prior.人物.沈棹.寿元)
  s=select(enableWorld(prior,'school',false),B,A)
  assert.equal(s.诸界.current,'base')
  assert.equal(s.人物.沈棹,undefined)
  s=cross(s,'shade')
  const direction=suggest(s,'DS','改赴冥界查访')
  s=revise(s,direction)
  s=advance(s,100*365*day).save
  s=enableWorld(select(s,A,B),'school',true)
  assert.equal(s.诸界.current,'shade')
  assert.equal(previewIncome(s,'field'),0)
  assert.deepEqual(s.人物.沈棹.寿元,residents)
  assert.equal(s.剧情.lines[0].status,'paused')
  await afterDeath(s)
  s=cross(cross(s,'base'),'school')
  await afterDeath(s)
  const recovered=await restore(await backup(s))
  assert.equal((await reopenWorkshop(base,B.sources,recovered)).id,B.id)
  assert.equal(beforePlan(recovered).direction,'改赴冥界查访')
  assert.equal(collectIncome(recovered,'field','rent').receipt.amount,30)
  const replay=collectIncome(recovered,'field','rent').save
  assert.equal(money(judge(replay)),money(prior))
  assert.deepEqual(replay.人物.沈棹.寿元,residents)
  assert.equal(recovered.剧情.effects.length,1)
  const earlier=await restore(saved)
  assert.equal(beforePlan(earlier).direction,'赴灵界')
  assert.equal(earlier.诸界.current,'school')
  assert.ok(earlier.人物.沈青舟.持有.装备[relic.instance])
  assert.deepEqual(earlier,prior)
})
