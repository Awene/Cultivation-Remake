import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import {createPlanDTurnSession, PLAN_D_PLANNER_TOOLS} from './cultivation-remake/src/slice-session.mjs'
import {renderProseWithBattlePanels} from './cultivation-remake/src/host-tt.mjs'
import {生成装备} from './cultivation-remake/lib/equipment/generate.mjs'
import {生成功法} from './cultivation-remake/lib/arts/generate.mjs'
import {战外读数,自然恢复周期} from './cultivation-remake/lib/growth/clock.mjs'

const read=name=>JSON.parse(fs.readFileSync(new URL('./cultivation-remake/data/'+name+'.json',import.meta.url),'utf8'))
const data={rawGraph:read('fanjie_graph'),loreDomains:read('lore_domains'),hanPreset:read('preset_han'),hanLore:read('lore_han')}
const reload=x=>JSON.parse(JSON.stringify(x))
const session=opts=>createPlanDTurnSession(data,{playerInput:'在此停留片刻',...opts})
const state=s=>s.exportRecoveryDraft().stagedSave
const plan=(s,seconds,...ids)=>s.execPlannerTool('submit_plan_handoff',{
  elapsedSeconds:seconds, scene:{},stopAt:'到此为止',
  beats:(ids.length?ids:['']).map((panelId,i)=>({order:i+1,summary:'场景'+i,panelId}))
})
const wait={mode:'wait',step:1,duration:{unit:'时辰',value:1}}
const local={mode:'local',step:1,specificPlace:'迎客堂',duration:{unit:'分',value:15}}
const sit={step:1,duration:{unit:'月',value:1}}
const travel={step:1,mode:'travel',method:'御空',nodeId:'loc_fj_04_017'}
const battle={rounds:1}
function openFight(s,ally=false){
  const participants=[{id:'player',team:1},{id:'npc_enemy_li',team:2}]
  if(ally)participants.push({id:'npc_fj_04_002',team:1})
  const result=s.execPlannerTool('create_battle',{battleType:'切磋',participants})
  assert.ok(result.accepted,result.error)
}
function commit(s,prose='一段正文',extra={}) {
  s.buildSettlementUserMessage(prose)
  assert.equal(s.execSettlementTool('submit_settlement',{verdict:'OK',...extra}).accepted,true)
  return reload(s.getCommitCandidate())
}

const check=(s,args)=>s.execPlannerTool('noncombat_check',args)
const barrier={step:1,scene:'破解阵法',realm:'元婴',stage:'前期',difficulty:'寻常'}

test('普通对话、候选切换与显式等待共用恢复余量，跨楼结果与整段一致',()=>{
  const previousStat=state(session()),p=previousStat.人物.沈青舟
  Object.assign(p.资源池,{气血损失:5000,灵气损失:5000,常规状态:[]})
  const s=session({previousStat}),v=战外读数(previousStat,'沈青舟')()
  assert.ok(plan(s,17).accepted)
  const first=commit(s).finalSave
  assert.equal(first.人物.沈青舟.资源池.灵气损失,5000-Math.floor(v.灵气上限*17/86400))
  const t=session({previousStat:first})
  const w=t.execPlannerTool('advance_scene',{mode:'wait',step:1,duration:{unit:'秒',value:7183}})
  assert.ok(w.accepted,w.error)
  assert.ok(plan(t,0,'1').accepted)
  const split=commit(t,'稍作歇息。<panel id="1"/>').finalSave
  const other=session({previousStat})
  assert.ok(other.execPlannerTool('advance_scene',wait).accepted)
  const pool=state(other).人物.沈青舟.资源池
  assert.deepEqual(split.人物.沈青舟.资源池,pool)
  assert.equal(pool.气血损失,5000-Math.floor(v.气血上限/36))
  assert.equal(pool.灵气损失,5000-Math.floor(v.灵气上限/12))
  assert.equal(p.资源池.气血损失,5000)
})

test('战外施术、用药、重试、恢复草稿、面板与下一楼存档只结算一次',()=>{
  assert.ok(PLAN_D_PLANNER_TOOLS.some(t=>t.function.name==='use_item_or_art'))
  const previousStat=state(session()),p=previousStat.人物.沈青舟
  Object.assign(p.资源池,{气血损失:500,灵气损失:300,常规状态:[]})
  p.战斗配装.装备栏={}
  p.运转功法={}
  previousStat.功法库.春雨=生成功法({L:2,Q:0,名称:'春雨诀',类型:'辅助',关键词:['治疗']},{随机:()=>.2}).功法
  p.持有.功法.push('春雨')
  const s=session({previousStat})
  assert.match(s.buildPlanningUserMessage(),/战外辅助功法.*春雨诀/)
  const made=s.execPlannerTool('generate_item',{step:1,realm:'筑基',quality:'凡',form:'丹药',
    keywords:['回血'],origin:'任务奖励',quantity:2,name:'白芷丹'})
  assert.ok(made.accepted,made.error)
  const itemId=made.result.背包.明细[0].物品ID
  const use=args=>s.execPlannerTool('use_item_or_art',args)
  assert.equal(use({step:2,itemId,quantity:2}).accepted,false)
  const a=use({step:2,itemId})
  assert.ok(a.accepted,a.error)
  assert.deepEqual(use({step:2,itemId}),a)
  assert.equal(a.result.战外使用.剩余,1)
  const b=use({step:3,artId:'春雨'})
  assert.ok(b.accepted,b.error)
  assert.deepEqual(use({step:3,artId:'春雨'}),b)
  assert.equal(b.result.elapsedSeconds,0)
  assert.ok(b.result.变化.灵气<0)
  assert.ok(plan(s,0,'1','2','3').accepted)
  assert.match(s.getGeminiBriefText(),/春雨诀/)
  const prose='得药。<panel id="1"/>用药。<panel id="2"/>运功。<panel id="3"/>'
  const restored=session({restoredDraft:reload(s.exportRecoveryDraft({rawProse:prose}))})
  const {finalSave,panels}=commit(restored,prose),el={}
  renderProseWithBattlePanels(el,prose,'',1,panels)
  assert.match(el.innerHTML,/战外使用物品.*白芷丹.*剩余 1.*战外施术.*春雨诀.*消耗灵气/)
  const next=session({previousStat:finalSave}),after=state(next).人物.沈青舟
  assert.equal(after.持有.物品[itemId],1)
  assert.equal(after.资源池.气血损失,500-a.result.变化.气血-b.result.变化.气血)
  assert.equal(after.资源池.灵气损失,300-b.result.变化.灵气)
  assert.ok(next.execPlannerTool('use_item_or_art',{step:1,artId:'春雨'}).accepted)
  assert.ok(next.execPlannerTool('use_item_or_art',{step:2,itemId}).accepted)
  assert.equal(state(next).人物.沈青舟.持有.物品[itemId],undefined)
})

test('对在场 NPC 下毒，普通交谈、离场、跨楼及等待重试共用同一段毒效',()=>{
  const previousStat=state(session())
  previousStat.presentNpcIds=['npc_fj_04_002']
  previousStat.人物.沈青舟.技艺.生产类.医术=10000000
  const target=previousStat.人物.韩映雪
  Object.assign(target.资源池,{气血损失:0,常规状态:[]})
  target.战斗配装.装备栏={}
  target.运转功法={}
  const s=session({previousStat})
  const made=s.execPlannerTool('generate_item',{step:1,realm:'筑基',quality:'凡',form:'毒物',
    keywords:['中毒'],origin:'任务奖励',quantity:1,name:'蚀骨散'})
  assert.ok(made.accepted,made.error)
  const itemId=made.result.背包.明细[0].物品ID
  const args={step:2,itemId,targetName:'韩映雪'}
  const hit=s.execPlannerTool('use_item_or_art',args)
  assert.ok(hit.accepted,hit.error)
  assert.equal(hit.result.战外使用.判定.胜者,'沈青舟')
  assert.deepEqual(s.execPlannerTool('use_item_or_art',args),hit)
  const pool=x=>x.人物.韩映雪.资源池
  assert.equal(pool(state(s)).常规状态[0].层数,7)
  assert.ok(plan(s,2,'1','2').accepted)
  const first=commit(s,'得药。<panel id="1"/>施用。<panel id="2"/>韩映雪告辞离去。',{
    presenceReviews:[{id:'npc_fj_04_002',status:'离场',quote:'韩映雪告辞离去'}]
  }).finalSave
  assert.deepEqual(first.presentNpcIds,[])
  assert.equal(pool(first).气血损失,13)
  assert.equal(pool(first).常规状态[0].层数,5)
  const t=session({previousStat:first})
  const rest={step:1,mode:'wait',duration:{value:58,unit:'秒'}}
  const r=t.execPlannerTool('advance_scene',rest)
  assert.ok(r.accepted,r.error)
  assert.deepEqual(t.execPlannerTool('advance_scene',rest),r)
  assert.doesNotMatch(JSON.stringify(r),/韩映雪|中毒/)
  assert.ok(plan(t,0,'1').accepted)
  const prose='独自等候。<panel id="1"/>'
  const restored=session({restoredDraft:reload(t.exportRecoveryDraft({rawProse:prose}))})
  const last=commit(restored,prose).finalSave
  // 毒效共扣 28 点。离场的 58 秒也按她自己的上限计自然恢复。
  const recovered=Math.floor(战外读数(state(t),'韩映雪')().气血上限*58/自然恢复周期.气血)
  assert.equal(pool(last).气血损失,28-recovered)
  assert.deepEqual(pool(last).常规状态,[])
})

test('战斗中旁观 NPC 继续耗层，改为参战及同参重试不重复计时',()=>{
  const previousStat=state(session())
  previousStat.人物.韩映雪.资源池.常规状态=[{名称:'中毒',层数:7,来源:'沈青舟',效果:{}}]
  previousStat.presentNpcIds=['npc_fj_04_002','npc_enemy_li']
  for (const allyJoin of [false,true]) {
    const s=session({previousStat})
    openFight(s,allyJoin)
    const r=s.execPlannerTool('advance_battle',battle)
    assert.deepEqual(s.execPlannerTool('advance_battle',battle),r)
    assert.equal(r.elapsedSeconds,1)
    const p=state(s).人物.韩映雪
    assert.equal(p.资源池.常规状态.find(x=>x.名称==='中毒')?.层数,6)
  }
})

test('自由叙述蛊从登记、下蛊到延时发作、跨楼规划、正文约束和医术解除',()=>{
  const previousStat=state(session())
  previousStat.presentNpcIds=['npc_fj_04_002']
  previousStat.人物.沈青舟.技艺.生产类.医术=100000000
  const s=session({previousStat})
  const storyEffect='听见暮鼓时必须回到石桥，仍记得自己的来意。'
  const spec={realm:'元婴',quality:'天',form:'蛊虫',storyEffect,storyDuration:'永久',keywords:['迟发']}
  const made=s.execPlannerTool('generate_item',{...spec,step:1,origin:'任务奖励',name:'归潮蛊'})
  assert.ok(made.accepted,made.error)
  const itemId=made.result.背包.明细[0].物品ID
  const args={step:2,itemId,targetName:'韩映雪'}
  const r=s.execPlannerTool('use_item_or_art',args)
  assert.ok(r.accepted,r.error)
  assert.equal(r.result.战外使用.判定.胜者,'沈青舟')
  assert.equal(r.result.叙述约束,undefined)
  assert.deepEqual(s.execPlannerTool('use_item_or_art',args),r)
  assert.ok(plan(s,10,'1','2').accepted)
  const a=commit(s,'领了蛊盏。<panel id="1"/>蛊已入体。<panel id="2"/>').finalSave
  assert.equal(a.人物.韩映雪.资源池.潜伏[0].剩余秒数,7190)
  a.presentNpcIds=['npc_fj_04_002']
  const t=session({previousStat:a})
  assert.ok(!t.buildPlanningUserMessage().includes(storyEffect))
  const adv={...wait,duration:{unit:'秒',value:7190}}
  const timed=t.execPlannerTool('advance_scene',adv)
  assert.ok(timed.accepted,timed.error)
  assert.equal(timed.result.叙述约束[0].叙述,storyEffect)
  assert.deepEqual(t.execPlannerTool('advance_scene',adv),timed)
  assert.ok(plan(t,0,'1').accepted)
  assert.ok(t.getGeminiBriefText().includes(storyEffect))
  const b=commit(t,'时辰已到。<panel id="1"/>').finalSave
  b.presentNpcIds=['npc_fj_04_002']
  const u=session({previousStat:b})
  assert.ok(u.buildPlanningUserMessage().includes(storyEffect))
  const heal=check(u,{step:1,scene:'救治',targetName:'韩映雪',effectName:'归潮蛊'})
  assert.ok(heal.accepted,heal.error)
  assert.match(heal.result.非战斗.摘要,/解除「归潮蛊」/)
  assert.ok(plan(u,0,'1').accepted)
  const v=session({previousStat:commit(u,'解蛊。<panel id="1"/>').finalSave})
  assert.ok(!v.buildPlanningUserMessage().includes(storyEffect))
  const book=v.execPlannerTool('generate_recipe',{...spec,step:1})
  assert.ok(book.accepted,book.error)
  assert.equal(book.result.生产.技艺,'医术')
  assert.equal(book.result.生产.产物.效果.施加状态.叙述,storyEffect)
})

