import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {buildOpening} from './cultivation-remake/src/opening-state.mjs'
import {availablePoints, choiceVersion, isHome, parseChoices, presetChoices} from './cultivation-remake/ui/opening/choices.mjs'
import {changeTraining, trainingCost, trainedSkills, renderTraining} from './cultivation-remake/ui/opening/training.mjs'
import {技艺基数, 技艺换算} from './cultivation-remake/lib/growth/scales.mjs'

const read=f=>JSON.parse(readFileSync(new URL('./cultivation-remake/data/'+f+'.json',import.meta.url)))
const data={rawGraph:read('fanjie_graph'),loreDomains:read('lore_domains'),hanPreset:read('preset_han'),hanLore:read('lore_han'),npcCatalog:read('characters')}
const towns=data.rawGraph.nodes.filter(isHome)
const load=(s,版本=choiceVersion)=>parseChoices(JSON.parse(JSON.stringify({版本,选择:s,技艺熟练度:{战斗类:{御物:999999}}})),towns,data.npcCatalog)
const actual=s=>buildOpening(data,s).save.人物[s.name].技艺
const spend=(s,k,delta=1)=>changeTraining(s,k,delta,availablePoints(s))

test('御物从零加到专精，炼丹从零起步，封存、首楼和开篇共用最终熟练度',()=>{
  const s=presetChoices(1),base=actual(s)
  assert.equal(base.战斗类.御物,0)
  for(let i=0;i<8;i++)spend(s,'御物')
  spend(s,'炼丹')
  assert.equal(availablePoints(s),31)
  const restored=load(s)
  assert.deepEqual(restored.training,{御物:8,炼丹:1})
  const x=trainedSkills(restored)
  assert.equal(x.战斗类.御物,400)
  assert.equal(x.生产类.炼丹,50)
  assert.equal(base.战斗类.御物,0)
  assert.deepEqual(actual(restored),x)
  assert.deepEqual(actual(load(restored)),x)
  assert.match(buildOpening(data,s).prompt,/技艺熟练度　御物 400、炼丹 50/)
  const html=renderTraining(s,x,availablePoints(s))
  assert.match(html,/御物<\/strong><em>专精/)
  assert.ok(html.includes('判定分 <b>'+技艺换算(s.L,400).判定分+'</b>'))
  assert.equal(html.match(/<button type="button" data-a="train-select"/g).length,12)
})

test('退点只退投入项，余额为零禁止购买，改难度后超支禁止建档但可以退回',()=>{
  const s=presetChoices(1)
  s.level=4
  for(let i=0;i<10;i++)spend(s,'制符')
  assert.equal(availablePoints(s),0)
  assert.throws(()=>spend(s,'御物'),/点数不足/)
  assert.throws(()=>spend(s,'御物',-1),/尚未投入/)
  s.level=5
  assert.throws(()=>actual(s),/点数不足/)
  for(let i=0;i<10;i++)spend(s,'制符',-1)
  assert.deepEqual(s.training,{})
  assert.equal(actual(s).生产类.制符,0)
  assert.equal(availablePoints(s),0)
})

test('更换种子与调整小境界只重算一次，超过大师线仍保留真实熟练度',()=>{
  const s=presetChoices(1)
  s.training={御物:17,炼器:1}
  for(const L of [1,1.2,1.4,8.4]){
    s.L=L
    s.seed+=10
    const base=actual({...s,training:{}}),gain=技艺基数(L)*.05
    const x=actual(s)
    assert.equal(x.战斗类.御物,base.战斗类.御物+17*gain)
    assert.equal(x.生产类.炼器,base.生产类.炼器+gain)
    assert.equal(trainingCost(s),18)
    assert.match(renderTraining(s,x,availablePoints(s)),/class="trainStar"/)
  }
})

test('旧试选未购技艺，试选 11 只接受合法点数与门类',()=>{
  const s=presetChoices(1)
  const old=structuredClone(s)
  delete old.training
  assert.deepEqual(load(old,'月下问道试选9'),s)
  assert.throws(()=>load(old))
  for(const training of [null,[],42,{符箓:2},{御物:0},{御物:-1},{御物:1.5},{御物:'1'},{御物:120,医术:1},{constructor:1},JSON.parse('{"__proto__":1}')]){
    assert.throws(()=>load({...s,training}),/开局技艺/)
  }
})

test('凡人保留资材页入口，战斗限炼体，生产可加点，不能借预设越过限制',()=>{
  const s=presetChoices(2),base=actual(s)
  spend(s,'炼体')
  spend(s,'医术')
  assert.throws(()=>spend(s,'咒法'),/无法修习/)
  assert.throws(()=>load({...s,training:{咒法:1}}),/开局技艺/)
  const x=actual(load(s))
  assert.equal(x.战斗类.炼体,base.战斗类.炼体+5)
  assert.equal(x.生产类.医术,base.生产类.医术+5)
})

test('试选 10 保留投入点数，去掉新旧角色倾向与生成器自动补齐的熟练度',()=>{
  const s=presetChoices(1)
  s.training={炼丹:2}
  const legacy={...s,fight:['御物'],craft:['驯兽']}
  const restored=load(legacy,'月下问道试选10')
  assert.deepEqual(restored,s)
  const {save,prompt}=buildOpening(data,restored)
  const p=save.人物[s.name]
  assert.deepEqual(p.战斗倾向,[])
  assert.deepEqual(p.生产倾向,[])
  assert.equal(p.技艺.生产类.炼丹,100)
  assert.equal(Object.values(p.技艺).flatMap(Object.values).filter(v=>v>0).length,1)
  assert.doesNotMatch(prompt,/战斗倾向|生产倾向/)
  assert.throws(()=>load(legacy))
  for(const index of [0,1,2])assert.ok(Object.values(actual(presetChoices(index))).flatMap(Object.values).every(v=>v===0))
})
