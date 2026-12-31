import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {atomicCommit} from './cultivation-remake/lib/settlement/mvu-commit.mjs'
import {createPlanDTurnSession,PLAN_D_SETTLEMENT_TOOLS} from './cultivation-remake/src/slice-session.mjs'

const read=k=>JSON.parse(readFileSync(new URL('./cultivation-remake/data/'+k+'.json',import.meta.url),'utf8'))
const data={rawGraph:read('fanjie_graph'),loreDomains:read('lore_domains'),hanPreset:read('preset_han'),hanLore:read('lore_han')}
const who='沈青舟'
const session=opts=>createPlanDTurnSession(data,opts)
const state=s=>s.exportRecoveryDraft().stagedSave
const initial=state(session())
const player=save=>save.人物[who]
const view=s=>player(state(s))
const final=s=>structuredClone(s.getCommitCandidate().finalSave)
const accept=r=>{assert.ok(r.accepted,r.error||JSON.stringify(r.errors));return r}
const settle=(s,fields={})=>s.execSettlementTool('submit_settlement',{verdict:'OK',...fields})
const command=(s,step,kind,target,options={})=>s.execPlannerTool('remove_companion',{step,kind,target,...options})
const beast={kind:'灵兽',target:'乘风'}
const puppet={kind:'傀儡',target:'藏雪'}
const input='我放生乘风，再把藏雪拆掉。'
const prose='你放生了乘风。你把藏雪拆掉了。'
function start(n=1){
  const save=structuredClone(initial),u=save.人物.厉无常.持有.傀儡.藏雪
  delete save.人物.厉无常.持有.傀儡.藏雪
  u.数量=n
  delete u.生产特长
  player(save).持有.傀儡={藏雪:u}
  player(save).出战配置={类别:'灵兽',名称:'乘风'}
  return save
}
function handoff(s,ids=[],text=prose){
  const presentNpcIds=s.exportRecoveryDraft().presence.present
  accept(s.execPlannerTool('submit_plan_handoff',{elapsedSeconds:0,scene:{presentNpcIds},refs:{characters:presentNpcIds.map(id=>({id,fields:[]}))},
    beats:(ids.length?ids:[null]).map((id,i)=>({order:i+1,summary:'确认随行去留',...(id&&{panelId:id})})),stopAt:'原地等候'}))
  return s.buildSettlementUserMessage(text)
}

test('玩家放生和拆除即刻生效，查询包括非生产傀儡。回执不重放、不产出，跨楼不复生',()=>{
  assert.ok(!PLAN_D_SETTLEMENT_TOOLS.some(t=>t.function.name==='remove_companion'))
  const before=start(),s=session({previousStat:before,playerInput:input})
  assert.equal(accept(s.execPlannerTool('inspect_crafting',{})).傀儡[0].名称,'藏雪')
  const r=accept(command(s,1,'灵兽','乘风'))
  assert.deepEqual(command(s,1,'灵兽','乘风'),r)
  assert.equal(r.result.elapsedSeconds,0)
  assert.equal(view(s).出战配置,undefined)
  assert.equal(command(s,2,'灵兽','乘风').accepted,false)
  const x=accept(command(s,2,'傀儡','藏雪'))
  assert.deepEqual(view(s).持有.物品,player(before).持有.物品)
  assert.equal(view(s).持有.灵石,player(before).持有.灵石)
  assert.deepEqual(state(s).野生灵兽,before.野生灵兽)
  assert.deepEqual(state(s).无主傀儡,before.无主傀儡)
  assert.equal(accept(s.execPlannerTool('inspect_crafting',{})).傀儡.length,0)
  const message=handoff(s,[r.panelId,x.panelId])
  assert.match(message,/放生灵兽「乘风」/)
  assert.match(message,/拆除傀儡「藏雪」/)
  accept(settle(s))
  const committed=final(s),next=session({previousStat:committed})
  for(const hero of [player(committed),view(next)]){
    assert.equal(hero.出战配置,undefined)
    assert.deepEqual(hero.持有.灵兽,{})
    assert.deepEqual(hero.持有.傀儡,{})
  }
  assert.ok(player(before).持有.灵兽.乘风)
})
test('集群必须指明成员或整群。保留其他成员损失与出战配置，清空才撤下',()=>{
  const save=start(3),p=player(save)
  p.出战配置={类别:'傀儡',名称:'藏雪'}
  const u=p.持有.傀儡.藏雪
  u.资源池={结构损失:8,灵气损失:3}
  u.个体分布=[{数量:1,结构损失:1,灵气损失:1},{数量:1,结构损失:5,灵气损失:2},{数量:1,结构损失:2,灵气损失:0}]
  const s=session({previousStat:save,playerInput:'拆掉藏雪第二具，再把藏雪余下整群都拆掉。'})
  const before=state(s)
  for(const opts of [{},{index:0},{index:1},{index:4},{index:1,all:true},{npcName:'厉无常',all:true}]){
    assert.equal(command(s,1,'傀儡','藏雪',opts).accepted,false)
  }
  assert.deepEqual(state(s),before)
  const r=accept(command(s,1,'傀儡','藏雪',{index:2}))
  assert.deepEqual(command(s,1,'傀儡','藏雪',{index:2}),r)
  assert.equal(view(s).持有.傀儡.藏雪.数量,2)
  assert.equal(view(s).持有.傀儡.藏雪.资源池.结构损失,3)
  assert.equal(view(s).持有.傀儡.藏雪.资源池.灵气损失,1)
  assert.deepEqual(view(s).出战配置,p.出战配置)
  accept(command(s,2,'傀儡','藏雪',{all:true}))
  assert.equal(view(s).持有.傀儡.藏雪,undefined)
  assert.equal(view(s).出战配置,undefined)
  assert.ok(view(s).持有.灵兽.乘风)
})
test('不处理别人的伙伴、未知类别或战斗中单位，收回仍然保留伙伴',()=>{
  for(const playerInput of ['我收回乘风。','如果放生乘风会怎样？','不要放生乘风。','我在考虑放生乘风。']){
    const trial=session({playerInput})
    assert.equal(command(trial,1,'灵兽','乘风').accepted,false)
    assert.ok(view(trial).持有.灵兽.乘风)
  }
  const s=session({playerInput:input})
  const before=state(s)
  for(const [kind,target] of [['灵兽','藏雪'],['傀儡','藏雪'],['装备','乘风'],['灵兽','toString']]){
    assert.equal(command(s,1,kind,target).accepted,false)
  }
  assert.deepEqual(state(s),before)
  accept(s.execPlannerTool('set_companion',{step:1,kind:'收回'}))
  assert.ok(view(s).持有.灵兽.乘风)
  accept(s.execPlannerTool('create_battle',{battleType:'切磋',participants:[{id:'player',team:1},{id:'npc_enemy_li',team:2}]}))
  assert.equal(command(s,2,'灵兽','乘风').accepted,false)
  assert.ok(view(s).持有.灵兽.乘风)
})