test('问剑崖机缘只进入规划，须在当步抵达指定地点，无拓印许可则不能成书',()=>{
  const s=session(),site='问剑崖回锋剑痕',before=state(s)
  assert.ok(s.buildPlanningUserMessage().includes('site='+site))
  const ctx=s.world.vision.assembleContext({currentNodeId:before.地点.节点,realm:'元婴',isInside:true,specificPlace:'问剑崖'})
  assert.ok(!ctx.writer.text.includes(site))
  assert.ok(!s.world.lore.getNodeLore(before.地点.节点,{mode:'writer'}).studies)
  assert.equal(s.execPlannerTool('study_book',{site,step:1}).accepted,false)
  assert.deepEqual(state(s),before)
  const move=s.execPlannerTool('advance_scene',{...local,specificPlace:'问剑崖'})
  assert.ok(move.accepted,move.error)
  assert.ok(move.可选机缘.includes(site))
  const info=s.execPlannerTool('inspect_books',{site}).result
  assert.equal(info.可拓印,false)
  assert.equal(state(s).物品库[info.bookId],undefined)
  assert.match(s.execPlannerTool('scribe_book',{site,step:2}).error,/无法拓印/)
  assert.ok(s.execPlannerTool('advance_scene',{...local,step:2}).accepted)
  assert.equal(s.execPlannerTool('study_book',{site,step:3}).accepted,false)
  assert.ok(plan(s,0,'1','2').accepted)
  assert.ok(!s.getGeminiBriefText().includes(site))
  assert.ok(!JSON.stringify(s.exportRecoveryDraft()).includes(site))
})

const 碑='潮汐残阵碑'
function 崖前(){
  const previousStat=state(session())
  previousStat.地点={世界:'凡界',地域:'17 · 梵洲',节点:'loc_fj_17_037',节点名:'断片残碑崖',具体地点:'残碑前'}
  const p=previousStat.人物.沈青舟
  p.属性.悟性=10
  p.技艺.战斗类.阵法=0
  p.持有.灵石=10000
  return session({previousStat,playerInput:'看潮水显出的阵图'})
}
test('先观碑再拓印，重试、候选草稿与跨楼共用一次参悟，原迹不入背包',()=>{
  const s=崖前(),before=state(s),site=碑
  assert.ok(s.buildPlanningUserMessage().includes('site='+site))
  const {bookId,预计所得,拓印}=s.execPlannerTool('inspect_books',{site}).result
  assert.equal(预计所得,735)
  assert.deepEqual(state(s),before)
  const args={site,step:1}
  const a=s.execPlannerTool('study_book',args)
  assert.ok(a.accepted,a.error)
  assert.equal(a.result.研读.实得,预计所得)
  assert.equal(a.result.elapsedSeconds,3*7200)
  assert.deepEqual(s.execPlannerTool('study_book',args),a)
  assert.equal(state(s).人物.沈青舟.持有.物品[bookId],undefined)
  assert.match(s.execPlannerTool('study_book',{bookId,step:2}).error,/持有/)
  const b=s.execPlannerTool('scribe_book',{site,step:2,quantity:2})
  assert.ok(b.accepted,b.error)
  assert.equal(b.result.抄录.方式,'拓印')
  assert.equal(b.result.抄录.bookId,bookId)
  assert.equal(b.result.抄录.支出,拓印.每册灵石*2)
  assert.equal(b.result.elapsedSeconds,拓印.每册时辰*2*7200)
  assert.ok(plan(s,0,'1','2').accepted)
  assert.ok(s.getGeminiBriefText().includes('现场参悟「'+site+'」'))
  const t=session({restoredDraft:reload(s.exportRecoveryDraft())})
  const {finalSave,panels}=commit(t,'悟阵。<panel id="1"/>拓印。<panel id="2"/>')
  const el={}
  renderProseWithBattlePanels(el,'<panel id="1"/><panel id="2"/>','',1,panels)
  assert.match(el.innerHTML,/现场参悟 · 完成.*潮汐残阵碑.*阵法 \+735.*拓印/)
  const p=finalSave.人物.沈青舟
  assert.equal(p.研读进度[bookId],true)
  assert.equal(p.持有.物品[bookId],2)
  assert.equal(p.技艺.战斗类.阵法,735)
  const u=session({previousStat:finalSave})
  for(const src of [{site},{bookId}]) assert.match(u.execPlannerTool('study_book',{...src,step:1}).error,/已经读完/)
})

test('先拓印可异地读，回到碑前不能再领；离开后不能凭 site 远程观碑或拓印',()=>{
  const s=崖前(),site=碑
  const a=s.execPlannerTool('scribe_book',{site,step:1})
  assert.ok(a.accepted,a.error)
  const {bookId}=a.result.抄录
  assert.equal(state(s).人物.沈青舟.研读进度?.[bookId],undefined)
  assert.equal(state(s).人物.沈青舟.技艺.战斗类.阵法,0)
  assert.ok(plan(s,0,'1').accepted)
  const old=commit(s,'拓印。<panel id="1"/>').finalSave
  const t=session({previousStat:{...old,地点:state(session()).地点}})
  for(const tool of ['study_book','scribe_book']) assert.equal(t.execPlannerTool(tool,{site,step:1}).accepted,false)
  const b=t.execPlannerTool('study_book',{bookId,step:1})
  assert.ok(b.accepted,b.error)
  assert.equal(b.result.研读.实得,735)
  assert.ok(plan(t,0,'1').accepted)
  const after=commit(t,'读图。<panel id="1"/>').finalSave
  const u=session({previousStat:{...after,地点:old.地点}})
  assert.match(u.execPlannerTool('study_book',{site,step:1}).error,/已经读完/)
})

test('低于研读门槛时重试与同一存档重开对话均不扣时、不占步骤',()=>{
  const previousStat=state(session()),p=previousStat.人物.沈青舟
  p.属性.悟性=10
  p.技艺.战斗类.阵法=0
  const s=session({previousStat})
  const make={step:1,realm:p.修炼进度.大境界,quality:'天',name:'太虚阵图',skill:'阵法'}
  const id=s.execPlannerTool('generate_book',make).result.书目.bookId
  assert.ok(s.execPlannerTool('manage_inventory',{step:2,actions:[{op:'获得',id,origin:'任务奖励'}]}).accepted)
  assert.ok(plan(s,0,'1','2').accepted)
  const old=commit(s,'登记。<panel id="1"/>获书。<panel id="2"/>').finalSave
  const query={bookId:id},args={step:1,...query}
  const start=()=>session({previousStat:reload(old)})
  const t=start(),info=t.execPlannerTool('inspect_books',query).result
  assert.equal(info.可读,false)
  assert.ok(info.还差>0)
  for(const target of [t,t,start()]){
    const before=state(target)
    const result=target.execPlannerTool('study_book',args)
    assert.equal(result.accepted,false)
    assert.ok(result.error.includes(info.限制),result.error)
    assert.deepEqual(state(target),before)
    assert.deepEqual(target.execPlannerTool('inspect_books',query).result,info)
  }
  assert.ok(t.execPlannerTool('advance_scene',wait).accepted)
})

test('传本登记、交付、跨楼整册读完，转手再取回不重发，功法保留可用',()=>{
  for(const name of ['inspect_books','generate_book','study_book'])
    assert.ok(PLAN_D_PLANNER_TOOLS.some(x=>x.function.name===name))
  const previousStat=state(session())
  previousStat.presentNpcIds=['npc_fj_04_002']
  previousStat.人物.沈青舟.属性.悟性=35
  const s=session({previousStat})
  const make={step:1,realm:'金丹',quality:'凡',name:'寒江照影',artType:'幻术',element:'水'}
  const made=s.execPlannerTool('generate_book',make)
  assert.ok(made.accepted,made.error)
  const id=made.result.书目.bookId,read={step:3,bookId:id}
  assert.equal(s.execPlannerTool('study_book',{step:2,bookId:id}).accepted,false)
  const take=s.execPlannerTool('manage_inventory',{step:2,actions:[{op:'获得',id,origin:'任务奖励'}]})
  assert.ok(take.accepted,take.error)
  const items=s.execPlannerTool('inspect_books',{})
  assert.ok(items.result.some(x=>x.bookId===id&&x.已读===false))
  assert.equal(s.execPlannerTool('study_book',{...read,sections:1}).accepted,false)
  assert.ok(plan(s,0,'1','2').accepted)
  const old=commit(s,'登记。<panel id="1"/>获书。<panel id="2"/>').finalSave
  assert.ok(old.功法库[id]&&old.物品库[id])
  assert.ok(!old.人物.沈青舟.持有.功法.includes(id))
  const t=session({previousStat:old})
  const finish={step:1,bookId:id}
  const b=t.execPlannerTool('study_book',finish)
  assert.ok(b.accepted,b.error)
  assert.equal(b.result.研读.结果,'读完')
  assert.equal(b.result.研读.已读,true)
  assert.equal(b.result.elapsedSeconds,4*7200)
  assert.deepEqual(t.execPlannerTool('study_book',finish),b)
  assert.equal(plan(t,5,'1').accepted,false)
  assert.ok(plan(t,0,'1').accepted)
  assert.match(t.getGeminiBriefText(),/研读结果落定后.*<panel id="1"/)
  const prose='读罢寒江照影。<panel id="1"/>'
  const restored=session({restoredDraft:reload(t.exportRecoveryDraft({rawProse:prose}))})
  const pkg=commit(restored,prose),el={}
  renderProseWithBattlePanels(el,prose,'',1,pkg.panels)
  assert.match(el.innerHTML,/研读 · 读完.*寒江照影.*研读分 .*≥ 门槛 .*幻术 \+/)
  assert.doesNotMatch(el.innerHTML,/未悟|成功率|骰值/)
  const after=pkg.finalSave
  assert.equal(after.人物.沈青舟.技艺.战斗类.幻术,old.人物.沈青舟.技艺.战斗类.幻术+b.result.研读.实得)
  const next=session({previousStat:{...after,presentNpcIds:['npc_fj_04_002']}})
  assert.ok(state(next).人物.沈青舟.持有.功法.includes(id))
  const transfer=(step,op)=>next.execPlannerTool('manage_inventory',{step,actions:[{op,id,kind:'物品',npcName:'韩映雪'}]})
  assert.ok(transfer(1,'交给').accepted)
  assert.ok(transfer(2,'收取').accepted)
  assert.match(next.execPlannerTool('study_book',{step:3,bookId:id}).error,/已经读完/)
  assert.equal(state(next).人物.沈青舟.研读进度[id],true)
  assert.equal(old.人物.沈青舟.研读进度?.[id],undefined)
})

