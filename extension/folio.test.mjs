import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {projectFolio} from './cultivation-remake/src/folio.mjs'
import {changeInstance} from './cultivation-remake/src/folio-edit.mjs'
import {createValleyState,createPlanDTurnSession} from './cultivation-remake/src/slice-session.mjs'
import {buildOpening} from './cultivation-remake/src/opening-state.mjs'
import {presetChoices} from './cultivation-remake/ui/opening/choices.mjs'
import {encodeStat,decodeStat} from './cultivation-remake/src/save-codec.mjs'

const read=f=>JSON.parse(readFileSync(new URL('./cultivation-remake/data/'+f+'.json',import.meta.url)))
const data={rawGraph:read('fanjie_graph'),loreDomains:read('lore_domains'),hanPreset:read('preset_han'),hanLore:read('lore_han'),npcCatalog:read('characters')}
const apply=(s,op,name=s.玩家名??'沈青舟')=>changeInstance(s,name,name===(s.玩家名??'沈青舟'),op,data.rawGraph).save
const change=(s,fields,name)=>apply(s,{type:'edit',fields},name)
const hero=s=>projectFolio(s).people[0]

test('开局、旧雪谷和完整档按本人取数，不引入试样，原始姓名键和定义库稳定',()=>{
  for(const index of [0,1,2]){
    const s=buildOpening(data,{...presetChoices(index),name:'苏照月',background:'雪谷巡山'}).save
    const m=hero(s)
    assert.equal(m.name,'苏照月')
    assert.equal(m.gear.length,11)
    assert.equal(m.bag.length,Object.keys(s.人物.苏照月.持有.物品).length)
    const next=change(s,{name:'新称呼','time.weather':'雪','purse':42})
    assert.equal(next.玩家名,'苏照月')
    assert.equal(hero(decodeStat(encodeStat(next,1),null,1)).name,'新称呼')
    assert.equal(hero(next).purse,42)
    assert.equal(hero(next).time.weather,'雪')
    assert.equal(hero(s).name,'苏照月')
  }
  const source=createValleyState(data)
  const s=decodeStat(encodeStat(source),data)
  const p=s.人物.沈青舟,gear=hero(s).gear[0][5],bag=hero(s).bag[0][6]
  p.持有.装备['同名:测试.二']={...p.持有.装备[gear.id]}
  s.物品库['同名:第二件']={...s.物品库[bag.id]}
  p.持有.物品['同名:第二件']=10
  const a=change(s,{'gear.0.2':'随身改注','gear.0.4':81,'bag.0.3':'独有说明','bag.0.2':4,'moves.0.2':'私注','story':'不同身世','entourage.0.别名':'青风'})
  const view=hero(a)
  assert.equal(view.gear[0][2],'随身改注')
  assert.equal(view.gear[0][4],81)
  assert.notEqual(view.spares[0].描述,'随身改注')
  assert.equal(view.bag[0][3],'独有说明')
  assert.notEqual(view.bag[1][3],'独有说明')
  assert.equal(view.bag[1][2],10)
  assert.equal(view.moves[0][2],'私注')
  assert.equal(view.entourage[0].别名,'青风')
  assert.deepEqual(a.物品库,s.物品库)
  assert.deepEqual(a.功法库,s.功法库)
  assert.deepEqual(a.人物.韩映雪,source.人物.韩映雪)
  assert.notEqual(hero(s).gear[0][4],81)
  assert.equal(hero(decodeStat(encodeStat(a),data)).story,'不同身世')
})

