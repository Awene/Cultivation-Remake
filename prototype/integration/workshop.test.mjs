import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {createWorldSystem} from '../world/browser.mjs'
import {resolveWorkshop,switchContent,bookCrossing,reopenWorkshop,inspectSwitch} from './workshop.mjs'
import {createNpcRegistry,installNpc,findNpc} from '../npc/registry.mjs'
import {hashText} from '../settlement/mvu-commit.mjs'
import {loadPilotLoreTexts} from '../world/index.mjs'
import {parseYaml} from '../world/yaml-lite.mjs'
import {dataFiles,describeRelease,createReleases,planD} from '../../extension/cultivation-remake/src/release-context.mjs'
import {createValleyState,encodeStat,decodeStat} from '../../extension/cultivation-remake/src/save-codec.mjs'
import {makeBinding,stateHash,bindSnapshot,contentReference} from '../../extension/cultivation-remake/src/snapshot.mjs'
import {sealBackup,openBackup} from '../../extension/cultivation-remake/src/backup-file.mjs'
import {validateBackupChat} from '../../extension/cultivation-remake/src/backup-graph.mjs'

const read=name=>JSON.parse(readFileSync(new URL('../../extension/cultivation-remake/data/'+name+'.json',import.meta.url)))
const base=Object.fromEntries(Object.entries(dataFiles).map(([k,name])=>[k,read(name)]))
base.loreDomains=loadPilotLoreTexts().map(s=>parseYaml(s))
const version='1.0.0',from='loc_fj_04_001',home='river:ferry'
const actor={id:'river:pilot',name:'沈棹',home,role:'船师',manner:'话音爽利。',summary:'熟悉渡船。'}
const river={id:'river',version,places:[{id:home,name:'临水渡',from,brief:'渡船往来。'}],persons:[actor]}
const requires=[{id:'river',version}]
const style={id:'style',version,requires,patches:[{id:actor.id,manner:'言简意赅。'}]}
const replace={id:'change',version,requires,persons:[{...actor,id:'change:pilot',name:'田筏'}],
  successors:[{id:actor.id,next:'change:pilot'}]}
const A=await resolveWorkshop(base),B=await resolveWorkshop(base,[river])
const select=(save,a,b)=>switchContent(save,a,b,{confirmed:true,safeNode:from})
const reg=(save,v)=>createNpcRegistry({catalog:v.data.npcCatalog,save,seed:'river-test',outfit:()=>'',dead:()=>false})
function enter(save,v,id) {
  const registry=reg(save,v)
  registry.execute('prepare_character',{id},save)
  installNpc(save,registry.drafts.get(id))
  return findNpc(save,id)
}

test('S5 17 州底版、精确前置、冲突选择和来源可复现，包内不能注入规则或授权',async()=>{
  assert.equal(A.data.loreDomains.length,17)
  assert.equal(A.data.rawGraph.nodes.some(n=>n.id===home),false)
  assert.equal(B.data.rawGraph.nodes.some(n=>n.id===home),true)
  assert.equal(A.data.npcCatalog.some(n=>n.id===actor.id),false)
  assert.notEqual(B.id,A.id)
  const second={...style,id:'other',patches:[{id:actor.id,manner:''}]}
  await assert.rejects(resolveWorkshop(base,[river,style,second]),/冲突/)
  const choices={'river:pilot.manner':'other'}
  const x=await resolveWorkshop(base,[river,second,style],choices)
  const y=await resolveWorkshop(base,[style,second,river],choices)
  assert.equal(x.id,y.id)
  assert.equal(x.persons[0].manner,'')
  assert.equal(x.origins['river:pilot.manner'],'other')
  for(const packs of [[style],[river,river],[{...river,version:'1.0.1'},style],
    [{...river,requires:[{id:style.id,version}]},style],[{...river,rules:{判定:'永久成功'}}],
    [{...river,persons:[{...actor,official:true}]}],[{...river,persons:[{...actor,manner:'<script>'}]}],
    [{...river,persons:[actor,actor]}],[{...river,persons:[{...actor,home:'lost'}]}]])
    await assert.rejects(resolveWorkshop(base,packs))
})

