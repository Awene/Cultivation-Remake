import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import {createPlanDTurnSession,PLAN_D_PLANNER_TOOLS} from './cultivation-remake/src/slice-session.mjs'
import {执行生产,生产工具集} from './cultivation-remake/lib/crafting/tools.mjs'
import {执行典籍} from './cultivation-remake/lib/growth/books.mjs'
import {生成伙伴} from './cultivation-remake/lib/companions/generate.mjs'
import {生成功法} from './cultivation-remake/lib/arts/generate.mjs'
import {大境界} from './cultivation-remake/lib/balance/prices.mjs'

import {每年秒数} from './cultivation-remake/lib/growth/cultivation.mjs'
const read=k=>JSON.parse(fs.readFileSync(new URL('./cultivation-remake/data/'+k+'.json',import.meta.url),'utf8'))
const data={rawGraph:read('fanjie_graph'),loreDomains:read('lore_domains'),hanPreset:read('preset_han'),hanLore:read('lore_han')}
const who='沈青舟',session=previousStat=>createPlanDTurnSession(data,{previousStat,playerInput:'按这批材料炼制'})
const state=s=>s.exportRecoveryDraft().stagedSave
const bag=x=>x.人物[who].持有
const base=state(session())
const shop={step:1,form:'丹药',realm:'筑基',quality:'玄',keywords:['回血']}
const 野兽请求={step:1,beast:'雪团',species:'青丘狐',realm:'炼气',stage:'前期',quality:'凡'}
test('野兽、技能、加工产物和出战配置跨楼保留，收服与喂养重试不重复入账',()=>{
  const {save,ids}=fixture(),s=session(save)
  const a=send(s,'encounter_beast',野兽请求)
  const wild=commit(s,a.panelId)
  const t=session(wild)
  assert.ok(state(t).功法库[wild.野生灵兽.雪团.技能[0]])
  const b=send(t,'noncombat_check',{step:1,scene:'驯服妖兽',targetName:'雪团'})
  assert.equal(b.result.非战斗.胜者,who)
  const c=send(t,'process_material',{step:2,materialId:ids[0],name:'淬火精钢',element:'金'})
  const id=c.result.生产.产物ID
  const d=send(t,'set_companion',{step:3,kind:'灵兽',beast:'雪团'})
  const 再读=session(commit(t,b.panelId,c.panelId,d.panelId))
  const 固定=state(再读)
  assert.equal(固定.野生灵兽?.雪团,undefined)
  assert.equal(固定.人物[who].出战配置.名称,'雪团')
  assert.equal(固定.物品库[id].名称,'淬火精钢')
  assert.ok(固定.功法库[bag(固定).灵兽.雪团.技能[0]])
  const args={step:1,materialId:id,beast:'雪团'}
  const feed=send(再读,'feed_beast',args)
  assert.deepEqual(send(再读,'feed_beast',args),feed)
  assert.equal(feed.result.elapsedSeconds,0)
  const recall=send(再读,'set_companion',{step:2,kind:'收回'})
  const last=state(session(commit(再读,feed.panelId,recall.panelId)))
  assert.equal(last.人物[who].出战配置,undefined)
  assert.equal(bag(last).物品[id],undefined)
  assert.deepEqual(bag(last).灵兽.雪团.修炼进度,feed.result.生产.进度)
})
test('本地野兽可直接参战，战斗俘获无二次判定',()=>{
  const s=session(),a=send(s,'encounter_beast',野兽请求)
  const t=session(commit(s,a.panelId))
  const {id}=send(t,'inspect_crafting',{}).野外.find(x=>x.名称==='雪团')
  send(t,'create_battle',{battleType:'死斗',participants:[{id:'player',team:1},{id,team:2}]})
  const battle=t.execPlannerTool('advance_battle',{orders:[{id:'player',主要:{类型:'俘获',目标:id}}]})
  assert.ok(battle.ended,battle.error??battle.roundReports?.join(' '))
  assert.equal(state(t).野生灵兽.雪团,undefined)
  assert.ok(bag(state(t)).灵兽.雪团)
})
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
    assert.equal(make('刀剑',slot,'双修速度').类型,slot)
    assert.throws(()=>make('刀剑',slot,'穿透'),/攻击动作/)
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
  assert.equal(PLAN_D_PLANNER_TOOLS.filter(t=>t.function.name==='study_book').length,1)
  assert.ok(!PLAN_D_PLANNER_TOOLS.some(t=>t.function.name==='save_recipe'))
  const s=session(),before=state(s)
  const r=send(s,'generate_recipe',shop),x=r.result.生产
  assert.deepEqual(bag(state(s)),bag(before))
  assert.equal(s.execPlannerTool('study_book',{step:2,bookId:x.bookId}).accepted,false)
  assert.equal(s.execPlannerTool('craft_batch',{step:2,recipeId:x.配方ID}).accepted,false)
  const old=commit(s,r.panelId)
  const {save}=fixture()
  assert.deepEqual(old.配方库,save.配方库)
  bag(save).物品[x.bookId]=1
  const t=session(save),learn=send(t,'study_book',{step:1,bookId:x.bookId})
  const learned=learn.result.研读.配方
  assert.equal(learned.配方ID,x.配方ID)
  assert.deepEqual(learned.用料,x.用料)
  assert.equal(learned.估值.单价,x.估值.单价)
  assert.equal(learn.result.生产,undefined)
  assert.deepEqual(send(t,'study_book',{step:1,bookId:x.bookId}),learn)
  const next=session(commit(t,learn.panelId))
  assert.equal(bag(state(next)).物品[x.bookId],1)
  assert.deepEqual(bag(state(next)).配方,[x.配方ID])
  assert.equal(next.execPlannerTool('study_book',{step:1,bookId:x.bookId}).accepted,false)
  const batch=send(next,'craft_batch',{step:1,quantity:3,recipeId:learned.配方ID})
  assert.deepEqual(batch.result.生产.产物,x.产物)
  assert.equal(bag(state(next)).物品[old.配方库[x.配方ID].产物ID],3)
})
test('残方跨楼只保留研读记录和技艺，补读全本才返回配方并允许复刻',()=>{
  const {save,生产:full}=fixture()
  const trial=session(save)
  const partial=send(trial,'generate_recipe',{...shop,completeness:65})
  const {配方ID,bookId}=partial.result.生产
  assert.equal(配方ID,full.配方ID)
  const grant=send(trial,'manage_inventory',{step:2,actions:[bookId,full.bookId].map(id=>({op:'获得',origin:'探索',id}))})
  const read=send(trial,'study_book',{step:3,bookId})
  assert.equal(read.result.研读.仅感悟,true)
  assert.ok(read.result.研读.实得>0)
  assert.equal(read.result.研读.配方,undefined)
  const next=session(commit(trial,partial.panelId,grant.panelId,read.panelId))
  const p=state(next).人物[who]
  assert.equal(p.研读进度[bookId],true)
  assert.equal(p.技艺.生产类.炼丹,read.result.研读.原值+read.result.研读.实得)
  assert.ok(!p.持有.配方?.includes(配方ID))
  assert.equal(next.execPlannerTool('study_book',{step:1,bookId}).accepted,false)
  assert.equal(next.execPlannerTool('craft_batch',{step:1,recipeId:配方ID}).accepted,false)
  const learn=send(next,'study_book',{step:1,bookId:full.bookId})
  assert.equal(learn.result.研读.配方.配方ID,配方ID)
  const following=session(commit(next,learn.panelId))
  assert.deepEqual(send(following,'craft_batch',{step:1,recipeId:配方ID}).result.生产.产物,full.产物)
})
test('自由研发一件加九件，重试幂等，跨回合复刻与配方去重',()=>{
  const {save,ids,args}=fixture(),s=session(save)
  const r=send(s,'craft_item',args),x=r.result.生产
  assert.equal(x.首次登记,true)
  assert.equal(x.实际,10)
  assert.equal(x.首次研发,true)
  assert.deepEqual([x.成长.实践所得,x.成长.研发所得,x.技艺收益],[96,300,396])
  assert.equal(state(s).人物[who].技艺.生产类.炼丹,x.成长.新值)
  assert.match(s.exportRecoveryDraft().panelsById[r.panelId].data.变化.join(' '),/生产实践 \+96，首次研发 \+300/)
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
  assert.equal(retry.首次研发,false)
  assert.equal(retry.成长.研发所得,0)
  assert.equal(copy.result.生产.成长.原值,x.成长.新值)
  assert.equal(copy.result.生产.成长.研发所得,0)
  assert.equal(retry.成长.原值,copy.result.生产.成长.新值)
  assert.equal(old.人物[who].技艺余量.炼丹,x.成长.余量)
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
  assert.equal(out.生产.首次研发,false)
  assert.equal(out.生产.技艺收益,0)
  assert.deepEqual(out.save.人物[who].技艺,save.人物[who].技艺)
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
  assert.equal(out.生产.技艺收益,310)
  assert.equal(out.生产.成长.实践所得,10)
  assert.equal(out.生产.成长.研发所得,300)
  assert.equal(out.save.人物[who].技艺.生产类.炼丹,310)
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
  const g=r.result.生产.成长
  assert.deepEqual([g.计件,g.来源L,g.首次研发,g.实得],[1,3,false,9])
  assert.ok(Math.abs(g.余量-1/11)<1e-10)
  assert.equal(state(s).人物[who].技艺.生产类.炼器,1000009)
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
  const learned=send(t,'study_book',{step:1,bookId:r.bookId})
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

test('同一份素材加工改名后重新投料，保留生产实践但不再领取首创',()=>{
  const {save,args,ids}=fixture()
  save.人物[who].技艺.生产类.炼器=100000
  const a=执行生产(save,who,'craft_item',{...args,quantity:1})
  const b=执行生产(a.save,who,'process_material',{step:2,materialId:ids[0],name:'改名的药材'})
  assert.ok(b.生产.成功)
  const c=执行生产(b.save,who,'craft_item',{...args,step:3,quantity:1,materialIds:[b.生产.产物ID,...ids.slice(1)]})
  assert.equal(c.生产.首次研发,false)
  assert.ok(c.生产.成长.实践所得>0)
})
test('首次研发按人物、形式与用料组合判定，换序、换效果和已读普通方只计实践',()=>{
  const {save,args,ids,生产}=fixture()
  const make=(s,q={})=>执行生产(s,who,'craft_item',{...args,quantity:1,...q})
  const a=make(save)
  assert.ok(a.生产.首次研发,'货样尚未学会，不妨碍独立研发')
  const b=make(a.save,{materialIds:[...ids].reverse()})
  assert.ok(b.生产.首次登记)
  assert.notEqual(b.生产.配方ID,a.生产.配方ID)
  assert.equal(b.生产.首次研发,false)
  assert.equal(b.生产.成长.研发所得,0)
  const c=make(a.save,{keywords:['修为丹']})
  assert.ok(c.生产.首次登记)
  assert.equal(c.生产.首次研发,false)
  const other=make(a.save,{form:'符箓',keywords:['伤害']})
  assert.equal(other.生产.技艺,'制符')
  assert.ok(other.生产.首次研发)
  bag(save).物品[生产.bookId]=1
  const read=执行典籍(save,who,'study_book',{step:1,bookId:生产.bookId})
  const after=make(read.save)
  assert.equal(after.生产.首次研发,false)
  assert.equal(after.生产.成长.原值,read.save.人物[who].技艺.生产类.炼丹)
  assert.ok(after.生产.成长.实践所得>0)
  for(const patch of [{首次研发:true},{首次登记:true},{技艺收益:999},{余量:.9},{倍率:20}]){
    assert.throws(()=>make(save,patch),/不接受生产参数/)
  }
})

test('实际十件与一件加九件跨楼复刻结果相同，含余量，未提交的试算不影响原存档',()=>{
  const {save,args}=fixture()
  save.人物[who].技艺余量={炼丹:.65,制符:.55}
  const all=执行生产(save,who,'craft_item',args)
  const s=session(save)
  const first=send(s,'craft_item',{...args,quantity:1})
  const next=session(commit(s,first.panelId))
  const copy=send(next,'craft_batch',{step:1,recipeId:first.result.生产.配方ID,quantity:9})
  assert.equal(first.result.生产.技艺收益+copy.result.生产.技艺收益,all.生产.技艺收益)
  const done=commit(next,copy.panelId)
  assert.deepEqual(done.人物[who].技艺余量,all.save.人物[who].技艺余量)
  assert.deepEqual(done.人物[who].技艺.生产类,all.save.人物[who].技艺.生产类)
  assert.equal(done.人物[who].技艺余量.制符,.55)
  assert.equal(save.人物[who].技艺余量.炼丹,.65)
  assert.equal(save.人物[who].技艺.生产类.炼丹,0)
})

test('首次开炉恰逢寿尽不发新方、成品或技艺，下一炉同秒中断只保留首件',()=>{
  for(const seconds of [3600,7200]){
    const {save,args}=fixture()
    const life=save.人物[who].寿元
    life.寿命=life.年龄+1
    life.年内已过秒=365*86400-seconds
    const r=执行生产(save,who,'craft_item',args)
    assert.equal(r.reason,'寿尽')
    assert.equal(r.生产.完炉,seconds===3600?0:1)
    assert.equal(r.生产.消耗,seconds===3600?1:10)
    assert.equal(r.生产.首次研发,seconds===7200)
    assert.equal(r.生产.实际,seconds===3600?0:1)
    assert.equal(r.生产.技艺收益,seconds===3600?0:310)
    if(seconds===3600) {
      assert.deepEqual(r.save.配方库,save.配方库)
      assert.deepEqual(bag(r.save).配方,bag(save).配方)
      assert.deepEqual(r.save.人物[who].技艺余量,save.人物[who].技艺余量)
    }
  }
})

test('各种成品沿用对应的生产技艺，器具和傀儡按炼器结算',()=>{
  const {save,ids}=fixture()
  save.物品库.医术={...save.物品库.炼丹,生产特长:'医术'}
  bag(save).物品.医术=1
  for(const [form,skill,extra] of [
    ['丹药','炼丹'],['灵酒','炼丹'],['毒物','医术'],['符箓','制符'],
    ['装备','炼器',{subtype:'刀剑'}],['器具','炼器',{specialty:'制符'}],
    ['火焰','炼器',{specialty:'炼丹'}],['傀儡','炼器',{specialty:'炼丹'}]
  ]){
    const r=执行生产(save,who,'craft_item',{form,step:1,materialIds:ids,...extra})
    const g=r.生产.成长
    assert.equal(r.生产.技艺,skill)
    assert.ok(g.首次研发)
    assert.equal(g.计件,1)
    assert.deepEqual(r.save.人物[who].技艺.生产类,{...save.人物[who].技艺.生产类,[skill]:g.新值})
  }
})

test('炼制期间灵兽寿尽，遗骸、成品和配方跨楼均能按原编号读取',()=>{
  for (const batch of [false,true]) {
    const {save,args}=fixture()
    let t=session(save),recipeId
    if(batch){
      const made=send(t,'craft_item',args)
      recipeId=made.result.生产.配方ID
      t=session(commit(t,made.panelId))
    }
    send(t,'encounter_beast',野兽请求)
    send(t,'noncombat_check',{step:2,scene:'驯服妖兽',targetName:'雪团'})
    const pre=state(t),life=bag(pre).灵兽.雪团.寿元
    Object.assign(life,{年龄:life.寿命-1,年内已过秒:每年秒数-1})
    const s=session(pre)
    const r=batch?send(s,'craft_batch',{step:1,recipeId,quantity:10}):send(s,'craft_item',args)
    assert.equal(r.result.生产.实际,10)
    const after=state(s),id=Object.keys(bag(after).物品).find(k=>after.物品库[k]?.名称==='雪团的尸体')
    assert.ok(id)
    for(const current of [s,session(commit(s,r.panelId))]){
      const x=state(current)
      assert.equal(bag(x).物品[id],1)
      assert.equal(x.物品库[id].名称,'雪团的尸体')
      assert.ok(x.物品库[x.配方库[r.result.生产.配方ID].产物ID])
      send(current,'inspect_inventory',{})
    }
  }
})

test('同一主人的同名傀儡不干扰灵兽喂养和自然突破',()=>{
  const {save,ids}=fixture(),s=session(save)
  send(s,'craft_item',{step:1,form:'傀儡',keywords:['灼烧'],specialty:'炼丹',trait:'精工',materialIds:ids,quantity:1})
  const beast=Object.keys(bag(state(s)).傀儡).at(-1)
  send(s,'encounter_beast',{...野兽请求,step:2,beast})
  send(s,'noncombat_check',{step:3,scene:'驯服妖兽',targetName:beast})
  const initial=state(s),t=session(initial)
  const r=send(t,'feed_beast',{step:1,beast,materialId:ids[0],quantity:12})
  assert.ok(r.result.生产.突破.length)
  assert.deepEqual(bag(state(t)).傀儡[beast],bag(initial).傀儡[beast])
  bag(initial).灵兽[beast].修炼进度.修炼进度=99.9999999
  const u=session(initial)
  send(u,'advance_scene',{step:1,mode:'wait',duration:{unit:'日',value:1}})
  assert.ok(bag(state(u)).灵兽[beast].修炼进度.修炼进度<99)
})

test('登记配方或器具为即时操作，同楼普通剧情仍可推进一分钟',()=>{
  for(const [name,a] of [['generate_recipe',shop],['generate_production_tool',
    {step:1,form:'器具',realm:'筑基',quality:'黄',specialty:'炼丹'}]]){
    const s=session(),r=send(s,name,a)
    assert.equal(r.result.elapsedSeconds,0)
    const hand=send(s,'submit_plan_handoff',{elapsedSeconds:60,stopAt:'看过货样',
      beats:[{order:1,summary:'店主介绍货样',panelId:r.panelId}]})
    assert.equal(hand.elapsedSeconds,60)
  }
})

test('在落盘前拦截悬空持有项，避免损坏下一楼的背包查询',()=>{
  const pre=structuredClone(base)
  pre.presentNpcIds=[]
  bag(pre).物品['物品/缺失']=1
  const s=session(pre)
  send(s,'submit_plan_handoff',{elapsedSeconds:0,beats:[{order:1,summary:'稍作停留'}],stopAt:'等候'})
  s.buildSettlementUserMessage('你停下脚步。')
  const r=s.execSettlementTool('submit_settlement',{verdict:'OK'})
  assert.equal(r.accepted,false)
  assert.match(JSON.stringify(r.errors),/物品库缺少/)
  assert.throws(()=>s.getCommitCandidate(),/尚未通过/)
})

test('传本点名聚灵后，交付、研读、当次打坐依次生效',()=>{
  const save=structuredClone(base),p=save.人物[who]
  p.属性.悟性=10
  p.战斗配装.装备栏={}
  p.运转功法={}
  const s=session(save)
  const spec={step:1,realm:'筑基',quality:'凡',name:'寒潭聚气图',artType:'阵法',keywords:['聚灵']}
  const book=send(s,'generate_book',spec).result.书目
  assert.ok(book.聚灵>0)
  const formationId=book.典籍.内容.功法ID
  const 坐={step:2,duration:{unit:'时辰',value:1},formationId}
  assert.equal(s.execPlannerTool('meditate',坐).accepted,false)
  send(s,'manage_inventory',{step:2,actions:[{op:'获得',id:book.bookId,origin:'任务奖励'}]})
  assert.equal(send(s,'study_book',{step:3,bookId:book.bookId}).result.研读.结果,'读完')
  const out=send(s,'meditate',{...坐,step:4})
  assert.equal(out.result.修炼.阵法.聚灵,book.聚灵)
  assert.equal(state(s).地点.灵气浓度,save.地点.灵气浓度)
})

test('双修让利与增份额方向互斥，同名传本复用也要匹配方向与类型',()=>{
  const spec={step:1,realm:'筑基',quality:'地',name:'同心诀',artType:'心法'}
  const book=(s,keywords,artType='心法')=>执行典籍(s,who,'generate_book',{...spec,artType,keywords})
  for(const [k,other,sign] of [['双修让利','双修分配比例','-'],['双修分配比例','双修让利','+']]){
    const r=book(base,[k,'参悟所得'])
    assert.ok(r.书目.修炼词条.some(x=>x.startsWith('双修分配比例'+sign)))
    assert.deepEqual(book(r.save,[k]).书目,r.书目)
    assert.throws(()=>book(r.save,[other]),/内容不符/)
    const 残={...spec,completeness:80}
    const copy=执行典籍(r.save,who,'generate_book',残)
    assert.ok(copy.书目.修炼词条.some(x=>x.startsWith('双修分配比例'+sign)))
    assert.throws(()=>执行典籍(r.save,who,'generate_book',{...残,keywords:[other]}),/原书与残本/)
    assert.throws(()=>book(base,[k,other]),/方向/)
    assert.throws(()=>book(base,[k],'阵法'),/聚灵/)
  }
  assert.throws(()=>book(base,['聚灵']),/阵法/)
  assert.throws(()=>book(base,['聚灵','排毒效率'],'阵法'),/聚灵/)
})

test('灵兽联动能登记、制谱、炼制和重铸，仍须满足放出灵兽的触发条件',()=>{
  const {save,args}=改铸样本()
  const s=session(save)
  const spec={form:'装备',subtype:'幡类',keywords:['灵兽增伤']}
  const 档={realm:'筑基',quality:'玄'}
  const 登记=send(s,'generate_item',{step:1,...档,...spec}).result.背包.明细[0].定义
  const 配方=send(s,'generate_recipe',{step:2,...档,...spec}).result.生产.产物
  const 研制=send(s,'craft_item',{step:3,...spec,materialIds:args.materialIds,quantity:1}).result.生产.产物
  const 改铸=send(s,'evolve_equipment',{equipmentId:args.equipmentId,materialIds:args.materialIds,step:4,operations:['重铸'],keywords:spec.keywords}).result.生产.产物
  for(const x of [登记,配方,研制,改铸]){
    const e=x.触发效果.find(e=>e.触发==='放出后')
    assert.deepEqual(e.条件,{类别:'灵兽'})
    assert.equal(e.施加状态.参数,'伤害')
    assert.ok(parseFloat(e.施加状态.数值)>0)
    assert.equal(x.效果?.伤害,undefined)
  }
})

test('第一步先学心法与阵法，生产按生效时点计分，跨楼复刻只保留运转心法',()=>{
  const {save,args}=fixture()
  save.人物[who].属性.悟性=10
  save.人物[who].运转功法={}
  const s=session(save),ids=[]
  const run=(name,a)=>{
    const params={...a,step:ids.length+1}
    const r=send(s,name,params)
    assert.deepEqual(send(s,name,params),r)
    ids.push(r.panelId)
    return r.result
  }
  const 学=(name,artType)=>{
    const b=run('generate_book',{name,artType,keywords:['炼丹辅助'],quality:'凡',realm:'筑基'}).书目
    assert.match(b.生产辅助,/^炼丹辅助\+/)
    run('manage_inventory',{actions:[{op:'获得',id:b.bookId,origin:'任务奖励'}]})
    assert.equal(run('study_book',{bookId:b.bookId}).研读.结果,'读完')
    return b.典籍.内容.功法ID
  }
  const artId=学('抱朴丹经','心法'),formationId=学('凝丹阵图','阵法')
  const list=send(s,'inspect_crafting',{}).功法
  assert.equal(list.find(x=>x.功法ID===artId).运转中,false)
  assert.equal(list.find(x=>x.功法ID===formationId).formationId,formationId)
  assert.equal(执行生产(state(s),who,'craft_item',args).生产.术法辅助,undefined)
  run('switch_heart_method',{artId})
  const out=run('craft_item',{...args,formationId}).生产
  assert.deepEqual(out.术法辅助.map(x=>x.名称),['抱朴丹经','凝丹阵图'])
  for(const x of out.术法辅助) assert.ok(x.分数>0&&x.分数<=0.75)
  const next=session(commit(s,...ids))
  const batch=send(next,'craft_batch',{step:1,recipeId:out.配方ID,quantity:1}).result.生产
  assert.deepEqual(batch.术法辅助,[out.术法辅助[0]])
  assert.deepEqual(batch.产物,out.产物)
})

test('四种生产辅助均能提高实际得分，选错阵、未学、越境或多填辅助拒绝且不耗时消料',()=>{
  for(const [技艺,form,keywords] of [['炼丹','丹药',['回血']],['炼器','装备',['吸血']],['制符','符箓',['回血']],['医术','毒物',['中毒']]]){
    const {save,args}=fixture(),p=save.人物[who],h=p.持有
    if(技艺==='医术'){
      save.物品库.药杵={...save.物品库.炼丹,生产特长:'医术',名称:'药杵'}
      h.物品.药杵=1
    }
    p.技艺.生产类[技艺]=100000
    const make=(类型,key=技艺+'辅助',L=2)=>生成功法({L,Q:4,类型,关键词:[key]},{随机:()=>.5}).功法
    Object.assign(save.功法库,{经:make('心法'),阵:make('阵法'),错:make('阵法','聚灵'),高:make('阵法',技艺+'辅助',8),未知:make('阵法')})
    h.功法.push('经','阵','错','高')
    const spec={...args,form,keywords,...(form==='装备'&&{subtype:'刀剑'}),quantity:1}
    const run=extra=>执行生产(save,who,'craft_item',{...spec,...extra}).生产
    p.运转功法={}
    const 无=run({})
    p.运转功法.心法='经'
    const 有=run({formationId:'阵'})
    assert.ok(有.表现>无.表现,技艺)
    assert.equal(有.术法辅助.length,2)
    const before=structuredClone(save)
    for(const formationId of ['经','错','高','未知','无']) assert.throws(()=>run({formationId}),/阵法/)
    assert.throws(()=>run({辅助:1}))
    assert.deepEqual(save,before)
  }
})

test('炼器术法兼顾材料加工和改铸，按主材境界折减，过低的显式阵法不扣料',()=>{
  const {save,args,key}=改铸样本(),p=save.人物[who]
  const make=(类型,L)=>生成功法({L,Q:4,类型,关键词:['炼器辅助']},{随机:()=>.35}).功法
  Object.assign(save.功法库,{经:make('心法',2),阵:make('阵法',2)})
  p.持有.功法.push('经','阵')
  p.运转功法={心法:'经'}
  const a=执行生产(save,who,'process_material',{step:1,materialId:key,name:'银晶',formationId:'阵'}).生产
  const b=执行生产(save,who,'evolve_equipment',{...args,formationId:'阵'}).生产
  assert.deepEqual(a.术法辅助,b.术法辅助)
  for(const x of b.术法辅助) assert.ok(x.分数>0&&x.分数<=0.375)
  save.物品库[key].大境界='化神'
  assert.throws(()=>执行生产(save,who,'process_material',{step:1,materialId:key,name:'银晶',formationId:'阵'}),/炼器/)
  assert.equal(p.持有.物品[key],100)
})

import {试招场景} from '../prototype/balance/lineups.mjs'
import {resolveRound} from './cultivation-remake/lib/combat/round.mjs'

const 鞋样={step:1,form:'装备',subtype:'刀剑',slot:'足部',shape:'高跟鞋',name:'踏雪穿云',
  description:'一双玄铁细跟鞋。',bias:'进攻',attacks:{近身:'以鞋跟踢刺'},keywords:['穿透','暴击倍率']}
test('足部定制从正式工具、配方、读档和改形一直保留到指定出招',()=>{
  const {save,ids}=fixture('炼气')
  for(const id of ids)save.物品库[id].品质='地'
  const s=session(save)
  const made=send(s,'craft_item',{...鞋样,materialIds:ids})
  const 结果=made.result.生产
  const old=commit(s,made.panelId)
  const t=session(old)
  const spec=send(t,'inspect_crafting',{}).配方.find(x=>x.配方ID===结果.配方ID)
  assert.equal(spec.定制.shape,'高跟鞋')
  assert.deepEqual(spec.定制.attacks,鞋样.attacks)
  const again=send(t,'craft_batch',{step:1,recipeId:结果.配方ID})
  assert.deepEqual(again.result.生产.产物,结果.产物)
  const held=state(session(commit(t,again.panelId)))
  const instances=Object.entries(bag(held).装备).filter(([,x])=>x.物品ID===结果.产物ID)
  assert.equal(instances.length,2)
  const equipmentId=instances[0][0]
  const evolve=patch=>执行生产(held,who,'evolve_equipment',{step:1,equipmentId,materialIds:ids,operations:['改形'],...patch})
  const altered=evolve({shape:'刃跟鞋'}).生产.产物
  assert.deepEqual(altered.攻击动作,鞋样.attacks)
  assert.deepEqual(altered.效果,结果.产物.效果)
  assert.deepEqual(evolve({attacks:{御物:'御鞋飞击'}}).生产.产物.攻击动作,{御物:'御鞋飞击'})
  assert.throws(()=>evolve({attacks:{}}),/无法使用原词条/)
  assert.equal(evolve({attacks:{},operations:['改形','重铸'],keywords:['气血']}).生产.产物.攻击动作,undefined)
  const x=held.物品库[结果.产物ID]
  assert.deepEqual([x.名称,x.描述,x.类型,x.子类,x.攻击动作],[鞋样.name,鞋样.description,'足部','刀剑',鞋样.attacks])
  assert.ok(+x.效果.穿透>0&&parseFloat(x.效果.暴击倍率)>0)
  const {战况,指令}=试招场景({},{})
  战况.物品库={ [结果.产物ID]:x }
  战况.人物.试招者.持有.装备[equipmentId]=instances[0][1]
  战况.参战.试招者.装备栏.足部=equipmentId
  function hit(id){
    const plan=指令(战况)
    plan.试招者.主要.装备=id
    plan.对手={主要:{类型:'跳过'}}
    const {战报}=resolveRound(战况,plan,{骰序:[14,6]})
    return type=>战报.find(x=>x.事件===type)
  }
  const 踢=hit(equipmentId)
  assert.equal(踢('命中').攻击动作,鞋样.attacks.近身)
  assert.equal(踢('伤害').穿透,x.五行精华.火+Number(x.效果.穿透))
  assert.equal(hit('剑')('伤害').穿透,0)
})
test('外观变体按玩家点名分别存方，复刻不串款且不重复发首创',()=>{
  const {save,ids}=fixture()
  const make=(s,patch)=>执行生产(s,who,'craft_item',{step:1,materialIds:ids,form:'装备',subtype:'刀剑',shape:'高跟鞋',...patch})
  let s=save
  const recipes=new Map()
  for(const [i,patch] of [{},{shape:'刃跟鞋'},{name:'落雪'},{name:'落雪',description:'银缎细跟。'}].entries()){
    const r=make(s,patch)
    s=r.save
    assert.equal(r.生产.首次研发,i===0)
    assert.equal(r.生产.首次登记,true)
    assert.equal(make(s,patch).生产.配方ID,r.生产.配方ID)
    assert.equal(r.生产.产物.类型,'足部')
    assert.equal(r.生产.产物.攻击动作,undefined)
    recipes.set(r.生产.配方ID,r.生产.产物)
  }
  assert.equal(recipes.size,4)
  for(const [recipeId,x] of recipes)assert.deepEqual(执行生产(s,who,'craft_batch',{step:1,recipeId}).生产.产物,x)
})
test('装备限制与动作参数校验早于投料，非装备不得夹带装备字段',()=>{
  const {save,ids}=fixture()
  const unchanged=structuredClone(save)
  for(const patch of [{slot:'头部'},{slot:'饰品',shape:'玉佩'},
    {attacks:{近身:' '}},{attacks:{近身:'刺',强度:4}},{attacks:[]},{attacks:{御物:1}},{attacks:null},
    {attacks:{},keywords:['穿透']},{bias:'致命'},{形制:'腰带'}]){
    assert.throws(()=>执行生产(save,who,'craft_item',{...鞋样,materialIds:ids,...patch}))
  }
  assert.throws(()=>执行生产(save,who,'craft_item',{step:1,form:'丹药',name:'自造药',materialIds:ids}),/只有装备/)
  assert.deepEqual(save,unchanged)
})

test('自定器型独立存入装备与配方，沿用模板，改称呼不重抽装备',()=>{
  const {save,ids}=fixture()
  const craft=(s,subtypeName)=>执行生产(s,who,'craft_item',{
    ...鞋样,materialIds:ids,keywords:['穿透'],...(subtypeName&&{subtypeName})
  })
  const original=craft(save)
  const first=craft(original.save,'踏刃')
  const second=craft(first.save,'玄铁跟刃')
  const {器型名,...rest}=first.生产.产物
  assert.equal(器型名,'踏刃')
  assert.deepEqual(rest,original.生产.产物)
  assert.equal(first.生产.定制.subtypeName,'踏刃')
  assert.notEqual(first.生产.配方ID,second.生产.配方ID)
  assert.equal(first.生产.首次研发,false)
  assert.equal(craft(second.save,'踏刃').生产.配方ID,first.生产.配方ID)
  const s=JSON.parse(JSON.stringify(second.save))
  const again=执行生产(s,who,'craft_batch',{step:1,recipeId:first.生产.配方ID})
  assert.deepEqual(again.生产.产物,first.生产.产物)
  const equipmentId=Object.keys(bag(s).装备).find(k=>bag(s).装备[k].物品ID===first.生产.产物ID)
  const evolve=patch=>执行生产(s,who,'evolve_equipment',{step:1,equipmentId,operations:['改形'],materialIds:ids,...patch}).生产.产物
  assert.deepEqual(evolve({subtypeName:'步月刃'}),{...first.生产.产物,器型名:'步月刃'})
  assert.deepEqual(evolve({description:'青缎暗纹。'}),{...first.生产.产物,描述:'青缎暗纹。'})
  assert.deepEqual(evolve({subtype:'刀剑'}),rest)
  assert.throws(()=>craft(s,'<无效>'),/器型名/)
  assert.throws(()=>craft(s,'   '),/subtypeName/)
  assert.throws(()=>craft(s,{穿透:999}),/subtypeName/)
  assert.throws(()=>执行生产(s,who,'craft_item',{step:1,form:'装备',subtype:'臆造模板',materialIds:ids}),/子类/)
})