test('非战斗判定共用行动序号，重试、重载、面板重画都不重复入账',()=>{
  assert.ok(PLAN_D_PLANNER_TOOLS.some(t=>t.function.name==='noncombat_check'))
  const s=session({playerInput:'尝试破解阵法'}),before=state(s)
  const first=check(s,barrier)
  assert.ok(first.accepted,first.error)
  assert.equal(first.result.非战斗.成长.实得,1000)
  assert.equal(first.result.elapsedSeconds,0)
  assert.deepEqual(check(s,barrier),first)
  assert.equal(check(s,{...barrier,scene:'救治'}).accepted,false)
  assert.equal(state(s).人物.沈青舟.技艺.战斗类.阵法,1000)
  assert.equal(before.人物.沈青舟.技艺.战斗类.阵法,0)
  const next=check(s,{...barrier,scene:'救治',step:2})
  assert.equal(next.result.非战斗.成长.实得,1000)
  assert.equal(plan(s,30,'2','1').accepted,false)
  const ready=plan(s,30,'1','2')
  assert.ok(ready.accepted,ready.error)
  assert.equal(ready.elapsedSeconds,30)
  assert.match(s.getGeminiBriefText(),/沈青舟进行破解阵法，成功/)
  assert.match(s.getGeminiBriefText(),/判定结果落定后.*<panel id="1"/)
  const prose='阵眼已破。<panel id="1"/>救治成功。<panel id="2"/>'
  const restored=session({restoredDraft:reload(s.exportRecoveryDraft({rawProse:prose}))})
  const pkg=commit(restored,prose),el={}
  for(let i=0;i<2;i++) renderProseWithBattlePanels(el,prose,'',1,pkg.panels)
  assert.match(el.innerHTML,/非战斗判定.*阵法 \+1000.*医术 \+1000/)
  const p=state(session({previousStat:pkg.finalSave})).人物.沈青舟
  assert.equal(p.技艺.战斗类.阵法,1000)
  assert.equal(p.技艺.生产类.医术,1000)
  assert.equal(p.技艺.战斗类.医术,undefined)
})

test('定向生成的心法与佩饰经研读、运转和穿戴改变破阵结果，跨楼卸下后失效',()=>{
  const previousStat=state(session()),p=previousStat.人物.沈青舟
  p.属性.悟性=10
  p.战斗配装.装备栏={}
  p.运转功法={}
  const s=session({previousStat}),ids=[]
  function run(name,args){
    const r=s.execPlannerTool(name,{step:ids.length+1,...args})
    assert.ok(r.accepted,r.error)
    ids.push(r.panelId)
    return r.result
  }
  const spec={realm:'筑基',quality:'凡',keywords:['破解阵法判定']}
  const book=run('generate_book',{...spec,name:'辨枢真解',artType:'心法',element:'水'}).书目
  assert.deepEqual(book.修炼词条,['破解阵法判定+1'])
  run('manage_inventory',{actions:[{op:'获得',id:book.bookId,origin:'任务奖励'}]})
  assert.equal(run('study_book',{bookId:book.bookId}).研读.结果,'读完')
  run('switch_heart_method',{artId:book.典籍.内容.功法ID})
  const item=run('generate_item',{...spec,form:'装备',name:'分阵佩',subtype:'佩饰',origin:'任务奖励'}).背包.明细[0]
  assert.equal(item.定义.效果.破解阵法判定,'+1')
  const args={...barrier,difficulty:'困难'}
  assert.equal(run('noncombat_check',{...args,step:6}).非战斗.结果,'失败')
  run('manage_inventory',{actions:[{op:'穿戴',id:item.装备ID,slot:'饰品一'}]})
  const result=run('noncombat_check',{...args,step:8})
  assert.equal(result.非战斗.结果,'成功')
  assert.deepEqual(check(s,{...args,step:8}).result,result)
  const submitted=plan(s,0,...ids)
  assert.ok(submitted.accepted,submitted.error)
  const prose=ids.map(id=>'<panel id="'+id+'"/>').join('。')
  const {finalSave,panels}=commit(session({restoredDraft:reload(s.exportRecoveryDraft({rawProse:prose}))}),prose)
  const el={}
  renderProseWithBattlePanels(el,prose,'',1,panels)
  assert.match(el.innerHTML,/功法「辨枢真解」\+1，装备「分阵佩」\+1/)
  const next=session({previousStat:finalSave})
  assert.equal(check(next,args).result.非战斗.结果,'成功')
  const off=next.execPlannerTool('manage_inventory',{step:2,actions:[{op:'卸下',id:item.装备ID}]})
  assert.ok(off.accepted,off.error)
  const after=check(next,{...args,step:3}).result.非战斗
  assert.equal(after.结果,'失败')
  assert.doesNotMatch(after.明细[0],/分阵佩/)
})

test('动态对抗只奖胜者，守方神识写回，NPC 私有数值不进回执',()=>{
  const previousStat=state(session())
  previousStat.presentNpcIds=['npc_fj_04_002']
  previousStat.人物.韩映雪.技艺.战斗类.神识=123456
  const s=session({previousStat}),args={step:1,scene:'幻术迷惑',targetName:'韩映雪'}
  const first=check(s,args)
  assert.ok(first.accepted,first.error)
  assert.equal(first.result.非战斗.胜者,'韩映雪')
  assert.equal(first.result.非战斗.成长,null)
  assert.doesNotMatch(JSON.stringify(first),/123456/)
  assert.deepEqual(check(s,args),first)
  assert.equal(state(s).人物.沈青舟.技艺.战斗类.幻术,0)
  assert.ok(plan(s,0,'1').accepted)
  const pkg=commit(s,'幻术被识破。<panel id="1"/>')
  assert.doesNotMatch(JSON.stringify(pkg.panels),/123456/)
  assert.equal(pkg.finalSave.人物.韩映雪.技艺.战斗类.神识,124346)
  assert.ok(pkg.finalSave.人物.韩映雪.技艺余量.神识>0)
  const defense=session()
  const r=check(defense,{step:1,scene:'幻术迷惑',actorName:'韩映雪',targetName:'沈青舟'})
  assert.equal(r.result.非战斗.胜者,'沈青舟')
  assert.equal(r.result.非战斗.成长.技艺,'神识')
})

test('判定拒绝伪造、缺参、越权和战斗中调用，正常失败占一步且不改熟练度',()=>{
  const previousStat=state(session())
  previousStat.presentNpcIds=['npc_fj_04_002']
  const s=session({previousStat}),before=state(s)
  for(const change of [{scene:['破解阵法']},{step:2},{skill:'炼丹'},{attribute:'机敏'},{stage:null},
    {actorName:'厉无常'},{targetName:'韩映雪'},{bonus:3},{result:'大成功'},{difficulty:'普通'}])
    assert.equal(check(s,{...barrier,...change}).accepted,false)
  for(const targetName of ['沈青舟','厉无常','toString'])
    assert.equal(check(s,{step:1,scene:'幻术迷惑',targetName}).accepted,false)
  assert.deepEqual(state(s),before)
  const failed=check(s,{...barrier,difficulty:'极难'})
  assert.equal(failed.result.非战斗.结果,'失败')
  assert.equal(failed.result.非战斗.成长,null)
  assert.deepEqual(state(s),before)
  assert.equal(check(s,{...barrier,step:2,scene:'属性判定',attribute:'悟性'}).result.非战斗.成长,null)
  const fight=session()
  openFight(fight)
  fight.execPlannerTool('advance_battle',battle)
  assert.equal(check(fight,barrier).accepted,false)
})

test('门槛附近的上一步收益影响下一次判定，低阶练习不再保底 1 点，缺失字段拒绝',()=>{
  const previousStat=state(session())
  const p=previousStat.人物.沈青舟
  p.技艺.战斗类.阵法=49500
  p.属性.悟性=10
  delete p.技艺.生产类.医术
  const s=session({previousStat})
  assert.equal(check(s,{...barrier,scene:'救治'}).accepted,false)
  assert.equal(check(s,{...barrier,difficulty:'困难'}).result.非战斗.结果,'失败')
  assert.equal(check(s,{...barrier,step:2}).result.非战斗.成长.新值,50452)
  assert.equal(check(s,{...barrier,step:3,difficulty:'困难'}).result.非战斗.结果,'成功')
  const t=session()
  const request={step:1,scene:'技艺判定',skill:'御物',realm:'凡人',difficulty:'简单'}
  assert.equal(check(t,{...request,stage:'前期'}).accepted,false)
  const 初次=check(t,request).result.非战斗.成长
  assert.equal(初次.实得,0)
  assert.ok(初次.余量>0)
  const full=state(session())
  full.人物.沈青舟.技艺.战斗类.御物=250000
  const g=check(session({previousStat:full}),request).result.非战斗.成长
  assert.equal(g.实得,0)
  assert.equal(g.新值,250000)
  assert.ok(g.余量<初次.余量)
})

test('实践余量按人按技艺跨楼累积，同一步重试只结算一次',()=>{
  const req={step:1,scene:'破解阵法',realm:'凡人',difficulty:'简单'}
  const s=session()
  const first=check(s,req)
  assert.equal(first.result.非战斗.成长.余量,.1)
  assert.deepEqual(check(s,req),first)
  assert.ok(plan(s,0,'1').accepted)
  const previousStat=commit(s,'破阵。<panel id="1"/>').finalSave
  const next=session({previousStat})
  assert.equal(state(next).人物.沈青舟.技艺余量.阵法,.1)
  check(next,{...req,scene:'救治'})
  for(let step=2;step<=10;step++) assert.ok(check(next,{...req,step}).accepted)
  const p=state(next).人物.沈青舟
  assert.equal(p.技艺.战斗类.阵法,1)
  assert.equal(p.技艺.生产类.医术,0)
  assert.deepEqual(p.技艺余量,{医术:.1})
  assert.equal(previousStat.人物.沈青舟.技艺.战斗类.阵法,0)
})

test('散功卸下越阶装备、停止越阶功法，恢复草稿和再读档后仍能打坐',()=>{
  const s=session({playerInput:'我决定散功重修'}),before=state(s),p=before.人物.沈青舟
  const name='disperse_cultivation',args={toName:'沈青舟'}
  for(const tool of ['check_retraining',name,'replace_spiritual_root'])
    assert.ok(PLAN_D_PLANNER_TOOLS.some(t=>t.function.name===tool))
  const preview=s.execPlannerTool('check_retraining',args)
  assert.ok(preview.accepted,preview.error)
  assert.equal(s.execPlannerTool(name,{step:1,...args,toRealm:'筑基'}).accepted,false)
  assert.deepEqual(state(s),before)
  const first=s.execPlannerTool(name,{step:1,...args})
  assert.ok(first.accepted,first.error)
  assert.deepEqual(s.execPlannerTool(name,{step:1,...args}),first)
  assert.deepEqual(preview.result.重修,first.result.重修)
  assert.equal(first.result.elapsedSeconds,0)
  assert.equal(first.result.重修.余寿,100)
  assert.ok(plan(s,0,'1').accepted)
  assert.match(s.getGeminiBriefText(),/散功结算后.*<panel id="1"/)
  const prose='修为散尽，重归炼气。<panel id="1"/>'
  const restored=session({restoredDraft:reload(s.exportRecoveryDraft({rawProse:prose}))})
  const pkg=commit(restored,prose),el={}
  renderProseWithBattlePanels(el,prose,'',1,pkg.panels)
  assert.match(el.innerHTML,/散功结算.*沈青舟.*炼气前期.*剩余 100 年.*停运.*卸回背包/)
  const next=session({previousStat:pkg.finalSave}),a=state(next).人物.沈青舟
  assert.deepEqual(a.持有.装备,p.持有.装备)
  assert.deepEqual(a.持有.功法,p.持有.功法)
  assert.deepEqual(a.属性,p.先天属性)
  assert.deepEqual(a.战斗配装.装备栏,{})
  assert.deepEqual(a.运转功法,{心法:null,护体:null,身法:null})
  assert.equal(a.境界.大境界,'炼气')
  assert.equal(a.寿元.寿命,p.寿元.年龄+100)
  assert.equal(a.修炼进度.修炼进度,0)
  const more=next.execPlannerTool('meditate',sit)
  assert.ok(more.accepted,more.error)
  assert.ok(state(next).人物.沈青舟.修炼进度.修炼进度>0)
})

test('散功后当楼可以按新境界参战，交战中不能再散功或摘取灵根',()=>{
  const s=session(),toName='沈青舟'
  assert.ok(s.execPlannerTool('disperse_cultivation',{step:1,toName}).accepted)
  openFight(s)
  const fight=s.execPlannerTool('advance_battle',battle)
  assert.equal(fight.roundsSettled,1)
  const before=state(s)
  assert.ok(before.战况)
  assert.equal(before.人物.沈青舟.修炼进度.大境界,'炼气')
  assert.deepEqual(before.人物.沈青舟.战斗配装.装备栏,{})
  assert.equal(s.execPlannerTool('disperse_cultivation',{step:2,toName}).accepted,false)
  assert.equal(s.execPlannerTool('replace_spiritual_root',{step:2,toName,fromName:'厉无常'}).accepted,false)
  assert.deepEqual(state(s),before)
})

