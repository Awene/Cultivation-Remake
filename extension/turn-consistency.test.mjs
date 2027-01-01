import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { companionQuestion } from './cultivation-remake/src/turn-encounters.mjs'
import { replyScope,checkReplyScope,answerFacts,recentPayments } from './cultivation-remake/src/turn-answers.mjs'
import { createTurnConsistency } from './cultivation-remake/src/turn-consistency.mjs'
import { createPlanDTurnSession } from './cultivation-remake/src/slice-session.mjs'

const read=k=>JSON.parse(fs.readFileSync(new URL('./cultivation-remake/data/'+k+'.json',import.meta.url)))
const data={rawGraph:read('fanjie_graph'),loreDomains:read('lore_domains'),hanPreset:read('preset_han'),hanLore:read('lore_han')}
const hero='沈青舟',client='韩映雪',han='npc_fj_04_002'
const title='云舟信物'
const order='我和韩映雪约定，替她寻回银龙纹铜符，她给我七枚灵石。我正式接受这项任务，尚未交付。'
const collect='我捡起两枚均名为「铜符」的信物。一枚刻银龙纹，另一枚刻赤凤纹。'
const give='我只把银龙纹铜符交给韩映雪，保留赤凤纹铜符，她照约付我七枚灵石，委托已经结清。'
const accept={step:1,title,op:'接取',npcName:client,terms:{goal:'寻回银龙纹铜符',delivery:'交还银龙纹铜符',currency:7}}
const make=(playerInput,previousStat,options)=>createPlanDTurnSession(data,{playerInput,previousStat,...options})
const run=(s,name,args)=>{
  const r=s.execPlannerTool(name,args)
  assert.ok(r.accepted,r.error)
  return r
}
function handoff(s,summary='继续。',ids=[han]){
  const panels=Object.keys(s.getStats().panelsById).filter(k=>/^\d+$/.test(k))
  return s.execPlannerTool('submit_plan_handoff',{elapsedSeconds:0,scene:{presentNpcIds:ids},
    refs:{characters:ids.map(id=>({id})),events:[]},stopAt:'等待回应',
    beats:(panels.length?panels:[null]).map((panelId,i)=>({order:i+1,summary,...(panelId?{panelId}:{})}))})
}
function finish(s,text){
  const plan=handoff(s)
  assert.ok(plan.accepted,plan.error)
  s.buildSettlementUserMessage(text)
  const r=s.execSettlementTool('submit_settlement',{verdict:'OK'})
  assert.equal(r.action,'READY_TO_COMMIT',JSON.stringify(r))
  return JSON.parse(JSON.stringify(s.getCommitCandidate()))
}
const item=(step,description,name='铜符')=>({step,name,description,origin:'探索',form:'杂物'})
function acquired(){
  const s=make(order)
  run(s,'manage_quest',accept)
  const first=finish(s,'你接下了委托。')
  const t=make(collect,first.finalSave)
  const ids=['银龙纹','赤凤纹'].map((mark,i)=>run(t,'generate_item',item(i+1,mark)).result.背包.明细[0].物品ID)
  const second=finish(t,'你拾起银龙纹与赤凤纹两枚铜符。')
  return {ids,second}
}

test('另一个系统只登记自己的动作凭据。失败不入账，归档不复制快照或工具参数，恢复后继续核对',()=>{
  const rules=[{
    id:'example',
    capture:step=>step.units,
    plan:({expected},rows)=>{
      const units=rows.reduce((a,b)=>a+b,0)
      if(units!==expected)throw Error('未完成')
      return {units}
    },
    check:({units},{save})=>assert.equal(save.count,units)
  },{id:'reject',capture:({blocked})=>{if(blocked)throw Error('不可执行')},plan(){}}]
  const s=createTurnConsistency(rules)
  assert.throws(()=>s.record({units:2,blocked:true}),/不可执行/)
  assert.throws(()=>s.plan({expected:2}),/未完成/)
  s.record({units:2,freeText:'这部分不进存档'})
  s.plan({expected:2})
  const copy=JSON.parse(JSON.stringify(s.export()))
  assert.deepEqual(copy.rows,[{id:'example',value:{units:2}}])
  const restored=createTurnConsistency(rules,copy)
  copy.rows[0].value.units=99
  restored.verify('check',{save:{count:2}})
  assert.throws(()=>restored.verify('check',{save:{count:99}}))
  assert.throws(()=>createTurnConsistency([],copy),/内核不能核对/)
})

