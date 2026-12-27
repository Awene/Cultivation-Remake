import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import {createPlanDTurnSession,PLAN_D_PLANNER_TOOLS} from './cultivation-remake/src/slice-session.mjs'
import {执行生产,生产工具集} from './cultivation-remake/lib/crafting/tools.mjs'
import {生成伙伴} from './cultivation-remake/lib/companions/generate.mjs'
import {生成功法} from './cultivation-remake/lib/arts/generate.mjs'
import {大境界} from './cultivation-remake/lib/balance/prices.mjs'

const read=k=>JSON.parse(fs.readFileSync(new URL('./cultivation-remake/data/'+k+'.json',import.meta.url),'utf8'))
const data={rawGraph:read('fanjie_graph'),loreDomains:read('lore_domains'),hanPreset:read('preset_han'),hanLore:read('lore_han')}
const who='沈青舟',session=previousStat=>createPlanDTurnSession(data,{previousStat,playerInput:'按这批材料炼制'})
const state=s=>s.exportRecoveryDraft().stagedSave
const bag=x=>x.人物[who].持有
const base=state(session())
const shop={step:1,form:'丹药',realm:'筑基',quality:'玄',keywords:['回血']}
function fixture(realm=shop.realm){
  const {save,生产}=执行生产(base,who,'generate_recipe',{...shop,realm})
  const ids=生产.材料
  for(const id of ids) bag(save).物品[id]=100
  for(const skill of ['炼丹','炼器','制符']){
    save.物品库[skill]={名称:'试算器具',类型:'工具',子类:'器具',描述:'',大境界:'筑基',品质:'天',生产特长:skill,生产词条:['增产','精工']}
    bag(save).物品[skill]=1
  }
  const args={step:1,form:'丹药',materialIds:ids,keywords:['回血'],quantity:10}
  return {save,ids,args,生产}
}
function send(s,name,args){
  const r=s.execPlannerTool(name,args)
  assert.ok(r.accepted,r.error)
  return r
}
function commit(s,...ids){
  send(s,'submit_plan_handoff',{elapsedSeconds:0,scene:{},stopAt:'收炉',beats:ids.map((panelId,i)=>({order:i+1,summary:'工序'+i,panelId}))})
  s.buildSettlementUserMessage('离线结算用例')
  assert.ok(s.execSettlementTool('submit_settlement',{verdict:'OK'}).accepted)
  return JSON.parse(JSON.stringify(s.getCommitCandidate().finalSave))
}

