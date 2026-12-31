import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import {createPlanDTurnSession,PLAN_D_PLANNER_TOOLS} from './cultivation-remake/src/slice-session.mjs'
import {执行背包} from './cultivation-remake/lib/inventory/tools.mjs'
const read=k=>JSON.parse(fs.readFileSync(new URL('./cultivation-remake/data/'+k+'.json',import.meta.url),'utf8'))
const data={rawGraph:read('fanjie_graph'),loreDomains:read('lore_domains'),hanPreset:read('preset_han'),hanLore:read('lore_han')}
const who='沈青舟',npc='韩映雪',session=(previousStat,recentPanels=[],floor=1)=>createPlanDTurnSession(data,{previousStat,recentPanels,floor,playerInput:'查看物品'})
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

import { 最近展示,绑定展示 } from './cultivation-remake/lib/inventory/panels.mjs'
import { 展示清单 } from './cultivation-remake/ui/prose/library.mjs'
import { renderProseWithBattlePanels } from './cultivation-remake/src/host-tt.mjs'
const sword={form:'装备',realm:'筑基',quality:'玄',subtype:'刀剑',name:'寒渊剑',keywords:['冻结'],quote:431}
const herb={form:'素材',realm:'筑基',quality:'玄',element:'木',name:'青芝叶',quantity:4}
const show=(s,items,step=1)=>send(s,'show_items',{step,scene:'万宝阁',items})
const row=r=>r.result.背包.明细[0]
const buy=(ref,step=1)=>({step,reason:'议定成交',currency:-25,items:[{action:'获得',ref}]})
const msg=c=>({variables:[{remake_meta:{panels:c.panels,commitVersion:c.commitVersion}}]})
const reject=(s,args)=>{const before=state(s),r=s.execPlannerTool('change_assets',args);assert.equal(r.accepted,false);assert.deepEqual(state(s),before);return r.error}
test('还价不是成交，不能用自填的成交理由提前扣款或拿货。确认后按谈妥的总价交割一次',()=>{
  const offer='老板，三颗我全要了，七十卖不卖？'
  const goods={form:'丹药',name:'回气丹',quality:'黄',realm:'炼气',quantity:3,quote:30}
  for(const playerInput of [offer,'三颗七十行吗？','三颗七十灵石能卖吗？','七十收不收？','便宜些行不行？','老板，回气丹怎么卖？','我只问价，不买。']){
    const s=createPlanDTurnSession(data,{playerInput})
    const ref=row(show(s,[goods])).ref
    const purchase={step:2,currency:-70,items:[{action:'获得',ref,quantity:3}],reason:'掌柜同意，立即成交'}
    assert.match(reject(s,purchase),/议价|询价/)
    assert.match(reject(s,{...purchase,currency:0}),/议价|询价/)
    assert.match(reject(s,{step:2,currency:-70,reason:purchase.reason}),/议价|询价/)
  }
  for(const playerInput of ['成交，三颗七十灵石，全买了。',offer+' 他若点头就买下三颗。','我付七十灵石买下三颗，再问他山门怎么走？','问宗门收不收徒，顺手付七十灵石买下三颗。']){
    const s=createPlanDTurnSession(data,{playerInput})
    const ref=row(show(s,[goods])).ref,n=bag(s).灵石
    const purchase={step:2,currency:-70,items:[{action:'获得',ref,quantity:3}],reason:'谈妥成交'}
    const r=send(s,'change_assets',purchase)
    assert.deepEqual(send(s,'change_assets',purchase),r)
    assert.equal(bag(s).灵石,n-70)
  }
})
test('仅还价时交接也不能越过工具写成已付款，可保留商家接受报价，正文和核验共用未交割事实',()=>{
  const input='老板，三颗我全要了，七十卖不卖？'
  const s=createPlanDTurnSession(data,{playerInput:input})
  const hand=(summary,extra={})=>s.execPlannerTool('submit_plan_handoff',{
    elapsedSeconds:0,scene:{},beats:[{order:1,summary}],stopAt:'等玩家回应',...extra
  })
  assert.match(s.buildPlanningUserMessage(),/尚未交割钱物/)
  const ok='摊主答应以七十灵石成交三颗回气丹，尚未付款。'
  assert.match(hand('沈青舟数出七十枚灵石递过去，摊主收下，把三颗回气丹交到他手里。').error,/删去/)
  assert.match(hand(ok,{factsLocked:['钱货两清']}).error,/删去/)
  assert.match(hand(ok,{stopAt:'玩家已付清货款'}).error,/删去/)
  assert.ok(hand(ok).accepted)
  assert.match(s.buildSettlementUserMessage(ok),/尚未交割钱物/)
  assert.match(s.getGeminiBriefText(),/尚未交割钱物/)
  const yes=createPlanDTurnSession(data,{playerInput:input+' 你若同意我就买下三颗，付七十枚灵石。'})
  assert.doesNotMatch(yes.buildPlanningUserMessage(),/尚未交割钱物/)
})
test('条件购买中明确付款七十时不能擅自按八十成交，无交割回执不能宣称已付款',()=>{
  for(const amount of ['七十','70']){
    const playerInput='掌柜，三颗七十卖不卖？你若同意我就买下三颗，付'+amount+'枚灵石。'
    const s=createPlanDTurnSession(data,{playerInput})
    const start=bag(s).灵石
    const hand=summary=>s.execPlannerTool('submit_plan_handoff',{scene:{},elapsedSeconds:0,
      beats:[{order:1,summary}],stopAt:'等玩家发话'})
    assert.match(hand('掌柜嫌低，沈青舟付八十灵石，取走三颗回气丹。').error,/70 灵石/)
    const ref=row(show(s,[{...herb,quote:30}])).ref
    const args={step:2,reason:'已成交',items:[{action:'获得',ref,quantity:3}]}
    assert.match(reject(s,{...args,currency:-80}),/70 灵石/)
    assert.match(reject(s,{step:2,reason:'单独付款',currency:-70}),/70 灵石/)
    send(s,'change_assets',{...args,currency:-70})
    assert.equal(bag(s).灵石,start-70)
    assert.match(reject(s,{...args,step:3,currency:-70}),/重复/)
    const mixed=createPlanDTurnSession(data,{playerInput:playerInput+'再去隔壁茶馆，付五枚灵石。'})
    assert.doesNotMatch(mixed.buildPlanningUserMessage(),/玩家只同意/)
  }
})
test('直接发送商铺面板原文只在成交时整单交割。复核逐项数量、余额、重试和旧引用',()=>{
  const s=session(),panels=[],items=[],cart=new Map()
  for(const step of [1,2]){
    const r=show(s,Array.from({length:12},(_,i)=>({
      form:'杂物',name:'木牌'+step+'-'+i,quantity:2,quote:i%2+1
    })),step)
    for(const row of r.result.背包.明细){
      items.push({row,max:2})
      cart.set(row.ref,items.length%2?1:2)
    }
    panels.push(s.getStats().panelsById[r.panelId])
  }
  const order=展示清单.order(items,cart),text=展示清单.revise('',[],order.lines).value
  const make=(playerInput=text,previousStat)=>createPlanDTurnSession(data,{playerInput,previousStat,recentPanels:panels})
  const mode=s=>Object.keys(s.plannerTools.find(t=>t.function.name==='change_assets').function.parameters.properties)
  const t=make(),start=bag(t).灵石
  assert.deepEqual(mode(t),['step'])
  assert.ok(mode(make(text+'\n先问问能打折吗？')).includes('currency'))
  assert.ok(mode(make(text.replace('木牌','铜牌'))).includes('currency'))
  assert.ok(mode(make(text.replace('1 份','3 份'))).includes('currency'))
  assert.ok(mode(make(text+'\n'+order.lines[0].text)).includes('currency'))
  assert.match(reject(t,{step:1,currency:-1}),/currency/)
  const hand=summary=>({elapsedSeconds:0,scene:{},beats:[{order:1,summary}],stopAt:'等玩家回应'})
  assert.match(t.execPlannerTool('submit_plan_handoff',hand('摊主收下灵石，钱货两清。')).error,/未交割/)
  const wait=make()
  send(wait,'submit_plan_handoff',hand('掌柜正在盘点，请稍等。'))
  assert.equal(bag(wait).灵石,start)
  const r=send(t,'change_assets',{step:1})
  assert.deepEqual(send(t,'change_assets',{step:1}),r)
  assert.equal(order.total,60)
  assert.equal(bag(t).灵石,start-order.total)
  assert.deepEqual(state(t).展示已取,Object.fromEntries(cart))
  assert.match(reject(t,{step:2}),/重复购买/)
  assert.ok(mode(make(text,state(t))).includes('currency'))
  const poor=state(s)
  poor.人物[who].持有.灵石=order.total-1
  assert.match(reject(make(text,poor),{step:1}),/不足/)
})
test('按标价购买 24 项时每批只结算本批小计，错收整单不扣款也不核销展示',()=>{
  const s=session(),panels=[],rows=[]
  for(const step of [1,2]){
    const r=show(s,Array.from({length:12},(_,i)=>({
      form:'杂物',name:'玉牌'+step+'-'+i,quantity:2,quote:2
    })),step)
    rows.push(...r.result.背包.明细)
    panels.push(s.getStats().panelsById[r.panelId])
  }
  const selection=rows.map(x=>'我想购买「'+x.定义.名称+'」1 份【展示 '+x.ref+'】。').join('\n')
  const make=text=>createPlanDTurnSession(data,{playerInput:selection+'\n'+text,recentPanels:panels})
  const t=make('我决定按标价一次付清。'),start=bag(t).灵石
  for(const step of [1,2]){
    const items=rows.slice((step-1)*12,step*12).map(x=>({action:'获得',ref:x.ref}))
    const args={step,reason:'付清货款',items}
    for(const currency of [-48,0,24])assert.match(reject(t,{...args,currency}),/currency=-24/)
    send(t,'change_assets',{...args,currency:-24})
    assert.equal(bag(t).灵石,start-step*24)
  }
  assert.equal(Object.keys(state(t).展示已取).length,24)
  const qty={...buy(rows[0].ref),items:[{ref:rows[0].ref,action:'获得',quantity:2}]}
  assert.match(reject(make('照价付款。'),qty),/currency=-4/)
  for(const text of ['双方商定三枚灵石成交。','不按原价，两份只收三枚。','按标价打折，两份三枚成交。']){
    const deal=make(text)
    send(deal,'change_assets',{...qty,currency:-3})
    assert.equal(bag(deal).灵石,start-3)
  }
})
test('展示不入库，按当前候选跨楼成交，改价不改属性，回档恢复，重试和二次领取都不复制',()=>{
  const s=session(),before=state(s),a=show(s,[sword,herb]),x=row(a)
  assert.deepEqual(state(s),before)
  const save=commit(s,[a]),m=msg(save)
  assert.ok(!Object.values(save.finalSave.物品库).some(v=>v.名称==='寒渊剑'))
  const branch=()=>session(save.finalSave,最近展示([m]),3)
  const t=branch()
  assert.ok(t.buildPlanningUserMessage().includes(x.ref))
  const gold=bag(t).灵石
  assert.match(reject(t,{...buy(x.ref),currency:-gold-1}),/不足/)
  const b=send(t,'change_assets',buy(x.ref))
  assert.deepEqual(send(t,'change_assets',buy(x.ref)),b)
  assert.equal(bag(t).灵石,gold-25)
  assert.deepEqual(state(t).物品库[row(b).物品ID],x.定义)
  reject(t,buy(x.ref,2))
  const next=commit(t,[b])
  reject(session(next.finalSave,最近展示([m,msg(next)]),5),buy(x.ref))
  send(branch(),'change_assets',buy(x.ref))
  m.swipe_id=1
  reject(branch(),buy(x.ref))
  m.swipe_id=0
  const filler=Array.from({length:12},()=>msg(next))
  assert.equal(最近展示([m,...filler]).length,0)
  reject(session(save.finalSave,[]),buy(x.ref))
})
test('临时转保留、部分提取、超量回滚，领取完清理；旧楼快照不改',()=>{
  const s=session(),a=show(s,[herb]),c=commit(s,[a]),ref=row(a).ref
  const t=session(c.finalSave,最近展示([msg(c)]),3)
  const b=show(t,[{ref,storage:'保留'}])
  const saved=commit(t,[b]),u=session(saved.finalSave,[],5)
  const r=send(u,'change_assets',{step:1,reason:'先领两份',items:[{ref,action:'获得',quantity:2}]})
  const v=session(commit(u,[r]).finalSave,[],7)
  assert.equal(bag(v).物品[row(r).物品ID],2)
  reject(v,{...buy(ref),items:[{ref,action:'获得',quantity:2},{ref,action:'获得'}]})
  const end=send(v,'change_assets',{step:1,reason:'领完',items:[{ref,action:'获得',quantity:2}]})
  assert.equal(bag(v).物品[row(r).物品ID],4)
  assert.equal(commit(v,[end]).finalSave.保留展示,undefined)
  assert.equal(c.panels[a.panelId].data.条目[0].剩余,4)
})
test('实际 NPC 必须持有，钱物双向转移，纯灵石收支、伪造字段与越权校验',()=>{
  const s=session(),a=send(s,'generate_item',{form:'装备',realm:'筑基',quality:'玄',subtype:'刀剑',step:1,origin:'任务奖励'})
  const id=row(a).装备ID,before=bag(s).灵石,other=bag(s,npc).灵石
  const sell={step:2,reason:'以剑换钱',currency:1,npcName:npc,items:[{action:'失去',kind:'装备',id}]}
  reject(s,{...sell,currency:other+1})
  send(s,'change_assets',sell)
  const r=show(s,[{npcName:npc,kind:'装备',id}],3)
  reject(s,buy(row(r).ref,4))
  send(s,'change_assets',{...buy(row(r).ref,4),npcName:npc,currency:-1})
  assert.ok(bag(s).装备[id]&&!bag(s,npc).装备[id])
  assert.equal(bag(s).灵石,before)
  assert.equal(bag(s,npc).灵石,other)
  send(s,'change_assets',{step:5,reason:'租金',currency:-3})
  send(s,'change_assets',{step:6,reason:'任务赏金',currency:8})
  assert.equal(bag(s).灵石,before+5)
  reject(s,{step:7,reason:'越权',currency:2,余额:123})
  reject(s,{step:7,reason:'场外',currency:2,npcName:'陌生人'})
})
test('物品卡转义，点击只填草稿并保留原输入',()=>{
  const s=session(),a=show(s,[{...sword,description:'<img src=x onerror=foo>'}]),c=commit(s,[a])
  const root={}
  renderProseWithBattlePanels(root,'开盒。<panel id="1"/>','',1,c.panels)
  assert.match(root.innerHTML,/寒渊剑/)
  const trusted=RemakeIcons.icon(c.panels[1].data.条目[0].定义,{size:34})
  assert.deepEqual(root.innerHTML.match(/<img\b[^>]*>/gi),[trusted])
  assert.match(root.innerHTML,/<p>&lt;img src=x onerror=foo&gt;<\/p>/)
  assert.doesNotMatch(root.innerHTML.replace(trusted,''),/<img/i)
  let click
  const input={value:'先问价',dispatchEvent(){},focus(){}}
  const original=structuredClone(c)
  绑定展示({querySelectorAll:()=>[{dataset:{itemRef:row(a).ref,itemIntent:row(a).意图},addEventListener:(e,fn)=>click=fn}]},c.panels,()=>input)
  click();click()
  assert.ok(input.value.startsWith('先问价')&&input.value.split(row(a).ref).length===2)
  assert.deepEqual(c,original)
})