test('未做行动不能靠规划自述、面板、记忆补齐。误操作退回同一步',()=>{
  const s=make(order)
  run(s,'inspect_quests',{})
  assert.match(handoff(s).error,/manage_quest/)
  assert.equal(s.execPlannerTool('manage_quest',{...accept,terms:{...accept.terms,currency:9}}).accepted,false)
  assert.ok(!s.getStats().panelsById[1])
  const receipt=run(s,'manage_quest',accept)
  assert.deepEqual(run(s,'manage_quest',accept),receipt)
  assert.equal(finish(s,'你接受了这项任务。').finalSave.历练[title].灵石,7)
  const t=make('去看看。')
  assert.match(handoff(t,'你接下委托。').error,/manage_quest/)
  assert.match(handoff(t,'你与对方交手两轮。').error,/advance_battle/)
  assert.throws(()=>t.getCommitCandidate(),/尚未通过/)
})

test('交接前识别给同名物添前缀、漏一枚、重复登记、只建定义未实际持有',()=>{
  const s=make(collect)
  assert.match(s.execPlannerTool('generate_item',item(1,'银龙纹','银龙纹铜符')).error,/description/)
  const first=run(s,'generate_item',item(1,'银龙纹'))
  assert.deepEqual(first,run(s,'generate_item',item(1,'银龙纹')))
  const retry=handoff(s)
  assert.match(retry.error,/物品 ID/)
  assert.match(retry.下一步,/generate_item .*"step":2.*赤凤纹.*origin/)
  assert.doesNotMatch(retry.下一步,/银龙纹/)
  assert.equal(first.result.下一步,retry.下一步)
  assert.equal(s.execPlannerTool('generate_item',item(2,'银龙纹')).accepted,false)
  run(s,'generate_item',item(2,'赤凤纹'))
  const c=finish(s,'你捡起两枚铜符。')
  assert.equal(Object.values(c.finalSave.物品库).filter(x=>x.名称==='铜符').length,2)
  const t=make(collect)
  for(const [i,m] of ['银龙纹','赤凤纹'].entries()){
    const args=item(i+1,m)
    delete args.origin
    run(t,'generate_item',args)
  }
  assert.match(handoff(t).error,/物品 ID/)
  assert.match(handoff(t).下一步,/manage_inventory.*id=/)
  assert.doesNotMatch(make('如果'+collect).buildPlanningUserMessage(),/待入包/)
})

test('同名异物按委托目标和前后持有人校验。交错及收件人不符均可在原步纠正',()=>{
  const {ids:[a,b],second}=acquired()
  const t=make(give,second.finalSave)
  const pay=step=>({step,op:'交付',title,npcName:client})
  const move=id=>({step:2,actions:[{op:'交给',kind:'物品',id,npcName:client}]})
  run(t,'manage_quest',{step:1,title,op:'达成',progress:'已经找回。'})
  assert.equal(t.execPlannerTool('manage_inventory',move(b)).accepted,false)
  assert.equal(t.execPlannerTool('manage_quest',{...pay(2),npcName:'厉无常'}).accepted,false)
  run(t,'manage_inventory',move(a))
  run(t,'manage_quest',pay(3))
  const c=finish(t,'你交出银龙纹铜符，收下七枚灵石。')
  const people=c.finalSave.人物
  assert.equal(people[client].持有.物品[a],1)
  assert.equal(people[hero].持有.物品[b],1)
  assert.equal(people[hero].持有.灵石-second.finalSave.人物[hero].持有.灵石,7)
  assert.equal(people[client].持有.灵石-second.finalSave.人物[client].持有.灵石,-7)
  assert.equal(c.panels[3].exchange.clientId,han)
  const question='我问韩映雪上回交给她什么，自己留下什么？只回忆，不重复结算。'
  const q=make(question,c.finalSave,{previousPanels:c.panels})
  const old=make(question,c.finalSave,{previousPanels:c.panels})
  assert.match(handoff(old,'委托已经结清。',[]).error,/原委托人/)
  assert.equal(handoff(old,'委托已经结清。').accepted,true)
  old.buildSettlementUserMessage('此前你结清了委托，交出银龙纹，保留赤凤纹。')
  assert.equal(old.execSettlementTool('submit_settlement',{verdict:'OK'}).accepted,true)
  assert.deepEqual(old.getCommitCandidate().finalSave.人物[hero].持有,c.finalSave.人物[hero].持有)
  assert.ok(handoff(q).accepted)
  assert.match(q.getGeminiBriefText(),/交出银龙纹，自留赤凤纹/)
  const draft=JSON.parse(JSON.stringify(q.exportRecoveryDraft({rawProse:'她只说收到了银龙纹铜符。'})))
  const retry=make('',c.finalSave,{restoredDraft:draft})
  retry.buildSettlementUserMessage(draft.rawProse)
  assert.equal(retry.execSettlementTool('submit_settlement',{verdict:'OK'}).action,'PAUSE_HARD_CONFLICT')
  assert.equal(retry.getCommitCandidate().action,'PAUSE_HARD_CONFLICT')
  const other=make(question,c.finalSave)
  assert.ok(handoff(other).accepted)
  assert.doesNotMatch(other.getGeminiBriefText(),/上次交割/)
})