test('丹方保存炼成药力，批量复刻不再加成，服用从背包扣除一次，跨楼沿用库存',()=>{
  const {save,args}=fixture(),s=session(save)
  const standard=执行生产(base,who,'generate_recipe',{...shop,keywords:['修为丹']}).生产
  assert.deepEqual(standard.产物.效果,{增加修为:3.3})
  const made=send(s,'craft_item',{...args,keywords:['修为丹'],quantity:2})
  const x=made.result.生产,id=x.产物ID
  const copy=send(s,'craft_batch',{step:2,recipeId:x.配方ID,quantity:3})
  assert.deepEqual(copy.result.生产.产物,x.产物)
  const before=state(s),take=()=>send(s,'take_cultivation_pill',{step:3,pillId:id})
  const out=take()
  assert.deepEqual(take(),out)
  const diff=大境界.indexOf(before.人物[who].修炼进度.大境界)-大境界.indexOf(x.产物.大境界)
  assert.equal(out.result.服药.药力,x.产物.效果.增加修为/5**diff)
  assert.equal(out.result.服药.剩余,bag(before).物品[id]-1)
  assert.deepEqual(state(s).时间,before.时间)
  const after=commit(s,made.panelId,copy.panelId,out.panelId)
  assert.match(s.getGeminiBriefText(),/服药结算后/)
  const next=session(after),pill=send(next,'inspect_crafting',{}).修炼丹药.find(v=>v.pillId===id)
  assert.equal(pill.数量,bag(after).物品[id])
  assert.deepEqual(pill.效果,x.产物.效果)
  assert.deepEqual(state(next).人物[who].修炼进度,after.人物[who].修炼进度)
})
test('洗髓丹炼成时固定维度和药力，复刻后库存、服药面板与本境次数跨楼一致',()=>{
  const {save,args}=fixture('元婴')
  save.人物[who].技艺.生产类.炼丹=1000000
  save.人物[who].属性.根骨=17
  const s=session(save)
  const made=send(s,'craft_item',{...args,keywords:['根骨洗髓丹'],quantity:2})
  const x=made.result.生产,id=x.产物ID
  assert.match(x.产物.名称,/根骨洗髓丹/)
  assert.deepEqual(x.产物.效果.洗髓,{维度:'根骨',提升值:['凡','黄','玄','地','天'].indexOf(x.产物.品质)+1})
  const copy=send(s,'craft_batch',{step:2,recipeId:x.配方ID,quantity:3})
  assert.deepEqual(copy.result.生产.产物,x.产物)
  const before=commit(s,made.panelId,copy.panelId)
  const t=session(before),take={step:1,pillId:id}
  const preview=send(t,'inspect_crafting',{}).修炼丹药.find(v=>v.pillId===id)
  assert.equal(preview.洗髓.所得,1)
  const out=send(t,'take_cultivation_pill',take)
  assert.deepEqual(send(t,'take_cultivation_pill',take),out)
  assert.deepEqual(out.result.服药.洗髓,preview.洗髓)
  const after=commit(t,out.panelId)
  assert.match(t.getGeminiBriefText(),/根骨从17增至18/)
  const next=session(after)
  assert.equal(state(next).人物[who].属性.根骨,18)
  assert.equal(state(next).人物[who].修炼进度.已洗髓,true)
  assert.match(send(next,'inspect_crafting',{}).修炼丹药.find(v=>v.pillId===id).不可服用,/已洗髓/)
  assert.equal(next.execPlannerTool('take_cultivation_pill',take).accepted,false)
  assert.equal(bag(state(next)).物品[id],bag(before).物品[id]-1)
})
test('生产配方可指定双修内衣和袜装，排毒词条只允许饰品',()=>{
  const make=(subtype,slot,key)=>执行生产(base,who,'generate_recipe',{
    ...shop,form:'装备',subtype,...(slot&&{slot}),keywords:[key]
  }).生产.产物
  for (const slot of ['内衣','袜装']) {
    const item=make('常服',slot,'双修速度')
    assert.equal(item.类型,slot)
    assert.ok(parseFloat(item.效果.双修速度)>0)
    assert.throws(()=>make('法衣',slot,'排毒效率'))
    assert.throws(()=>make('刀剑',slot,'双修速度'))
  }
  assert.ok(parseFloat(make('佩饰',undefined,'排毒效率').效果.排毒效率)>0)
})
test('炼成饰品、体质与聚灵阵可跨楼使用，收阵后地点不变',()=>{
  const save=structuredClone(base)
  const {生产}=执行生产(save,who,'generate_recipe',{...shop,form:'装备',subtype:'佩饰',keywords:['修炼速度']})
  assert.equal(生产.产物.类型,'饰品')
  assert.ok(parseFloat(生产.产物.效果.修炼速度)>0)
  save.物品库.试佩=生产.产物
  const p=save.人物[who]
  p.持有.装备.试佩={物品ID:'试佩',完整度:100}
  p.战斗配装.装备栏.饰品一='试佩'
  p.体质={...p.体质,效果:{修炼速度:'+5%'}}
  save.功法库.聚灵阵=生成功法({L:1,Q:3,类型:'阵法',五行:'水',关键词:['聚灵']},{随机:()=>.22}).功法
  bag(save).功法.push('聚灵阵')
  const s=session(save)
  assert.match(s.buildPlanningUserMessage(),/formationId=聚灵阵/)
  const r=send(s,'meditate',{step:1,duration:{value:1,unit:'日'},formationId:'聚灵阵'})
  assert.ok(r.result.修炼.阵法.聚灵>0)
  const after=commit(s,r.panelId)
  assert.match(s.getGeminiBriefText(),/收阵/)
  assert.deepEqual(after.地点,save.地点)
  const next=session(after)
  assert.match(next.buildPlanningUserMessage(),/formationId=聚灵阵/)
  assert.deepEqual(state(next).物品库.试佩,生产.产物)
  assert.deepEqual(state(next).人物[who].体质,p.体质)
  const again=send(next,'meditate',{step:1,duration:{value:1,unit:'日'}})
  assert.ok(again.result.变化.修为<r.result.变化.修为)
})
test('规划入口可见，商店只创建定义，持有典籍后才能学习，学习后可跨楼复刻',()=>{
  assert.ok(生产工具集.every(t=>PLAN_D_PLANNER_TOOLS.includes(t)))
  const s=session(),before=state(s)
  const r=send(s,'generate_recipe',shop),x=r.result.生产
  assert.deepEqual(bag(state(s)),bag(before))
  assert.equal(s.execPlannerTool('save_recipe',{step:2,bookId:x.bookId}).accepted,false)
  assert.equal(s.execPlannerTool('craft_batch',{step:2,recipeId:x.配方ID}).accepted,false)
  const old=commit(s,r.panelId)
  const {save}=fixture()
  assert.deepEqual(old.配方库,save.配方库)
  bag(save).物品[x.bookId]=1
  const t=session(save),learn=send(t,'save_recipe',{step:1,bookId:x.bookId})
  const next=session(commit(t,learn.panelId))
  const batch=send(next,'craft_batch',{step:1,quantity:3,recipeId:x.配方ID})
  assert.deepEqual(batch.result.生产.产物,x.产物)
  assert.equal(bag(state(next)).物品[old.配方库[x.配方ID].产物ID],3)
})
test('自由研发一件加九件，重试幂等，跨回合复刻与配方去重',()=>{
  const {save,ids,args}=fixture(),s=session(save)
  const r=send(s,'craft_item',args),x=r.result.生产
  assert.equal(x.首次登记,true)
  assert.equal(x.实际,10)
  assert.equal(r.result.elapsedSeconds,7200)
  assert.doesNotMatch(x.名称,/丹丹/)
  assert.deepEqual(send(s,'craft_item',args),r)
  const old=commit(s,r.panelId),t=session(old)
  const recipeId=x.配方ID,id=old.配方库[recipeId].产物ID
  for(const k of ids) assert.equal(bag(old).物品[k],90)
  assert.equal(bag(old).物品[id],10)
  assert.equal(send(t,'inspect_crafting',{}).配方[0].配方ID,recipeId)
  const copy=send(t,'craft_batch',{recipeId,quantity:4,step:1})
  assert.deepEqual(copy.result.生产.产物,x.产物)
  assert.equal(bag(state(t)).物品[id],14)
  const retry=send(t,'craft_item',{...args,step:2,quantity:1}).result.生产
  assert.equal(retry.首次登记,false)
  assert.equal(retry.配方ID,recipeId)
  assert.equal(bag(state(t)).配方.length,1)
})
test('无效参数、缺料、无工具、战斗与配方越权不写入；失败只毁一份',()=>{
  const {save,ids,args}=fixture(),s=session(save),before=state(s)
  for(const patch of [{quality:'天'},{quantity:101},{materialIds:[ids[0],ids[0]]},{toolId:'炼器'},{keywords:['时间倒流']},{quantity:0}]){
    assert.equal(s.execPlannerTool('craft_item',{...args,...patch}).accepted,false)
    assert.deepEqual(state(s),before)
  }
  assert.throws(()=>执行生产({...save,战况:{}},who,'craft_item',args),/战斗/)
  delete bag(save).物品.炼丹
  assert.throws(()=>执行生产(save,who,'craft_item',args),/缺少/)
  bag(save).物品.炼丹=1
  save.物品库[ids[0]].大境界='大乘'
  const out=执行生产(save,who,'craft_item',args)
  assert.equal(out.生产.实际,0)
  assert.equal(out.elapsedSeconds,3600)
  for(const k of ids) assert.equal(bag(out.save).物品[k],99)
  assert.deepEqual(out.save.配方库,save.配方库)
})
test('装备复刻使用独立实例，傀儡同时保留战斗技能和生产词条',()=>{
  const {save,ids}=fixture(),s=session(save)
  const first=send(s,'craft_item',{step:1,form:'装备',subtype:'刀剑',shape:'长剑',keywords:['吸血'],materialIds:ids,quantity:2})
  const second=send(s,'craft_item',{step:2,form:'傀儡',keywords:['灼烧'],specialty:'炼丹',trait:'精工',materialIds:ids,quantity:2})
  const old=commit(s,first.panelId,second.panelId),t=session(old)
  const id=old.配方库[first.result.生产.配方ID].产物ID
  assert.match(old.物品库[id].名称,/长剑/)
  assert.equal(Object.values(bag(old).装备).filter(x=>x.物品ID===id).length,2)
  const x=send(t,'inspect_crafting',{}).伙伴.find(x=>x.类别==='傀儡'&&x.生产词条==='精工')
  const unit=bag(old).傀儡[x.名称]
  assert.equal(unit.数量,2)
  assert.equal(unit.技能.length,1)
  assert.ok(state(t).功法库[unit.技能[0]])
  assert.equal(send(t,'craft_batch',{step:1,recipeId:second.result.生产.配方ID}).result.生产.实际,1)
  for(const 类别 of ['灵兽','傀儡']){
    const r=生成伙伴({类别,L:2,Q:2,生产特长:'炼丹',生产词条:'精工',关键词:['灼烧']},{随机:()=>0.4})
    assert.equal(r.单位.生产词条,'精工')
    assert.equal(r.单位.技能.length,1)
    assert.deepEqual(r.功法库[r.单位.技能[0]].特殊效果.map(x=>x.施加状态),['灼烧'])
    assert.deepEqual(r.未匹配,[])
  }
})
test('批量命名避免重名和连续重字，商品不进背包',()=>{
  let save=base
  const names=new Set()
  for(const form of ['器具','火焰']) for(let i=0;i<32;i++){
    const out=执行生产(save,who,'generate_production_tool',{step:1,form,realm:'筑基',quality:'地',specialty:'炼丹'})
    const n=out.生产.工具.名称
    assert.doesNotMatch(n,/(.)\1/u)
    names.add(n)
    save=out.save
  }
  assert.equal(names.size,64)
  assert.deepEqual(bag(save),bag(base))
})

