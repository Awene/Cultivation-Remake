import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { createPlanDTurnSession } from './cultivation-remake/src/slice-session.mjs'
import { CraftReplay } from './cultivation-remake/ui/prose/library.mjs'
import { productionPanel } from './cultivation-remake/src/production-panel.mjs'
import { 执行生产 } from './cultivation-remake/lib/crafting/tools.mjs'
import { 生产辅助 } from './cultivation-remake/lib/crafting/production.mjs'
import { grantRelic, hasRelic, relicName } from './cultivation-remake/lib/character/relics.mjs'

const read=k=>JSON.parse(fs.readFileSync(new URL('./cultivation-remake/data/'+k+'.json',import.meta.url),'utf8'))
const data={rawGraph:read('fanjie_graph'),loreDomains:read('lore_domains'),hanPreset:read('preset_han'),hanLore:read('lore_han')}
const who='沈青舟',session=previousStat=>createPlanDTurnSession(data,{previousStat,playerInput:'用两仪合道炉炼制'})
const state=s=>s.exportRecoveryDraft().stagedSave
const bag=x=>x.人物[who].持有
const base=state(session())
const spec={step:1,form:'丹药',realm:'筑基',quality:'玄',keywords:['修为丹']}
function fixture(specification=spec,acquired=true){
  const {save,生产}=执行生产(base,who,'generate_recipe',specification)
  const ids=生产.材料
  for(const id of ids)bag(save).物品[id]=100
  ;(bag(save).配方??=[]).push(生产.配方ID)
  save.物品库.普通={名称:'普通器具',类型:'工具',子类:'器具',描述:'',大境界:'筑基',品质:'天',生产特长:生产.技艺,生产词条:['增产','精工']}
  bag(save).物品.普通=1
  if(acquired)assert.equal(grantRelic(save,who,'furnace'),'furnace')
  return {save,ids,生产}
}
function request(s,name,args){
  const r=s.execPlannerTool(name,args)
  assert.ok(r.accepted,r.error)
  return r
}
function commit(s,panelId){
  request(s,'submit_plan_handoff',{elapsedSeconds:0,scene:{},stopAt:'收炉',beats:[{order:1,summary:'炼制',panelId}]})
  s.buildSettlementUserMessage('离线结算用例')
  assert.ok(s.execSettlementTool('submit_settlement',{verdict:'OK'}).accepted)
  return JSON.parse(JSON.stringify(s.getCommitCandidate().finalSave))
}

test('玩家获得灵炉后永久生效，失败按最低成功档降品再升品，跨楼复刻与同一步重放不重复结算',()=>{
  const {save,ids}=fixture({...spec,realm:'大乘',quality:'天'})
  bag(save).配方=[]
  const s=session(save)
  const inspect=request(s,'inspect_crafting',{})
  assert.equal(inspect.灵炉.来源,relicName('furnace'))
  assert.ok(!Object.hasOwn(inspect.灵炉,'toolId'))
  assert.ok(inspect.物品.every(x=>x.名称!==relicName('furnace')))
  const args={step:1,form:'丹药',materialIds:ids,keywords:['修为丹'],quantity:10}
  const a=request(s,'craft_item',args),x=a.result.生产
  assert.ok(x.灵炉.原表现<0)
  assert.equal(x.表现,0)
  assert.equal(x.灵炉.原品,'玄')
  assert.equal(x.产物.品质,'地')
  assert.equal(x.产物.效果.增加修为,3) // 地品 4 × 工艺 0.5 × 灵炉 1.5
  assert.deepEqual([x.消耗,x.实际,x.成长.计件,x.首次研发],[10,20,10,true])
  const panel=s.exportRecoveryDraft().panelsById[a.panelId].production
  assert.equal(panel.trace.check.score,x.灵炉.原表现)
  assert.deepEqual([panel.plannedInputs,panel.planned,panel.trace.capacity],[10,20,16])
  assert.deepEqual(panel.trace.batches.map(b=>[b.paid,b.count]),[[1,2],[8,16],[1,2]])
  assert.equal(panel.trace.batches.reduce((n,b)=>n+b.gain,0),x.技艺收益)
  const frames=CraftReplay.schedule(panel,panel.trace)
  assert.ok(frames.some(f=>f.note.includes('两仪合道炉')))
  assert.deepEqual([frames.at(-1).paid,frames.at(-1).count,frames.at(-1).gain],[10,20,x.技艺收益])
  assert.deepEqual(request(s,'craft_item',args),a)
  const after=commit(s,a.panelId)
  assert.equal(hasRelic(after,who,'furnace'),true)
  assert.equal(bag(after).物品[x.产物ID],20)
  for(const id of ids)assert.equal(bag(after).物品[id],90)
  assert.equal(after.物品库[after.配方库[x.配方ID].产物ID].品质,'玄')
  const t=session(after)
  const b=request(t,'craft_batch',{step:1,recipeId:x.配方ID,quantity:3,toolId:'普通'})
  assert.deepEqual(b.result.生产.产物,x.产物)
  assert.equal(b.result.生产.首次研发,false)
  assert.equal(bag(state(t)).物品[x.产物ID],26)
})