test('人物校录拒绝无关字段和越界值，失败不落半份改动',()=>{
  const s=createValleyState(data),before=structuredClone(s),han=structuredClone(data.hanPreset)
  const edited=change(s,{name:'韩道友',favor:26},'韩映雪')
  assert.equal(edited.人物.韩映雪.npc信息.称呼,'韩道友')
  assert.deepEqual(data.hanPreset,han)
  assert.deepEqual(edited.人物.沈青舟,s.人物.沈青舟)
  for(const fields of [{'stats.0':0},{'meters.0':9999999},{'meters.1':123},{'time.month':13},
    {'time.sect':'不存在的地点'},{'bag.8.2':2},{'功法库':{}},{'私密档案':{}},{'releaseId':'x'}])
    assert.throws(()=>change(s,{purse:7,...fields}))
  assert.throws(()=>change(s,{purse:1},'韩映雪'))
  assert.deepEqual(s,before)
})
test('穿卸和收放复用规则，主动禁用保留已学，停运与启用往返精简档',()=>{
  const s=createValleyState(data)
  const item=hero(s).gear[0][5]
  const equipment={type:'equipment',slot:'武器一',id:item.id}
  const a=apply(s,{...equipment,remove:true})
  assert.equal(hero(a).spares[0].id,item.id)
  assert.deepEqual(hero(apply(a,equipment)).gear,hero(s).gear)
  const b=apply(s,{type:'partner',kind:'收回'})
  assert.equal(hero(b).出战配置,undefined)
  assert.deepEqual(hero(apply(b,{type:'partner',kind:'灵兽',beast:'乘风'})).出战配置,hero(s).出战配置)
  const move=id=>({type:'move',id,enabled:false})
  const c=apply(apply(s,move('沈青舟/心法')),move('沈青舟/御物'))
  const d=decodeStat(encodeStat(c),data)
  assert.equal(hero(d).运转功法.心法,null)
  assert.deepEqual(hero(d).停用功法,['沈青舟/御物'])
  assert.deepEqual(d.人物.沈青舟.持有.功法,s.人物.沈青舟.持有.功法)
  assert.deepEqual(hero(apply(d,{...move('沈青舟/御物'),enabled:true})).停用功法,[])
})
test('实战人物与临时单位分开，旁观与已离场不误判成战外',()=>{
  const s=createValleyState(data)
  s.presentNpcIds=['npc_fj_04_002','npc_enemy_li']
  const z=createPlanDTurnSession(data,{previousStat:s}),ids=['player',...s.presentNpcIds]
  z.execPlannerTool('create_battle',{battleType:'切磋',participants:ids.map((id,i)=>({id,team:i+1}))})
  z.execPlannerTool('advance_battle',{orders:ids.map(id=>({id,主要:{类型:'跳过'},额外:{类型:'跳过'}}))})
  const fight=z.exportRecoveryDraft().stagedSave
  const b=projectFolio(fight).battle
  assert.equal(b.spectator,false)
  assert.equal(b.units.length,5)
  assert.equal(b.units.find(u=>u.name==='乘风').主人,'su')
  assert.ok(b.units.find(u=>u.name==='藏雪').meters[3]>0)
  assert.ok(!b.units.some(u=>u.name==='厉无常'))
  assert.throws(()=>change(fight,{purse:3}),/交锋/)
})
test('停用主动功法使托管回到基础御物，手动点招仍可用原功法',()=>{
  const han='npc_fj_04_002'
  function attack(off,manual){
    let s=createValleyState(data)
    s.presentNpcIds=[han]
    delete s.人物.沈青舟.出战配置
    if(off)for(const id of s.人物.沈青舟.持有.功法){
      if(!['心法','身法','护体'].includes(s.功法库[id].类型))s=apply(s,{type:'move',id,enabled:false})
    }
    const z=createPlanDTurnSession(data,{previousStat:s})
    z.execPlannerTool('create_battle',{battleType:'切磋',participants:[{id:'player',team:1},{id:han,team:2}]})
    const orders=[{id:han,主要:{类型:'跳过'},额外:{类型:'跳过'}}]
    if(manual)orders.push({id:'player',主要:{类型:'攻击',目标:han,方式:'御物',功法:'沈青舟/御物',装备:'沈青舟/武器一'},额外:{类型:'跳过'}})
    z.execPlannerTool('advance_battle',{orders})
    return z.exportRecoveryDraft().stagedSave.战况.参战.沈青舟.上次出招.基础
  }
  const enabled=attack(false,false)
  assert.ok(attack(true,false)<enabled)
  assert.equal(attack(true,true),enabled)
})

test('委托、传闻、联络和地点只取该局记录，未听闻和私密资料不进公开投影',()=>{
  const s=createValleyState(data)
  s.人物.韩映雪.私密档案={备注:'不应出现在人物志'}
  s.人物.韩映雪.npc信息.隐藏预设外貌=true
  s.传闻={条目:[{id:'a',heardByPlayer:true,title:'已听闻'},{id:'b',heardByPlayer:false,title:'未知消息'}]}
  s.历练={山门交付:{状态:'进行中',目标:'交药',交物:[{名称:'药草',数量:3}],奖品:[{名称:'丹药',数量:1}]}}
  s.委托结案={天南之旅:'完成'}
  s.联络={上轮:[{人物ID:'npc_fj_04_002',称呼:'韩道友',渠道:'信笺'}]}
  const m=projectFolio(change(s,{'time.sect':'loc_fj_04_005','time.where':'药铺','time.month':1,'time.day':31}))
  assert.equal(m.people[0].time.where,'药铺')
  assert.equal(m.people[0].time.sect,'松津城')
  assert.equal(m.people[1].appearance,'')
  assert.equal(m.quests[0].items,'药草 × 3')
  assert.equal(m.quests[0].reward,'丹药 × 1')
  assert.deepEqual(m.closed,[['天南之旅','完成']])
  assert.equal(m.news.联络.上轮[0].人物ID,m.people.find(p=>p.actor==='npc_fj_04_002').id)
  assert.equal(m.news.传闻.条目.length,1)
  assert.doesNotMatch(JSON.stringify(m),/未知消息|不应出现在人物志/)
})
