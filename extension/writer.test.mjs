import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { createPlanDTurnSession, PLAN_D_PLANNER_TOOLS } from './cultivation-remake/src/slice-session.mjs'
import { createPlannerMenu } from './cultivation-remake/src/planner-groups.mjs'
import { worldRules } from './cultivation-remake/src/world-rules.mjs'

const read=name=>JSON.parse(fs.readFileSync(new URL('./cultivation-remake/data/'+name+'.json',import.meta.url),'utf8'))
const data={rawGraph:read('fanjie_graph'),loreDomains:read('lore_domains'),hanPreset:read('preset_han'),hanLore:read('lore_han'),npcCatalog:read('characters')}
const han='npc_fj_04_002', enemy='npc_enemy_li'
const session=(playerInput='看看四周。')=>createPlanDTurnSession(data,{playerInput})
const state=s=>s.exportRecoveryDraft().stagedSave
function plan(s,beats=[{summary:'稍候。'}],options={}) {
  return s.execPlannerTool('submit_plan_handoff',{
    scene:{},elapsedSeconds:0,stopAt:'等候回应',beats:beats.map((b,i)=>({order:i+1,...b})),...options
  })
}
function render(s,...args) {
  const r=plan(s,...args)
  assert.ok(r.accepted,r.error)
  return s.getGeminiBriefText()
}

test('规划和正文共用凡界常识。传音符用代词、明确提及、无联络时均只出现一次',()=>{
  for(const input of ['再听一次刚才那张符。','传讯符和传音符有什么分别？','看看四周。']){
    const s=session(input)
    const menu=createPlannerMenu(PLAN_D_PLANNER_TOOLS,s.buildSelectionContext())
    menu.select({groups:[]})
    assert.ok(menu.current().systemPrompt.includes(worldRules))
    const brief=render(s)
    assert.ok(brief.startsWith('【凡界】\n'+worldRules))
    assert.equal(brief.split('阅后自焚').length,2)
    assert.doesNotMatch(brief,/不记残符|不建物品|增减库存|严禁|程序解析|文风隔离|创作抓手|角色扮演|故事示例|新事实核验/)
    assert.ok(brief.endsWith('<story_end/>'))
    assert.match(s.buildSettlementUserMessage('你听完了口信。'),/阅后自焚[\s\S]*不记残符/)
  }
})

test('地点自动取公开资料，重复引用只展示一次，门内地标和暗面不随节点进入',()=>{
  const s=session(),id=state(s).地点.节点
  const {node}=s.world.tools.getLocation({nodeId:id,mode:'writer'})
  assert.ok(render(s).includes(node.brief))
  const text=render(session(),undefined,{refs:{locations:[id,id]}})
  assert.equal(text.split(node.overview).length,2)
  assert.equal(text.split(node.rules).length,2)
  assert.doesNotMatch(text,/loc_fj_|gm\.|隐藏地标|仅规划可见/)
})

test('同一段警告区分观察者，第三步收到见闻范围。越界 ID 退回重交，不静默扩大知情',()=>{
  const opts={refs:{characters:[{id:han}]}}
  const heard=ids=>[{summary:'听到示警。',newFacts:['后山有伏兵'],observableBy:ids}]
  const s=session()
  for (const id of ['unknown',enemy,'__proto__']) assert.equal(plan(s,heard([id]),opts).accepted,false)
  const npc=render(s,heard([han]),opts)
  assert.match(npc,/仅韩映雪感知.*示警.*后山有伏兵/)
  assert.ok(!npc.includes(han))
  assert.match(s.buildSettlementUserMessage('韩映雪听到示警。'),/第1拍.*直接见闻限 npc_fj_04_002/)
  assert.match(render(session(),heard(['player']),opts),/仅主角感知.*示警/)
  assert.match(render(session(),heard([]),opts),/仅读者可见.*示警/)
  assert.match(render(session(),heard([han,han,'player']),opts),/仅韩映雪、主角感知/)
})