test('中途寿尽只结算完炉的产物，未开炉的余料保留',()=>{
  const {save,ids,args}=fixture()
  const life=save.人物[who].寿元
  life.寿命=life.年龄+1
  life.年内已过秒=365*86400-4000
  const out=执行生产(save,who,'craft_item',{...args,quantity:30})
  assert.equal(out.reason,'寿尽')
  assert.equal(out.elapsedSeconds,4000)
  assert.equal(out.生产.实际,1)
  assert.equal(out.生产.消耗,13)
  assert.equal(out.生产.技艺收益,10)
  assert.equal(bag(out.save).物品[ids[0]],87)
})
test('顺序参与成品五行分配，重放同一请求不改变词条与数量',()=>{
  const {save,ids,args}=fixture()
  const a=执行生产(save,who,'craft_item',args)
  const b=执行生产(save,who,'craft_item',{...args,materialIds:ids.slice().reverse()})
  assert.notDeepEqual(a.生产.产物.五行精华,b.生产.产物.五行精华)
  assert.deepEqual(执行生产(save,who,'craft_item',args),a)
  assert.equal(a.生产.产物.效果.恢复气血>0,true)
})

function 改铸样本(){
  const {save,ids}=fixture()
  save.人物[who].技艺.生产类.炼器=1000000
  save.物品库['制造/旧剑']={类型:'武器',子类:'刀剑',名称:'赤饮剑',描述:'火纹剑',攻击动作:{近身:'斩击'},大境界:'筑基',品质:'玄',
    五行精华:{金:0,木:0,水:0,火:150,土:0},触发效果:[{触发:'造成气血伤害后',吸血:'14.6%'}]}
  save.配方库.铸谱={名称:'赤饮剑谱',来源:'自创',技艺:'炼器',形式:'装备',材料:ids,产物ID:'制造/旧剑'}
  const h=bag(save)
  h.装备.甲剑={物品ID:'制造/旧剑',完整度:38,本源ID:'器灵/甲'}
  h.装备.乙剑={物品ID:'制造/旧剑',完整度:85}
  const key=ids[0]
  Object.assign(save.物品库[key],{大境界:'金丹',品质:'地',五行精华:{金:0,木:0,水:100,火:0,土:0}})
  const args={step:1,equipmentId:'甲剑',operations:['升阶','升品','重塑','重铸','改形','修复'],keywords:['冰冻'],name:'凝霜剑',materialIds:[key]}
  return {save,args,key}
}
test('改铸六项一炉，重试不重复扣料，跨楼保留实例、器灵、同款和旧谱',()=>{
  const {save,args,key}=改铸样本(),s=session(save)
  assert.ok(send(s,'inspect_crafting',{}).装备.some(x=>x.装备ID==='甲剑'))
  const r=send(s,'evolve_equipment',args)
  assert.deepEqual(send(s,'evolve_equipment',args),r)
  const after=commit(s,r.panelId),h=bag(after),x=after.物品库[h.装备.甲剑.物品ID]
  assert.equal(h.物品[key],99)
  assert.equal(h.装备.甲剑.本源ID,'器灵/甲')
  assert.equal(h.装备.甲剑.完整度,100)
  assert.deepEqual(h.装备.乙剑,bag(save).装备.乙剑)
  assert.deepEqual(after.物品库[after.配方库.铸谱.产物ID],save.物品库['制造/旧剑'])
  assert.deepEqual([x.大境界,x.品质,x.名称,x.效果.附加状态[0].状态],['金丹','地','凝霜剑','冻结'])
  assert.ok(x.五行精华.水>0 && !x.五行精华.火 && !x.触发效果)
})
test('单升阶保留效果类型、五行和完整度，精炼不重复累加',()=>{
  const {save,args,key}=改铸样本()
  const run=(s,operations)=>执行生产(s,who,'evolve_equipment',{step:1,equipmentId:args.equipmentId,materialIds:[key],operations})
  const x=run(save,['升阶']).生产
  assert.equal(x.完整度,38)
  assert.ok(x.产物.五行精华.火>150 && x.产物.触发效果[0].吸血)
  const y=run(save,['精炼'])
  assert.equal(y.生产.产物.制造加成,10)
  assert.throws(()=>run(y.save,['精炼']),/无法提高/)
})
test('改铸拒绝越品、非法效果、特殊配方和能力不足，原存档不变',()=>{
  const {save,args}=改铸样本()
  const run=a=>执行生产(save,who,'evolve_equipment',{...args,...a})
  const old=structuredClone(save)
  assert.throws(()=>run({quality:'天'}),/主材/)
  assert.throws(()=>run({keywords:['不存在的效果']}))
  assert.deepEqual(save,old)
  save.配方库.铸谱.来源='特殊'
  assert.throws(()=>run({}),/特殊配方/)
  save.配方库.铸谱.来源='普通'
  save.人物[who].修炼进度.大境界='炼气'
  save.人物[who].技艺.生产类.炼器=0
  assert.throws(()=>run({}),/能力不足/)
})

