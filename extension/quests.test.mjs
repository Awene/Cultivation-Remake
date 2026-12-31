import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { createPlanDTurnSession, PLAN_D_PLANNER_TOOLS } from './cultivation-remake/src/slice-session.mjs'
import { renderProseWithBattlePanels } from './cultivation-remake/src/host-tt.mjs'
import { 加时 } from './cultivation-remake/lib/growth/clock.mjs'
import { 估值 } from './cultivation-remake/lib/economy/value.mjs'
import { 预算 } from './cultivation-remake/lib/balance/prices.mjs'

const read=k=>JSON.parse(fs.readFileSync(new URL('./cultivation-remake/data/'+k+'.json',import.meta.url),'utf8'))
const data={rawGraph:read('fanjie_graph'),loreDomains:read('lore_domains'),hanPreset:read('preset_han'),hanLore:read('lore_han')}
const copy=x=>JSON.parse(JSON.stringify(x))
const session=(previousStat,options={})=>createPlanDTurnSession(data,{previousStat,playerInput:'办理悬赏',...options})
const state=s=>s.exportRecoveryDraft().stagedSave
const bag=(s,name='沈青舟')=>state(s).人物[name].持有
const title='雪谷断桥'
const terms={organization:'飞雪剑脉',goal:'查清山道断桥原因',delivery:'回剑麓外山交差',nodeId:'loc_fj_04_001',currency:100}
const accept={step:1,op:'接取',title,terms}
const done={step:2,op:'达成',title,progress:'查得冰崩痕迹'}
const pay={step:3,op:'交付',title}
function run(s,args,name='manage_quest'){
  const r=s.execPlannerTool(name,args)
  assert.equal(r.accepted,true,r.error)
  return r
}
function reject(s,args,reason){
  const before=state(s)
  const r=s.execPlannerTool('manage_quest',args)
  assert.equal(r.accepted,false)
  assert.match(r.error,reason)
  assert.deepEqual(state(s),before)
}
function handoff(s,elapsedSeconds=0){
  const ids=Object.keys(s.exportRecoveryDraft().panelsById).filter(k=>/^\d+$/.test(k))
  run(s,{elapsedSeconds,scene:{},stopAt:'回禀完毕',
    beats:(ids.length?ids:['']).map((panelId,i)=>({order:i+1,summary:'现场进展',panelId}))},'submit_plan_handoff')
}
function commit(s){
  s.buildSettlementUserMessage('雪谷断桥一事已禀明。')
  const r=s.execSettlementTool('submit_settlement',{verdict:'OK'})
  assert.ok(r.accepted,JSON.stringify(r.errors))
  return copy(s.getCommitCandidate())
}

test('同一分支仅交付一次，跨楼、同一步重试、仅重试结算和切换候选互不串账',()=>{
  for(const name of ['inspect_quests','manage_quest']) assert.ok(PLAN_D_PLANNER_TOOLS.some(t=>t.function.name===name))
  const initial=state(session())
  initial.人物.沈青舟.身份=['飞雪剑脉内门弟子']
  initial.人物.韩映雪.身份=['飞雪剑脉脉主']
  const s=session(initial),gold=bag(s).灵石
  const a=run(s,accept)
  assert.deepEqual(run(s,accept),a)
  reject(s,{...pay,step:2},/尚未达成/)
  run(s,{step:2,op:'推进',title,progress:'抵达桥南'})
  run(s,{...done,step:3})
  assert.equal(bag(s).灵石,gold)
  handoff(s,10)
  assert.match(s.getGeminiBriefText(),/待结算/)
  const first=commit(s)
  assert.equal(first.panels[1].type,'quest')
  assert.match(first.panels[1].data.标题,/进行中/)
  assert.match(first.panels[3].data.标题,/待结算/)
  assert.deepEqual(first.finalSave.人物.韩映雪.身份,initial.人物.韩映雪.身份)
  const t=session(first.finalSave,{floor:2407})
  assert.match(t.buildPlanningUserMessage(),/飞雪剑脉内门弟子/)
  assert.match(t.buildPlanningUserMessage(),/查得冰崩痕迹/)
  reject(t,{...pay,step:1,terms:{...terms,currency:1000}},/条款/)
  const b=run(t,{...pay,step:1})
  assert.deepEqual(run(t,{...pay,step:1}),b)
  assert.equal(bag(t).灵石,gold+100)
  reject(t,{...pay,step:2},/结案/)
  handoff(t)
  const recovered=session(first.finalSave,{restoredDraft:copy(t.exportRecoveryDraft())})
  const saved=commit(recovered).finalSave
  assert.equal(saved.人物.沈青舟.持有.灵石,gold+100)
  assert.equal(saved.历练,undefined)
  const u=session(saved)
  for(const cmd of [accept,{...pay,step:1}]) reject(u,cmd,/结案/)
  assert.deepEqual(run(u,{title},'inspect_quests').result.列表,[{名称:title,状态:'已结清'}])
  const alt=session(first.finalSave,{swipe:1})
  assert.equal(bag(alt).灵石,gold)
  assert.equal(state(alt).历练[title].状态,'待结算')
  run(alt,{...pay,step:1})
  assert.equal(bag(alt).灵石,gold+100)
})