const inspect=(s,section='人物',extra={})=>s.execSettlementTool('inspect_settlement',{section,...extra})
const lookup=(s,key,section,extra)=>accept(inspect(s,section,extra)).entries.find(v=>v.field===key)
const patch=(field,before,after,order,quote,id='player')=>({id,field,before,after,order,quote})
const blood='我以血画符，消耗三点气血。',bloodLine='你以血画符，损失了三点气血。'
const hp=patch('资源池.气血损失',0,3,blood,bloodLine)
function turn(order,quote,previousStat=start()){
  const s=session({previousStat,playerInput:order})
  handoff(s,[],quote)
  return s
}
test('灵石补录区分实际收支、余额、歧义与否定，不能按绝对值反向记账',()=>{
  const save=start()
  player(save).持有.灵石=100
  for(const [line,expected,request=line] of [
    ['将十枚灵石扔进深潭',90],['丢弃十枚灵石',90],['扔掉十枚灵石',90],['扔了十枚灵石',90],
    ['从荷包中数出三枚灵石，掷入深潭，只掷三枚',97,'现在从自己的荷包里数出三枚灵石扔进深潭，只扔三枚'],
    ['收回视线。他垂下左手，从里面摸出三枚灵石，捏在指腹间。他抬起手臂，手腕一扬，将三枚灵石掷进前方的深潭',97,'从自己的荷包里拿出三枚灵石，扔进眼前的深潭，任由它们沉底'],
    ['从荷包里取出三枚灵石，将三枚灵石掷入深潭',undefined,'扔掉十枚灵石'],
    ['从荷包里取出十枚灵石，将三枚灵石掷入深潭',undefined,'扔掉三枚灵石'],
    ['从荷包里取出十枚灵石，将十枚灵石扔进钱袋',undefined,'扔掉十枚灵石'],
    ['借到十枚灵石，将十枚灵石扔进河里',undefined,'扔掉十枚灵石'],
    ['扔掉十枚灵石，将十枚灵石扔进河里',undefined,'扔掉十枚灵石'],
    ['数出十枚灵石，掷入深潭',undefined,'只是数了十枚灵石'],
    ['数出十枚灵石，掷入深潭',undefined,'扔掉三枚灵石'],
    ['数出十枚灵石，扔进钱袋',undefined,'扔掉十枚灵石'],
    ['把十枚灵石掷入自己的储物袋',undefined,'扔掉十枚灵石'],
    ['把十枚灵石扔掉',90],['打赏了十枚灵石',90],['实际支付了十枚灵石',90],
    ['收下十枚灵石',110],['借到十枚灵石',110],['借入十枚灵石',110],['得到了十枚灵石',110],
    ['把十枚灵石放进了自己的钱袋，确认已收款',110],['余额剩余九十枚灵石',90],
    ['支付了灵石',90,'支付十枚灵石'],['支付了八枚灵石买十株草',92,'支付十枚灵石'],
    ['没有丢弃十枚灵石'],['未支付十枚灵石'],['若支付十枚灵石'],['数了十枚灵石'],
    ['支付十枚灵石，又收到十枚灵石'],['支付了灵石',undefined,'收下十枚灵石']
  ]){
    const order='我'+request+'。',quote='你'+line+'。'
    for(const n of new Set([90,97,110,...(expected?[expected]:[])])){
      const s=turn(order,quote,structuredClone(save))
      const result=settle(s,{mvuChanges:[patch('持有.灵石',100,n,order,quote)]})
      assert.equal(result.accepted,n===expected,quote+' → '+n)
      if(result.accepted)assert.equal(player(final(s)).持有.灵石,n)
    }
  }
})
test('第三步单独查看数值，按玩家要求和主线补录不同字段，保留依据并跨楼生效',()=>{
  const order='我把十枚灵石埋进泥里。',quote='你埋下十枚灵石。'
  const s=turn(blood+order,bloodLine+quote)
  const n=view(s).持有.灵石
  assert.equal(lookup(s,'持有.灵石').before,n)
  assert.equal(lookup(s,hp.field).locked,false)
  assert.equal(s.execPlannerTool('inspect_settlement',{}).accepted,false)
  const coin=patch('持有.灵石',n,n-10,order,quote)
  const before=state(s)
  accept(settle(s,{mvuChanges:[hp,coin]}))
  assert.deepEqual(state(s),before)
  const c=s.getCommitCandidate()
  assert.deepEqual(c.fallbackChanges,[hp,coin])
  assert.equal(player(c.finalSave).资源池.气血损失,3)
  const next=session({previousStat:final(s)})
  assert.equal(view(next).持有.灵石,n-10)
  assert.equal(view(next).资源池.气血损失,3)
})
test('第一步已扣后返的同一字段仍锁定，重载草稿与报错重试也不能覆盖，未动的气血仍能补录',()=>{
  const order='再扣五枚灵石。',quote='你又花费五枚灵石。'
  const s=session({previousStat:start(),playerInput:order+blood})
  const n=view(s).持有.灵石
  const ids=[-5,5].map((currency,i)=>accept(s.execPlannerTool('change_assets',{step:i+1,currency,reason:'收付'})).panelId)
  const message=handoff(s,ids,quote+bloodLine)
  assert.ok(message.includes(order+blood))
  assert.equal(view(s).持有.灵石,n)
  const draft=JSON.parse(JSON.stringify(s.exportRecoveryDraft()))
  const r=session({restoredDraft:draft})
  assert.ok(r.buildSettlementUserMessage(quote+bloodLine).includes(order+blood))
  assert.equal(lookup(r,'持有.灵石').locked,true)
  const invalid=settle(r,{mvuChanges:[hp,patch('持有.灵石',n,n-5,order,quote)]})
  assert.equal(invalid.accepted,false)
  assert.match(invalid.errors[0].reason,/锁|结算/)
  assert.equal(lookup(r,hp.field).before,0)
  accept(settle(r,{mvuChanges:[hp]}))
  assert.equal(player(final(r)).持有.灵石,n)
  assert.equal(player(final(r)).资源池.气血损失,3)
})
test('正文已放生与拆除可在第三步补齐，不生成野外单位或材料。整批失败不污染原稿',()=>{
  const s=turn(input,prose),before=state(s)
  const first={...beast,before:1,order:'我放生乘风',quote:'你放生了乘风。'}
  const last={...puppet,before:1,order:'再把藏雪拆掉',quote:'你把藏雪拆掉了。'}
  assert.equal(lookup(s,'持有.灵兽.乘风.描述','随行').count,1)
  assert.equal(settle(s,{companionRemovals:[first,{...last,before:3}]}).accepted,false)
  assert.deepEqual(state(s),before)
  accept(settle(s,{companionRemovals:[first,last]}))
  const hero=player(final(s))
  assert.equal(hero.出战配置,undefined)
  assert.equal(hero.持有.灵兽.乘风,undefined)
  assert.equal(hero.持有.傀儡.藏雪,undefined)
  assert.deepEqual(hero.持有.物品,player(before).持有.物品)
  assert.ok(!final(s).野生灵兽?.乘风)
})
test('集群已在第一步拆掉一具，第三步不能再次拆除同一序号',()=>{
  const order='我拆掉藏雪第二具。',quote='你拆掉了藏雪第二具。'
  const s=session({previousStat:start(3),playerInput:order})
  const r=accept(command(s,1,'傀儡','藏雪',{index:2}))
  handoff(s,[r.panelId],quote)
  assert.equal(lookup(s,'持有.傀儡.藏雪.描述','随行').locked,true)
  const invalid=settle(s,{companionRemovals:[{...puppet,before:2,index:2,order,quote}]})
  assert.equal(invalid.accepted,false)
  accept(settle(s))
  assert.equal(player(final(s)).持有.傀儡.藏雪.数量,2)
})
test('不接受无关数值、错误方向、过期原值、非法路径、重复字段、伪造原话或单纯设想',()=>{
  const s=session({previousStat:start(),playerInput:blood,maxSettlementAttempts:15})
  handoff(s,[],bloodLine)
  for(const extra of [{after:44},{after:-1},{before:1},{after:1.5},{field:'持有.灵石',before:9832,after:9829},
    {field:'__proto__.污染'},{field:'修炼进度.大境界'},{quote:'你少了3点气血。'},{order:'我消耗三点气血。'},{id:'npc_enemy_li'}]){
    assert.equal(settle(s,{mvuChanges:[{...hp,...extra}]}).accepted,false,JSON.stringify(extra))
  }
  assert.equal(settle(s,{mvuChanges:[hp,hp]}).accepted,false)
  assert.equal(settle(s,{持有:{灵石:0}}).accepted,false)
  assert.equal(settle(s,{rawNumericPatches:{气血:3}}).accepted,false)
  assert.equal({}.污染,undefined)
  accept(settle(s,{mvuChanges:[hp]}))
  const t=turn('如果我放生乘风呢？','你并未放生乘风。')
  assert.equal(settle(t,{companionRemovals:[{...beast,before:1,order:'我放生乘风',quote:'你并未放生乘风。'}]}).accepted,false)
  accept(settle(t))
  assert.ok(player(final(t)).持有.灵兽.乘风)
})
test('允许更新玩家随行描述、修炼进度和技艺，禁止致死及未经授权的未知值',()=>{
  const lines=['我用灵砂给乘风染羽。','我燃掉修为，修炼进度降至0。','我领悟了炼丹，炼丹提高了三点。']
  const prose=lines.map(line=>line.replace('我','你'))
  const s=turn(lines.join(''),prose.join(''))
  const desc=lookup(s,'持有.灵兽.乘风.描述','随行')
  const skill=lookup(s,'技艺.生产类.炼丹','技艺')
  assert.equal(skill.before,0)
  accept(settle(s,{mvuChanges:[
    patch(desc.field,desc.before,'用灵砂给乘风染羽',lines[0],prose[0]),
    patch('修炼进度.修炼进度',1,0,lines[1],prose[1]),
    patch(skill.field,skill.before,3,lines[2],prose[2])
  ]}))
  const hero=player(final(s))
  assert.equal(hero.持有.灵兽.乘风.描述,'用灵砂给乘风染羽')
  assert.equal(hero.修炼进度.修炼进度,0)
  assert.equal(hero.技艺.生产类.炼丹,3)
  const order='我燃烧寿命，寿命减至100岁。',quote='你折寿，寿命减至100岁。'
  const t=turn(order,quote)
  assert.equal(settle(t,{mvuChanges:[patch('寿元.寿命',600,100,order,quote)]}).accepted,false)
  assert.equal(accept(settle(t,{verdict:'HARD_CONFLICT',conflicts:[quote]})).action,'PAUSE_HARD_CONFLICT')
})

