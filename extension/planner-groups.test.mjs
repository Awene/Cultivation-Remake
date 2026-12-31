import test from 'node:test'
import assert from 'node:assert/strict'
import {createPlannerMenu} from './cultivation-remake/src/planner-groups.mjs'
import {PLAN_D_PLANNER_TOOLS as tools,PLAN_D_PLANNER_ACTIONS,PLAN_D_SETTLEMENT_TOOLS as settlement} from './cultivation-remake/src/slice-session.mjs'
import {withRelicTools} from './cultivation-remake/src/relic-actions.mjs'
import {grantRelic} from './cultivation-remake/lib/character/relics.mjs'
import {runPlanDToolLoop} from './cultivation-remake/src/tool-loop.mjs'

const select='load_tool_groups', submit='submit_plan_handoff'
const names=list=>list.map(t=>t.function.name)
const available=view=>names(view.tools)
const choices=createPlannerMenu(tools,'').current().tools[0].function.parameters.properties.groups.items.enum
const viewOf=groups=>{
  const menu=createPlannerMenu(tools,'测试')
  assert.equal(menu.select({groups}).accepted,true)
  return menu.current()
}

test('遍历 512 个组组合，常驻工具齐全，规则只引用实际可调用工具，声明无重复无缺漏',()=>{
  assert.equal(choices.length,9)
  assert.equal(tools.length,61)
  assert.ok(available(viewOf(['伙伴器灵'])).includes('remove_companion'))
  assert.equal(names(settlement).includes(select),false)
  const core=available(viewOf([]))
  assert.equal(core.length,10)
  const all=available(viewOf(choices))
  assert.deepEqual(new Set(all),new Set([select,...names(tools)]))
  for (let mask=0;mask<2**choices.length;mask++) {
    const picks=choices.filter((_,i)=>mask&(1<<i))
    const view=viewOf(picks), offered=available(view)
    assert.equal(new Set(offered).size,offered.length)
    const expected=new Set([...core,...picks.flatMap(k=>available(viewOf([k])))])
    assert.deepEqual(new Set(offered),expected)
    const text=view.systemPrompt+JSON.stringify(view.tools)
    for (const name of names(tools)) {
      if(!expected.has(name)) assert.ok(!text.includes(name),name+' 未加载但提示词或工具说明仍在引导调用')
    }
  }
  assert.throws(()=>createPlannerMenu([...tools,tools[0]],''),/分类/)
  assert.throws(()=>createPlannerMenu(tools.slice(1),''),/分类/)
})

test('使用者询价与成交、习方与生产、测根与换根分别拥有独立边界',()=>{
  const base=viewOf([])
  assert.ok(available(base).includes('inspect_inventory'))
  assert.match(base.systemPrompt,/普通测灵根/)
  assert.match(base.systemPrompt,/create.体质/)
  assert.ok(available(viewOf(['修炼突破'])).includes('generate_physique'))
  for (const word of ['generate_physique','change_assets','replace_spiritual_root','repair_items','advance_battle','study_book'])
    assert.ok(!available(base).includes(word))
  assert.match(viewOf(['物品交易']).systemPrompt,/已扣灵石/)
  assert.match(viewOf(['传功重修']).systemPrompt,/来源死亡/)
  const books=available(viewOf(['典籍技艺']))
  assert.ok(books.includes('study_book')&&!books.includes('craft_batch'))
  assert.ok(available(viewOf(['生产改铸'])).includes('craft_batch'))
  assert.ok(!names(tools).includes('save_recipe'))
  for (const k of ['战斗搜刮','伙伴器灵','修炼突破','生产改铸'])
    assert.equal(available(viewOf([k])).filter(n=>n==='inspect_crafting').length,1)
})

const load=(...groups)=>[select,{groups}]
const done=[submit,{elapsedSeconds:0,scene:{},beats:[{order:1,summary:'停步'}],stopAt:'等候'}]
async function exercise(queue,context='我问他，倘若我想买丹药，又要几枚灵石？',respond,route={source:'deepseek'}) {
  const sent=[],executed=[]
  const menu=createPlannerMenu(tools,context)
  const result=await runPlanDToolLoop({
    stage:'plan',route,menu,userContent:'本轮详细资料',terminalTool:submit,maxTurns:9,
    sideEffectTools:PLAN_D_PLANNER_ACTIONS,
    async hostSendRequest(_,messages,maxTokens,options,override){
      sent.push({messages:structuredClone(messages),names:names(override.tools),choice:override.tool_choice,maxTokens})
      const next=queue.shift()
      if (!next) throw Error('出现额外请求')
      const calls=Array.isArray(next[0])?next:[next]
      return {choices:[{finish_reason:'tool_calls',message:{role:'assistant',content:null,
        tool_calls:calls.map(([name,args],i)=>({id:'t'+sent.length+'-'+i,type:'function',
          function:{name,arguments:JSON.stringify(args)}}))}}]}
    },
    execTool(name,args){executed.push(name);return respond?.(name,args)??{accepted:true,marker:'保留前一步的回执',step:args.step}}
  })
  return {result,sent,executed}
}