test('只读查询、放弃重接、失败归档、人情不改灵石或身份，面板转义并去重',()=>{
  const s=session(),before=state(s)
  assert.deepEqual(run(s,{},'inspect_quests').result.列表,[])
  assert.deepEqual(state(s),before)
  const offer={...accept,terms:{organization:'剑脉',goal:'巡山',delivery:'回禀',favor:'长老引荐 <img onerror=x>'}}
  run(s,offer)
  reject(s,{...offer,step:2},/已经接取/)
  run(s,{op:'放弃',step:2,title})
  assert.equal(state(s).委托结案,undefined)
  run(s,{...offer,step:3})
  run(s,{...done,step:4})
  run(s,{...pay,step:5})
  assert.deepEqual(state(s).人物,before.人物)
  run(s,{...accept,title:'另一桩',step:6})
  run(s,{op:'失败',step:7,title:'另一桩',progress:'原件已毁'})
  handoff(s)
  const c=commit(s),el={}
  assert.equal(c.finalSave.委托结案.另一桩,'失败')
  renderProseWithBattlePanels(el,'<panel id="5"/><panel id="5"/>','',1,c.panels)
  assert.doesNotMatch(el.innerHTML,/<img/)
  assert.equal(el.innerHTML.split('雪谷断桥 · 已结清').length,2)
})

test('修仙历截止秒可交，普通对话跨期自动归档，长时等待同楼也不可补领',()=>{
  const s=session(),deadline=加时(state(s).时间,10)
  run(s,{...accept,terms:{...terms,deadline}})
  run(s,done)
  handoff(s,10)
  const base=commit(s).finalSave
  assert.equal(base.历练[title].状态,'待结算')
  run(session(base),{...pay,step:1})
  const late=session(base)
  handoff(late,1)
  const c=commit(late)
  assert.equal(c.finalSave.委托结案[title],'逾期')
  assert.match(c.panels.end.data.变化.join(''),/雪谷断桥.*逾期/)
  assert.match(late.getGeminiBriefText(),/逾期/)
  const jump=session(base)
  run(jump,{step:1,mode:'wait',duration:{unit:'日',value:10}},'advance_scene')
  reject(jump,{...pay,step:2},/逾期/)
  assert.equal(run(jump,{title},'inspect_quests').result.列表[0].状态,'逾期')
  handoff(jump)
  assert.equal(commit(jump).finalSave.委托结案[title],'逾期')
})