test('仅重试结算时仍使用首次通过规划的数量和归属，不能把损坏的暂存副本当依据',()=>{
  const s=make(collect)
  const id=run(s,'generate_item',item(1,'银龙纹')).result.背包.明细[0].物品ID
  run(s,'generate_item',item(2,'赤凤纹'))
  assert.ok(handoff(s).accepted)
  const draft=JSON.parse(JSON.stringify(s.exportRecoveryDraft({rawProse:'你捡起两枚铜符。'})))
  draft.stagedSave.人物[hero].持有.物品[id]++
  const retry=make('',null,{restoredDraft:draft})
  retry.buildSettlementUserMessage(draft.rawProse)
  const result=retry.execSettlementTool('submit_settlement',{verdict:'OK'})
  assert.equal(result.accepted,false)
  assert.match(result.errors[0].reason,/同名物品/)
  assert.throws(()=>retry.getCommitCandidate(),/尚未通过/)
})

test('未知人仅问路、提议切磋、拒绝接取、传言、假设、回忆或中途取消不自动认定已经成功',()=>{
  for(const input of ['我第一次遇见渔翁，只问路。','我向他提议切磋，等他答复。','暂不接下这份委托。',
    '我听说你接下了委托。','如果我接下委托，会怎样？','我回忆上次交手一轮的得失。','我本打算接下委托，后来放弃了。',
    '我问：“我接下委托，你就出手吗？”','我想知道为何要收两件同名之物。']){
    const s=make(input)
    const c=finish(s,'你原地停留，等候韩映雪回应。')
    assert.ok(!c.finalSave.历练)
  }
})

test('追问只引用当前候选实收，校验失败不回退到别的候选。旁听者、纠正记录和未授权秘密不进入简报',async()=>{
  const sw=(amount,swipe)=>({stat_data:{},remake_meta:{commitVersion:'v',statHash:'s',floor:0,swipe,panels:{1:{payment:{id:han,amount}}}}})
  const chat=[{swipe_id:1,variables:[sw(8,0),sw(12,1)]}]
  assert.deepEqual(await recentPayments(chat,()=>true),[[{id:han,amount:12}]])
  assert.deepEqual(await recentPayments(chat,()=>false),[])
  const entry={status:'active',knownBy:['player',han],quote:'口令是白鹭归舟。'}
  const ctx={initial:{人物:{韩映雪:{人物ID:han},路人:{人物ID:'other'}}},present:[han],mem:{archive:{events:[entry]}},history:()=>[]}
  const ask=()=>answerFacts('请说出当时的口令。',ctx)
  const payments={...ctx,history:()=>[[{id:han,amount:12},{id:'other',amount:7}]]}
  assert.equal(answerFacts('我问路人收了多少？',payments),undefined)
  assert.equal(answerFacts('我问韩映雪和路人各收了多少？',payments),undefined)
  assert.equal(answerFacts('我问路人收了多少？',{...payments,present:[han,'other']}).payments[0].amount,7)
  assert.equal(ask().phrase.value,'白鹭归舟')
  ctx.present.push('other')
  assert.equal(ask(),undefined)
  entry.type='秘密'
  entry.knownBy.push('other')
  assert.equal(ask().phrase.value,'白鹭归舟')
  entry.knownBy.pop()
  ctx.present.pop()
  assert.equal(ask(),undefined)
  entry.status='corrected'
  assert.equal(ask(),undefined)
  entry.status='active'
  entry.knownBy=[han]
  assert.equal(ask(),undefined)
})

