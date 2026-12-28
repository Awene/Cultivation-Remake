import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import {createPlanDTurnSession,PLAN_D_PLANNER_TOOLS,PLAN_D_SETTLEMENT_TOOLS} from './cultivation-remake/src/slice-session.mjs'
import {执行背包} from './cultivation-remake/lib/inventory/tools.mjs'
import {生成伙伴,登记伙伴} from './cultivation-remake/lib/companions/generate.mjs'
import {傀儡参数} from './cultivation-remake/lib/combat/rules.mjs'
import {编入战况,单位集群} from './cultivation-remake/lib/combat/companions.mjs'
import {展开集群} from './cultivation-remake/lib/combat/groups.mjs'
const read=k=>JSON.parse(fs.readFileSync(new URL('./cultivation-remake/data/'+k+'.json',import.meta.url),'utf8'))
const data={rawGraph:read('fanjie_graph'),loreDomains:read('lore_domains'),hanPreset:read('preset_han'),hanLore:read('lore_han')}
const who='沈青舟',npc='韩映雪',session=previousStat=>createPlanDTurnSession(data,{previousStat,playerInput:'把物品交给韩映雪'})
const state=s=>s.exportRecoveryDraft().stagedSave
const bag=(s,k=who)=>state(s).人物[k].持有
function send(s,name,args){
  const r=s.execPlannerTool(name,args)
  assert.ok(r.accepted,r.error)
  return r
}
function commit(s,rs,elapsedSeconds=0){
  send(s,'submit_plan_handoff',{elapsedSeconds,scene:{presentNpcIds:['npc_fj_04_002']},stopAt:'清点完毕',beats:rs.map(({panelId},i)=>({order:i+1,summary:'变动'+i,panelId}))})
  s.buildSettlementUserMessage('离线背包结算')
  assert.ok(s.execSettlementTool('submit_settlement',{verdict:'OK'}).accepted)
  return JSON.parse(JSON.stringify(s.getCommitCandidate()))
}
const first=r=>r.result.背包.明细[0]
const gen=(s,args)=>send(s,'generate_item',{step:1,realm:'筑基',quality:'玄',...args})
const run=(s,step,...actions)=>send(s,'manage_inventory',{step,actions})
const sword={form:'装备',subtype:'刀剑',shape:'长剑',name:'离霜剑',keywords:['吸血'],origin:'任务奖励'}
const herb={form:'素材',element:'木',name:'青玉芝'}

function repairSample(){
  const save=state(session()),p=save.人物[who],h=p.持有
  const id=p.战斗配装.装备栏.上装
  h.装备[id].完整度=63
  h.装备.备用={...h.装备[id],完整度:0}
  h.灵石=10
  const r=生成伙伴({类别:'傀儡',名称:'机关鸢',原型:'千机剑匣',L:2,Q:1},{存档:save,随机:()=>0.37})
  const u=登记伙伴(save,r,{主人:who})
  u.资源池.结构损失=傀儡参数(u).结构上限
  u.资源池.灵气损失=1
  return {save,id,u}
}
const repair=(s,args,step=1)=>send(s,'repair_items',{step,...args})

test('快捷维修可只读报价，按受损件计费，重试及跨楼不再扣费，停机傀儡可以重新出战',()=>{
  assert.ok(PLAN_D_PLANNER_TOOLS.some(t=>t.function.name==='repair_items'))
  assert.ok(!PLAN_D_SETTLEMENT_TOOLS.some(t=>t.function.name==='repair_items'))
  const {save,id,u}=repairSample(),s=session(save),before=state(s)
  const enter=单位=>编入战况({},{名称:'机关鸢',类别:'傀儡',单位,阵营:'甲'})
  assert.throws(()=>enter(u),/损坏/)
  const quote=send(s,'inspect_inventory',{kind:'维修'}).result
  assert.equal(quote.费用,3)
  assert.equal(quote.列表.length,3)
  assert.deepEqual(state(s),before)
  const r=repair(s,{scope:'全部'})
  assert.equal(r.result.背包.费用,3)
  assert.deepEqual(repair(s,{scope:'全部'}),r)
  assert.equal(bag(s).灵石,7)
  assert.deepEqual(state(s).时间,before.时间)
  assert.deepEqual(state(s).人物[who].技艺,before.人物[who].技艺)
  assert.deepEqual(bag(s).物品,before.人物[who].持有.物品)
  assert.deepEqual(bag(s,npc),before.人物[npc].持有)
  const done=commit(s,[r]),next=session(done.finalSave),h=bag(next)
  assert.equal(done.panels[r.panelId].data.标题,'快捷维修')
  assert.match(done.panels[r.panelId].data.变化.join(' '),/扣除 3 灵石/)
  assert.equal(h.装备[id].完整度,100)
  assert.equal(h.装备.备用.完整度,100)
  assert.deepEqual(h.傀儡.机关鸢.资源池,{结构损失:0,灵气损失:1})
  assert.ok(enter(h.傀儡.机关鸢).人物.机关鸢)
  assert.equal(repair(next,{scope:'全部'}).result.背包.费用,0)
  assert.equal(bag(next).灵石,7)
})