test('宿主逐个执行所有带 step 的行动，体质变更与交接混批时整批退回',async()=>{
  const save={玩家名:'甲',人物:{甲:{}}}
  assert.equal(withRelicTools(tools,save,'甲'),tools)
  grantRelic(save,'甲','gu')
  const expanded=withRelicTools(tools,save,'甲')
  assert.deepEqual(names(expanded).filter(name=>!names(tools).includes(name)),['use_relic'])
  const required=expanded.filter(t=>t.function.parameters.required?.includes('step'))
  assert.deepEqual([...PLAN_D_PLANNER_ACTIONS].sort(),[...names(required),'prepare_character','create_battle','advance_battle'].sort())
  const change=['generate_physique',{step:1,体质:{品阶:'道体'}}]
  const {result,executed}=await exercise([load('修炼突破'),[change,done],change,done])
  assert.equal(result.status,'TERMINAL_ACCEPTED',result.error)
  assert.ok(result.trace.some(x=>x.rejected==='MIXED_TERMINAL_AND_SIDE_EFFECT'))
  assert.deepEqual(executed,['generate_physique',submit])
})

test('没有按玩家字面选组。相同输入服从 DS 的不同选择，首次只允许选组，选组不进正文或游戏行动',async()=>{
  const input='这柄剑我不买了。她之前说的事呢？'
  for (const groups of [[],['地点回查'],['战斗搜刮','物品交易']]) {
    const {result,sent,executed}=await exercise([[select,{groups}],done],input)
    assert.equal(result.status,'TERMINAL_ACCEPTED',result.error)
    assert.deepEqual(executed,[submit])
    assert.equal(sent.length,2)
    assert.deepEqual(sent[0].names,[select])
    assert.equal(sent[0].messages[1].content,input)
    assert.ok(sent[0].maxTokens<sent[1].maxTokens)
    assert.deepEqual(sent[1].names,available(viewOf(groups)))
    assert.equal(sent[1].messages.length,2)
    assert.equal(sent[1].messages[1].content,'本轮详细资料')
    assert.equal(result.terminalAttempts,1)
  }
})

test('漏选不能绕过工具白名单。补选隔次生效，保留原组、原回执和此前行动顺序',async()=>{
  const pay=['change_assets',{step:1,currency:-2,reason:'购买'}]
  const {result,sent,executed}=await exercise([
    load('地点回查'),['search_nodes',{query:'山门'}],pay,load('物品交易','伙伴器灵'),pay,done
  ])
  assert.equal(result.status,'TERMINAL_ACCEPTED',result.error)
  assert.deepEqual(executed,['search_nodes','change_assets',submit])
  assert.equal(result.trace.filter(x=>x.reason==='UNKNOWN_TOOL').length,1)
  assert.ok(!sent[3].names.includes('change_assets'))
  assert.match(JSON.parse(sent[3].messages.at(-1).content).error,/load_tool_groups.*物品交易/)
  for(const key of ['get_floor_excerpt','change_assets','set_artifact_spirit']) assert.ok(sent[4].names.includes(key))
  assert.match(JSON.stringify(sent[4].messages),/保留前一步的回执/)
  assert.equal(result.terminalAttempts,1)
})

test('拒绝畸形选组、混批和提前提交，合法补选前不泄露也不执行隐藏动作',async()=>{
  const pay=['change_assets',{step:1,currency:-2,reason:'买药'}]
  const {result,sent,executed}=await exercise([
    done,load('物品交易','未知组'),load('物品交易','物品交易'),[load('物品交易'),pay],
    load(),[load('物品交易'),done],[load('物品交易'),pay],load('地点回查'),done
  ])
  assert.equal(result.status,'TERMINAL_ACCEPTED',result.error)
  assert.equal(result.terminalAttempts,1)
  assert.equal(result.reqCount,9)
  for (const x of sent.slice(0,5)) assert.deepEqual(x.names,[select])
  assert.ok(sent.every(x=>!x.names.includes('change_assets')))
  assert.deepEqual(executed,[submit])
  assert.equal(result.trace.filter(x=>x.rejected==='MIXED_GROUP_SELECTION').length,3)
})

test('首次选组不占原有 8 次规划预算。缺交接安全停止，下一轮不继承已选组',async()=>{
  const query=['search_nodes',{query:'山门'}]
  const a=await exercise([load('战斗搜刮'),...Array(7).fill(query),done])
  assert.equal(a.result.status,'TERMINAL_ACCEPTED',a.result.error)
  assert.equal(a.result.reqCount,9)
  const b=await exercise([load(),...Array(8).fill(query)])
  assert.equal(b.result.status,'LOOP_LIMIT')
  assert.equal(b.result.terminalAttempts,0)
  assert.ok(!b.sent[1].names.includes('advance_battle'))
})