test('私人委托在场、原人物 ID、库存及双向交割均受校验，付不起时整单回滚',()=>{
  const initial=state(session()),npcName='韩映雪'
  initial.presentNpcIds=[initial.人物[npcName].人物ID]
  initial.人物[npcName].持有.灵石=30
  const s=session(initial),gold=bag(s).灵石
  const id=run(s,{step:1,form:'杂物',name:'断桥拓片',origin:'探索'},'generate_item').result.背包.明细[0].物品ID
  run(s,{...accept,npcName,step:2,terms:{goal:'取拓片',delivery:'亲呈',currency:40,submit:[{kind:'物品',id}]}})
  run(s,{...done,step:3})
  handoff(s)
  const base=commit(s).finalSave
  const p={...pay,step:1,npcName}
  reject(session(base),p,/灵石不足/)
  reject(session(base),{...p,npcName:'厉无常'},/原委托/)
  reject(session({...base,presentNpcIds:[]}),p,/在场/)
  const changed=copy(base)
  changed.历练[title].人物ID='other'
  reject(session(changed),p,/原委托/)
  base.人物[npcName].持有.灵石=45
  const t=session(base)
  run(t,p)
  assert.equal(bag(t).物品[id],undefined)
  assert.equal(bag(t,npcName).物品[id],1)
  assert.equal(bag(t,npcName).灵石,5)
  assert.equal(bag(t).灵石,gold+40)
})

test('组织实物报酬用已登记货样，交物不够、错地点、在途不扣不发',()=>{
  const s=session()
  const item=step=>run(s,{step,form:'杂物',name:step===1?'破碎的剑穗':'丹房信物'},'generate_item').result.背包.明细[0].物品ID
  const id=item(1),prize=item(2)
  run(s,{...accept,step:3,terms:{...terms,submit:[{kind:'物品',id}],rewards:[{kind:'物品',id:prize,quantity:2}]}})
  run(s,{...done,step:4})
  handoff(s)
  const base=commit(s).finalSave
  const t=session(base)
  reject(t,{...pay,step:1},/不足/)
  reject(session({...base,在途:{起点:terms.nodeId}}),{...pay,step:1},/抵达/)
  reject(session({...base,地点:{...base.地点,节点:'loc_fj_04_017'}}),{...pay,step:1},/抵达/)
  run(t,{step:1,actions:[{op:'获得',id,origin:'探索'}]},'manage_inventory')
  run(t,{...pay,step:2})
  assert.equal(bag(t).物品[id],undefined)
  assert.equal(bag(t).物品[prize],2)
})

test('条款校验拒绝空报酬、无效时间、虚构节点、伪装成组织的人物及伪造写入',()=>{
  const s=session()
  reject(s,{...accept,title:'__proto__'},/原名/)
  reject(s,{...accept,terms:{...terms,deadline:{...state(s).时间,月:2,日:30}}},/时间/)
  reject(s,{...accept,terms:{...terms,nodeId:'loc_missing'}},/节点/)
  reject(s,{...accept,terms:{...terms,organization:'韩映雪'}},/私人/)
  reject(s,{...accept,terms:{...terms,completed:true}},/参数/)
  reject(s,{...accept,terms:{organization:'剑脉',goal:'试剑',delivery:'回禀'}},/酬劳/)
})

test('私人装备奖品按实例转手，物品失效时连同灵石回滚，不能靠重复编号翻倍',()=>{
  const s=session(),npcName='韩映雪'
  const id=run(s,{step:1,form:'装备',realm:'筑基',quality:'玄',subtype:'刀剑',name:'青雪剑',origin:'探索'},
    'generate_item').result.背包.明细[0].装备ID
  const entry={kind:'装备',id}
  run(s,{step:2,actions:[{op:'交给',npcName,...entry}]},'manage_inventory')
  const offer={step:3,op:'接取',title,npcName,terms:{goal:'访查山道',delivery:'当面回报',currency:1,rewards:[entry]}}
  reject(s,{...offer,terms:{...offer.terms,rewards:[entry,entry]}},/不可重复/)
  run(s,offer)
  run(s,{...done,step:4})
  handoff(s)
  const base=commit(s).finalSave
  const changed=copy(base)
  delete changed.人物[npcName].持有.装备[id]
  const command={...pay,step:1,npcName}
  reject(session(changed),command,/已变动/)
  const t=session(base)
  run(t,command)
  assert.deepEqual(bag(t).装备[id],base.人物[npcName].持有.装备[id])
  assert.equal(bag(t,npcName).装备[id],undefined)
})