test('穿戴、备用装备和傀儡可分开选择，指定装备只修对应实例',()=>{
  const {save,id,u}=repairSample(),loss=u.资源池.结构损失
  for(const [args,worn,spare,damage,left] of [
    [{scope:'全身'},100,0,loss,9],
    [{scope:'全身和傀儡'},100,0,0,8],
    [{scope:'全部装备'},100,100,loss,8],
    [{scope:'全部傀儡'},63,0,0,9],
    [{equipmentId:'备用'},63,100,loss,9],
    [{puppet:'机关鸢'},63,0,0,9]
  ]){
    const s=session(save)
    repair(s,args)
    const h=bag(s)
    assert.deepEqual([h.装备[id].完整度,h.装备.备用.完整度,h.傀儡.机关鸢.资源池.结构损失,h.灵石],[worn,spare,damage,left])
    assert.deepEqual(state(s).人物[who].战斗配装,save.人物[who].战斗配装)
  }
})

test('集群可以指定单具维修。修复其余机体不改变成员顺序、灵气损失和状态',()=>{
  const {save,u}=repairSample(),limit=u.资源池.结构损失
  u.数量=3
  u.个体分布=[{数量:1,序号:[2],结构损失:limit,灵气损失:1},{数量:1,结构损失:3,灵气损失:0},{数量:1,结构损失:0,灵气损失:2}]
  u.资源池={结构损失:limit+3,灵气损失:3}
  const s=session(save),rows=()=>展开集群(单位集群('傀儡',bag(s).傀儡.机关鸢,'甲')).map(m=>m.人物.资源池)
  const before=rows()
  assert.equal(repair(s,{puppet:'机关鸢',member:2}).result.背包.费用,1)
  assert.deepEqual(rows(),[before[0],{...before[1],气血损失:0},before[2]])
  assert.equal(repair(s,{puppet:'机关鸢'},2).result.背包.费用,1)
  assert.deepEqual(rows(),before.map(r=>({...r,气血损失:0})))
  assert.equal(bag(s).灵石,8)
})

test('余额不足、战中、越权和含混维修请求不扣费、不修复、不消耗行动编号',()=>{
  const {save,id}=repairSample()
  save.人物[who].持有.灵石=1
  const s=session(save),before=state(s)
  for(const args of [{},{scope:'全部'},{scope:'全身',equipmentId:id},{scope:'全身',费用:0},
    {puppet:'机关鸢',member:2},{equipmentId:id,member:1},{puppet:'不存在'},{equipmentId:'__proto__'},{npcName:npc,scope:'全部'}]){
    assert.equal(s.execPlannerTool('repair_items',{step:1,...args}).accepted,false)
    assert.deepEqual(state(s),before)
  }
  assert.throws(()=>执行背包({...save,战况:{}},who,'repair_items',{step:1,equipmentId:id}),/战斗中/)
  assert.equal(repair(s,{equipmentId:id}).result.背包.余额,0)
})