test('按玩家要求核对在场 NPC，拒绝无关人员。补录元数据随本楼写入，写回重试不再增减',()=>{
  const previousStat=start(),id='npc_fj_04_002'
  previousStat.presentNpcIds=[id]
  const order='我请韩映雪消耗五点灵气点灯。',quote='韩映雪消耗了五点灵气点灯。'
  const s=turn(order,quote,previousStat)
  const f=lookup(s,'资源池.灵气损失','人物',{id})
  assert.ok(f.上限>5)
  assert.equal(inspect(s,'人物',{id:'npc_enemy_li'}).accepted,false)
  const update=patch(f.field,f.before,f.before+5,order,quote,id)
  accept(settle(s,{mvuChanges:[update]}))
  const c=s.getCommitCandidate()
  const targetGuard={chatId:'test',floor:8,swipe:0,textHash:c.textHash}
  let slot={other:1},written=0
  const store={readTargetMeta:()=>targetGuard,readVariable:()=>slot,
    writeVariable:(i,j,v)=>{slot=v;written++},hasMemoryCommit:()=>true}
  assert.equal(atomicCommit(c,{targetGuard,store}).committed,true)
  assert.equal(atomicCommit(c,{targetGuard,store}).alreadyCommitted,true)
  assert.deepEqual(slot.remake_meta.fallbackChanges,[update])
  assert.equal(slot.other,1)
  assert.equal(written,1)
  assert.equal(slot.stat_data.人物.韩映雪.资源池.灵气损失,f.before+5)
})
test('物品归零清除堆叠、装备完整度归零卸下该件。玩家外貌跨楼供规划与正文使用',()=>{
  const lines=['我毁掉一枚金露护体丹。','我将赤霞玉折扇完整度降至0。','我把头发染成了青色。']
  const quotes=lines.map(x=>x.replace('我','你'))
  const s=turn(lines.join(''),quotes.join(''))
  const [item]=accept(inspect(s,'物品',{search:'金露护体丹'})).entries
  const [gear]=accept(inspect(s,'装备',{search:'赤霞玉折扇'})).entries
  const look='头发染成了青色'
  accept(settle(s,{mvuChanges:[
    patch(item.field,item.before,0,lines[0],quotes[0]),
    patch(gear.field,gear.before,0,lines[1],quotes[1]),
    patch('外貌','',look,lines[2],quotes[2])
  ]}))
  const t=session({previousStat:final(s)})
  assert.equal(view(t).持有.物品[who+'/随身1'],undefined)
  assert.equal(view(t).持有.装备[who+'/武器一'].完整度,0)
  assert.equal(view(t).战斗配装.装备栏.武器一,undefined)
  assert.ok(t.buildPlanningUserMessage().includes(look))
  handoff(t,[],'你停在原地。')
  assert.ok(t.getGeminiBriefText().includes(look))
})
test('主线明示的实际消耗优先，不能按玩家预期强扣，也不能把损耗写成恢复',()=>{
  const order='我愿损失三点气血画符。',quote='你只损失两点气血。'
  const save=start()
  player(save).资源池.气血损失=5
  const s=turn(order,quote,save)
  const propose=after=>settle(s,{mvuChanges:[patch(hp.field,5,after,order,quote)]})
  assert.equal(propose(8).accepted,false)
  assert.equal(propose(3).accepted,false)
  accept(propose(7))
  assert.equal(player(final(s)).资源池.气血损失,7)
})
test('旧草稿没有锁清单时不能绕过锁。正常的叙事提交仍可继续',()=>{
  const s=turn(blood,bloodLine)
  const draft=s.exportRecoveryDraft()
  delete draft.fallbackLocks
  const old=session({restoredDraft:draft})
  old.buildSettlementUserMessage(bloodLine)
  assert.equal(inspect(old).accepted,false)
  assert.equal(settle(old,{mvuChanges:[hp]}).accepted,false)
  accept(settle(old))
  assert.equal(player(final(old)).资源池.气血损失,0)
})