test('未取得实物时接下的私人委托，唯一特征绑定实际 ID，原子过户与付酬，可幂等重试',()=>{
  const {ids:[a,b],second}=acquired()
  const t=make(give,second.finalSave)
  assert.match(t.buildPlanningUserMessage(),/自动交物/)
  const done=run(t,'manage_quest',{step:1,title,op:'达成',progress:'已找到铜符。'})
  assert.match(done.result.下一步,/交付/)
  const args={step:2,op:'交付',title,npcName:client}
  const payment=run(t,'manage_quest',args)
  assert.deepEqual(run(t,'manage_quest',args),payment)
  const c=finish(t,'你把银龙纹铜符交还韩映雪，收下七枚灵石。')
  assert.equal(c.finalSave.委托结案[title],'已结清')
  assert.deepEqual(c.panels[2].exchange.pairs[0].ids,[a,b])
  const p=c.finalSave.人物
  assert.equal(p[client].持有.物品[a],1)
  assert.ok(!p[hero].持有.物品[a])
  assert.equal(p[hero].持有.物品[b],1)
  assert.equal(p[hero].持有.灵石-second.finalSave.人物[hero].持有.灵石,7)
  assert.equal(p[client].持有.灵石-second.finalSave.人物[client].持有.灵石,-7)
})
test('交付物有歧义、受领人错位或无法支付时，不能只领钱，失败不占用物品与步骤',()=>{
  const {ids:[a,b],second}=acquired()
  for(const kind of ['wrong','ambiguous','poor']){
    const saved=structuredClone(second.finalSave)
    if(kind==='poor')saved.人物[client].持有.灵石=0
    if(kind==='ambiguous')saved.物品库[b].描述='另一个银龙纹'
    const t=make(kind==='wrong'?give.replace('交给韩映雪','交给厉无常'):give,saved)
    run(t,'manage_quest',{step:1,title,op:'达成',progress:'查验。'})
    const before=t.exportRecoveryDraft().stagedSave
    const res=t.execPlannerTool('manage_quest',{step:2,title,op:'交付',npcName:client})
    assert.equal(res.accepted,false,kind)
    assert.deepEqual(t.exportRecoveryDraft().stagedSave,before)
    assert.equal(before.人物[hero].持有.物品[a],1)
    assert.equal(before.历练[title].状态,'待结算')
  }
})

test('收件人有歧义、纯物名、否定或假设不能触发代交',()=>{
  const {ids:[id],second}=acquired()
  const saved=structuredClone(second.finalSave)
  const auto=text=>/自动交物/.test(make(text,saved).buildPlanningUserMessage())
  assert.ok(auto(give))
  for(const text of ['如果'+give,give.replace('我只把','我不想把'),give.replace('银龙纹','')])assert.equal(auto(text),false)
  saved.presentNpcIds.push('npc_enemy_li')
  assert.equal(auto(give.replace(client,'店主')),false)
  saved.物品库[id].描述='铜符'
  assert.equal(auto(give),false)
})

test('普通初见同时误报引文、精选和进出场时一并反馈，未修正的每道核验仍然生效',()=>{
  const t=make('我在门边等着。')
  const {id}=run(t,'prepare_character',{create:{姓名:'卢七',L:1}}).result
  assert.ok(handoff(t,'卢七开口',[id]).accepted)
  const spoken='我是卢七。',quote='卢七点了点头。'
  t.buildSettlementUserMessage('“'+spoken+'”'+quote)
  const proposal={verdict:'OK',appearanceReviews:[{id,quote:spoken}],
    memoryOps:{addEvents:[{type:'见闻',summary:'两人在药铺门前见面。',participants:['player',id],knownBy:['player',id],keywords:['药铺']}],milestones:[{npcId:id,newEvent:1}]},
    presenceReviews:[{id,status:'在场',quote}]}
  const before=structuredClone(proposal)
  const submit=()=>t.execSettlementTool('submit_settlement',proposal)
  const first=submit()
  assert.equal(first.errors[0].path,'appearanceReviews')
  assert.ok(first.hint.includes(quote))
  assert.match(first.hint,/milestones\[0\].*presenceReviews\[0\]/)
  assert.deepEqual(proposal,before)
  proposal.appearanceReviews[0].quote=quote
  const second=submit()
  assert.equal(second.errors[0].path,'memoryOps.milestones')
  assert.match(second.hint,/presenceReviews\[0\]/)
  delete proposal.memoryOps.milestones
  const third=submit()
  assert.equal(third.errors[0].path,'presenceReviews')
  assert.ok(third.exhausted)
  assert.throws(()=>t.getCommitCandidate(),/尚未通过结算核验/)
})