test('货样与获得分离，一批交接、丢弃与重试，只扣一次，正式提交后跨楼保留',()=>{
  for(const name of ['inspect_inventory','generate_item','manage_inventory'])
    assert.ok(PLAN_D_PLANNER_TOOLS.some(t=>t.function.name===name))
  const s=session(),a=gen(s,herb),id=first(a).物品ID
  assert.equal(bag(s).物品[id],undefined)
  assert.equal(send(s,'inspect_value',{source:'货样',id}).result.单价,50)
  const actions=[{op:'获得',id,quantity:6,origin:'采集'},{op:'交给',kind:'物品',id,npcName:npc,quantity:2},{op:'丢弃',kind:'物品',id}]
  const b=run(s,2,...actions)
  assert.deepEqual(run(s,2,...actions),b)
  assert.equal(bag(s).物品[id],3)
  assert.equal(bag(s,npc).物品[id],2)
  assert.equal(send(s,'inspect_inventory',{search:'青玉芝',npcName:npc}).result.列表[0].数量,2)
  const c=commit(s,[a,b],30)
  assert.equal(c.panels[b.panelId].data.标题,'物品变动')
  const next=session(c.finalSave)
  assert.equal(bag(next).物品[id],3)
  run(next,1,{op:'收取',kind:'物品',id,npcName:npc,quantity:2})
  assert.equal(bag(next).物品[id],5)
  assert.equal(bag(next,npc).物品[id],undefined)
})
test('装备替换保留旧件，错误批次全部撤销，转交不复制，拆解仅一次',()=>{
  const s=session(),old=state(s).人物[who].战斗配装.装备栏.武器一
  const a=gen(s,sword),id=first(a).装备ID
  const b=run(s,2,{op:'穿戴',id,slot:'武器一'})
  assert.ok(bag(s).装备[typeof old==='string'?old:old.装备ID])
  assert.equal(state(s).人物[who].战斗配装.装备栏.武器一,id)
  const before=state(s)
  const give={op:'交给',id,kind:'装备',npcName:npc},off={op:'卸下',id}
  for(const actions of [[give],[off,{op:'穿戴',id,slot:'饰品一'}],[off,give,give],[off,{...give,npcName:'路人'}]]){
    assert.equal(s.execPlannerTool('manage_inventory',{step:3,actions}).accepted,false)
    assert.deepEqual(state(s),before)
  }
  const c=run(s,3,off,give)
  const next=session(commit(s,[a,b,c]).finalSave)
  assert.ok(!bag(next).装备[id])
  assert.equal(bag(next,npc).装备[id].完整度,100)
  assert.equal(send(next,'inspect_inventory',{npcName:npc,search:id}).result.列表[0].名称,'离霜剑')
  const r=run(next,1,{...give,op:'收取'},{op:'拆解',id})
  const recycled=r.result.背包.明细[1].物品ID
  assert.equal(state(next).物品库[recycled].品质,'玄')
  assert.equal(state(next).物品库[recycled].大境界,'筑基')
  assert.equal(bag(next).物品[recycled],1)
  assert.ok(!bag(next).装备[id]&&!bag(next,npc).装备[id])
  assert.equal(next.execPlannerTool('manage_inventory',{step:2,actions:[{op:'拆解',id}]}).accepted,false)
})
test('越阶、战中、器灵绑定和数值注入被拒绝；生成固定门槛丹可用于突破',()=>{
  const s=session(),id=first(gen(s,{...sword,realm:'化神'})).装备ID
  assert.equal(s.execPlannerTool('manage_inventory',{step:2,actions:[{op:'穿戴',id,slot:'武器二'}]}).accepted,false)
  const old=state(s)
  old.人物[who].持有.装备[id].本源ID='本源'
  for(const op of ['丢弃','拆解']) assert.throws(()=>执行背包(old,who,'manage_inventory',{step:1,actions:[{op,id,kind:'装备'}]}),/绑定/)
  assert.throws(()=>执行背包({...old,战况:{}},who,'generate_item',{step:1,form:'筑基丹'}),/战斗/)
  for(const params of [{价值:1},{效果:{}},{quality:'天'},{quantity:2},{step:0}])
    assert.equal(s.execPlannerTool('generate_item',{step:2,form:'筑基丹',...params}).accepted,false)
  const r=send(s,'generate_item',{step:2,form:'筑基丹',origin:'剧情发放'})
  assert.equal(first(r).单价,200)
  assert.equal(bag(s).物品[first(r).物品ID],1)
})