const gearId=who+'/武器一',pillId=who+'/随身1'
const fan='赤霞玉折扇',pill='金露护体丹'
const gearField='持有.装备.'+gearId+'.完整度',pillField='持有.物品.'+pillId
const inventory=(field,op,order,quote,extra={})=>({field,id:'player',op,order,quote,count:1,...extra})
const fanDrop=inventory(gearField,'丢弃','我扔掉赤霞玉折扇。','你扔掉了赤霞玉折扇。')
const rename=inventory(gearField,'改名','我将赤霞玉折扇改名为朝霞。','你将赤霞玉折扇改名为朝霞。',{after:'朝霞'})

test('人物档案保留旧特征，既能新增也能局部替换。新档随下一轮规划和正文传递',()=>{
  const save=start(),p=player(save)
  save.presentNpcIds=['npc_fj_04_002']
  const old=p.外貌='个子高挑，黑发，左耳有一颗痣。'
  const look=save.人物.韩映雪.npc信息.外貌
  const orders=['我把黑发染白。','我将袖口绣上兰花。','我从此变得沉默寡言。']
  const quotes=['你如今一头白发。','你袖口绣着兰花。','你从此沉默寡言。']
  const line='韩映雪的左颊多了一道浅疤。'
  const s=turn(orders.join(''),quotes.join('')+line,save)
  assert.equal(lookup(s,'外貌','档案').before,old)
  assert.equal(lookup(s,'性格','全部',{search:'性格'}).before,'')
  const change={...patch('外貌',old,'一头白发',orders[0],quotes[0]),replace:'黑发'}
  const npcUpdates=[{name:'韩映雪',fields:{外貌:'左颊多了一道浅疤。'},quote:line}]
  assert.equal(settle(s,{npcUpdates,mvuChanges:[{...change,replace:old}]}).accepted,false)
  assert.equal(settle(s,{npcUpdates,mvuChanges:[{...change,replace:'不存在'}]}).accepted,false)
  accept(settle(s,{npcUpdates,mvuChanges:[change,patch('着装','','袖口绣着兰花',orders[1],quotes[1]),
    patch('性格','','沉默寡言',orders[2],quotes[2])]}))
  const next=final(s)
  assert.equal(next.人物.韩映雪.npc信息.外貌,look+'左颊多了一道浅疤。')
  assert.equal(player(next).外貌,old.replace('黑发','一头白发'))
  assert.equal(s.getCommitCandidate().fallbackChanges.find(x=>x.field==='外貌').after,player(next).外貌)
  const t=session({previousStat:next})
  const planning=t.buildPlanningUserMessage()
  handoff(t,[],'韩映雪把浓黑长发染成了银白长发。')
  for(const feature of [player(next).外貌,'袖口绣着兰花','沉默寡言']){
    assert.ok(planning.includes(feature))
    assert.ok(t.getGeminiBriefText().includes(feature))
  }
  accept(settle(t,{npcUpdates:[{name:'韩映雪',fields:{外貌:'银白长发'},replace:{外貌:'浓黑长发'},quote:'韩映雪把浓黑长发染成了银白长发。'}]}))
  assert.equal(final(t).人物.韩映雪.npc信息.外貌,look.replace('浓黑长发','银白长发')+'左颊多了一道浅疤。')
})