test('换根以在场人物为准，只结算一次。被摘取者跨楼保持失根死亡且不能再参战',()=>{
  const s=session({playerInput:'已取到厉无常的灵根，给韩映雪换根'}),before=state(s)
  const name='replace_spiritual_root',args={fromName:'厉无常',toName:'韩映雪'}
  const absent=session({previousStat:{...before,presentNpcIds:['npc_fj_04_002']}})
  assert.equal(absent.execPlannerTool('check_retraining',args).accepted,false)
  assert.equal(absent.execPlannerTool(name,{step:1,...args}).accepted,false)
  const preview=s.execPlannerTool('check_retraining',args)
  assert.ok(preview.accepted,preview.error)
  assert.deepEqual(state(s),before)
  const first=s.execPlannerTool(name,{step:1,...args})
  assert.ok(first.accepted,first.error)
  assert.equal(first.result.status,'interrupted')
  assert.deepEqual(first.result.重修,preview.result.重修)
  assert.deepEqual(s.execPlannerTool(name,{...args,step:1}),first)
  assert.equal(s.execPlannerTool('meditate',{...sit,step:2}).accepted,false)
  assert.equal(s.execPlannerTool('advance_battle',battle).accepted,false)
  const result=s.execPlannerTool('submit_plan_handoff',{elapsedSeconds:0,scene:{presentNpcIds:['npc_fj_04_002','npc_enemy_li']},
    stopAt:'换根结束',beats:[{order:1,summary:'换灵根',panelId:'1'}]})
  assert.ok(result.accepted,result.error)
  assert.match(s.getGeminiBriefText(),/厉无常被摘取灵根，当场死亡/)
  const prose='换根已毕。<panel id="1"/>',pkg=commit(s,prose),el={}
  renderProseWithBattlePanels(el,prose,'',1,pkg.panels)
  assert.match(el.innerHTML,/换灵根结算.*韩映雪.*三灵根.*厉无常.*当场死亡/)
  assert.deepEqual(pkg.finalSave.presentNpcIds,['npc_fj_04_002'])
  const next=session({previousStat:pkg.finalSave}),after=state(next).人物
  assert.deepEqual(after.韩映雪.灵根,before.人物.厉无常.灵根)
  assert.deepEqual(after.韩映雪.属性,before.人物.韩映雪.先天属性)
  assert.equal(after.厉无常.灵根.品阶,'无灵根')
  assert.ok(after.厉无常.资源池.气血损失>0)
  assert.equal(next.execPlannerTool('advance_battle',battle).accepted,false)
  assert.equal(next.execPlannerTool(name,{...args,step:1}).accepted,false)
})

test('凡人换根复用首次入道结算，面板与跨楼存档只增寿一次',()=>{
  const save=state(session()),a=save.人物.沈青舟
  save.presentNpcIds=['npc_enemy_li']
  a.灵根={品阶:'未检测',五行:['未知']}
  a.寿元={年龄:16,寿命:100,年内已过秒:217}
  a.属性={...a.先天属性}
  a.运转功法={}
  a.战斗配装.装备栏={}
  Object.assign(a.修炼进度,{大境界:'凡人',小境界:'凡人',修炼进度:0})
  const s=session({previousStat:save}),args={step:1,fromName:'厉无常',toName:'沈青舟'}
  const first=s.execPlannerTool('replace_spiritual_root',args)
  assert.ok(first.accepted,first.error)
  assert.deepEqual(s.execPlannerTool('replace_spiritual_root',args),first)
  assert.ok(plan(s,0,'1').accepted)
  assert.match(s.getGeminiBriefText(),/引气入体.*炼气前期/)
  const prose='引气入体。<panel id="1"/>',pkg=commit(s,prose),el={}
  renderProseWithBattlePanels(el,prose,'',1,pkg.panels)
  assert.match(el.innerHTML,/凡人.*炼气前期.*首次引气入体.*增寿 10 年/)
  const next=session({previousStat:pkg.finalSave}),player=state(next).人物.沈青舟
  assert.deepEqual(player.寿元,{年龄:16,寿命:110,年内已过秒:217})
  assert.equal(player.修炼进度.大境界,'炼气')
  assert.equal(player.修炼进度.修炼进度,0)
  assert.deepEqual(player.灵根,save.人物.厉无常.灵根)
  assert.equal(next.execPlannerTool('attempt_breakthrough',{step:1}).accepted,false)
})

test('天谴已满仍能传功与夺灵。面板说明零收益，跨楼仅来源变化',()=>{
  const previousStat=state(session())
  previousStat.presentNpcIds=['npc_fj_04_002']
  previousStat.人物.沈青舟.修炼进度.天谴=100
  for (const method of ['transfer_cultivation','drain_cultivation']) {
    const s=session({previousStat}),args={step:1,fromName:'韩映雪',toName:'沈青舟',amount:100}
    const out=s.execPlannerTool(method,args)
    assert.ok(out.accepted,out.error)
    assert.equal(out.result.修为转移.入账,0)
    assert.equal(out.result.修为转移.来源死亡,method==='drain_cultivation')
    assert.equal(out.result.status,method==='drain_cultivation'?'interrupted':'completed')
    assert.ok(plan(s,0,'1').accepted)
    assert.match(s.getGeminiBriefText(),/须先降谴/)
    assert.match(s.getGeminiBriefText(),/天谴上限.*无法吸收/)
    const prose='收功。<panel id="1"/>',pkg=commit(s,prose),el={}
    renderProseWithBattlePanels(el,prose,'',1,pkg.panels)
    assert.match(el.innerHTML,/天谴上限.*无法吸收/)
    const next=state(session({previousStat:pkg.finalSave}))
    assert.equal(next.人物.韩映雪.修炼进度.修炼进度,0)
    assert.deepEqual(next.人物.沈青舟.修炼进度,previousStat.人物.沈青舟.修炼进度)
  }
})
test('传功试算不写档，同一步只扣一次，恢复草稿后双方进度、天谴和面板一致',()=>{
  const s=session(),before=state(s),method='transfer_cultivation'
  const args={fromName:'韩映雪',toName:'沈青舟',amount:8}
  for (const name of [method,'check_cultivation_transfer','drain_cultivation'])
    assert.ok(PLAN_D_PLANNER_TOOLS.some(t=>t.function.name===name))
  const absent=session({previousStat:{...before,presentNpcIds:[]}})
  assert.equal(absent.execPlannerTool(method,{...args,step:1}).accepted,false)
  assert.equal(absent.execPlannerTool('check_cultivation_transfer',{method,...args}).accepted,false)
  assert.equal(s.execPlannerTool('check_cultivation_transfer',{method,...args,step:1}).accepted,false)
  const check=s.execPlannerTool('check_cultivation_transfer',{method,...args})
  assert.ok(check.accepted,check.error)
  assert.equal(s.execPlannerTool(method,{...args,step:1,gain:100}).accepted,false)
  assert.deepEqual(state(s),before)
  const first=s.execPlannerTool(method,{...args,step:1})
  assert.ok(first.accepted,first.error)
  assert.equal(first.result.elapsedSeconds,0)
  assert.deepEqual(first.result.修为转移,check.result.修为转移)
  assert.equal(first.result.修为转移.来源剩余,0)
  assert.deepEqual(s.execPlannerTool(method,{step:1,...args}),first)
  assert.ok(plan(s,0,'1').accepted)
  assert.match(s.getGeminiBriefText(),/修为转移结算后.*<panel id="1"/)
  assert.match(s.getGeminiBriefText(),/仍然存活/)
  const prose='传功已毕。<panel id="1"/>'
  const restored=session({restoredDraft:reload(s.exportRecoveryDraft({rawProse:prose}))})
  const pkg=commit(restored,prose),el={}
  assert.equal(pkg.panels['1'].type,'transfer')
  renderProseWithBattlePanels(el,prose,'',1,pkg.panels)
  assert.match(el.innerHTML,/传功结算.*韩映雪.*沈青舟.*天谴/)
  const next=state(session({previousStat:pkg.finalSave}))
  assert.deepEqual(next.时间,before.时间)
  assert.equal(next.人物.韩映雪.修炼进度.修炼进度,0)
  assert.deepEqual(next.人物.韩映雪.资源池,before.人物.韩映雪.资源池)
  assert.equal(next.人物.沈青舟.修炼进度.天谴,check.result.修为转移.天谴)
  assert.equal(next.人物.沈青舟.修炼进度.修炼进度,check.result.修为转移.接收进度)
})

test('同一对人物默认吸满立停，明确抽死才继续。试算、重试、交接面板与读档一致',()=>{
  const save=state(session()),method='drain_cultivation'
  save.presentNpcIds=['npc_enemy_li']
  save.人物.沈青舟.修炼进度.修炼进度=99
  for(const untilDeath of [false,true]){
    const s=session({previousStat:save,playerInput:untilDeath?'把他抽死':'吸到修满为止'})
    const args={fromName:'厉无常',toName:'沈青舟',amount:100,...(untilDeath?{untilDeath}: {})}
    const check=s.execPlannerTool('check_cultivation_transfer',{method,...args})
    assert.ok(check.accepted,check.error)
    const receipt=s.execPlannerTool(method,{step:1,...args})
    assert.ok(receipt.accepted,receipt.error)
    assert.equal(receipt.result.status,'interrupted')
    const x=receipt.result.修为转移
    assert.deepEqual(x,check.result.修为转移)
    assert.equal(x.来源死亡,untilDeath)
    assert.equal(x.吸满中断,!untilDeath)
    assert.equal(x.入账,1)
    assert.equal(x.溢出>0,untilDeath)
    assert.deepEqual(s.execPlannerTool(method,{step:1,...args}),receipt)
    assert.equal(s.execPlannerTool(method,{step:2,...args,untilDeath:true}).accepted,false)
    assert.equal(s.execPlannerTool('advance_battle',battle).accepted,false)
    assert.ok(plan(s,0,'1').accepted)
    const brief=s.getGeminiBriefText()
    assert.match(brief,untilDeath?/当场死亡/:/吸满本期修为/)
    const prose='夺灵结束。<panel id="1"/>',pkg=commit(s,prose),el={}
    renderProseWithBattlePanels(el,prose,'',1,pkg.panels)
    assert.match(el.innerHTML,untilDeath?/溢出仍计天谴.*当场死亡/:/吸满本期修为/)
    const next=state(session({previousStat:pkg.finalSave}))
    assert.equal(next.人物.厉无常.修炼进度.修炼进度,x.来源剩余)
    assert.equal(next.人物.沈青舟.修炼进度.天谴,x.天谴)
  }
})

test('夺灵抽尽后必须交接，死者跨楼不再在场或参加战斗',()=>{
  const s=session(),method='drain_cultivation',args={step:1,fromName:'厉无常',toName:'沈青舟',amount:100}
  const first=s.execPlannerTool(method,args)
  assert.ok(first.accepted,first.error)
  assert.equal(first.result.修为转移.来源死亡,true)
  assert.equal(first.result.status,'interrupted')
  assert.deepEqual(s.execPlannerTool(method,args),first)
  assert.equal(s.execPlannerTool('meditate',{...sit,step:2}).accepted,false)
  const handoff=s.execPlannerTool('submit_plan_handoff',{elapsedSeconds:0,scene:{presentNpcIds:['npc_fj_04_002','npc_enemy_li']},
    stopAt:'夺灵结束',beats:[{order:1,summary:'夺灵',panelId:'1'}]})
  assert.ok(handoff.accepted,handoff.error)
  assert.match(s.getGeminiBriefText(),/当场死亡/)
  const prose='夺灵结束。<panel id="1"/>',pkg=commit(s,prose),el={}
  renderProseWithBattlePanels(el,prose,'',1,pkg.panels)
  assert.match(el.innerHTML,/夺灵结算.*厉无常.*当场死亡/)
  assert.deepEqual(pkg.finalSave.presentNpcIds,['npc_fj_04_002'])
  const next=session({previousStat:pkg.finalSave}),dead=state(next).人物.厉无常
  assert.equal(dead.修炼进度.修炼进度,0)
  assert.ok(dead.资源池.气血损失>0)
  assert.equal(next.execPlannerTool(method,args).accepted,false)
  assert.equal(next.execPlannerTool('advance_battle',battle).accepted,false)
})