test('同轮换装后可直接进入战斗，战斗中的背包写入被拒',()=>{
  const s=session(),a=gen(s,sword),id=first(a).装备ID
  run(s,2,{op:'穿戴',slot:'武器一',id})
  assert.ok(s.execPlannerTool('create_battle',{battleType:'切磋',participants:[{id:'player',team:1},{id:'npc_enemy_li',team:2}]}).accepted)
  assert.equal(s.execPlannerTool('advance_battle',{rounds:1}).roundsSettled,1)
  assert.equal(state(s).人物[who].持有.装备[id].物品ID,first(a).物品ID)
  if(state(s).战况) assert.equal(s.execPlannerTool('manage_inventory',{step:3,actions:[{op:'卸下',id}]}).accepted,false)
})
test('丹方、材料、丹炉可以一次领取，学习和复刻分别结算，发放与生产不重复',()=>{
  const s=session()
  const f=send(s,'generate_recipe',{step:1,form:'丹药',keywords:['筑基丹方']}).result.生产
  const tool=send(s,'generate_production_tool',{step:2,form:'器具',specialty:'炼丹',realm:'筑基',quality:'天'}).result.生产
  run(s,3,...[tool.物品ID,f.bookId,...f.材料].map(id=>({op:'获得',id,origin:'任务奖励'})))
  const learned=send(s,'study_book',{step:4,bookId:f.bookId}).result.研读
  assert.equal(learned.配方.配方ID,f.配方ID)
  const b=send(s,'craft_batch',{step:5,recipeId:learned.配方.配方ID})
  assert.equal(b.result.生产.实际,1)
  assert.equal(bag(s).物品[f.产物ID],1)
  for(const k of f.材料) assert.ok(!bag(s).物品[k])
  assert.equal(s.execPlannerTool('manage_inventory',{step:6,actions:[{op:'丢弃',kind:'物品',id:f.材料[0]}]}).accepted,false)
})
test('同款装备跨楼生成独立实例，已拆解编号不可再用，未持有物品不能赠出',()=>{
  const s=session(),a=gen(s,sword),id=first(a).装备ID
  const b=run(s,2,{op:'拆解',id})
  const t=session(commit(s,[a,b]).finalSave)
  const z=first(gen(t,sword))
  assert.notEqual(z.装备ID,id)
  assert.equal(z.物品ID,first(a).物品ID)
  assert.equal(t.execPlannerTool('manage_inventory',{step:2,actions:[{op:'交给',id,kind:'装备',npcName:npc}]}).accepted,false)
})

test('拆解五档品质均按原装备 L、Q 回收一份可用素材，完整度不改变品阶',()=>{
  const base=state(session())
  for(const quality of ['凡','黄','玄','地','天']){
    const r=执行背包(base,who,'generate_item',{step:1,...sword,realm:'金丹',quality})
    const {装备ID,物品ID}=r.背包.明细[0]
    r.save.人物[who].持有.装备[装备ID].完整度=0
    const out=执行背包(r.save,who,'manage_inventory',{step:2,actions:[{op:'拆解',id:装备ID}]})
    const id=out.背包.明细[0].物品ID,x=out.save.物品库[id]
    assert.deepEqual([x.类型,x.大境界,x.品质,out.save.人物[who].持有.物品[id]],['素材','金丹',quality,1])
    assert.deepEqual(x.五行精华,r.save.物品库[物品ID].五行精华)
    assert.ok(!out.save.人物[who].持有.装备[装备ID])
  }
})

test('素材按六类自动拟名，连续生成避开已有名字，手填优先，重试不换名',()=>{
  const s=session(),names=new Set()
  let step=1
  for(const materialKind of ['草药','灵木','矿石','灵液','妖材','织材']){
    for(const element of ['金','木','水','火','土','混沌']){
      const args={step:step++,form:'素材',materialKind,element,realm:'筑基',quality:'玄'}
      const result=gen(s,args),x=first(result).定义
      assert.deepEqual(gen(s,args),result)
      assert.ok(x.描述&&!names.has(x.名称)&&!/(.)\1/.test(x.名称))
      names.add(x.名称)
    }
  }
  const x=first(gen(s,{step:step++,...herb,materialKind:'草药',description:'手写描述'})).定义
  assert.deepEqual([x.名称,x.描述],['青玉芝','手写描述'])
  const args={step,form:'素材',materialKind:'矿石',element:'金'}
  assert.notEqual(first(gen(s,args)).定义.名称,first(gen(s,{...args,step:step+1})).定义.名称)
})
test('自动丹方在生成其他素材后仍引用相同材料',()=>{
  const s=session(),args={step:1,form:'丹药',realm:'筑基',quality:'玄',keywords:['回血']}
  const r=send(s,'generate_recipe',args).result.生产
  gen(s,{step:2,form:'素材'})
  const again=send(s,'generate_recipe',{...args,step:3}).result.生产
  assert.deepEqual(again.材料,r.材料)
  assert.equal(again.配方ID,r.配方ID)
})