test('初见纠错分别核实两人，不把同一句自我介绍反复当作登场证据',()=>{
  const t=make('我在门边听来人说话。')
  const ids=['卢七','周六'].map(姓名=>run(t,'prepare_character',{create:{姓名,L:1}}).result.id)
  assert.ok(handoff(t,'两人进门',ids).accepted)
  const spoken='我是卢七，这是我弟弟周六。'
  const lines=['卢七扶住门框，抬眼看你。','被搀着的周六点了点头。']
  t.buildSettlementUserMessage('“'+spoken+'”\n<panel id="1"/>\n'+lines.join('\n'))
  const submit=quotes=>t.execSettlementTool('submit_settlement',{verdict:'OK',appearanceReviews:ids.map((id,i)=>({id,quote:quotes[i]}))})
  const rejected=submit([spoken,spoken])
  assert.equal(rejected.accepted,false)
  assert.match(rejected.errors[0].reason,/登场引文/)
  assert.ok(!rejected.hint.includes(spoken))
  for(const [i,id] of ids.entries())assert.ok(rejected.hint.includes(id+' '+JSON.stringify(lines[i])),rejected.hint)
  assert.throws(()=>t.getCommitCandidate(),/尚未通过结算核验/)
  assert.equal(submit(lines).action,'READY_TO_COMMIT')
  const actors=t.getCommitCandidate().finalSave.人物
  assert.equal(actors.卢七.人物ID,ids[0])
  assert.equal(actors.周六.人物ID,ids[1])
})

test('转述、仅对白、姓名相近和跨面板都不提供初见候选',async()=>{
  const {evidenceHint}=await import('./cultivation-remake/src/quote-evidence.mjs')
  const drafts=[{name:'卢七娘',id:'npc_10'},{name:'卢七',id:'npc_1'}]
  const errors=[{path:'appearanceReviews',reason:'找不到登场原句 npc_1'}]
  for(const text of ['「卢七在门口等你。」','听说卢七来过。','卢七娘走到门前。','卢<panel id="2"/>七走来。','卢七的徒弟走来。']){
    const hint=evidenceHint(errors,drafts,[],text,{},[],{人物:{}})
    assert.match(hint,/核对 npc_1 /)
    assert.doesNotMatch(hint,/原句仅供|npc_10/)
  }
})

test('核验只还原唯一排版差异，存入原文，重试保持输入与初见字段权限',()=>{
  const t=make('我向提灯的卢七问好。')
  const {id}=run(t,'prepare_character',{create:{姓名:'卢七',L:1}}).result
  assert.ok(handoff(t,'卢七问好',[id]).accepted)
  const line='卢七提灯道：“山里风大，留神。”'
  t.buildSettlementUserMessage(line)
  const submit=a=>t.execSettlementTool('submit_settlement',a)
  const event={type:'见闻',summary:'卢七提灯向主角问好并叮嘱小心。',participants:[id,'player'],knownBy:[id,'player'],keywords:['提灯'],quote:'卢七提灯道:"山里风大,留神。"'}
  const attempt={verdict:'OK',appearanceReviews:[{id,quote:'卢七提灯道：“山里无风，留神。”'}],memoryOps:{addEvents:[event]}}
  const failed=submit(attempt)
  assert.equal(failed.accepted,false)
  assert.ok(failed.hint.includes('山里风大'))
  attempt.appearanceReviews[0].quote='卢七 提灯道：「山里风大，留神。」'
  attempt.appearanceReviews[0].fields={clothing:'山里风大'}
  const locked=submit(attempt)
  assert.equal(locked.accepted,false)
  assert.match(locked.hint,/fields.clothing/)
  delete attempt.appearanceReviews[0].fields
  const prev=structuredClone(attempt)
  const res=submit(attempt)
  assert.equal(res.action,'READY_TO_COMMIT',JSON.stringify(res))
  assert.deepEqual(attempt,prev)
  assert.equal(res.autoRepairs.filter(x=>x.includes('原文排版还原')).length,2)
  assert.equal(t.getCommitCandidate().memoryDelta.newEvents[0].quote,line)
})