test('双修校验在场人物、只结算一次，读档保留双方标记和进度，长期计时与面板一致',()=>{
  const s=session(),old=state(s),name='dual_cultivate'
  const args={step:1,npcName:'韩映雪',mode:'single'}
  assert.ok(PLAN_D_PLANNER_TOOLS.some(t=>t.function.name===name))
  for(const patch of [{npcName:'沈青舟'},{npcName:'路人'},{mode:'long'},{duration:{value:1,unit:'日'}},{gain:100}])
    assert.equal(s.execPlannerTool(name,{...args,...patch}).accepted,false)
  assert.deepEqual(state(s),old)
  const first=s.execPlannerTool(name,args)
  assert.equal(first.accepted,true,first.error)
  assert.equal(first.result.elapsedSeconds,0)
  assert.deepEqual(first.result.双修.双方.map(x=>x.额外入账),[20,20])
  assert.deepEqual(s.execPlannerTool(name,args),first)
  assert.equal(plan(s,0,'1').accepted,true)
  assert.match(s.getGeminiBriefText(),/双修结算后.*<panel id="1"/)
  const prose='修行告一段落。<panel id="1"/>'
  const restored=session({restoredDraft:reload(s.exportRecoveryDraft({rawProse:prose}))})
  const pkg=commit(restored,prose)
  assert.equal(pkg.panels['1'].type,'dual')
  const el={}
  renderProseWithBattlePanels(el,prose,'',1,pkg.panels)
  assert.match(el.innerHTML,/单次双修.*沈青舟.*韩映雪/)
  const save=pkg.finalSave
  assert.equal(save.人物.韩映雪.体质.元阴,false)
  assert.equal(save.人物.沈青舟.体质.元阳,false)
  assert.equal(session({previousStat:{...save,presentNpcIds:[]}}).execPlannerTool(name,args).accepted,false)
  const next=session({previousStat:{...save,presentNpcIds:['npc_fj_04_002']}})
  for (const n of ['沈青舟','韩映雪']) assert.deepEqual(state(next).人物[n].修炼进度,save.人物[n].修炼进度)
  const more=next.execPlannerTool(name,{...args,mode:'long',duration:{value:1,unit:'年'}})
  assert.equal(more.accepted,true,more.error)
  assert.deepEqual(more.result.双修.双方.map(x=>[x.额外入账,x.年龄变化]),[[0,1],[0,1]])
  assert.equal(plan(next,1,'1').accepted,false)
  assert.equal(plan(next,0,'1').elapsedSeconds,365*86400)
  assert.match(next.getGeminiBriefText(),/双修实际经过365日/)
})

test('商店获得的修炼装备随佩戴者跨楼保存，读档后继续双修',()=>{
  const save=state(session())
  save.presentNpcIds=['npc_fj_04_002']
  for (const [位置,词] of [['内衣','双修速度'],['袜装','双修分配比例'],['饰品','排毒效率']]) {
    const id='商店/'+位置,p=save.人物.韩映雪
    save.物品库[id]=生成装备({L:2,Q:3,位置,子类:位置==='饰品'?'佩饰':'常服',关键词:[词]},{随机:()=>.22}).装备
    p.持有.装备[id]={物品ID:id,完整度:100}
    p.战斗配装.装备栏[位置==='饰品'?'饰品一':位置]=id
  }
  const s=session({previousStat:save}),args={step:1,mode:'single',npcName:'韩映雪'}
  const first=s.execPlannerTool('dual_cultivate',args)
  assert.ok(first.accepted,first.error)
  assert.equal(plan(s,0,'1').accepted,true)
  const next=commit(s).finalSave
  for (const id of ['商店/内衣','商店/袜装','商店/饰品']) assert.deepEqual(next.物品库[id],save.物品库[id])
  const t=session({previousStat:{...next,presentNpcIds:save.presentNpcIds}})
  const second=t.execPlannerTool('dual_cultivate',args)
  assert.ok(second.accepted,second.error)
  assert.deepEqual(second.result.双修.分段,first.result.双修.分段)
})

test('方案 C 的普通耗时字段由方案 D 交接单处理，无需战斗，拒绝非法秒数',()=>{
  const s=session()
  const names=PLAN_D_PLANNER_TOOLS.map(x=>x.function.name)
  assert.ok(names.includes('advance_scene') && names.includes('meditate'))
  const old=state(s)
  for (const seconds of [-1,1.2,7200,'5']) assert.equal(plan(s,seconds).accepted,false)
  assert.deepEqual(state(s),old)
  assert.equal(plan(s,45).accepted,true)
  assert.equal(plan(s,45).accepted,false)
  assert.equal(state(s).时间.秒,old.时间.秒+45)
  assert.deepEqual(state(s).人物.沈青舟.修炼进度,old.人物.沈青舟.修炼进度)
  assert.doesNotMatch(s.getGeminiBriefText(),/雪谷重伤|<panel/)
  const pkg=commit(s)
  const next=session({previousStat:pkg.finalSave})
  assert.equal(plan(next,30).elapsedSeconds,30)
  assert.equal(state(next).时间.秒,old.时间.秒+75)
})

test('行动重试复用回执，相同等待的下一步独立入账，拒绝重复计时或漏标面板',()=>{
  const s=session()
  const a=s.execPlannerTool('advance_scene',wait)
  assert.equal(a.panelId,'1')
  assert.deepEqual(s.execPlannerTool('advance_scene',wait),a)
  assert.equal(s.execPlannerTool('meditate',sit).accepted,false)
  assert.equal(s.execPlannerTool('advance_scene',{...wait,step:2}).panelId,'2')
  assert.equal(plan(s,45,'1','2').accepted,false)
  assert.equal(plan(s,0,'1').accepted,false)
  assert.equal(plan(s,0,'1','2').elapsedSeconds,14400)
  const panels=s.getStats().panelsById
  assert.notEqual(panels['1'].data.时间,panels['2'].data.时间)
  assert.ok(s.getGeminiBriefText().includes('新场景开始前'))
})

test('本楼先御空再闭关，按抵达时刻计算整月，两个面板分开，重试不重复推进',()=>{
  const s=session()
  const trip=s.execPlannerTool('advance_scene',travel)
  const args={...sit,step:2}
  const gain=s.execPlannerTool('meditate',args)
  assert.equal(trip.result.arrived,true)
  assert.ok(gain.result.变化.修为>0)
  assert.deepEqual(s.execPlannerTool('meditate',args),gain)
  assert.deepEqual(gain.result.时间,{...trip.result.时间,年:7218,月:1})
  assert.equal(plan(s,0,'2','1').accepted,false)
  assert.equal(plan(s,0,'1','2').elapsedSeconds,122053+31*86400)
  const brief=s.getGeminiBriefText()
  assert.match(brief,/新场景开始前.*<panel id="1"\/>/)
  assert.match(brief,/打坐结束后.*<panel id="2"\/>/)
  const pkg=commit(s,'<panel id="1"/>\n抵达后闭关。\n<panel id="2"/>')
  assert.equal(pkg.panels['1'].data.地点,pkg.panels['2'].data.地点)
  assert.match(pkg.panels['1'].data.时间,/7217年12月8日/)
  assert.match(pkg.panels['2'].data.时间,/7218年1月8日/)
  assert.equal(pkg.finalSave.人物.沈青舟.修炼进度.修炼进度,gain.result.修炼进度)
})

test('独立打坐一次，恢复草稿、校验地点、重开聊天都不再次打坐',()=>{
  const s=session()
  const old=state(s)
  const r=s.execPlannerTool('meditate',sit)
  assert.ok(r.result.变化.修为>0)
  assert.equal(plan(s,0,r.panelId).elapsedSeconds,31*86400)
  const rawProse='闭关。\n<panel id="1"/>'
  const restored=session({restoredDraft:reload(s.exportRecoveryDraft({rawProse}))})
  assert.equal(restored.execSettlementTool('submit_settlement',{verdict:'OK',location:{nodeId:travel.nodeId}}).accepted,false)
  const pkg=commit(restored,rawProse)
  assert.deepEqual(pkg.finalSave.时间,{...old.时间,年:7218,月:1})
  assert.equal(pkg.panels['1'].type,'cultivation')
  const next=session({previousStat:pkg.finalSave})
  assert.equal(state(next).人物.沈青舟.修炼进度.修炼进度,r.result.修炼进度)
  assert.equal(next.execPlannerTool('advance_scene',{...wait,...sit}).result.变化.修为,undefined)
})

test('打坐自动突破后从中期继续，计时一次，面板和跨楼重试沿用同一结果',()=>{
  const previousStat=state(session())
  const p=previousStat.人物.沈青舟
  p.修炼进度.修炼进度=99.99
  const s=session({playerInput:'打坐一个月，修满就尝试突破。',previousStat})
  const attempt=(step,fields)=>s.execPlannerTool('attempt_breakthrough',{step,...fields})
  assert.ok(PLAN_D_PLANNER_TOOLS.some(x=>x.function.name==='attempt_breakthrough'))
  assert.equal(attempt(1).accepted,false)
  const full=s.execPlannerTool('meditate',sit)
  const [b]=full.result.修炼.自动突破
  assert.equal(b.强度,96)
  assert.equal(b.难度,69)
  assert.equal(state(s).人物.沈青舟.修炼进度.小境界,'中期')
  assert.equal(attempt(2,{成功:true}).accepted,false)
  assert.equal(attempt(2).accepted,false)
  assert.equal(b.成功,true)
  assert.equal(b.骰值,undefined)
  assert.equal(b.当前境界,'元婴中期')
  assert.equal(b.增寿,80)
  assert.ok(full.result.修炼进度>0)
  assert.deepEqual(s.execPlannerTool('meditate',sit),full)
  assert.equal(attempt(2,{骰值:1}).accepted,false)
  assert.equal(attempt(3).accepted,false)
  assert.equal(plan(s,0,'1').elapsedSeconds,31*86400)
  assert.match(s.getGeminiBriefText(),/打坐结束后.*<panel id="1"\/>/)
  assert.match(s.getGeminiBriefText(),/由元婴前期突破至元婴中期/)
  const rawProse='打坐突破。<panel id="1"/>'
  const restored=session({restoredDraft:reload(s.exportRecoveryDraft({rawProse}))})
  const pkg=commit(restored,rawProse)
  const next=session({previousStat:pkg.finalSave})
  assert.match(next.buildPlanningUserMessage(),/玩家 · 元婴中期/)
  assert.equal(state(next).人物.沈青舟.寿元.寿命,p.寿元.寿命+80)
  assert.equal(state(next).人物.沈青舟.修炼进度.修炼进度,full.result.修炼进度)
  assert.equal(pkg.panels['1'].type,'cultivation')
  const el={}
  renderProseWithBattlePanels(el,rawProse,'',1,pkg.panels)
  assert.match(el.innerHTML,/打坐结算.*元婴前期 → 元婴中期.*成功.*强度 96，难度 69.*超出 27 点/)
})

test('重新生成候选、重试和读档都得到相同失败结果，满修为保留，排毒后才晋升',()=>{
  const previousStat=state(session())
  Object.assign(previousStat.人物.沈青舟.修炼进度,{修炼进度:100,丹毒:80,天谴:32})
  const attempt=s=>s.execPlannerTool('attempt_breakthrough',{step:1})
  const s=session({previousStat})
  const a=attempt(s)
  assert.equal(a.accepted,true)
  assert.equal(a.result.突破.成功,false)
  assert.equal(a.result.突破.还差,1)
  assert.deepEqual(attempt(s),a)
  for (let swipe=1;swipe<=12;swipe++) {
    const regenerated=session({previousStat:reload(previousStat),swipe})
    assert.deepEqual(attempt(regenerated),a)
  }
  assert.equal(plan(s,0).accepted,false)
  assert.equal(plan(s,0,'1').elapsedSeconds,0)
  assert.match(s.getGeminiBriefText(),/冲击元婴中期时强度不足，突破失败，仍为元婴前期，修为仍然圆满/)
  const pkg=commit(s)
  const el={}
  renderProseWithBattlePanels(el,'未能破境。','',1,pkg.panels)
  assert.match(el.innerHTML,/突破失败.*还差 1 点.*当前 元婴前期.*进度 100%/)
  assert.doesNotMatch(el.innerHTML,/骰值|成功率|进度 80%/)
  assert.deepEqual(pkg.finalSave.时间,previousStat.时间)
  assert.equal(pkg.finalSave.人物.沈青舟.修炼进度.修炼进度,100)
  assert.deepEqual(attempt(session({previousStat:pkg.finalSave})),a)
  const next=session({previousStat:pkg.finalSave})
  const sitResult=next.execPlannerTool('meditate',{step:1,mode:'detox',duration:{unit:'年',value:2}})
  assert.deepEqual(sitResult.result.修炼.自动突破.map(x=>x.成功),[false,true])
  assert.equal(sitResult.result.修炼.当前境界,'元婴中期')
  assert.equal(sitResult.result.修炼进度,0)
  assert.equal(next.execPlannerTool('attempt_breakthrough',{step:2}).accepted,false)
})