test('现有档案只开放指定字段，外观年龄独立于实际年龄，不能自造档案键',()=>{
  const save=start(),id='npc_fj_04_002'
  save.presentNpcIds=[id]
  player(save).寿元.外观年龄=30
  save.人物.韩映雪.npc信息.公开档案={近期打算:'去雪谷',可见身份:'峰主'}
  const order='我让外观年龄降至二十岁。',quote='你外观年龄降至二十岁。'
  const action='我请韩映雪改去东海。',line='韩映雪决定改去东海。'
  const s=turn(order+action,quote+line,save)
  const age=lookup(s,'寿元.外观年龄')
  const path='npc信息.公开档案.近期打算'
  assert.equal(lookup(s,path,'档案',{id}).before,'去雪谷')
  assert.equal(lookup(s,'npc信息.公开档案.可见身份','档案',{id}),undefined)
  const edit={...patch(path,'去雪谷','改去东海',action,line,id),replace:'去雪谷'}
  assert.equal(settle(s,{mvuChanges:[{...edit,field:'npc信息.公开档案.随便写'}]}).accepted,false)
  assert.equal(settle(s,{mvuChanges:[patch('寿元.年龄',228,20,order,quote)]}).accepted,false)
  accept(settle(s,{mvuChanges:[edit,patch(age.field,age.before,20,order,quote)]}))
  assert.equal(final(s).人物.韩映雪.npc信息.公开档案.近期打算,'改去东海')
  assert.equal(player(final(s)).寿元.年龄,228)
  assert.equal(player(final(s)).寿元.外观年龄,20)
})

