import test from 'node:test'
import assert from 'node:assert/strict'
import {projectFolio} from './cultivation-remake/src/folio.mjs'
import {selected,readSnapshot} from './cultivation-remake/ui/status/read.mjs'
import {createPlanDTurnSession} from './cultivation-remake/src/slice-session.mjs'
import {checkSnapshot,stateHash} from './cultivation-remake/src/snapshot.mjs'
import {buildOpening} from './cultivation-remake/src/opening-state.mjs'
import {presetChoices} from './cultivation-remake/ui/opening/choices.mjs'
import {data,relicFloors} from './folio-relic-cases.mjs'

const relic=p=>p.conditions.find(x=>x.relic)?.relic
const load=slot=>readSnapshot(slot,async()=>data)
const actions=save=>createPlanDTurnSession(data,{previousStat:structuredClone(save),playerInput:'我对韩映雪使用问心蛊。'})
  .plannerTools.map(tool=>tool.function.name)
test('同楼往返读取问心蛊，不改候选身份、修订、时间、库存或可用工具',async()=>{
  const chat=relicFloors(),before=structuredClone(chat)
  for(const swipe of [0,1,0,1,0]){
    chat[2].swipe_id=swipe
    const slot=selected(chat,2),save=await load(slot),initial=structuredClone(save)
    const tools=actions(save)
    for(let n=0;n<2;n++){
      const {people}=projectFolio(save)
      assert.deepEqual(relic(people[0]),{id:'gu',idea:'一蛊定契',bound:!!swipe,paused:false})
      assert.equal(people[0].conditions.filter(x=>x.type==='天地灵宝').length,1)
      const npc=people.find(x=>x.actor==='npc_fj_04_002')
      assert.equal(relic(npc),undefined)
      assert.equal(npc.conditions.some(x=>x.type==='天地灵宝'),!!swipe)
    }
    assert.equal(tools.includes('use_relic'),!swipe)
    assert.deepEqual(actions(save),tools)
    assert.deepEqual(save,initial)
    assert.equal(slot.remake_meta.statHash,stateHash(slot))
    checkSnapshot(slot.remake_meta)
  }
  assert.deepEqual(chat,before)
})

test('四件灵宝与战时暂停只读主角授权，不增添任何批量删除候选',async()=>{
  const chat=relicFloors()
  const expected=['gu','gu','furnace','ring','field','field',undefined]
  for(const [i,slot] of chat[2].variables.entries()){
    const s=await load(slot)
    const {people,battle}=projectFolio(s),hero=people[0]
    if(i===5)assert.equal(battle.units.find(x=>x.id==='su').conditions.find(x=>x.relic).text,'战时暂停，战后自动恢复。')
    assert.equal(relic(hero)?.id,expected[i])
    assert.equal(!!relic(hero)?.paused,i===5)
    const plain=structuredClone(s)
    delete plain.天地灵宝
    // 删除页遍历人物、行囊物品、身上和备用装备、灵兽和傀儡。相同存档下逐项对照。
    const targets=list=>({npc:list.slice(1).map(p=>p.actor),items:list[0].bag,equipped:list[0].gear,
      spares:list[0].spares,units:list[0].entourage})
    assert.deepEqual(targets(people),targets(projectFolio(plain).people))
  }
})

test('旧雪谷和未携带均为空，背包同名物不授权，使用自定义主角名也能识别',async()=>{
  const chat=relicFloors()
  const legacy=await load(selected(chat,0))
  assert.equal(relic(projectFolio(legacy).people[0]),undefined)
  const s=await load(chat[2].variables[6])
  const key=Object.keys(s.人物.沈青舟.持有.物品)[0]
  s.物品库[key].名称='魔戒'
  const hero=projectFolio(s).people[0]
  assert.ok(hero.bag.some(row=>row[1]==='魔戒'))
  assert.equal(relic(hero),undefined)
  const custom=buildOpening(data,{...presetChoices(0),name:'苏照月',background:'雪谷巡山',relic:'ring'}).save
  assert.equal(relic(projectFolio(custom).people[0]).id,'ring')
})
