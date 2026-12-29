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
import { renderProseWithBattlePanels } from './cultivation-remake/src/host-tt.mjs'
const sword={form:'装备',realm:'筑基',quality:'玄',subtype:'刀剑',name:'寒渊剑',keywords:['冻结'],quote:431}
const herb={form:'素材',realm:'筑基',quality:'玄',element:'木',name:'青芝叶',quantity:4}
const show=(s,items,step=1)=>send(s,'show_items',{step,scene:'万宝阁',items})
const row=r=>r.result.背包.明细[0]
const buy=(ref,step=1)=>({step,reason:'议定成交',currency:-25,items:[{action:'获得',ref}]})
const msg=c=>({variables:[{remake_meta:{panels:c.panels,commitVersion:c.commitVersion}}]})
const reject=(s,args)=>{const before=state(s),r=s.execPlannerTool('change_assets',args);assert.equal(r.accepted,false);assert.deepEqual(state(s),before);return r.error}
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