test('灵炉与自动或指定的普通器具叠加，增产、能力和技艺仍按原器具计算',()=>{
  const {save,生产}=fixture(spec,false)
  save.物品库.小炉={...save.物品库.普通,名称:'小炉',品质:'凡',生产词条:['精工']}
  bag(save).物品.小炉=1
  const args={step:1,recipeId:生产.配方ID,quantity:10}
  const before=structuredClone(save)
  grantRelic(save,who,'furnace')
  for(const opt of [{},{toolId:'普通'},{toolId:'小炉'}]){
    const original={},current={}
    const a=执行生产(before,who,'craft_batch',{...args,...opt},original)
    const b=执行生产(save,who,'craft_batch',{...args,...opt},current)
    assert.equal(a.生产.灵炉,undefined)
    assert.equal(b.生产.灵炉.来源,relicName('furnace'))
    assert.deepEqual(b.生产.辅助,a.生产.辅助)
    assert.equal(b.生产.辅助.工具,opt.toolId==='小炉'?'小炉':'普通器具')
    assert.equal(current.器具,original.器具)
    assert.equal(current.能力,original.能力)
    assert.equal(current.容量,opt.toolId==='小炉'?8:12)
    assert.equal(b.elapsedSeconds,a.elapsedSeconds)
    assert.equal(b.生产.技艺收益,a.生产.技艺收益)
    assert.equal(b.生产.实际,a.生产.实际*2)
  }
})

test('获得灵炉后无器具也可生产，空槽零收益，错误指定仍拒绝',()=>{
  const {save,生产}=fixture(spec,false)
  const args={step:1,recipeId:生产.配方ID,quantity:9}
  delete bag(save).物品.普通
  assert.throws(()=>执行生产(save,who,'craft_batch',args),/缺少/)
  grantRelic(save,who,'furnace')
  const record={}
  const r=执行生产(save,who,'craft_batch',args,record)
  assert.equal(r.生产.辅助.工具,undefined)
  assert.equal(record.器具,0)
  assert.equal(record.容量,8)
  assert.equal(r.生产.实际,18)
  assert.throws(()=>执行生产(save,who,'craft_batch',{...args,toolId:'普通'}),/缺少/)
})

test('低分原本成功时仍先降品，灵炉在同条件普通产物之上只升一品',()=>{
  const {save,ids}=fixture({...spec,realm:'金丹',quality:'地'},false)
  save.物品库.普通.大境界='凡人'
  const args={step:1,form:'丹药',materialIds:ids,keywords:['修为丹']}
  const plain=执行生产(save,who,'craft_item',{...args,toolId:'普通'}).生产
  grantRelic(save,who,'furnace')
  const made=执行生产(save,who,'craft_item',args).生产
  assert.equal(plain.表现,0)
  assert.equal(plain.产物.品质,'黄')
  assert.equal(made.灵炉.原品,plain.产物.品质)
  assert.equal(made.产物.品质,'玄')
  assert.equal(made.技艺收益,plain.技艺收益)
})

test('同方再次研发沿用原名、编号和持有，不重复发首创收益，指定普通器具不关闭灵炉',()=>{
  const {save,ids}=fixture()
  bag(save).配方=[]
  const args={step:1,form:'丹药',materialIds:ids,keywords:['修为丹']}
  const a=执行生产(save,who,'craft_item',args)
  const b=执行生产(a.save,who,'craft_item',{...args,step:2})
  assert.equal(b.生产.配方ID,a.生产.配方ID)
  assert.equal(b.生产.产物ID,a.生产.产物ID)
  assert.deepEqual([a.生产.首次研发,b.生产.首次研发],[true,false])
  assert.equal(bag(b.save).物品[a.生产.产物ID],4)
  const c=执行生产(b.save,who,'craft_batch',{step:3,recipeId:a.生产.配方ID,toolId:'普通'})
  assert.notEqual(c.生产.产物ID,b.save.配方库[a.生产.配方ID].产物ID)
  assert.equal(c.生产.产物ID,a.生产.产物ID)
  assert.equal(c.生产.产物.灵炉加成,50)
  assert.equal(bag(c.save).物品[a.生产.产物ID],6)
})