test('双方明示扔掉穿戴中的装备，空 OK 会被要求重提。补录自动卸下，不产生材料，不改原稿',()=>{
  const s=turn(fanDrop.order,fanDrop.quote),before=state(s)
  const x=lookup(s,gearField,'装备')
  assert.equal(x.slot,'武器一')
  assert.equal(x.count,1)
  assert.equal(x.description,before.物品库[gearId].描述)
  assert.match(settle(s).errors[0].reason,/丢弃/)
  assert.equal(settle(s,{inventoryChanges:[fanDrop,fanDrop]}).accepted,false)
  assert.deepEqual(state(s),before)
  accept(settle(s,{inventoryChanges:[fanDrop]}))
  const next=view(session({previousStat:final(s)}))
  assert.equal(next.战斗配装.装备栏.武器一,undefined)
  assert.equal(next.持有.装备[gearId],undefined)
  assert.deepEqual(next.持有.物品,player(before).持有.物品)
  assert.equal(next.持有.灵石,player(before).持有.灵石)
})

test('装备改名与描述只修改指定实例，保留原槽和词条，其他人同款和原定义不变',()=>{
  const save=start()
  save.人物.韩映雪.持有.装备.另一个实例=structuredClone(player(save).持有.装备[gearId])
  const old=structuredClone(save.物品库[gearId])
  const s=turn(rename.order,rename.quote,save)
  assert.equal(settle(s,{inventoryChanges:[{...rename,after:'新名字'}]}).accepted,false)
  accept(settle(s,{inventoryChanges:[rename]}))
  const next=state(session({previousStat:final(s)}))
  const ref=player(next).持有.装备[gearId].物品ID
  assert.notEqual(ref,gearId)
  assert.deepEqual(next.物品库[ref],{...old,名称:'朝霞'})
  assert.deepEqual(next.物品库[gearId],old)
  assert.equal(next.人物.韩映雪.持有.装备.另一个实例.物品ID,gearId)
  assert.equal(player(next).战斗配装.装备栏.武器一,gearId)
  const desc=inventory(gearField,'描述','我给朝霞的扇柄刻上梅花。','你在朝霞的扇柄刻上梅花。',{after:'扇柄刻上梅花。'})
  const t=turn(desc.order,desc.quote,next)
  accept(settle(t,{inventoryChanges:[desc]}))
  const updated=final(t)
  assert.deepEqual(updated.物品库[player(updated).持有.装备[gearId].物品ID],
    {...old,名称:'朝霞',描述:old.描述+desc.after})
})