test('重复、数字改变、改写、跨面板、跨段、词间空格不予对齐',async()=>{
  const {alignEvidence}=await import('./cultivation-remake/src/quote-evidence.mjs')
  for(const [prose,quote] of [
    ['他提灯，进门。他提灯，进门。','他提灯,进门。'],
    ['付了十枚灵石。','付了七枚灵石。'],['没有再见到她。','又见到她。'],
    ['他提灯<panel id="1"/>进门。','他提灯进门。'],['他提灯\n\n进门。','他提灯进门。'],
    ['共付1 2枚灵石。','共付12枚灵石。'],['他提灯，进门。','他提灯进门。']
  ])assert.equal(alignEvidence({appearanceReviews:[{quote}]},prose).repairs.length,0)
})

test('发给核验的字段随当前请求收窄，重开草稿和并行会话都不改公共工具表',()=>{
  const tool=t=>t.settlementTools().find(x=>x.function.name==='submit_settlement').function.parameters.properties
  const alone=make('我看看雪。')
  assert.ok(handoff(alone).accepted)
  assert.equal(tool(alone).appearanceReviews.maxItems,0)
  const t=make('我向守门人齐七问好。')
  const {id}=run(t,'prepare_character',{create:{姓名:'齐七',L:1}}).result
  assert.ok(handoff(t,'齐七问好',[id]).accepted)
  const props=tool(t).appearanceReviews.items.properties
  assert.deepEqual(props.id.enum,[id])
  assert.ok(!props.fields?.properties.clothing)
  assert.equal(tool(alone).appearanceReviews.maxItems,0)
  const restored=make('',undefined,{restoredDraft:JSON.parse(JSON.stringify(t.exportRecoveryDraft({rawProse:'齐七问好。'})))})
  assert.deepEqual(tool(restored).appearanceReviews,tool(t).appearanceReviews)
})

test('一次列出多处非原句补档，不代删、不放行，也不丢失合法的摘录',async()=>{
  const {evidenceHint}=await import('./cultivation-remake/src/quote-evidence.mjs')
  const id='npc_example'
  const hint=evidenceHint([{path:'appearanceReviews',reason:'补录只可逐字摘录正文 '+id}],
    [{id}],[{id,fields:['appearance','personality','background']}],'他面有伤痕。',
    {appearanceReviews:[{id,fields:{appearance:'面有伤痕',personality:'傲慢',background:'世家子弟'}}]})
  assert.match(hint,/fields.personality、fields.background/)
  assert.doesNotMatch(hint,/fields.appearance|傲慢/)
})

test('无前楼的初见误填路人接续、原地交谈误填到场，原工具退回且只提示撤掉多报项',()=>{
  const t=make('我问韩映雪山路好走吗？')
  const bad=t.execPlannerTool('prepare_character',{create:{姓名:'杜七',L:1},
    fromPrevious:{quote:'杜七经过。',interaction:'我问'}})
  assert.equal(bad.accepted,false)
  assert.match(bad.error,/省略 fromPrevious/)
  assert.ok(handoff(t).accepted)
  t.buildSettlementUserMessage('韩映雪应了一声。')
  const r=t.execSettlementTool('submit_settlement',{verdict:'OK',presenceReviews:[{id:han,status:'在场',quote:'韩映雪应了一声。'}]})
  assert.equal(r.accepted,false)
  assert.match(r.hint,/presenceReviews.*\[\]/)
  assert.ok(t.execSettlementTool('submit_settlement',{verdict:'OK',presenceReviews:[]}).accepted)
  assert.ok(t.getCommitCandidate().finalSave.presentNpcIds.includes(han))
})

test('后续回合不能用新记忆摘要扩大旧秘密的知情范围，保留原事件的合法追加通道',async()=>{
  const {checkPrivateMemory}=await import('./cultivation-remake/src/turn-messages.mjs')
  const archive={events:[{id:'a',type:'秘密',knownBy:['player',han],status:'active',summary:'口令是雁过南山。'}]}
  const delta={newEvents:[{summary:'有人记下雁过南山。',knownBy:['player','npc_enemy_li']}]}
  assert.throws(()=>checkPrivateMemory(archive,delta),/新旁听者/)
  checkPrivateMemory(archive,{...delta,updatedEvents:[{id:'a',addKnownBy:['npc_enemy_li'],quote:'我向厉无常转述了原来的口令。'}]})
  archive.events[0].status='corrected'
  checkPrivateMemory(archive,delta)
})