test('获得灵炉前的天品库存和原方不变，获得后的天品封顶仍乘预算',()=>{
  const {save,生产}=fixture({...spec,quality:'天'},false)
  const args={step:1,recipeId:生产.配方ID,quantity:2,toolId:'普通'}
  const o=执行生产(save,who,'craft_batch',args)
  assert.deepEqual(o.生产.产物,生产.产物)
  assert.equal(o.生产.灵炉,undefined)
  const before=structuredClone(o.save.物品库)
  const held=structuredClone(bag(o.save))
  grantRelic(o.save,who,'furnace')
  assert.deepEqual(o.save.物品库,before)
  assert.deepEqual(bag(o.save),held)
  const r=执行生产(o.save,who,'craft_batch',{...args,step:2}),x=r.生产
  assert.equal(x.产物.品质,'天')
  assert.equal(x.产物.效果.增加修为,生产.产物.效果.增加修为*1.5)
  assert.notEqual(x.产物ID,生产.产物ID)
  assert.deepEqual(r.save.配方库,save.配方库)
  assert.equal(bag(r.save).物品[生产.产物ID],2)
  assert.equal(bag(r.save).物品[x.产物ID],4)
})

test('跨技艺复刻时重算器具、火焰、武器、傀儡与延时蛊，非消耗品单件入库',()=>{
  for(const patch of [
    {form:'器具',specialty:'炼丹',keywords:['精工']},{form:'火焰',specialty:'炼器',keywords:['调和']},
    {form:'装备',subtype:'刀剑',keywords:['吸血']},{form:'傀儡',keywords:['灼烧']},
    {form:'蛊虫',keywords:['中毒','迟发']}
  ]){
    const {save,生产}=fixture({...spec,...patch})
    const args={step:1,recipeId:生产.配方ID}
    const r=执行生产(save,who,'craft_batch',args),x=r.生产,y=x.产物
    assert.equal(y.品质,'地')
    assert.equal(x.实际,patch.form==='蛊虫'?2:1)
    assert.equal(x.消耗,1)
    assert.deepEqual(r.save.配方库,save.配方库)
    assert.deepEqual(执行生产(r.save,who,'craft_batch',args).生产.产物,y)
    if(y.类型==='工具'){
      const slot=y.子类==='火焰'?'火焰':'工具'
      assert.equal(生产辅助(2,patch.specialty,{[slot]:y}).工具预算[slot].总额,36)
    }else if(patch.form==='装备'){
      assert.ok(parseFloat(y.触发效果[0].吸血)>parseFloat(生产.产物.触发效果[0].吸血))
      assert.equal(Object.values(bag(r.save).装备).filter(e=>e.物品ID===x.产物ID).length,1)
    }else if(patch.form==='傀儡'){
      const u=bag(r.save).傀儡[y.名称]
      assert.equal(u.技能.length,2)
      assert.ok(u.技能.every(k=>r.save.功法库[k].品质==='地'))
      assert.ok(u.成长.技能.every(k=>k.灵炉加成===50))
    }else{
      assert.equal(y.效果.施加状态.延时,7200)
      assert.ok(y.效果.施加状态.层数>生产.产物.效果.施加状态.层数)
    }
  }
})

test('固定筑基丹另存升品实物，门槛药效与固定配方保持不变',()=>{
  const {save,生产}=fixture({step:1,form:'丹药',keywords:['筑基丹方']})
  const r=执行生产(save,who,'craft_batch',{step:1,recipeId:生产.配方ID})
  assert.equal(r.生产.实际,2)
  assert.equal(r.生产.产物.品质,'黄')
  assert.deepEqual(r.生产.产物.效果,{突破门槛:'筑基'})
  const p=r.save.人物[who]
  p.运转功法={}
  Object.assign(p.修炼进度,{大境界:'炼气',小境界:'后期',修炼进度:100})
  const check=request(session(r.save),'check_breakthrough',{gatePillId:r.生产.产物ID})
  assert.equal(check.result.选用门槛丹.名称,'筑基丹')
  assert.equal(check.result.筑基丹数量,2)
  assert.deepEqual(r.save.物品库[生产.产物ID],生产.产物)
  assert.deepEqual(r.save.配方库,save.配方库)
})