test('换物时只记净差额，同一轮丢失第二件则买卖双方均不变',()=>{
  const s=session(),a=show(s,[herb])
  const old=send(s,'generate_item',{step:2,form:'杂物',name:'旧信',origin:'探索'})
  const id=row(old).物品ID,ref=row(a).ref
  const items=[{ref,action:'获得',quantity:2},{action:'失去',kind:'物品',id}]
  const args={step:3,reason:'以物易物另收差价',currency:10,items}
  const gold=bag(s).灵石
  reject(s,{...args,items:[...items,items[1]]})
  const r=send(s,'change_assets',args)
  assert.equal(bag(s).灵石,gold+10)
  assert.equal(bag(s).物品[id],undefined)
  assert.equal(bag(s).物品[row(r).物品ID],2)
})
test('议价期间生成定义可以，假借探索发货或从背包工具收货不行',()=>{
  const s=createPlanDTurnSession(data,{playerInput:'三颗七十卖不卖？'})
  const def={step:1,name:'回气丹',form:'丹药',realm:'炼气',quality:'黄'}
  send(s,'generate_item',def)
  const before=state(s),id=Object.keys(before.物品库).find(k=>before.物品库[k].名称==='回气丹')
  assert.ok(id)
  assert.match(s.execPlannerTool('generate_item',{...def,step:2,origin:'探索',quantity:3}).error,/议价/)
  assert.match(s.execPlannerTool('manage_inventory',{step:2,actions:[{op:'获得',id,origin:'探索'}]}).error,/议价/)
  assert.deepEqual(state(s),before)
})
test('灵石交给在场人物时不可漏填收款人，补齐后双边只入账一次。查物品不公开私产余额',()=>{
  const s=createPlanDTurnSession(data,{playerInput:'这一百枚灵石你先拿着，替我在外山寻个清静的小院。'})
  const before=bag(s).灵石,other=bag(s,npc).灵石
  const q=send(s,'inspect_inventory',{npcName:npc,kind:'物品',search:'灵石'}).result
  assert.equal(q.灵石,undefined)
  assert.match(q.说明,/余额/)
  const a={step:1,currency:-100,reason:'托韩映雪在外山寻租清静小院，先交一百枚灵石'}
  assert.match(reject(s,a),/npcName/)
  assert.match(reject(s,{...a,reason:'交给对方先代管'}),/npcName/)
  const transfer={...a,npcName:npc}
  assert.deepEqual(send(s,'change_assets',transfer),send(s,'change_assets',transfer))
  assert.equal(bag(s).灵石,before-100)
  assert.equal(bag(s,npc).灵石,other+100)
  const t=createPlanDTurnSession(data,{playerInput:'我听韩映雪的，向客栈付三枚房费。'})
  send(t,'change_assets',{step:1,currency:-3,reason:'按韩映雪的建议支付客栈房费'})
  assert.equal(bag(t,npc).灵石,other)
})
test('未交付的临时货样不占物品库，正式保留可以解除',()=>{
  const s=session(),a=show(s,[{...herb,storage:'保留'}]),ref=row(a).ref
  const t=session(commit(s,[a]).finalSave,[],3)
  const b=show(t,[{ref,storage:'临时'}])
  const c=commit(t,[b])
  assert.equal(c.finalSave.保留展示,undefined)
  reject(session(c.finalSave,[],5),buy(ref))
  send(session(c.finalSave,最近展示([msg(c)]),5),'change_assets',buy(ref))
})