test('S5 查阅不实例化，更新做派不重置实值；接任者不承接旧债，复启不复活离场队友',async()=>{
  const C=await resolveWorkshop(base,[style,river]),D=await resolveWorkshop(base,[replace,river])
  const save=select(createValleyState(base),A,B)
  const registry=reg(save,B)
  assert.equal(registry.execute('search_character',{nodeId:home},save).total,1)
  assert.equal(findNpc(save,actor.id),undefined)
  const p=enter(save,B,actor.id)
  p.npc信息.关系='欠玩家一船灵米'
  p.私密档案={个人补记:''}
  const revised=select(save,B,C)
  assert.equal(revised.人物.沈棹.npc信息.性格,'言简意赅。')
  assert.equal(save.人物.沈棹.npc信息.性格,actor.manner)
  revised.人物.沈棹.npc信息.性格=''
  assert.equal(select(revised,C,B).人物.沈棹.npc信息.性格,'')
  const successor=select(revised,C,D)
  assert.equal(findNpc(successor,actor.id),undefined)
  assert.notEqual(enter(successor,D,'change:pilot').npc信息.关系,p.npc信息.关系)
  const returned=select(successor,D,B)
  assert.equal(findNpc(returned,actor.id).npc信息.关系,p.npc信息.关系)
  assert.equal(returned.人物.沈棹.私密档案.个人补记,'')
  assert.ok(!returned.presentNpcIds?.includes(actor.id))
})

test('S5 已付船费停用，原地封存，S2 快照及 S4 离线容器重读后复启不重复扣费',async()=>{
  const save=select(createValleyState(base),A,B)
  enter(save,B,actor.id)
  save.presentNpcIds=[actor.id]
  save.地点.节点=home
  const ticket={id:'paid',place:home,actor:actor.id,fee:1}
  const before=save.人物.沈青舟.持有.灵石
  const booked=bookCrossing(save,B,ticket)
  assert.throws(()=>switchContent(booked,B,A,{confirmed:true,pending:true}),/已确认/)
  assert.throws(()=>switchContent(booked,B,A,{confirmed:true}),/落点/)
  const restore=await reopenWorkshop(base,JSON.parse(JSON.stringify(B.sources)),booked)
  assert.equal(restore.id,B.id)
  await assert.rejects(reopenWorkshop(base,[],booked),/缺少原版本/)
  assert.deepEqual(inspectSwitch(booked,B,A),{removed:[home,actor.id],evacuate:true,
    activities:['paid'],inventory:[actor.id]})
  const frozen=select(booked,B,A)
  assert.equal(frozen.作品.activities[0].status,'paused')
  assert.equal(frozen.地点.节点,from)
  assert.equal(booked.地点.节点,home)
  const manifest=await describeRelease(base),releases=createReleases({currentGeneration:1,
    entries:[{manifest,engine:planD,load:async()=>base}],initial:manifest.releaseId})
  const source=await releases.load(),ref=contentReference(source)
  const mes='已付船费。',input='乘船。'
  const m={floor:2,swipe:0,commitVersion:'trial',inputHash:hashText(input),textHash:hashText(mes),
    memoryParent:null,memoryDelta:{newEvents:[],updatedEvents:[]},panels:{}}
  const slot={remake_meta:m,stat_data:encodeStat(frozen,1)}
  m.statHash=stateHash(slot)
  bindSnapshot(m,makeBinding(ref,null),'trial')
  const row=mes=>({mes,is_system:false,is_user:false,swipe_id:0})
  const chat=[row('起点'),{...row(input),is_user:true},{...row(mes),swipes:[mes],variables:{0:slot}}]
  const file=await sealBackup({source:'test',kind:'offline',chat,manifests:[manifest],materials:[{releaseId:manifest.releaseId,data:base}]})
  const copy=await openBackup(JSON.stringify(file))
  const checked=await validateBackupChat(copy.chat,{load:releases.load})
  assert.equal(checked.snapshots,1)
  const recovered=decodeStat(copy.chat[2].variables[0].stat_data,null,1)
  const again=select(recovered,A,B)
  assert.equal(again.作品.activities[0].status,'review')
  assert.deepEqual(bookCrossing(again,B,ticket),again)
  assert.equal(again.人物.沈青舟.持有.灵石,before-1)
  assert.ok(!again.presentNpcIds.includes(actor.id))
})

test('S5 地标挂靠原节点，不造重复路线，显式 false 与序号 0 生效',async()=>{
  const item={id:'dock:stone',home:from,name:'问渡石',desc:'水痕没过石阶。',inside:false,order:0}
  const view=await resolveWorkshop(base,[{id:'dock',version,landmarks:[item,{...item,name:'候船亭',id:'dock:hut',inside:true}]}])
  assert.equal(view.data.rawGraph.nodes.length,base.rawGraph.nodes.length)
  const {tools}=createWorldSystem(view.data.rawGraph,view.data.loreDomains,view.data.npcCatalog)
  const list=tools.getLocation({nodeId:from}).node.landmarks
  assert.ok(list.some(x=>x.id===item.id))
  assert.ok(!list.some(x=>x.name==='候船亭'))
})