test('物名边界、相似纹样和描述套话不能代替完整指定特征。仅持相似物也不能过户',()=>{
  const {ids:[a,b],second}=acquired()
  const saved=structuredClone(second.finalSave)
  saved.物品库[b].描述='金龙纹铜符'
  delete saved.人物[hero].持有.物品[a]
  const wrong=make(give,saved)
  assert.doesNotMatch(wrong.buildPlanningUserMessage(),/自动交物/)
  run(wrong,'manage_quest',{step:1,title,op:'达成',progress:'查验。'})
  const r=wrong.execPlannerTool('manage_inventory',{step:2,actions:[{op:'交给',kind:'物品',id:b,npcName:client}]})
  assert.equal(r.accepted,false)
  assert.match(r.error,/指定交付特征/)
  const t=make(give.replace('把银龙纹','把刻有银龙纹的那枚'),second.finalSave)
  assert.match(t.buildPlanningUserMessage(),/自动交物/)
})

test('只询问点名随行，规划和正文取同一份归属，不需要战报，不能只复述名字',()=>{
  const t=make('我只想知道乘风和藏雪各是什么，分别跟着谁。别叫它们出来。')
  assert.match(t.buildPlanningUserMessage(),/主角的灵兽「乘风」.*厉无常的傀儡「藏雪」/)
  const plan=handoff(t,'两人说起各自的随行。',[han,'npc_enemy_li'])
  assert.ok(plan.accepted,plan.error)
  assert.match(t.getGeminiBriefText(),/逐一说明类别与主人/)
  t.buildSettlementUserMessage('乘风和藏雪都在原地。')
  assert.match(t.storyConflict(),/随行/)
  t.buildSettlementUserMessage('乘风是厉无常的灵兽，藏雪是你的傀儡。')
  assert.match(t.storyConflict(),/主人/)
  t.buildSettlementUserMessage('乘风是你的灵兽，藏雪是厉无常的傀儡。')
  assert.ok(!t.storyConflict())
})

test('未点名、未持有、缺席或在场配置重名时不披露随行，询问后确实切磋仍走战报',()=>{
  const pet=(id,qty)=>({人物ID:id,出战配置:{类别:'灵兽',名称:'青羽'},持有:{灵兽:{青羽:{数量:qty}}}})
  const ask='我只想知道青羽是什么，跟着谁。'
  const saved={人物:{甲:pet('a',1),乙:pet('b',1),丙:pet('c',0)}}
  const request=(present,input=ask)=>companionQuestion(saved,hero,present,input)
  for(const ids of [[],['c'],['a','b']])assert.equal(request(ids),undefined)
  assert.equal(request(['a'],ask.replace('青羽','它')),undefined)
  assert.deepEqual(request(['a']).rows,[{name:'青羽',owner:'甲',kind:'灵兽'}])
  assert.equal(request(['a'],ask+'然后放出青羽切磋一轮。').ask,false)
})

test('答复范围先排除被否定的要求，保留同时要求回答的两种口令',()=>{
  assert.deepEqual(replyScope('只问各自私下的暗号，不是共同接头语。'),{separate:true,common:false})
  assert.deepEqual(replyScope('请说出我们共同的口令，不提私下谈话。'),{separate:false,common:true})
  assert.deepEqual(replyScope('各自私下复述，随后说出大家的接头暗号。'),{separate:true,common:true})
  assert.deepEqual(replyScope('只说收了多少，别提暗号。'),{separate:false,common:false})
})
test('历史选中候选异步读回时拒绝换候选、旧版本回填及损坏的压缩收据',async()=>{
  const {packJSON}=await import('./cultivation-remake/src/history.mjs')
  const {stateHash}=await import('./cultivation-remake/src/snapshot.mjs')
  const slot={stat_data:{检验:42},remake_meta:{commitVersion:'saved',floor:0,swipe:0,panels:{1:{payment:{id:han,amount:9}}}}}
  slot.remake_meta.statHash=stateHash(slot)
  const cold={remake_gzip:await packJSON(JSON.stringify(slot.stat_data)),remake_meta:slot.remake_meta}
  const chat=[{variables:[cold]}]
  const valid=(v,state)=>stateHash({...v,stat_data:state})===v.remake_meta.statHash
  const a=recentPayments(chat,valid)
  chat[0].swipe_id=1
  await assert.rejects(a,/候选已改变/)
  chat[0].swipe_id=0
  const data=await recentPayments(chat,valid)
  assert.equal(data[0][0].amount,9)
  data[0][0].amount=12
  assert.equal(cold.remake_meta.panels[1].payment.amount,9)
  assert.equal(cold.stat_data,undefined)
  chat[0].variables[0]={...cold,remake_gzip:await packJSON('{"检验":43}')}
  await assert.rejects(recentPayments(chat,valid),/压缩存档/)
  chat[0].variables[0]={...cold,remake_expired:true}
  assert.deepEqual(await recentPayments(chat,valid),[])
})