test('切换特殊心法只用已学 ID，拒绝伪造和越阶，草稿、交接面板与存档保留基础五维和心法',()=>{
  const previousStat=state(session()),p=previousStat.人物.沈青舟
  const art={名称:'清心诀',类型:'心法',大境界:'元婴',品质:'凡',五行:'混沌',描述:'行功排毒。',
    基础数值:{修炼速度:1000},特殊效果:[{触发:'运转时',修正:'排毒效率',数值:'+25%'}]}
  Object.assign(previousStat.功法库,{清心:art,逾阶:{...art,大境界:'化神'},未学:art})
  p.持有.功法.push('清心','逾阶')
  p.修炼进度.丹毒=10
  const s=session({previousStat})
  assert.match(s.buildPlanningUserMessage(),/清心诀.*排毒效率\+25%/)
  const change=(artId,extra)=>s.execPlannerTool('switch_heart_method',{step:1,artId,...extra})
  for (const id of ['逾阶','未学',p.运转功法.身法,'',null]) assert.equal(change(id).accepted,false)
  assert.equal(change('清心',{修炼速度:100}).accepted,false)
  const a=change('清心')
  assert.equal(a.result.elapsedSeconds,0)
  assert.deepEqual(change('清心'),a)
  const gain=s.execPlannerTool('meditate',{...sit,step:2})
  assert.ok(gain.result.变化.丹毒<0)
  assert.equal(plan(s,0,'1','2').elapsedSeconds,31*86400)
  assert.match(s.getGeminiBriefText(),/切换心法后.*<panel id="1"\/>/)
  const pkg=commit(s,'运转心法。<panel id="1"/>\n打坐。<panel id="2"/>')
  assert.deepEqual(pkg.finalSave.人物.沈青舟.先天属性,p.先天属性)
  const el={}
  renderProseWithBattlePanels(el,'<panel id="1"/>','',1,pkg.panels)
  assert.equal(pkg.panels[1].data.标题,'切换心法')
  assert.match(pkg.panels[1].data.变化.join(' '),/清心诀.*排毒效率\+25%/)
  assert.doesNotMatch(el.innerHTML,/切换心法|清心诀|<panel\b/)
  assert.match(el.innerHTML,/打坐结算/)
  const resumed=session({previousStat:pkg.finalSave})
  assert.equal(state(resumed).人物.沈青舟.运转功法.心法,'清心')
  assert.deepEqual(state(resumed).功法库.清心,art)
  assert.ok(resumed.execPlannerTool('meditate',sit).accepted)
})

test('准备查询、状态到期、指定服丹、重复请求和刷新始终以当前库存与灵根为准',()=>{
  const previousStat=state(session()), p=previousStat.人物.沈青舟
  Object.assign(p.修炼进度,{修炼进度:100,丹毒:80,天谴:52})
  p.灵根={品阶:'五灵根',五行:['金','木','水','火','土']}
  p.资源池.常规状态=[{名称:'弱化',层数:2,效果:{突破强度:'-15'}}]
  previousStat.物品库.pill_test={名称:'通脉丹',描述:'试用',大境界:'元婴',品质:'黄',类型:'消耗品',形式:'丹药',效果:{突破强度:5}}
  p.持有.物品.pill_test=2
  const s=session({previousStat})
  const check=()=>s.execPlannerTool('check_breakthrough').result
  const use=()=>s.execPlannerTool('attempt_breakthrough',{step:2,pillId:'pill_test'})
  assert.ok(PLAN_D_PLANNER_TOOLS.some(x=>x.function.name==='check_breakthrough'))
  assert.equal(check().强度,81)
  assert.equal(check().可用丹药[0].服用后.强度,86)
  assert.equal(state(s).人物.沈青舟.持有.物品.pill_test,2)
  assert.equal(s.execPlannerTool('advance_scene',{...wait,duration:{value:2,unit:'秒'}}).panelId,'1')
  assert.equal(check().强度,96)
  const a=use()
  assert.equal(a.result.突破.强度,101)
  assert.equal(a.result.突破.难度,102)
  assert.equal(a.result.突破.成功,false)
  assert.deepEqual(use(),a)
  assert.equal(plan(s,0,'1','2').elapsedSeconds,2)
  assert.match(s.getGeminiBriefText(),/服用一枚通脉丹/)
  const pkg=commit(s)
  const next=state(session({previousStat:pkg.finalSave}))
  assert.equal(next.人物.沈青舟.持有.物品.pill_test,1)
  assert.equal(next.物品库.pill_test.效果.突破强度,5)
  assert.equal(next.人物.沈青舟.修炼进度.修炼进度,100)
  assert.equal(next.人物.沈青舟.灵根.品阶,'五灵根')
  assert.match(pkg.panels['2'].data.变化.join(' '),/通脉丹 1 枚，剩余 1 枚/)
})

test('引气入体可以从零进度发起，规划、交接、面板和下一楼都使用实际境界',()=>{
  const previousStat=state(session()),p=previousStat.人物.沈青舟
  Object.assign(p.修炼进度,{大境界:'凡人',小境界:'凡人',修炼进度:0})
  p.运转功法={}
  p.持有.功法=[]
  p.资源池.气血损失=0
  const s=session({previousStat,playerInput:'引气入体'})
  assert.match(s.buildPlanningUserMessage(),/引气入体必成，可进入炼气前期/)
  assert.equal(s.execPlannerTool('check_breakthrough').result.成功率,100)
  const use=()=>s.execPlannerTool('attempt_breakthrough',{step:1})
  const first=use()
  assert.equal(first.result.突破.成功,true)
  assert.deepEqual(use(),first)
  assert.equal(s.execPlannerTool('attempt_breakthrough',{step:2}).accepted,false)
  assert.equal(plan(s,0,'1').accepted,true)
  assert.match(s.getGeminiBriefText(),/引气入体，由凡人进入炼气前期/)
  const pkg=commit(s,'引气入体。<panel id="1"/>')
  assert.match(pkg.panels['1'].data.标题,/引气入体.*凡人 → 炼气前期/)
  assert.doesNotMatch(pkg.panels['1'].data.变化.join(' '),/undefined|NaN|强度|难度/)
  const next=session({previousStat:pkg.finalSave})
  assert.match(next.buildPlanningUserMessage(),/玩家 · 炼气前期/)
  assert.equal(state(next).人物.沈青舟.寿元.寿命,p.寿元.寿命+10)
})

test('筑基准备只读，正式突破扣三丹，待分配与分次加点跨楼保留，同一步只扣一次',()=>{
  const previousStat=state(session()),p=previousStat.人物.沈青舟
  p.运转功法={} // 测试下调为炼气，原样例的元婴功法不能运转
  Object.assign(p.修炼进度,{大境界:'炼气',小境界:'后期',修炼进度:100})
  previousStat.物品库.test_gate={名称:'筑基丹',描述:'仅供准备',大境界:'筑基',品质:'黄',类型:'消耗品',形式:'丹药',效果:{突破门槛:'筑基'}}
  previousStat.物品库.bonus={...previousStat.物品库.test_gate,名称:'通脉丹',效果:{突破强度:6}}
  p.持有.物品.bonus=1
  previousStat.物品库.assist={...previousStat.物品库.test_gate,名称:'固基丹',效果:{突破辅助:30}}
  p.持有.物品.assist=1
  const without=session({previousStat})
  p.持有.物品.test_gate=1
  const withPill=session({previousStat})
  assert.equal(without.execPlannerTool('check_breakthrough').result.成功率,0)
  assert.equal(without.execPlannerTool('check_breakthrough',{pillId:'bonus'}).result.成功率,0)
  const all={gatePillId:'test_gate',pillId:'bonus',assistPillId:'assist'}
  const r=withPill.execPlannerTool('check_breakthrough',all)
  assert.equal(r.result.选用辅助丹.突破辅助,30)
  assert.equal(r.result.选用门槛丹.名称,'筑基丹')
  assert.equal(r.result.选用加成丹.突破强度,6)
  assert.equal(withPill.execPlannerTool('check_breakthrough',{pillId:['bonus','bonus']}).accepted,false)
  assert.equal(withPill.execPlannerTool('check_breakthrough',{step:1}).accepted,false)
  assert.equal(state(withPill).人物.沈青舟.持有.物品.assist,1)
  assert.equal(state(withPill).人物.沈青舟.持有.物品.bonus,1)
  assert.equal(withPill.execPlannerTool('check_breakthrough').result.筑基丹数量,1)
  assert.equal(withPill.execPlannerTool('attempt_breakthrough',{step:1}).accepted,false)
  assert.equal(state(withPill).人物.沈青舟.持有.物品.test_gate,1)
  assert.deepEqual(Object.keys(withPill.getStats().panelsById),['start'])
  const run=()=>withPill.execPlannerTool('attempt_breakthrough',{step:1,...all})
  const a=run()
  assert.equal(a.accepted,true,a.error)
  assert.equal(a.result.突破.成功,true)
  assert.deepEqual(run(),a)
  assert.equal(plan(withPill,0,'1').accepted,true)
  const pkg=commit(withPill,'道基已成。<panel id="1"/>')
  const next=session({previousStat:pkg.finalSave})
  const after=state(next).人物.沈青舟
  const n=a.result.突破.结算阶段.五维点数
  assert.equal(after.待分配,n)
  assert.deepEqual(after.属性,p.属性)
  for (const id of Object.values(all)) assert.equal(after.持有.物品[id],undefined)
  const add=()=>next.execPlannerTool('allocate_attributes',{step:1,points:{根骨:2}})
  const b=add()
  assert.equal(b.accepted,true,b.error)
  assert.deepEqual(add(),b)
  assert.equal(plan(next,0,'1').accepted,true)
  const pkg2=commit(next,'根骨提升。<panel id="1"/>')
  assert.match(pkg2.panels['1'].data.变化.join(' '),/根骨 \+2/)
  const again=session({previousStat:pkg2.finalSave})
  assert.equal(state(again).人物.沈青舟.待分配,n-2)
  assert.equal(state(again).人物.沈青舟.属性.根骨,p.属性.根骨+2)
  assert.equal(again.execPlannerTool('allocate_attributes',{step:1,points:{根骨:1}}).accepted,false)
})

test('同一回灵丹可在两轮各消费一枚，结丹后剩余库存和物品定义跨楼保留',()=>{
  const previousStat=state(session()),p=previousStat.人物.沈青舟
  p.运转功法={}
  Object.assign(p.修炼进度,{大境界:'筑基',小境界:'后期',修炼进度:100,丹毒:0,天谴:0})
  p.灵根.品阶='单灵根'
  p.属性.悟性=15
  p.资源池.气血损失=p.资源池.灵气损失=0
  p.持有.物品.q=3
  previousStat.物品库.q={名称:'回灵丹',描述:'结丹',大境界:'筑基',品质:'天',类型:'消耗品',形式:'丹药',效果:{恢复灵气:84}}
  const s=session({previousStat})
  const args={firstQiPillId:'q',secondQiPillId:'q'}
  const check=s.execPlannerTool('check_breakthrough',args)
  assert.equal(check.result.回灵丹.find(x=>x.id==='q').数量,3)
  const out=s.execPlannerTool('attempt_breakthrough',{step:1,...args})
  assert.equal(out.accepted,true,out.error)
  assert.deepEqual(out.result.突破.质量阶段,check.result.质量试算)
  assert.equal(plan(s,0,'1').accepted,true)
  const pkg=commit(s,'丹成。<panel id="1"/>')
  const next=state(session({previousStat:pkg.finalSave}))
  assert.equal(next.物品库.q.效果.恢复灵气,84)
  assert.equal(next.人物.沈青舟.持有.物品.q,1)
  assert.equal(next.人物.沈青舟.修炼进度.大境界,'金丹')
})