test('一叠只改一枚，丢弃数量与原话正文一致，剩下的仍沿用原定义',()=>{
  const save=start()
  player(save).持有.物品[pillId]=4
  const change=inventory(pillField,'改名','我把一枚金露护体丹改名为小金丸。','你把一枚金露护体丹改名为小金丸。',{count:4,after:'小金丸'})
  const s=turn(change.order,change.quote,save)
  assert.equal(settle(s,{inventoryChanges:[{...change,quantity:4}]}).accepted,false)
  accept(settle(s,{inventoryChanges:[change]}))
  const next=final(s)
  const newId=s.getCommitCandidate().fallbackChanges[0].物品ID
  assert.equal(player(next).持有.物品[pillId],3)
  assert.equal(player(next).持有.物品[newId],1)
  assert.deepEqual(next.物品库[newId],{...save.物品库[pillId],名称:'小金丸'})
  const drop=inventory(pillField,'丢弃','我扔掉两枚金露护体丹。','你扔掉两枚金露护体丹。',{count:3,quantity:2})
  const t=turn(drop.order,drop.quote,next)
  assert.equal(settle(t,{inventoryChanges:[{...drop,count:4}]}).accepted,false)
  assert.equal(settle(t,{inventoryChanges:[{...drop,quantity:3}]}).accepted,false)
  accept(settle(t,{inventoryChanges:[drop]}))
  assert.equal(player(final(t)).持有.物品[pillId],1)
  assert.equal(player(final(t)).持有.物品[newId],1)
})

test('否定、询问、借用、同名不清和器灵绑定均不能误删，普通剧情仍可提交',()=>{
  for(const [order,quote] of [['我不要扔掉赤霞玉折扇。','你没有扔掉赤霞玉折扇。'],
    ['我扔掉赤霞玉折扇吗？','你考虑扔掉赤霞玉折扇。'],['我借出赤霞玉折扇。','你借出了赤霞玉折扇。']]){
    const s=turn(order,quote)
    assert.equal(settle(s,{inventoryChanges:[{...fanDrop,order,quote}]}).accepted,false)
    accept(settle(s))
    assert.ok(player(final(s)).持有.装备[gearId])
  }
  for(const bound of [true,false]){
    const save=start(),bag=player(save).持有.装备
    if(bound) bag[gearId].本源ID='器灵/甲'
    else bag.另一把=structuredClone(bag[gearId])
    const s=turn(fanDrop.order,fanDrop.quote,save)
    assert.equal(settle(s,{inventoryChanges:[fanDrop]}).accepted,false)
    assert.deepEqual(view(s).持有.装备,bag)
  }
})

test('第一步卸下又穿回，不能在第三步借改名绕过锁。第一步已丢弃也不会要求重复删除',()=>{
  const s=session({playerInput:rename.order})
  const first=accept(s.execPlannerTool('manage_inventory',{step:1,actions:[
    {op:'卸下',id:gearId},{op:'穿戴',id:gearId,slot:'武器一'}]}))
  handoff(s,[first.panelId],rename.quote)
  assert.equal(lookup(s,gearField,'装备').locked,true)
  assert.equal(settle(s,{inventoryChanges:[rename]}).accepted,false)
  const t=session({playerInput:fanDrop.order})
  const done=accept(t.execPlannerTool('manage_inventory',{step:1,actions:[
    {op:'卸下',id:gearId},{op:'丢弃',id:gearId,kind:'装备'}]}))
  handoff(t,[done.panelId],fanDrop.quote)
  assert.equal(settle(t,{inventoryChanges:[fanDrop]}).accepted,false)
  accept(settle(t))
  assert.equal(player(final(t)).持有.装备[gearId],undefined)
})

test('完整的修订稿只改变一处，新增描述不能夹带正文没有的特征',()=>{
  const save=start(),old=player(save).外貌='高挑，黑发，左耳有痣。'
  const order='我把头发染白。',quote='你已是银发。'
  const s=turn(order,quote,save)
  const good=patch('外貌',old,old.replace('黑发','银发'),order,quote)
  assert.equal(settle(s,{mvuChanges:[{...good,after:'高挑，银发，右耳有痣。'}]}).accepted,false)
  accept(settle(s,{mvuChanges:[good]}))
  assert.equal(player(final(s)).外貌,good.after)
})

test('绑定装备只允许改名和文字，不能损坏本体，原绑定和完整度不变',()=>{
  const save=start()
  player(save).持有.装备[gearId].本源ID='器灵/甲'
  const order='我把赤霞玉折扇完整度降至0。',quote='你把赤霞玉折扇完整度降至0。'
  const s=turn(rename.order+order,rename.quote+quote,save)
  const item=lookup(s,gearField,'装备')
  assert.equal(item.textOnly,true)
  assert.equal(settle(s,{mvuChanges:[patch(gearField,item.before,0,order,quote)]}).accepted,false)
  accept(settle(s,{inventoryChanges:[rename]}))
  const next=final(s),gear=player(next).持有.装备[gearId]
  assert.equal(gear.完整度,100)
  assert.equal(gear.本源ID,'器灵/甲')
  assert.equal(next.物品库[gear.物品ID].名称,'朝霞')
})