test('同楼同一展示引用先询问后购买，点击各自按钮匹配实际意图',()=>{
  const s=session(),a=show(s,[{form:'筑基丹',intent:'询问',storage:'保留'}]),ref=row(a).ref
  const b=show(s,[{ref,quote:200,intent:'购买'}],2)
  const c=commit(s,[a,b])
  const input={value:'',focus(){},dispatchEvent(){}}
  for(const itemIntent of ['购买','询问']){
    const root={}
    renderProseWithBattlePanels(root,'<panel id="1"/><panel id="2"/>','',1,c.panels)
    const html=root.innerHTML
    assert.ok(html.includes('data-item-intent="'+itemIntent+'"'))
    const btn={dataset:{itemRef:ref,itemIntent},addEventListener(name,fn){this.click=fn}}
    绑定展示({querySelectorAll:()=>[btn]},c.panels,()=>input)
    btn.click()
    assert.ok(input.value.startsWith('我想'+itemIntent))
    input.value=''
  }
})

test('穿戴或绑定的 NPC 私物只能询问，不可承诺出售或发奖，闲置实例可交割',()=>{
  for(const mode of ['穿戴','绑定','空闲']){
    const pre=state(session()),p=pre.人物[npc],id=p.战斗配装.装备栏.上装
    pre.presentNpcIds=[p.人物ID]
    if(mode!=='穿戴') delete p.战斗配装.装备栏.上装
    if(mode==='绑定') p.持有.装备[id].本源ID='器灵'
    const s=session(pre),item={kind:'装备',id,npcName:npc}
    show(s,[{...item,intent:'询问'}])
    const allow=mode==='空闲'
    const sale=s.execPlannerTool('show_items',{step:2,scene:'商议',items:[{...item,quote:10}]})
    assert.equal(sale.accepted,allow,sale.error)
    const title='试剑', t=session(pre)
    const q=t.execPlannerTool('manage_quest',{step:1,title,op:'接取',npcName:npc,
      terms:{goal:'试剑',delivery:'当面回答',rewards:[{kind:'装备',id}]}})
    assert.equal(q.accepted,allow,q.error)
    if(allow){
      send(t,'manage_quest',{step:2,title,op:'达成',progress:'试毕'})
      send(t,'manage_quest',{step:3,title,op:'交付',npcName:npc})
    }
  }
})