test('日常在场保留人物基线。外观细节、穿搭习惯和原声例句依交接展开',()=>{
  const brief=fields=>render(session(),undefined,{refs:{characters:[{id:han,fields}]}})
  const ordinary=brief([])
  assert.match(ordinary,/实时着装：/)
  assert.match(ordinary,/声口定调/)
  assert.doesNotMatch(ordinary,/原声例句|外观魅力细节|穿衣偏好与随身信物/)
  const detail=brief(['appearance','clothing','manner'])
  for (const key of ['原声例句','外观魅力细节','穿衣偏好与随身信物']) assert.ok(detail.includes(key))
  assert.ok(detail.length>ordinary.length)
})

test('剧情事项只在指定拍给予写作提示，正文用词不触发事项，检测不提前落盘',()=>{
  const plain=render(session('测灵根，任命执事，生出器灵。'),[{summary:'听说有人测灵根。'}])
  assert.doesNotMatch(plain,/同句写明/)
  const s=session(), before=state(s)
  const brief=render(s,[{summary:'验灵。',record:['测灵根']},{summary:'任职。',record:['任免']},
    {summary:'灵智初开。',record:['器灵初生']}])
  assert.match(brief,/验灵。\n同句写明受测者.*五行.*原属五行/)
  assert.match(brief,/任职。\n同句写明当事人.*解除.*职务/)
  assert.match(brief,/灵智初开。\n同句写明持有者.*装备全名.*名字.*下轮/)
  assert.doesNotMatch(brief,/rootTests|spiritBirths|identityChanges|submit_settlement/)
  assert.deepEqual(state(s).人物,before.人物)
  assert.equal(plan(session(),[{summary:'试验',record:['其他']}]).accepted,false)
})

test('转场、等待各按面板时间出现。无分段回执的对白只有起止',()=>{
  const s=session()
  const first=s.execPlannerTool('advance_scene',{mode:'local',step:1,specificPlace:'迎客堂',duration:{unit:'分',value:15}})
  const second=s.execPlannerTool('advance_scene',{mode:'wait',step:2,duration:{unit:'分',value:15}})
  const text=render(s,[{summary:'离开雪谷。'},{summary:'抵达。',panelId:first.panelId},{summary:'等待。',panelId:second.panelId}])
  const order=['申时过1小时50分','剑麓外山雪谷','离开雪谷。','抵达。','酉时过5分','迎客堂','<panel id="1"/>','等待。','酉时过20分','<panel id="2"/>','【段末】']
  let last=-1
  for(const word of order){
    assert.ok(text.indexOf(word)>last,word)
    last=text.indexOf(word)
  }
  const short=render(session(),[{summary:'问价。'},{summary:'等候。'}],{elapsedSeconds:90})
  assert.match(short,/申时过1小时50分[\s\S]*问价。[\s\S]*等候。[\s\S]*段末.*\n.*申时过1小时51分30秒/)
  assert.doesNotMatch(short,/<panel /)
})

test('移除致死拦截。普通护盾可用任意名称，明确声称改判的物品与叙述效果退回',()=>{
  const s=session(),f={step:1,form:'符箓',realm:'筑基',quality:'玄',name:'替死符'}
  const before=state(s)
  for(const args of [
    {...f,keywords:['替死']},{...f,keywords:['护盾'],description:'可替死一次'},
    {...f,form:'丹药',storyEffect:'气血归零时自动复活'},
    {step:1,form:'杂物',name:'玉佩',description:'免死一次'},
    {step:1,form:'杂物',name:'用过的传音符',description:'可反复收听',origin:'剧情发放'}
  ]){
    const r=s.execPlannerTool('generate_item',args)
    assert.equal(r.accepted,false,JSON.stringify(args))
    assert.deepEqual(state(s),before)
  }
  assert.ok(s.execPlannerTool('generate_item',{...f,keywords:['护盾'],description:'只有护盾，不能替死。'}).accepted)
  const shield=Object.values(state(s).物品库).find(x=>x.名称===f.name)
  assert.deepEqual(Object.keys(shield.效果),['获得护盾'])
  assert.ok(s.execPlannerTool('generate_item',{step:2,form:'杂物',name:'家书',description:'一封报平安的书信'}).accepted)
  assert.ok(!JSON.stringify(data.npcCatalog).includes('致命伤害前'))
})
