import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {buildOpening, openingMessage, stateHash} from './cultivation-remake/src/opening-state.mjs'
import {createPlanDTurnSession} from './cultivation-remake/src/slice-session.mjs'
import {availablePoints, presetChoices} from './cultivation-remake/ui/opening/choices.mjs'
import {validatePartners, renderPartners, partnerLabel} from './cultivation-remake/ui/opening/partners.mjs'

const read=f=>JSON.parse(readFileSync(new URL('./cultivation-remake/data/'+f+'.json',import.meta.url)))
const data={rawGraph:read('fanjie_graph'),loreDomains:read('lore_domains'),hanPreset:read('preset_han'),
  hanLore:read('lore_han'),npcCatalog:read('characters')}
const teacher={name:'谢问微',sex:'女',race:'妖族',L:2.2,relation:'师尊',appearance:'左眉有疤',personality:'有错必纠'}
const spouse={name:'凌白舟',sex:'男',race:'人族',L:1,relation:'道侣',appearance:'',personality:''}
const kin={name:'陆泽川',sex:'男',race:'巫族',L:0,relation:'堂兄',appearance:'',personality:''}
const reload=x=>JSON.parse(JSON.stringify(x))

test('初始伙伴只收可编辑的设定，拦截重名、人物书别名、保留名和伪造数值',()=>{
  const s=presetChoices(1)
  assert.equal(partnerLabel(s),'未添伙伴')
  assert.match(renderPartners(s),/添加师尊/)
  const check=(...partners)=>validatePartners({...s,partners},[{name:'某甲',title:'某掌门',aliases:['某乙']}])
  assert.doesNotThrow(()=>check(teacher,spouse,kin))
  for(const name of [s.name,'某甲','某掌门','某乙','韩映雪','玩家','player','__proto__','prototype','constructor','',
    '谢/问微','谢（问微）','谢\n问微','<script>','a'.repeat(11)])assert.throws(()=>check({...teacher,name}))
  assert.throws(()=>check(teacher,{...teacher,name:'谢 问微'}),/重名/)
  for(const extra of [{sex:'其他'},{race:'未知'},{L:1.1},{relation:' '},{appearance:'甲'.repeat(121)},
    {personality:123},{好感度:100},{人物ID:'npc_enemy_li'},{持有:{}}]){
    assert.throws(()=>buildOpening(data,{...s,partners:[{...teacher,...extra}]}))
  }
  const malicious={...s,partners:[{...teacher,relation:'<img onerror=1>'}]}
  assert.doesNotMatch(renderPartners(malicious),/<img/)
})

test('可同时保留雪谷预置人物与自创关系，伙伴入库不占玩家点数、物品或出战位',()=>{
  const s=presetChoices(0)
  const solo=buildOpening(data,s).save
  const setup={...s,partners:[teacher,spouse,kin]}
  const {save}=buildOpening(data,setup)
  assert.equal(availablePoints(s),availablePoints(setup))
  assert.deepEqual(save.人物[s.name],solo.人物[s.name])
  assert.deepEqual(save.presentNpcIds,[...solo.presentNpcIds,...setup.partners.map(p=>save.人物[p.name].人物ID)])
  assert.equal(new Set(save.presentNpcIds).size,5)
  assert.deepEqual(buildOpening(data,reload(setup)).save,save)
  assert.deepEqual(buildOpening(data,{...setup,partners:[kin,teacher,spouse]}).save.人物,save.人物)
  const {谢问微,凌白舟,陆泽川}=save.人物
  assert.equal(谢问微.npc信息.重要性,'核心人物')
  assert.equal(谢问微.npc信息.关系,'师尊')
  assert.equal(谢问微.npc信息.道侣,false)
  assert.equal(凌白舟.npc信息.道侣,true)
  assert.ok(凌白舟.npc信息.好感度>=60)
  assert.equal(陆泽川.npc信息.关系,'堂兄')
  assert.equal(陆泽川.修炼进度.大境界,'凡人')
  for(const {name,race,sex} of setup.partners){
    const p=save.人物[name]
    assert.equal(p.种族,race)
    assert.equal(p.性别,sex)
    assert.ok(p.npc信息.着装)
    for(const id of p.持有.功法)assert.ok(save.功法库[id])
    for(const {物品ID} of Object.values(p.持有.装备))assert.ok(save.物品库[物品ID])
  }
})

test('自创伙伴从开篇 MVU 进入规划和写作，首轮结算后保持原 ID 与关系，不伪造往事',()=>{
  const opening=buildOpening(data,{...presetChoices(1),partners:[teacher]})
  const msg=reload(openingMessage(opening,'本格修仙'))
  const slot=msg.variables[0]
  assert.equal(stateHash(slot),slot.remake_meta.statHash)
  assert.deepEqual(slot.remake_meta.memoryDelta,{newEvents:[],updatedEvents:[]})
  const [id]=slot.stat_data.presentNpcIds
  const play=createPlanDTurnSession(data,{playerInput:'望向师尊。',previousStat:slot.stat_data,previousProse:msg.mes})
  assert.match(play.buildPlanningUserMessage(),/谢问微.*师尊/)
  const handoff=play.execPlannerTool('submit_plan_handoff',{scene:{presentNpcIds:[id]},refs:{characters:[{id}]},
    elapsedSeconds:60,stopAt:'片刻',beats:[{order:1,summary:'望向师尊',panelId:''}]})
  assert.ok(handoff.accepted,handoff.error)
  const brief=play.getGeminiBriefText()
  for(const text of [teacher.name,teacher.relation,teacher.appearance,teacher.personality,'筑基中期','妖族 · 女'])
    assert.ok(brief.includes(text),text)
  play.buildSettlementUserMessage('你望向师尊。')
  const done=play.execSettlementTool('submit_settlement',{verdict:'OK'})
  assert.ok(done.accepted,done.error)
  const {finalSave}=reload(play.getCommitCandidate())
  assert.deepEqual(finalSave.presentNpcIds,[id])
  assert.equal(finalSave.人物.谢问微.人物ID,id)
  assert.equal(finalSave.人物.谢问微.npc信息.关系,'师尊')
})