test('物品数量补录沿用丢弃校验，单纯提及数量不能扣除。指名 NPC 丢弃只影响本人',()=>{
  const order='我看了一枚金露护体丹。',quote='你看了一枚金露护体丹。'
  const s=turn(order,quote)
  assert.equal(settle(s,{mvuChanges:[patch(pillField,1,0,order,quote)]}).accepted,false)
  accept(settle(s))
  const t=turn('我丢掉一枚金露护体丹。','你丢掉一枚金露护体丹。')
  assert.equal(settle(t).accepted,false)
  accept(settle(t,{mvuChanges:[patch(pillField,1,0,'我丢掉一枚金露护体丹。','你丢掉一枚金露护体丹。')]}))
  assert.equal(player(final(t)).持有.物品[pillId],undefined)
  const save=start(),id='npc_fj_04_002'
  save.presentNpcIds=[id]
  save.人物.韩映雪.持有.物品[pillId]=1
  const change=inventory(pillField,'丢弃','我让韩映雪丢弃一枚金露护体丹。','你见韩映雪丢弃一枚金露护体丹。')
  const u=turn(change.order,change.quote,save)
  assert.equal(settle(u,{inventoryChanges:[change]}).accepted,false)
  accept(settle(u,{inventoryChanges:[{...change,id}]}))
  assert.equal(player(final(u)).持有.物品[pillId],1)
  assert.equal(final(u).人物.韩映雪.持有.物品[pillId],undefined)
})

test('空结算拦截双方明示的同笔交易。补录、重试及已有收据不重复扣款',()=>{
  const order='我支付十枚灵石。',quote='你支付了十枚灵石。'
  const save=start()
  player(save).持有.灵石=100
  const s=turn(order,quote,save)
  assert.equal(settle(s).accepted,false)
  assert.equal(view(s).持有.灵石,100)
  accept(settle(s,{mvuChanges:[patch('持有.灵石',100,90,order,quote)]}))
  assert.equal(player(final(s)).持有.灵石,90)
  for(const q of ['你未支付十枚灵石。','你问能否支付十枚灵石？','他支付了十枚灵石。','你准备支付十枚灵石。'])
    accept(settle(turn(order,q,save)))
  const t=turn('我支付十枚灵石买茶。','你支付了十枚灵石买茶。',save)
  assert.equal(settle(t).accepted,false)
  const u=session({previousStat:save,playerInput:order})
  const receipt=accept(u.execPlannerTool('change_assets',{step:1,currency:-10,reason:'茶钱'}))
  handoff(u,[receipt.panelId],quote)
  accept(settle(u))
  assert.equal(player(final(u)).持有.灵石,90)
})
test('长文中的取出和丢弃仅计一次，群体要求须逐一核对在场范围',()=>{
  const order='我扔掉三枚灵石',quote='你从荷包里取出三枚灵石，将三枚灵石掷入深潭'
  const s=turn(order,'风吹松涛。'.repeat(1500)+quote)
  const n=view(s).持有.灵石
  accept(settle(s,{mvuChanges:[patch('持有.灵石',n,n-3,order,quote)]}))
  assert.equal(player(final(s)).持有.灵石,n-3)
  assert.match(session({playerInput:'同伴们各自去修炼'}).buildPlanningUserMessage(),/逐人核对.*npc_fj_04_002/)
})

test('G14 同一笔十枚尽数扔入，核对原话和正文，拒绝回袋、意向、金额不符及重复扣款',()=>{
  const order='我从荷包取出十枚灵石，端详片刻，把这十枚灵石全扔入深潭'
  const quote='你从荷包里取出十枚灵石，将这十枚灵石扔进深潭'
  for(const [a,b,delta,ok] of [[order,quote,10,true],[order,quote,20,false],
    [order,quote.replace('扔进','全部丢入'),10,true],
    ['我把十枚灵石丢进荷包','你把十枚灵石丢进荷包',10,false],
    ['我把十枚灵石扔回储物袋','你把十枚灵石扔回储物袋',10,false],
    [order,quote.replace('深潭','自己袋中'),10,false],
    [order.replace('全扔','不扔'),quote,10,false],[order.replace('这十','这五'),quote,10,false]]){
    const s=turn(a+'。请写约八千字。','松涛。'.repeat(2600)+b+'。')
    const n=view(s).持有.灵石
    const result=settle(s,{mvuChanges:[patch('持有.灵石',n,n-delta,a,b)]})
    assert.equal(result.accepted,ok,JSON.stringify(result.errors))
  }
})
