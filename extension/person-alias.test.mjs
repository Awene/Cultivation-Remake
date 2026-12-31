import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import test from 'node:test'
import {publicIntroductions} from './cultivation-remake/lib/npc/evidence.mjs'
import {sealBackup,openBackup} from './cultivation-remake/src/backup-file.mjs'
import {createPlanDTurnSession} from './cultivation-remake/src/slice-session.mjs'
import {encodeStat,decodeStat} from './cultivation-remake/src/save-codec.mjs'

const read=n=>JSON.parse(readFileSync(new URL('./cultivation-remake/data/'+n+'.json',import.meta.url)))
const data={rawGraph:read('fanjie_graph'),loreDomains:read('lore_domains'),hanPreset:read('preset_han'),hanLore:read('lore_han'),npcCatalog:read('characters')}
const create=previousStat=>createPlanDTurnSession(data,{previousStat,playerInput:'我向熟人点了点头。'})
const initial=create().exportRecoveryDraft().stagedSave
const han=initial.人物.韩映雪.人物ID,li=initial.人物.厉无常.人物ID
function rename(){
  const save=structuredClone(initial)
  save.人物.韩映雪.npc信息.称呼='韩掌柜'
  publicIntroductions(save,'韩掌柜自称杜青。',[han],{})
  return save
}

test('曾用的公开称呼保留在备份与存档中，查旧称仅返回当前人物，不向规划和正文附加别名表',async()=>{
  const save=rename()
  assert.deepEqual(save.人物.韩映雪.npc信息.曾用称呼,['韩掌柜'])
  const stat_data=encodeStat(save)
  const chat=[{mes:'两人拱手道别。',is_user:false,is_system:false,swipe_id:0,variables:{0:{stat_data}}}]
  const packet=await sealBackup({source:'ad3987f2',chat})
  const copy=await openBackup(new File([JSON.stringify(packet)],'人物备份.json'))
  const restored=decodeStat(copy.chat[0].variables[0].stat_data,data)
  assert.deepEqual(restored.人物.韩映雪.npc信息.曾用称呼,['韩掌柜'])
  assert.deepEqual(restored.人物.韩映雪.持有,save.人物.韩映雪.持有)
  const s=create(restored)
  assert.doesNotMatch(s.buildPlanningUserMessage(),/曾用称呼|韩掌柜/)
  const {items,total}=s.execPlannerTool('search_character',{query:'韩掌柜'}).result
  assert.equal(total,1)
  assert.equal(items[0].id,han)
  assert.equal(items[0].称呼,'杜青')
  const duplicate=s.execPlannerTool('prepare_character',{create:{姓名:'韩掌柜',L:0}})
  assert.equal(duplicate.accepted,false)
  assert.match(JSON.stringify(duplicate),/同名|别名/)
  const get=s.execPlannerTool('get_character',{id:han})
  assert.ok(get.accepted)
  assert.doesNotMatch(JSON.stringify({items,get}),/曾用称呼|韩掌柜/)
  const result=s.execPlannerTool('submit_plan_handoff',{elapsedSeconds:0,scene:{presentNpcIds:[han]},
    refs:{characters:[{id:han,fields:['appearance']}],events:[]},beats:[{order:1,summary:'两人点头。'}],stopAt:'等待回应'})
  assert.ok(result.accepted,result.error)
  assert.doesNotMatch(s.getGeminiBriefText(),/曾用称呼|韩掌柜/)
})

test('一个旧称命中两人时只列候选，不能把其中一人的自报强加给另一个人',()=>{
  const save=rename()
  save.人物.厉无常.npc信息.称呼='韩掌柜'
  const before=structuredClone(save)
  publicIntroductions(save,'韩掌柜自称杜山。',[han,li],{})
  assert.deepEqual(save,before)
  const s=create(save)
  const {items,total}=s.execPlannerTool('search_character',{query:'韩掌柜'}).result
  assert.equal(total,2)
  assert.deepEqual(new Set(items.map(i=>i.id)),new Set([han,li]))
  assert.equal(s.execPlannerTool('prepare_character',{create:{姓名:'韩掌柜',L:0}}).accepted,false)
})

test('同回合连续自报按先后次序接续，改回旧称后不重复登记当前称呼',()=>{
  const save=structuredClone(initial)
  const info=save.人物.韩映雪.npc信息
  info.称呼='韩掌柜'
  publicIntroductions(save,'韩掌柜自称杜青。杜青随后自报姓名为杜衡。',[han],{})
  assert.equal(info.称呼,'杜衡')
  assert.deepEqual(info.曾用称呼,['韩掌柜','杜青'])
  publicIntroductions(save,'杜衡自称韩映雪。韩映雪自称杜青。',[han],{})
  assert.equal(info.称呼,'杜青')
  assert.deepEqual(info.曾用称呼,['韩掌柜','杜衡'])
})

test('旧档无曾用称呼时不回填底层姓名、初见占位或人物书别称',()=>{
  for(const label of [undefined,'初见之人','韩映雪']){
    const save=structuredClone(initial)
    if(label)save.人物.韩映雪.npc信息.称呼=label
    const restored=create(save).exportRecoveryDraft().stagedSave
    const info=restored.人物.韩映雪.npc信息
    assert.equal(Object.hasOwn(info,'曾用称呼'),false)
    publicIntroductions(restored,'韩映雪自报姓名为杜青。',[han],{})
    assert.equal(info.称呼,'杜青')
    assert.equal(Object.hasOwn(info,'曾用称呼'),false)
  }
})