test('交接校验失败不会提前归档，截止到时辰末的委托按实际经过时间失效',()=>{
  const s=session(),{年,月,日,时辰}=state(s).时间
  run(s,{...accept,terms:{...terms,deadline:{年,月,日,时辰}}})
  const before=state(s)
  assert.equal(before.历练[title].截止.秒,7199)
  const r=s.execPlannerTool('submit_plan_handoff',{elapsedSeconds:600,scene:{},beats:[],stopAt:'天晚'})
  assert.equal(r.accepted,false)
  assert.deepEqual(state(s),before)
  handoff(s,600)
  const c=commit(s)
  assert.equal(c.finalSave.委托结案[title],'逾期')
  assert.ok(c.panels.end.data.经过时间)
  assert.equal(c.panels.end.data.变化.filter(x=>x.includes('逾期')).length,1)
})

const sword={form:'装备',realm:'筑基',quality:'玄',name:'归雪剑',subtype:'刀剑',keywords:['吸血']}
const pill={form:'丹药',realm:'筑基',quality:'玄',name:'复元丹',keywords:['回血']}
const offerWith=(...rewards)=>({...accept,terms:{...terms,currency:25,rewards}})

test('报价取任务境界和分期，三档参考及实物估价不生成物品、不占行动、不限制议价',()=>{
  const s=session(),before=state(s)
  const quote=(difficulty,realm='筑基',stage)=>run(s,{difficulty,realm,...(stage&&{stage})},'inspect_quests').result.参考报酬
  assert.deepEqual(['常规','危险','极险'].map(d=>quote(d).参考总额),[100,300,1000])
  assert.equal(quote('危险','筑基','中期').参考总额,475)
  assert.equal(quote('极险','金丹','后期').参考总额,25118)
  assert.equal(quote('常规','凡人').参考总额,1)
  const preview=quote('危险')
  assert.deepEqual(preview.同境单件示例.find(x=>x.类别==='丹药'),{类别:'丹药',品质:'玄',单价:275})
  for(const bad of [{realm:'筑基'},{difficulty:'危险'},{realm:'凡人',stage:'前期',difficulty:'常规'},
    {realm:'元婴',difficulty:'自定'},{realm:'元婴',difficulty:'危险',currency:1}]){
    assert.equal(s.execPlannerTool('inspect_quests',bad).accepted,false)
  }
  assert.deepEqual(state(s),before)
  const r=run(s,offerWith(pill))
  assert.equal(r.panelId,'1')
  assert.equal(r.result.委托.估价.可估价合计,preview.参考总额)
  assert.equal(state(s).历练[title].灵石,25)
  assert.equal(run(session(),offerWith(sword)).result.委托.估价.可估价合计,3325)
})

test('组织新奖品接取时一次生成，预算只加一档，跨楼交付沿用原件，不污染同名普通货样',()=>{
  const s=session(),gold=bag(s).灵石
  const standard=[sword,pill].map((spec,i)=>run(s,{...spec,step:i+1},'generate_item').result.背包.明细[0].物品ID)
  const before=state(s)
  const a={...offerWith(sword,{...pill,quantity:2}),step:3}
  const receipt=run(s,a)
  const accepted=state(s),q=accepted.历练[title]
  const [weapon,medicine]=q.奖品.map(x=>accepted.物品库[x.物品ID])
  assert.deepEqual(Object.keys(q).sort(),['委托方','目标','灵石','奖品','交付','交付节点','状态'].sort())
  assert.deepEqual(accepted.人物,before.人物)
  assert.deepEqual(run(s,a),receipt)
  assert.deepEqual(state(s),accepted)
  assert.equal(receipt.result.委托.估价.可估价合计,25+3300+275*2)
  for(const [i,x] of [weapon,medicine].entries()){
    const original=before.物品库[standard[i]]
    assert.deepEqual(accepted.物品库[standard[i]],original)
    assert.equal(original.制造加成,undefined)
    assert.equal(x.大境界,original.大境界)
    assert.equal(x.品质,original.品质)
    assert.equal(x.制造加成,10)
    assert.equal(估值(x).单价,估值(original).单价*11/10)
  }
  assert.equal(预算({境界:weapon.大境界,品质:weapon.品质,额外百分比:weapon.制造加成}).总额,165)
  assert.ok(parseFloat(weapon.触发效果[0].吸血)>parseFloat(before.物品库[standard[0]].触发效果[0].吸血))
  assert.ok(medicine.效果.恢复气血>before.物品库[standard[1]].效果.恢复气血)
  run(s,{...done,step:4})
  handoff(s)
  const base=commit(s)
  assert.match(base.panels[3].data.变化.join(''),/归雪剑.*玄品.*工艺 \+10%/)
  const t=session(base.finalSave)
  run(t,{...pay,step:1})
  assert.equal(bag(t).灵石,gold+25)
  assert.equal(bag(t).物品[q.奖品[1].物品ID],2)
  assert.equal(Object.values(bag(t).装备).filter(x=>x.物品ID===q.奖品[0].物品ID).length,1)
  for(const x of q.奖品) assert.deepEqual(state(t).物品库[x.物品ID],accepted.物品库[x.物品ID])
  reject(t,{...pay,step:2},/结案/)
})