test('交割退回用当前待结算状态、原委托人和下一步号，缺面板或重排不重做动作',()=>{
  const {second}=acquired()
  const t=make(give,second.finalSave)
  const done={step:1,title,op:'达成',progress:'查验。'}
  run(t,'manage_quest',done)
  const pay={step:2,op:'交付',title,npcName:client}
  for(const r of [handoff(t),t.execPlannerTool('manage_quest',{...pay,step:1}),
      t.execPlannerTool('manage_quest',{...pay,npcName:'厉无常'})]){
    assert.equal(r.accepted,false)
    assert.ok(r.下一步.includes(JSON.stringify(pay)),JSON.stringify(r))
  }
  run(t,'manage_quest',pay)
  const paid=t.exportRecoveryDraft().stagedSave
  for(const ids of [['1'],['2','1'],['1','1','2'],['1','3']]){
    const r=t.execPlannerTool('submit_plan_handoff',{elapsedSeconds:0,stopAt:'结束',
      beats:ids.map((panelId,i)=>({order:i+1,summary:'按约交割',panelId}))})
    assert.equal(r.accepted,false)
    assert.deepEqual(r.panelIds,['1','2'])
    assert.match(r.下一步,/1·历练.*待结算.*2·历练.*已结清/)
    assert.deepEqual(t.exportRecoveryDraft().stagedSave,paid)
  }
  assert.ok(handoff(t).accepted)
})
test('报酬不足时保留待结算并如实交接，禁止单独交货后宣称未能交付',()=>{
  const {ids:[id],second}=acquired(),saved=second.finalSave
  saved.人物[client].持有.灵石=2
  const t=make(give,saved)
  const done={step:1,title,op:'达成',progress:'查验。'}
  const r=run(t,'manage_quest',done)
  assert.match(r.result.下一步,/不足以支付约定的7枚/)
  const failed=t.execPlannerTool('manage_quest',{step:2,op:'交付',title,npcName:client})
  assert.equal(failed.accepted,false)
  assert.doesNotMatch(failed.下一步,/manage_quest|2枚/)
  assert.equal(handoff(t,'出资不足，未能交付。').accepted,true)
  const p=t.exportRecoveryDraft().stagedSave
  assert.equal(p.人物[hero].持有.物品[id],1)
  assert.equal(p.历练[title].状态,'待结算')
  const other=make(give,saved)
  run(other,'manage_quest',done)
  run(other,'manage_inventory',{step:2,actions:[{op:'交给',kind:'物品',id,npcName:client}]})
  assert.match(handoff(other,'未能交付。').error,/只交货/)
})

test('明确排除的口令只查对应的有效知情范围，不向报错泄露原词，不把普通叙述当成答复',()=>{
  const entry={status:'active',type:'秘密',knownBy:['player',han],quote:'暗号是山中雪。'}
  const mem={archive:{events:[entry]}}
  const scope={allowed:['雪落清潭'],ids:[han,'other']}
  const input='只问大家的共同暗号，不提私下谈话。'
  const text='她说出山中雪。'
  const verify=overrides=>checkReplyScope({text,input,mem,...overrides},scope)
  assert.throws(()=>verify(),e=>e.message.includes('私密口令')&&!e.message.includes('山中雪'))
  verify({text:'山道上仍有山中雪。'})
  verify({input:'先复述私下口令，再回答共同暗号。'})
  entry.knownBy=['player','absent']
  verify()
  entry.knownBy=['player',han]
  entry.status='corrected'
  verify()
})