test('凡界反噬预警不扣费，强冲重试、交接和读档只扣一次',()=>{
  const previousStat=state(session()),p=previousStat.人物.沈青舟
  Object.assign(p.修炼进度,{大境界:'化神',小境界:'后期',修炼进度:100})
  previousStat.物品库.bonus={名称:'试用丹',描述:'试算',大境界:'炼虚',品质:'天',类型:'消耗品',形式:'丹药',效果:{突破强度:12}}
  p.持有.物品.bonus=2
  const s=session({previousStat,playerInput:'在凡界强行冲击炼虚，服一枚试用丹。'})
  const old=state(s)
  assert.match(s.buildPlanningUserMessage(),/凡界.*必败/)
  const preview=s.execPlannerTool('check_breakthrough').result
  assert.equal(preview.凡界反噬.损寿,5)
  assert.deepEqual(state(s),old)
  const run=()=>s.execPlannerTool('attempt_breakthrough',{step:1,pillId:'bonus'})
  const a=run()
  assert.equal(a.result.突破.成功,false)
  assert.deepEqual(run(),a)
  assert.equal(plan(s,0,'1').accepted,true)
  assert.match(s.getGeminiBriefText(),/凡界强冲炼虚前期失败.*反噬损寿5年/)
  const pkg=commit(s,'强冲失败。<panel id="1"/>')
  assert.doesNotMatch(pkg.panels['1'].data.变化.join(' '),/NaN|undefined|强度/)
  const after=state(session({previousStat:pkg.finalSave})).人物.沈青舟
  assert.equal(after.寿元.寿命,p.寿元.寿命-5)
  assert.equal(after.资源池.气血损失,p.资源池.气血损失+preview.凡界反噬.损血)
  assert.equal(after.持有.物品.bonus,1)
})

test('凡界反噬可以寿尽，气血保底不能免除寿尽，交接后仍不可继续突破',()=>{
  const previousStat=state(session()),p=previousStat.人物.沈青舟
  Object.assign(p.修炼进度,{大境界:'化神',小境界:'后期',修炼进度:100})
  p.寿元.寿命=p.寿元.年龄+4
  const s=session({previousStat,playerInput:'在凡界强冲炼虚。'})
  const preview=s.execPlannerTool('check_breakthrough').result
  assert.equal(preview.凡界反噬.寿尽,true)
  const a=s.execPlannerTool('attempt_breakthrough',{step:1})
  assert.equal(a.result.reason,'寿尽')
  assert.ok(a.result.突破.凡界反噬.剩余气血>=1)
  assert.equal(s.execPlannerTool('advance_battle',battle).accepted,false)
  assert.equal(s.execPlannerTool('advance_scene',{...wait,step:2}).accepted,false)
  assert.equal(plan(s,0,'1').accepted,true)
  assert.match(s.getGeminiBriefText(),/已寿尽，立即停笔/)
  const pkg=commit(s,'寿尽。<panel id="1"/>')
  const next=session({previousStat:pkg.finalSave})
  assert.match(next.execPlannerTool('attempt_breakthrough',{step:1}).error,/寿尽/)
})

test('化神发奖、分点、提交、读档和散功贯通。五维独立保存，只撤回实发奖励',()=>{
  const base=state(session()),p=base.人物.沈青舟
  Object.assign(p.修炼进度,{小境界:'后期',修炼进度:100})
  Object.assign(p.技艺.生产类,{医术:125595,炼丹:376785})
  p.技艺.战斗类.神识=1004760
  base.物品库.aid={名称:'悟道丹',描述:'试算',大境界:'化神',品质:'天',类型:'消耗品',形式:'丹药',效果:{突破辅助:40}}
  p.持有.物品.aid=1
  const s=session({previousStat:base})
  const breakthrough=s.execPlannerTool('attempt_breakthrough',{step:1,intentSkills:['医术','炼丹','神识'],assistPillId:'aid'})
  assert.ok(breakthrough.accepted,breakthrough.error)
  assert.ok(s.execPlannerTool('allocate_attributes',{step:2,points:{根骨:2,机敏:2,神魂:2,悟性:2}}).accepted)
  assert.ok(plan(s,0,'1','2').accepted)
  const save=commit(s,'化神。<panel id="1"/>分点。<panel id="2"/>').finalSave
  save.presentNpcIds=['npc_fj_04_002']
  const q=save.人物.沈青舟
  assert.deepEqual(q.先天属性,p.先天属性)
  assert.notDeepEqual(q.属性,q.先天属性)
  assert.equal(q.待分配,0)
  assert.deepEqual(q.突破记录.化神.技艺奖励,{医术:25119,炼丹:50238,神识:100476})
  assert.equal(q.技艺.生产类.医术,150714)
  q.技艺.生产类.医术+=27
  const toName='沈青舟'
  const next=session({previousStat:reload(save)})
  assert.ok(next.execPlannerTool('disperse_cultivation',{step:1,toName}).accepted)
  assert.ok(plan(next,0,'1').accepted)
  const after=state(session({previousStat:commit(next,'散功。<panel id="1"/>').finalSave})).人物.沈青舟
  assert.deepEqual(after.属性,p.先天属性)
  assert.equal(after.待分配,0)
  assert.deepEqual(after.突破记录,{})
  assert.equal(after.技艺.生产类.医术,125622)
  assert.equal(after.技艺.生产类.炼丹,376785)
  assert.equal(after.技艺.战斗类.神识,1004760)
})

test('化神准备仅取三段不同的已知旧事，意境分配与药效只读',()=>{
  const previousStat=state(session()),p=previousStat.人物.沈青舟
  Object.assign(p.修炼进度,{小境界:'后期',修炼进度:100})
  Object.assign(p.技艺.生产类,{医术:125595,炼丹:376785})
  p.技艺.战斗类.神识=1004760
  previousStat.物品库.aid={名称:'悟道丹',描述:'试算',大境界:'化神',品质:'天',类型:'消耗品',形式:'丹药',效果:{突破辅助:40}}
  p.持有.物品.aid=1
  const ev=(id,floor,type,extra={})=>({id,summary:id,floor,type,status:'active',knownBy:['player'],...extra})
  const memoryArchive={events:[ev('往事',1,'见闻'),ev('约定',2,'约定'),ev('故人',3,'见闻',{importance:'高'}),
    ev('秘密',4,'借物',{knownBy:['npc']}),ev('撤销',5,'借物',{status:'corrected'}),ev('未来',99999,'见闻')]}
  const s=session({previousStat,memoryArchive,floor:6})
  const before=state(s)
  const query=args=>s.execPlannerTool('check_breakthrough',args)
  const args={intentSkills:['医术','炼丹','神识'],assistPillId:'aid'}
  assert.deepEqual(query().result.考验.map(x=>x.回忆.事件ID),['往事','约定','故人'])
  assert.equal(query(args).result.质量试算.档,3)
  assert.equal(query({...args,intentSkills:['医术','医术','神识']}).accepted,false)
  assert.deepEqual(state(s),before)
  const empty=session({previousStat,memoryArchive:{events:[]}})
  assert.ok(empty.execPlannerTool('check_breakthrough').result.考验.every(x=>x.回忆===null))
  const a=s.execPlannerTool('attempt_breakthrough',{step:1,...args})
  assert.equal(a.accepted,true,a.error)
  assert.equal(a.result.突破.结算阶段.待分配,8)
  assert.equal(plan(s,0,'1').accepted,true)
  const brief=s.getGeminiBriefText()
  assert.match(brief,/所忆旧事为「约定」/)
  assert.doesNotMatch(brief,/所忆旧事为「(秘密|撤销|未来)」/)
  const pkg=commit(s,'旧事纷至。<panel id="1"/>')
  const next=state(session({previousStat:pkg.finalSave})).人物.沈青舟
  assert.equal(next.技艺.生产类.医术,125595+25119)
  assert.equal(next.技艺.生产类.炼丹,376785+50238)
  assert.equal(next.技艺.战斗类.神识,1004760+100476)
  assert.equal(next.修炼进度.大境界,'化神')
  assert.equal(next.持有.物品.aid,undefined)
})

test('元婴准备使用真实人物战斗读数，辅助丹作用于幻术和神识六击',()=>{
  const previousStat=state(session()),p=previousStat.人物.沈青舟
  Object.assign(p.修炼进度,{大境界:'金丹',小境界:'后期',修炼进度:100})
  p.运转功法={}
  p.持有.功法=[]
  previousStat.物品库.aid={名称:'护心丹',描述:'试算',大境界:'元婴',品质:'天',类型:'消耗品',形式:'丹药',效果:{突破辅助:5}}
  p.持有.物品.aid=1
  const s=session({previousStat})
  const r=s.execPlannerTool('check_breakthrough',{assistPillId:'aid'})
  assert.equal(r.accepted,true,r.error)
  assert.equal(r.result.质量试算.记录.length,6)
  assert.ok(r.result.质量试算.记录.every(x=>x.原攻分-x.攻分===5))
  assert.equal(state(s).人物.沈青舟.持有.物品.aid,1)
  const a=s.execPlannerTool('attempt_breakthrough',{step:1,assistPillId:'aid'})
  assert.equal(a.accepted,true,a.error)
  assert.deepEqual(a.result.突破.质量阶段,r.result.质量试算)
  assert.equal(state(s).人物.沈青舟.持有.物品.aid,undefined)
})

test('在场 NPC 化神只消耗自己的药，自动加点并持久化，玩家资产和记忆隔离',()=>{
  const previousStat=state(session()),p=previousStat.人物.韩映雪
  previousStat.presentNpcIds=[p.人物ID]
  Object.assign(p.修炼进度,{大境界:'元婴',小境界:'后期',修炼进度:100,丹毒:0,天谴:0})
  p.属性.悟性=25
  p.灵根.品阶='单灵根'
  p.技艺.战斗类.炼体=100000000
  previousStat.物品库.aid={名称:'悟道丹',描述:'试算',大境界:'化神',品质:'天',类型:'消耗品',形式:'丹药',效果:{突破辅助:40}}
  p.持有.物品.aid=1
  const s=session({previousStat}),args={npcName:'韩映雪',assistPillId:'aid'}
  const player=structuredClone(state(s).人物.沈青舟)
  assert.equal(s.execPlannerTool('check_breakthrough',{npcName:'厉无常'}).accepted,false)
  assert.equal(s.execPlannerTool('check_breakthrough',{npcName:'沈青舟'}).accepted,false)
  const q=s.execPlannerTool('check_breakthrough',args)
  assert.equal(q.accepted,true,q.error)
  assert.ok(q.result.考验.every(x=>!x.回忆))
  const run=()=>s.execPlannerTool('attempt_breakthrough',{step:1,...args})
  const out=run()
  assert.equal(out.accepted,true,out.error)
  assert.deepEqual(run(),out)
  const r=out.result.突破.结算阶段
  assert.equal(r.自动分配.根骨,2)
  assert.equal(Object.values(r.自动分配).reduce((a,b)=>a+b),r.五维点数)
  assert.deepEqual(state(s).人物.沈青舟,player)
  assert.equal(plan(s,0,'1').accepted,true)
  assert.match(s.getGeminiBriefText(),/韩映雪由元婴后期突破至化神前期/)
  const pkg=commit(s,'韩映雪突破。<panel id="1"/>')
  const next=state(session({previousStat:pkg.finalSave})).人物.韩映雪
  assert.equal(next.属性.根骨,p.属性.根骨+2)
  assert.equal(next.待分配,0)
  assert.equal(next.持有.物品.aid,undefined)
  assert.equal(next.修炼进度.大境界,'化神')
  assert.deepEqual(next.突破记录.化神.技艺奖励,r.技艺奖励)
  const again=session({previousStat:{...pkg.finalSave,presentNpcIds:[p.人物ID]}})
  const reset=again.execPlannerTool('disperse_cultivation',{step:1,toName:'韩映雪'})
  assert.ok(reset.accepted,reset.error)
  const back=state(again).人物.韩映雪
  assert.deepEqual(back.属性,p.先天属性)
  assert.deepEqual(back.技艺,p.技艺)
  assert.equal(back.待分配,0)
  assert.deepEqual(back.突破记录,{})
})