test('七道工序同炉，精炼按材料封顶，中断后只有投料损失',()=>{
  const {save,args,key}=改铸样本()
  save.人物[who].技艺.生产类.炼器=3000000
  args.operations.push('精炼')
  args.shape='长剑'
  const run=()=>执行生产(save,who,'evolve_equipment',args)
  const done=run()
  assert.equal(done.生产.产物.制造加成,10)
  assert.equal(done.生产.附加难度,3)
  assert.equal(done.elapsedSeconds,9000)
  assert.deepEqual(done,run())
  const life=save.人物[who].寿元
  life.寿命=life.年龄+1
  life.年内已过秒=365*86400-4000
  const stop=run()
  assert.equal(stop.reason,'寿尽')
  assert.equal(stop.生产.技艺收益,0)
  assert.equal(bag(stop.save).物品[key],99)
  assert.deepEqual(bag(stop.save).装备,bag(save).装备)
  assert.deepEqual(stop.save.物品库,save.物品库)
})

test('筑基丹方固定登记、物品与知识分离，跨楼复刻后突破可选用',()=>{
  const {save,ids}=fixture(),s=session(save)
  const args={step:1,form:'丹药',keywords:['筑基丹方']}
  const made=send(s,'generate_recipe',args),r=made.result.生产
  assert.equal(r.来源,'特殊')
  assert.equal(r.名称,'筑基丹方')
  assert.equal(r.产物.名称,'筑基丹')
  const old=commit(s,made.panelId)
  assert.ok(!bag(old).物品[r.bookId]&&!bag(old).物品[r.产物ID]&&!bag(old).配方?.includes(r.配方ID))
  assert.deepEqual(执行生产(old,who,'generate_recipe',args).生产,r)
  for(const key of ['筑基丹','门槛丹','突破门槛','筑基丹方'])
    assert.throws(()=>执行生产(old,who,'craft_item',{...args,keywords:[key],materialIds:ids}),/固定/)
  assert.throws(()=>执行生产(old,who,'generate_recipe',{...args,materialIds:ids}),/固定/)
  bag(old).物品[r.bookId]=1
  for(const id of r.材料) bag(old).物品[id]=3
  const t=session(old)
  const learned=send(t,'save_recipe',{step:1,bookId:r.bookId})
  const batch=send(t,'craft_batch',{step:2,quantity:2,recipeId:r.配方ID})
  const after=commit(t,learned.panelId,batch.panelId)
  assert.equal(bag(after).物品[r.产物ID],2)
  for(const id of r.材料) assert.equal(bag(after).物品[id],1)
  const p=after.人物[who]
  p.运转功法={}
  Object.assign(p.修炼进度,{大境界:'炼气',小境界:'后期',修炼进度:100})
  const check=send(session(after),'check_breakthrough',{gatePillId:r.产物ID})
  assert.equal(check.result.选用门槛丹.名称,'筑基丹')
  assert.equal(check.result.筑基丹数量,2)
})

