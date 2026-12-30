import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { createValleyState, createPlanDTurnSession } from './cultivation-remake/src/slice-session.mjs'
import { classifyStat, decodeStat, encodeStat } from './cultivation-remake/src/save-codec.mjs'
import { buildOpening } from './cultivation-remake/src/opening-state.mjs'
import { presetChoices } from './cultivation-remake/ui/opening/choices.mjs'

const read=n=>JSON.parse(fs.readFileSync(new URL('./cultivation-remake/data/'+n+'.json',import.meta.url),'utf8'))
const data={rawGraph:read('fanjie_graph'),loreDomains:read('lore_domains'),hanPreset:read('preset_han'),hanLore:read('lore_han'),npcCatalog:read('characters')}
const create=opts=>createPlanDTurnSession(data,opts)
const json=x=>JSON.parse(JSON.stringify(x))
const han='npc_fj_04_002'

function plan(s,ids) {
  const r=s.execPlannerTool('submit_plan_handoff',{
    elapsedSeconds:0,scene:{presentNpcIds:ids},refs:{characters:ids.map(id=>({id,fields:[]})),events:[]},
    beats:[{order:1,summary:'停下脚步。'}],stopAt:'等待回应'
  })
  assert.ok(r.accepted,r.error)
  s.getGeminiBriefText()
}

function act(s,ids=[han]) {
  plan(s,ids)
  s.buildSettlementUserMessage('你停下脚步。')
  const r=s.execSettlementTool('submit_settlement',{verdict:'OK'})
  assert.ok(r.accepted,JSON.stringify(r.errors))
  return s.getCommitCandidate()
}

const legacy=json(act(create()).finalSave)
const together=json(buildOpening(data,presetChoices(0)).save)
const ordinary=json(buildOpening(data,presetChoices(1)).save)
const invalid={code:'INVALID_SAVE'}

for (const [label,raw] of [['固定雪谷',legacy],['自定义雪谷',together],['普通自定义',ordinary]]) {
  test('S2 '+label+'：旧档往返、新旧会话同轮事实和新档无模板读回',()=>{
    const original=structuredClone(raw)
    assert.equal(classifyStat(raw),raw===legacy?'legacy-valley':'legacy-custom')
    const decoded=decodeStat(raw,data)
    assert.deepEqual(json(encodeStat(decoded)),original)
    const old=act(create({previousStat:raw}),raw.presentNpcIds)
    const next=act(create({previousStat:raw,saveSchema:1}),raw.presentNpcIds)
    assert.deepEqual(json(encodeStat(next.finalSave)),json(old.finalSave))
    assert.deepEqual(next.panels,old.panels)
    assert.deepEqual(next.memoryDelta,old.memoryDelta)
    const state=json(next.finalSave)
    assert.equal(classifyStat(state,1),'full')
    assert.equal(Object.hasOwn(state,'玩家名'),raw!==legacy)
    assert.deepEqual(decodeStat(state,null,1),state)
    assert.deepEqual(raw,original)
  })
}

test('S2 读取旧雪谷保留在场列表，不开轮、不补已撤下配置、不把模板和读取结果写回原件',()=>{
  const raw=json(legacy)
  raw.presentNpcIds=[]
  delete raw.人物.沈青舟.出战配置
  delete raw.人物.韩映雪.私密档案
  const before=json(raw),save=decodeStat(raw,data)
  assert.deepEqual(save.presentNpcIds,[])
  assert.ok(!Object.hasOwn(save.人物.沈青舟,'出战配置'))
  assert.ok(!Object.hasOwn(save.人物.韩映雪,'私密档案'))
  assert.ok(!save.人物.韩映雪.npc信息.离场)
  const staged=create({previousStat:raw,saveSchema:1}).exportRecoveryDraft().stagedSave
  assert.ok(staged.人物.韩映雪.npc信息.离场)
  const blade='韩映雪/武器一',art='韩映雪/御物'
  assert.equal(save.物品库[blade].名称,data.hanPreset.签名覆写.物品[blade].名称)
  assert.equal(save.功法库[art].名称,data.hanPreset.签名覆写.功法[art].名称)
  save.物品库[blade].名称='临时改名'
  save.人物.沈青舟.持有.灵石=99
  assert.deepEqual(raw,before)
  assert.notEqual(createValleyState(data).物品库[blade].名称,'临时改名')
})