test('普通档无法实现而炉炼后可实现的自创方才锁炉，复刻不叠加',()=>{
  const {save,ids}=fixture({...spec,quality:'地'},false)
  save.物品库.普通.生产特长='医术'
  const ungranted=structuredClone(save)
  grantRelic(save,who,'furnace')
  const r=执行生产(save,who,'craft_item',{step:1,materialIds:ids,form:'蛊虫',storyEffect:'闻钟时忆起旧事',storyDuration:'永久'})
  const args={step:2,recipeId:r.生产.配方ID}
  assert.equal(r.生产.灵炉原品,'地')
  assert.equal(r.生产.产物.品质,'天')
  assert.deepEqual(执行生产(r.save,who,'craft_batch',args).生产.产物,r.生产.产物)
  assert.deepEqual(执行生产(r.save,who,'craft_batch',{...args,toolId:'普通'}).生产.产物,r.生产.产物)
  ungranted.物品库=r.save.物品库
  ungranted.配方库=r.save.配方库
  bag(ungranted).配方=bag(r.save).配方
  assert.throws(()=>执行生产(ungranted,who,'craft_batch',args),/须获得两仪合道炉/)
})

test('冒名、伪造加成、短料与战斗不能绕过授权或生产条件，素材加工照常',()=>{
  const {save,ids,生产}=fixture(spec,false)
  save.物品库.普通.名称=relicName('furnace')
  const args={step:1,recipeId:生产.配方ID,toolId:'普通'}
  const x=执行生产(save,who,'craft_batch',args).生产
  assert.equal(x.实际,1)
  assert.deepEqual(x.产物,生产.产物)
  grantRelic(save,who,'furnace')
  assert.throws(()=>执行生产(save,who,'craft_batch',{...args,灵炉加成:50}),/不接受/)
  assert.throws(()=>执行生产(save,who,'craft_batch',{...args,quantity:101}))
  assert.throws(()=>执行生产({...save,战况:{}},who,'craft_batch',args),/战斗/)
  assert.throws(()=>执行生产(save,who,'craft_batch',{...args,toolId:'furnace'}),/缺少/)
  assert.throws(()=>执行生产(save,who,'craft_batch',{...args,toolId:'天地灵器/furnace'}),/缺少/)
  const m=执行生产(save,who,'process_material',{step:1,materialId:ids[0],name:'淬火精钢',element:'金'})
  assert.equal(m.生产.灵炉,undefined)
  assert.equal(m.生产.实际,1)
})

test('旧装备仍用普通炼器规则，不能指定灵炉改铸或再获一轮升品',()=>{
  const {save,ids,生产}=fixture({...spec,form:'装备',subtype:'刀剑',keywords:['吸血']},false)
  const a=执行生产(save,who,'craft_batch',{step:1,recipeId:生产.配方ID,toolId:'普通'})
  grantRelic(a.save,who,'furnace')
  const equipmentId=Object.keys(bag(a.save).装备).find(k=>bag(a.save).装备[k].物品ID===a.生产.产物ID)
  bag(a.save).装备[equipmentId].完整度=70
  const args={step:2,equipmentId,materialIds:ids,operations:['修复']}
  assert.throws(()=>执行生产(a.save,who,'evolve_equipment',{...args,toolId:'furnace'}),/缺少/)
  const r=执行生产(a.save,who,'evolve_equipment',args)
  assert.equal(r.生产.灵炉,undefined)
  assert.equal(r.生产.完整度,100)
  assert.deepEqual(r.生产.产物,a.生产.产物)
})

test('同秒寿尽优先，首炉未完不写方或技能，后续中断只双倍发已完成的份数',()=>{
  for(const seconds of [3600,7200]){
    const {save,ids}=fixture()
    delete bag(save).物品.普通
    const life=save.人物[who].寿元
    life.寿命=life.年龄+1
    life.年内已过秒=365*86400-seconds
    const args={step:1,form:'丹药',materialIds:ids,keywords:['回血'],quantity:12}
    const record={},r=执行生产(save,who,'craft_item',args,record)
    assert.equal(r.reason,'寿尽')
    const panel=productionPanel('craft_item',args,save,who,r,record)
    assert.deepEqual([panel.plannedInputs,panel.planned],[12,24])
    assert.equal(panel.trace.batches.at(-1).interrupted,true)
    assert.equal(panel.trace.batches.at(-1).count,0)
    const parts=CraftReplay.balance({...panel,receipt:{变化:[]}},panel.trace)
    assert.ok(parts.some(p=>p.text==='每种剩 '+(12-panel.paid)+' 份未投'))
    if(seconds===3600){
      assert.deepEqual([r.生产.实际,r.生产.消耗,r.生产.技艺收益],[0,1,0])
      assert.deepEqual(r.save.配方库,save.配方库)
      assert.deepEqual(r.save.物品库,save.物品库)
    }else{
      assert.deepEqual([r.生产.实际,r.生产.消耗,r.生产.成长.计件],[2,9,1])
      assert.equal(bag(r.save).物品[r.生产.产物ID],2)
    }
  }
})