test('引用已有货样、固定药效、叙述效果和素材不加预算，修为丹复用工艺档位',()=>{
  const s=session()
  const id=run(s,{step:1,...sword},'generate_item').result.背包.明细[0].物品ID
  const prior=state(s).物品库[id]
  const a=offerWith({kind:'装备',id},{form:'筑基丹'},{...pill,keywords:['洗髓丹']},
    {...pill,keywords:['突破加成丹']},{form:'蛊虫',realm:'元婴',quality:'地',storyEffect:'每逢落雨思乡'},
    {form:'素材',realm:'筑基',quality:'玄'},{form:'杂物',name:'信笺'},{...pill,keywords:['修为丹']})
  const price=run(s,{...a,step:2}).result.委托.估价
  const save=state(s)
  assert.deepEqual(save.物品库[id],prior)
  assert.deepEqual(price.奖品.map(x=>x.制造加成),[0,0,0,0,0,0,0,10])
  assert.match(price.说明,/未折价/)
  assert.equal(price.奖品[1].单价,200)
  assert.equal(save.物品库[price.奖品.at(-1).物品ID].效果.增加修为,3.3)
})

test('仅允许组织在接取时按正常生成字段定制，失败不留下半件奖品或任务',()=>{
  const s=session()
  reject(s,offerWith(pill,{...sword,quantity:2}),/装备/)
  reject(s,offerWith(pill,{...sword,quality:undefined}),/quality/)
  reject(s,offerWith({...sword,kind:'装备',id:'物品/1'}),/混用/)
  reject(s,offerWith({...sword,额外百分比:50}),/参数/)
  reject(s,offerWith({...sword,origin:'任务奖励'}),/参数/)
  reject(s,{...accept,npcName:'韩映雪',terms:{goal:'访查',delivery:'面交',rewards:[sword]}},/私人奖品/)
  reject(s,{...accept,terms:{...terms,submit:[sword]}},/缺少/)
  assert.equal(s.execPlannerTool('generate_item',{...sword,step:1,制造加成:10}).accepted,false)
  run(s,accept)
})

test('同名交差只消耗约定实例，另一柄不能抵账',()=>{
  const s=session()
  const ids=[1,2].map(step=>run(s,{step,form:'装备',realm:'筑基',quality:'玄',subtype:'刀剑',name:'青雪剑',origin:'探索'},'generate_item').result.背包.明细[0].装备ID)
  assert.notEqual(ids[0],ids[1])
  run(s,{...accept,step:3,terms:{...terms,goal:'带回青雪剑',submit:[{kind:'装备',id:ids[1]}]}})
  run(s,{...done,step:4})
  handoff(s)
  const base=commit(s).finalSave, missing=copy(base)
  delete missing.人物.沈青舟.持有.装备[ids[1]]
  reject(session(missing),{...pay,step:1},/不足|变动/)
  const t=session(base)
  run(t,{...pay,step:1})
  assert.ok(bag(t).装备[ids[0]])
  assert.equal(bag(t).装备[ids[1]],undefined)
})