test('S2 连续两次提交保留签名后的私改、空值、未知字段和已消耗库存',()=>{
  const raw=json(legacy),seed=createValleyState(data)
  const blade='韩映雪/武器一',art='韩映雪/御物'
  raw.物品库[blade]={...seed.物品库[blade],名称:'藏雪'}
  raw.功法库[art]={...seed.功法库[art],名称:'夜雨'}
  delete raw.人物.沈青舟.持有.物品['沈青舟/随身1']
  delete raw.人物.沈青舟.出战配置
  raw.人物.沈青舟.持有.灵石=0
  raw.人物.韩映雪.npc信息.特别关注=false
  raw.人物.沈青舟.留白=null
  raw.补充信息={原样:[0,false,null]}
  let save=raw
  for (const previousSchema of [undefined,1]) {
    const s=create({previousStat:save,previousSchema,binding:{saveSchema:1}})
    save=json(act(s).finalSave)
    assert.deepEqual(save.物品库[blade],raw.物品库[blade])
    assert.deepEqual(save.功法库[art],raw.功法库[art])
    assert.deepEqual(save.人物.沈青舟.持有.物品,{})
    assert.ok(!Object.hasOwn(save.人物.沈青舟,'出战配置'))
    assert.equal(save.人物.沈青舟.持有.灵石,0)
    assert.equal(save.人物.韩映雪.npc信息.特别关注,false)
    assert.equal(save.人物.沈青舟.留白,null)
    assert.deepEqual(save.补充信息,raw.补充信息)
    const reread=decodeStat(save,null,1)
    const written=encodeStat(reread,1)
    written.补充信息.原样.length=0
    assert.deepEqual(reread,save)
  }
})

test('S2 草稿按原绑定重试，尚未实际登场的人物及其定义不入正式快照',()=>{
  const id='npc_fj_04_003'
  const binding={saveSchema:1,candidateId:'c1',contentRef:{revision:'v1'}}
  const s=create({binding})
  binding.contentRef.revision='v2'
  assert.ok(s.execPlannerTool('prepare_character',{id}).accepted)
  plan(s,[han,id])
  const draft=json(s.exportRecoveryDraft())
  assert.equal(draft.binding.contentRef.revision,'v1')
  assert.ok(draft.debuts.some(d=>d.人物.姓名==='墨诗行'))
  assert.ok(!draft.stagedSave.人物.墨诗行)
  assert.throws(()=>create({restoredDraft:draft,binding}),/绑定/)
  const retry=create({restoredDraft:draft})
  retry.buildSettlementUserMessage('只听说墨诗行在闭关。')
  const r=retry.execSettlementTool('submit_settlement',{verdict:'OK',appearanceReviews:[{id,quote:''}]})
  assert.ok(r.accepted,JSON.stringify(r.errors))
  const save=retry.getCommitCandidate().finalSave
  assert.equal(classifyStat(save,1),'full')
  assert.ok(!save.人物.墨诗行)
  assert.ok(!save.presentNpcIds.includes(id))
  for (const table of [save.功法库,save.物品库])
    assert.ok(Object.keys(table).every(k=>!k.startsWith(id+'/')&&!k.startsWith('墨诗行/')))
})

test('S2 拒绝空档、标签冲突、残缺动态字段、悬空引用及未知格式，完整档不能借模板修复',()=>{
  const full=decodeStat(legacy,data)
  for (const schema of [null,0,2,'1']) assert.throws(()=>decodeStat(full,data,schema),{code:'UNSUPPORTED_SCHEMA'})
  assert.throws(()=>create({previousStat:{}}),invalid)
  assert.throws(()=>decodeStat(legacy,data,1),invalid)
  assert.throws(()=>decodeStat(legacy),invalid)
  for (const [raw,edit] of [
    [ordinary,s=>delete s.玩家名],[together,s=>delete s.开局],
    [together,s=>{s.presentNpcIds=[];delete s.人物.韩映雪}],
    [legacy,s=>delete s.人物.沈青舟.持有.灵石],
    [legacy,s=>{s.时间.月=13}],[legacy,s=>{s.presentNpcIds=['未知人物']}],
    [legacy,s=>{s.人物.沈青舟.持有.物品.遗失=1}],
    [legacy,s=>{s.人物.沈青舟.持有.功法.push('遗失')}],
    [full,s=>delete s.物品库['沈青舟/上装']],[full,s=>delete s.功法库['韩映雪/御物']]
  ]) {
    const bad=json(raw)
    edit(bad)
    assert.throws(()=>decodeStat(bad,data,raw===full?1:undefined),invalid)
  }
})