test('旧配方与装备改铸均不可借辅材越过主材品阶',()=>{
  const {save,生产,ids}=fixture()
  bag(save).配方=[生产.配方ID]
  save.物品库[ids[1]].品质='天'
  const batch=()=>执行生产(save,who,'craft_batch',{step:1,recipeId:生产.配方ID})
  save.物品库[ids[0]].品质='凡'
  assert.throws(batch,/品质超过主材/)
  save.物品库[ids[0]].大境界='炼气'
  assert.throws(batch,/境界.*主材/)
  const x=改铸样本()
  const extra=x.save.配方库.铸谱.材料[1]
  x.save.物品库[extra].品质='天'
  x.args.materialIds.push(extra)
  assert.throws(()=>执行生产(x.save,who,'evolve_equipment',{...x.args,quality:'天'}),/主材/)
  assert.equal(执行生产(x.save,who,'evolve_equipment',x.args).生产.产物.品质,'地')
})

test('查价不计步、不交易，货样与库存分开，炼制后跨楼保留工艺与残值',()=>{
  const {save,args,生产}=fixture(),s=session(save)
  assert.ok(PLAN_D_PLANNER_TOOLS.some(t=>t.function.name==='inspect_value'))
  const before=state(s),read=(t,source,id)=>send(t,'inspect_value',{source,id}).result
  assert.equal(read(s,'货样',生产.bookId).单价,250)
  assert.equal(s.execPlannerTool('inspect_value',{source:'物品',id:生产.bookId}).accepted,false)
  assert.equal(s.execPlannerTool('inspect_value',{source:'货样',id:生产.bookId,价值:1}).accepted,false)
  assert.deepEqual(state(s),before)
  const made=send(s,'craft_item',{...args,keywords:['修为丹'],quantity:2})
  const x=made.result.生产,v=read(s,'物品',x.产物ID)
  assert.equal(v.单价,x.估值.单价)
  assert.equal(v.合计,2*v.单价)
  assert.equal(v.制造加成,x.产物.制造加成??0)
  assert.deepEqual(read(session(commit(s,made.panelId)),'物品',x.产物ID),v)
  const old=session(改铸样本().save)
  assert.equal(read(old,'装备','甲剑').单价,1512)
  assert.equal(read(old,'装备','乙剑').单价,2640)
})