test('化神未选三门意境时不生成突破面板',()=>{
  const previousStat=state(session())
  Object.assign(previousStat.人物.沈青舟.修炼进度,{小境界:'后期',修炼进度:100})
  const s=session({previousStat})
  assert.match(s.buildPlanningUserMessage(),/化神须按忆旧、偿缘、问心选择三门不同技艺/)
  const result=s.execPlannerTool('attempt_breakthrough',{step:1})
  assert.equal(result.accepted,false)
  assert.equal(result.panelId,null)
  assert.equal(plan(s,0).accepted,true)
  assert.deepEqual(Object.keys(s.getStats().panelsById),['start'])
  assert.deepEqual(state(s).人物.沈青舟.修炼进度,previousStat.人物.沈青舟.修炼进度)
})

test('先转场再战斗，拒绝改参重算战果，跨楼保留时钟与未结束的战况',()=>{
  const s=session()
  assert.equal(s.execPlannerTool('advance_scene',local).accepted,true)
  openFight(s)
  const r=s.execPlannerTool('advance_battle',battle)
  assert.equal(s.execPlannerTool('advance_battle',{rounds:2}).accepted,false)
  assert.equal(r.panelId,'2')
  assert.equal(s.execPlannerTool('advance_scene',{...wait,step:2}).accepted,false)
  assert.equal(plan(s,0,'1','2').elapsedSeconds,901)
  const facts=s.exportRecoveryDraft().handoffObj.factsLocked
  assert.ok(facts.findIndex(x=>x.includes('15分后'))>0)
  assert.ok(facts.findIndex(x=>x.includes('切磋经过'))>facts.findIndex(x=>x.includes('15分后')))
  const brief=s.getGeminiBriefText()
  assert.match(brief,/剑麓外山雪谷[\s\S]*迎客堂[\s\S]*<panel id="1"\/>[\s\S]*酉时过5分1秒[\s\S]*切磋经过1秒[\s\S]*<panel id="2"\/>/)
  assert.equal(state(s).地点.具体地点,local.specificPlace)
  const pkg=commit(s)
  const next=session({previousStat:pkg.finalSave})
  assert.equal(state(next).战况.已过轮数,1)
  assert.equal(next.execPlannerTool('advance_scene',travel).accepted,false)
  const nextReport=next.execPlannerTool('advance_battle',battle)
  assert.equal(nextReport.elapsedSeconds,1)
  assert.equal(state(next).时间.秒,pkg.finalSave.时间.秒+1)
})

test('普通对话遇状态到期先返回规划，试算不写入，改走显式等待只扣一次',()=>{
  const baseline=state(session())
  const pool=baseline.人物.沈青舟.资源池
  pool.气血损失=100
  pool.常规状态=[{名称:'回春',层数:2,效果:{每秒气血:'+20'}}]
  const s=session({previousStat:baseline})
  assert.equal(plan(s,5).accepted,false)
  assert.equal(state(s).人物.沈青舟.资源池.气血损失,100)
  const r=s.execPlannerTool('advance_scene',{...wait,duration:{unit:'秒',value:5}})
  assert.equal(r.result.变化.气血,40)
  assert.equal(plan(s,0,r.panelId).elapsedSeconds,5)
  assert.equal(state(s).人物.沈青舟.资源池.气血损失,60)
})

test('真实节点转场和面板按候选恢复，首段不重复时空栏，漏标只补显示',()=>{
  const s=session()
  const before=state(s)
  assert.equal(s.execPlannerTool('advance_scene',{...travel,nodeId:'unknown'}).accepted,false)
  assert.deepEqual(state(s),before)
  const r=s.execPlannerTool('advance_scene',travel)
  assert.equal(plan(s,0,r.panelId).elapsedSeconds,122053)
  const pkg=commit(s,'韩映雪告辞。厉无常离去。你独自离开雪谷。',{presenceReviews:['npc_fj_04_002','npc_enemy_li'].map((id,i)=>
    ({id,status:'离场',atStart:true,quote:i?'厉无常离去':'韩映雪告辞'}))})
  const resume=session({previousStat:pkg.finalSave})
  assert.match(resume.buildPlanningUserMessage(),/剑麓迎仙镇/)
  assert.doesNotMatch(resume.buildPlanningUserMessage(),/【敌方·厉无常/)
  const el={}
  pkg.panels['1'].data.天气='<script>坏</script>'
  for (const prose of ['正文','<panel id="1"/>抵达。<panel id="1"/>','正文<panel id="999"/>']) {
    renderProseWithBattlePanels(el,prose,'',1,pkg.panels)
    assert.equal((el.innerHTML.match(/剑麓迎仙镇/g)||[]).length,1)
    assert.doesNotMatch(el.innerHTML,/<script>|<panel/)
    assert.equal(el.innerHTML.includes('外山雪谷'),!prose.startsWith('<panel'))
  }
})

test('师徒研习、写书共享行动序号和面板，撤回重试及跨楼不重复结算',()=>{
  const before=state(session())
  before.presentNpcIds=['npc_fj_04_002']
  before.人物.沈青舟.持有.灵石=50000
  before.人物.韩映雪.技艺.战斗类.阵法=0
  const s=session({previousStat:before})
  const practice={step:1,skill:'阵法',npcName:'韩映雪',mode:'teach',duration:{value:30,unit:'日'}}
  const a=s.execPlannerTool('practice_skill',practice)
  assert.ok(a.accepted,a.error)
  assert.equal(a.result.研习.学员,'韩映雪')
  assert.ok(a.result.研习.实得>0)
  assert.deepEqual(s.execPlannerTool('practice_skill',practice),a)
  const make=s.execPlannerTool('generate_book',{step:2,name:'藏锋',realm:'筑基',quality:'凡',skill:'阵法',completeness:70})
  const id=make.result.书目.bookId
  assert.ok(s.execPlannerTool('manage_inventory',{step:3,actions:[{op:'获得',id,origin:'任务奖励'}]}).accepted)
  const copy={step:4,bookId:id,quantity:2}
  const b=s.execPlannerTool('scribe_book',copy)
  assert.ok(b.accepted,b.error)
  assert.equal(b.result.抄录.现有,3)
  assert.deepEqual(s.execPlannerTool('scribe_book',copy),b)
  assert.equal(plan(s,1,'1','2','3','4').accepted,false)
  assert.ok(plan(s,0,'1','2','3','4').accepted)
  assert.match(s.getGeminiBriefText(),/研习或写书结果落定后.*panel id="1"/)
  const prose='指点阵法。<panel id="1"/>书目。<panel id="2"/>得书。<panel id="3"/>抄罢。<panel id="4"/>'
  const draft=reload(s.exportRecoveryDraft({rawProse:prose}))
  const pkg=commit(session({restoredDraft:draft}),prose),el={}
  renderProseWithBattlePanels(el,prose,'',1,pkg.panels)
  assert.match(el.innerHTML,/师徒研习.*韩映雪.*抄录.*藏锋.*70%/)
  const after=state(session({previousStat:pkg.finalSave}))
  assert.equal(after.人物.韩映雪.技艺.战斗类.阵法,a.result.研习.实得)
  assert.equal(after.人物.沈青舟.持有.物品[id],3)
  assert.equal(after.人物.沈青舟.持有.灵石,50000-b.result.抄录.支出)
  assert.equal(before.人物.韩映雪.技艺.战斗类.阵法,0)
})

test('雪谷战斗跨楼累计，终局与草稿重放不重复结算，面板只展示玩家收获',()=>{
  const s=session(),before=state(s)
  openFight(s)
  const first=s.execPlannerTool('advance_battle',battle)
  assert.equal(first.ended,false)
  assert.equal(first.技艺成长,undefined)
  assert.deepEqual(state(s).人物.沈青舟.技艺,before.人物.沈青舟.技艺)
  assert.ok(plan(s,0,first.panelId).accepted)
  const previousStat=commit(s).finalSave
  assert.ok(previousStat.战况.技艺实践.沈青舟)
  previousStat.战况.环境伤害=[{名称:'雪崩',大境界:'大乘',目标:['厉无常']}]
  const t=session({previousStat})
  const end=t.execPlannerTool('advance_battle',battle)
  assert.ok(end.ended)
  assert.ok(end.技艺成长.every(x=>x.人物==='沈青舟'))
  const x=end.技艺成长.find(g=>g.技艺==='御物')
  assert.equal(x.有效次数,2)
  assert.ok(x.实得>0)
  assert.deepEqual(t.execPlannerTool('advance_battle',battle),end)
  assert.ok(plan(t,0,end.panelId).accepted)
  const prose='雪势渐缓。<panel id="1"/>'
  const pkg=commit(session({restoredDraft:reload(t.exportRecoveryDraft({rawProse:prose}))}),prose)
  const el={}
  renderProseWithBattlePanels(el,prose,'',2,pkg.panels)
  assert.match(el.innerHTML,/战后技艺成长[\s\S]*御物 2 次/)
  const after=state(session({previousStat:pkg.finalSave}))
  assert.ok(!after.战况)
  assert.equal(after.人物.沈青舟.技艺.战斗类.御物,x.原值+x.实得)
  assert.equal(after.人物.沈青舟.技艺余量.御物,x.余量)
  assert.ok(after.人物.厉无常.技艺.战斗类.御物>before.人物.厉无常.技艺.战斗类.御物)
})

test('在场旁观 NPC 寿尽不打断玩家，跨楼不能重新登场',()=>{
  const previousStat=state(session()), life=previousStat.人物.韩映雪.寿元
  previousStat.presentNpcIds=['npc_fj_04_002','npc_enemy_li']
  Object.assign(life,{年龄:life.寿命-1,年内已过秒:31535999})
  const s=session({previousStat})
  const r=s.execPlannerTool('advance_scene',{step:1,mode:'wait',duration:{value:1,unit:'日'}})
  assert.equal(r.result.elapsedSeconds,86400)
  assert.ok(plan(s,0,'1').accepted)
  const next=commit(s).finalSave
  assert.equal(next.人物.韩映雪.寿元.年龄,life.寿命)
  const t=session({previousStat:next})
  assert.equal(t.execPlannerTool('prepare_character',{id:'npc_fj_04_002'}).accepted,false)
  assert.ok(plan(t,0).accepted)
  t.buildSettlementUserMessage('你独自望着山间的积雪。')
  assert.equal(t.execSettlementTool('submit_settlement',{verdict:'OK',npcUpdates:[
    {name:'韩映雪',fields:{道侣:true},affinityDelta:10,quote:'你独自望着山间的积雪'}
  ]}).accepted,false)
})

test('中断后不能以等待或换场补足时长，同参重试仍返回原回执',()=>{
  const previousStat=state(session()),p=previousStat.人物.沈青舟
  Object.assign(p.修炼进度,{小境界:'后期',修炼进度:99.999999999})
  if(p.境界) p.境界.小境界='后期'
  const s=session({previousStat}),a={step:1,duration:{value:30,unit:'日'}}
  const r=s.execPlannerTool('meditate',a)
  assert.equal(r.result.elapsedSeconds,1)
  assert.match(r.result.reason,/大境界突破/)
  assert.equal(s.execPlannerTool('advance_scene',{step:2,mode:'wait',duration:{unit:'秒',value:2591999}}).accepted,false)
  assert.equal(s.execPlannerTool('advance_scene',{...local,step:2}).accepted,false)
  assert.deepEqual(s.execPlannerTool('meditate',a),r)
  assert.equal(plan(s,0,'1').elapsedSeconds,1)
})

test('打坐和长期双修保留灵兽寿尽回执与面板，过期出战引用不再进简报',()=>{
  for(const [name,extra] of [['meditate',{}],['dual_cultivate',{mode:'long',npcName:'韩映雪'}]]){
    const previousStat=state(session()),life=previousStat.人物.沈青舟.持有.灵兽.乘风.寿元
    previousStat.presentNpcIds=['npc_fj_04_002']
    Object.assign(life,{年龄:life.寿命-1,年内已过秒:31535999})
    const s=session({previousStat})
    const r=s.execPlannerTool(name,{step:1,duration:{unit:'日',value:2},...extra})
    assert.ok(r.result.变化.灵兽.some(x=>x.寿尽))
    assert.match(JSON.stringify(s.exportRecoveryDraft().panelsById),/寿尽/)
    assert.ok(s.execPlannerTool('submit_plan_handoff',{elapsedSeconds:0,stopAt:'修炼结束',
      refs:{mvu:[{owner:'沈青舟',key:'乘风'}]},beats:[{order:1,summary:'修炼',panelId:'1'}]}).accepted)
    assert.doesNotMatch(s.getGeminiBriefText(),/乘风/)
  }
})