test('末次只交接，前一轮仍能执行行动；无交接时末次的伪造扣款不执行',async()=>{
  const q=['search_nodes',{query:'山门'}],pay=['change_assets',{step:1,currency:-70,reason:'已购'}]
  const start=[load('物品交易'),...Array(6).fill(q)]
  const a=await exercise([...start,pay,done])
  assert.equal(a.result.status,'TERMINAL_ACCEPTED')
  assert.deepEqual(a.sent.at(-1).names,[submit])
  assert.ok(a.sent.at(-2).names.includes('change_assets'))
  assert.match(a.sent.at(-2).messages.at(-1).content,/剩余.*2/)
  for(const req of a.sent.slice(1)){
    assert.equal(req.messages[1].content,'本轮详细资料')
    assert.equal(req.messages.filter(m=>m.content?.includes('【规划预算】')).length,req===a.sent[6]||req===a.sent[7]||req===a.sent[8]?1:0)
    assert.doesNotMatch(req.messages.at(-1).content??'',/无战斗回执/)
  }
  assert.match(a.sent.at(-1).messages.at(-1).content,/仅.*交接/)
  assert.deepEqual(a.sent[0].choice,{type:'function',function:{name:select}})
  assert.ok(a.sent.slice(1,-1).every(req=>req.choice==='auto'))
  assert.deepEqual(a.sent.at(-1).choice,{type:'function',function:{name:submit}})
  const other=await exercise([...start,pay,done],undefined,undefined,{source:'custom',model:'other'})
  assert.ok(other.sent.every(req=>req.choice==='auto'))
  assert.deepEqual(a.executed.slice(-2),['change_assets',submit])
  const b=await exercise([...start,q,pay])
  assert.equal(b.result.status,'LOOP_LIMIT')
  assert.equal(b.result.reqCount,9)
  assert.ok(!b.executed.includes('change_assets'))
})

test('倒数第二次仍能推进既有战斗，不能再新建需要后续行动的草案或补选',async()=>{
  const q=['search_nodes',{query:'山门'}]
  const a=await exercise([load('战斗搜刮'),...Array(6).fill(q),['create_battle',{}],done])
  assert.ok(a.sent.at(-3).names.includes('create_battle'))
  assert.ok(a.sent.at(-2).names.includes('advance_battle'))
  assert.ok(!a.sent.at(-2).names.includes('create_battle'))
  assert.ok(!a.sent.at(-2).names.includes(select))
  assert.ok(!a.executed.includes('create_battle'))
  assert.match(a.sent.at(-1).messages.at(-2).content,/剩余请求不足/)
  assert.match(a.sent.at(-2).messages.at(-1).content,/无战斗回执/)
  assert.match(a.sent.at(-1).messages.at(-1).content,/无战斗回执/)
  assert.equal(a.result.status,'TERMINAL_ACCEPTED')
})
test('空事件和空章节各自关闭，首轮选组不变，查人物和原文不受影响',()=>{
  for(const events of [[],[{}]])for(const chapters of [[],[{}]]){
    const menu=createPlannerMenu(tools,'测试',{events,chapters})
    assert.deepEqual(available(menu.current()),[select])
    menu.select({groups:['地点回查']})
    const v=menu.current()
    assert.equal(available(v).includes('search_memory'),!!events.length)
    assert.equal(available(v).includes('search_chapters'),!!chapters.length)
    assert.ok(available(v).includes('get_floor_excerpt')&&available(v).includes('search_character'))
  }
})

test('换词但检索未新增记录才收起该工具，同批算一次，有新命中则重新计算',async()=>{
  const q=query=>['search_memory',{query}],empty=q('空'),same=q('旧')
  const {result,sent,executed}=await exercise([load('地点回查'),[empty,empty],same,empty,q('新'),same,same,empty,done],
    '查一查', (name,args)=>name==='search_memory'?{items:args.query==='空'?[]:[{id:args.query}]}:null)
  assert.equal(result.status,'TERMINAL_ACCEPTED')
  assert.ok(sent.slice(1,7).every(x=>x.names.includes('search_memory')))
  assert.ok(!sent[7].names.includes('search_memory'))
  assert.ok(sent[7].names.includes('search_chapters'))
  assert.equal(executed.filter(x=>x==='search_memory').length,7)
  assert.equal(result.trace.at(-2).accepted,false)
})

test('只在退回时提示参数路径、允许值和所缺参数。错误请求不得消费行动',async()=>{
  const bad={step:1,op:'领奖',title:'试炼'}
  const {result,executed,sent}=await exercise([load('历练委托'),['manage_quest',{}],['manage_quest',bad],
    ['manage_quest',{...bad,op:'达成',money:3}],done])
  assert.deepEqual(executed,[submit])
  assert.equal(result.status,'TERMINAL_ACCEPTED')
  const err=i=>JSON.parse(sent[i].messages.at(-1).content).error
  assert.match(err(2),/缺少 step、op、title/)
  assert.match(err(3),/manage_quest.op.*可选.*交付/)
  assert.match(err(4),/money.*仅可填.*progress/)
  assert.equal(sent[1].messages.length,2)
})
