import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import {createPlanDTurnSession,createValleyState,PLAN_D_PLANNER_ACTIONS} from './cultivation-remake/src/slice-session.mjs'
import {planTurn} from './cultivation-remake/src/plan-input.mjs'
import {flashEstimate,runPlanDToolLoop} from './cultivation-remake/src/tool-loop.mjs'
import {搜刮意向,战后遗留} from './cultivation-remake/lib/inventory/loot.mjs'
import {登记物品} from './cultivation-remake/lib/inventory/generate.mjs'

const read=n=>JSON.parse(fs.readFileSync(new URL('./cultivation-remake/data/'+n+'.json',import.meta.url),'utf8'))
const data={rawGraph:read('fanjie_graph'),loreDomains:read('lore_domains'),hanPreset:read('preset_han'),hanLore:read('lore_han'),npcCatalog:read('characters')}
const make=opts=>createPlanDTurnSession(data,opts)
const state=s=>s.exportRecoveryDraft().stagedSave
const route={source:'deepseek',model:'deepseek-flash'}
const submit='submit_plan_handoff',load='load_tool_groups'
const hand=n=>[submit,{scene:{},elapsedSeconds:0,stopAt:'停下',beats:Array.from({length:n||1},(_,i)=>({
  order:i+1,summary:'记录结果',...(n?{panelId:String(i+1)}:{})
}))}]
const debit=i=>['change_assets',{step:i,currency:-1,reason:'投入第'+i+'口许愿池'}]

async function run(s,queue,usage,onRequest){
  const sent=[]
  const out=await planTurn(s,{route,sideEffectTools:PLAN_D_PLANNER_ACTIONS,
    async hostSendRequest(_,messages,maxTokens,options,override){
      sent.push({names:override.tools.map(t=>t.function.name),messages:structuredClone(messages)})
      onRequest?.(sent.length)
      const [name,args]=queue.shift()
      return {usage,choices:[{finish_reason:'tool_calls',message:{role:'assistant',content:null,
        tool_calls:[{id:'q'+sent.length,type:'function',function:{name,arguments:JSON.stringify(args)}}]}}]}
    }})
  return {sent,out}
}

test('每次独立行动都取得新面板才续期，能完成 14 次行动并在第 16 次交接',async()=>{
  const s=make({playerInput:'依次向十四口许愿池投入灵石，每口一枚。'})
  const start=state(s).人物.沈青舟.持有.灵石
  const {sent,out}=await run(s,[[load,{groups:['物品交易']}],...Array.from({length:14},(_,i)=>debit(i+1)),hand(14)])
  assert.equal(out.status,'TERMINAL_ACCEPTED')
  assert.equal(out.reqCount,16)
  assert.deepEqual(sent.at(-1).names,[submit])
  assert.deepEqual([...new Set(out.usage.requests.map(x=>x.limit))],[9,12,15,16])
  assert.equal(state(s).人物.沈青舟.持有.灵石,start-14)
  const raw=out.terminalArgs.beats.map(b=>'投入灵石。<panel id="'+b.panelId+'"/>').join('\n')
  s.buildSettlementUserMessage(raw)
  const result=s.execSettlementTool('submit_settlement',{verdict:'OK'})
  assert.ok(result.accepted,result.error)
  assert.equal(s.getCommitCandidate().finalSave.人物.沈青舟.持有.灵石,start-14)
})

test('十六张面板可交接，不得截断、多写或打乱顺序',()=>{
  const s=make()
  for(let i=1;i<=16;i++)assert.ok(s.execPlannerTool(...debit(i)).accepted)
  for(const n of [15,17])assert.equal(s.execPlannerTool(...hand(n)).accepted,false)
  const wrong=hand(16)
  wrong[1].beats[0].panelId='2'
  assert.equal(s.execPlannerTool(...wrong).accepted,false)
  assert.ok(s.execPlannerTool(...hand(16)).accepted)
})

test('战斗回执只对应一次推进。重发不能创建新战或将同一张战报写成多轮',async()=>{
  const s=make({playerInput:'我和韩映雪切磋一轮。'})
  const ids=['player','npc_fj_04_002']
  const open=['create_battle',{battleType:'切磋',participants:ids.map((id,i)=>({id,team:i+1}))}]
  const advance=['advance_battle',{orders:ids.map(id=>({id,主要:{类型:'跳过'},额外:{类型:'跳过'}}))}]
  const repeated=hand(2)
  repeated[1].beats[1].panelId='1'
  const {out,sent}=await run(s,[[load,{groups:['战斗搜刮']}],open,advance,advance,repeated,hand(1)])
  assert.ok(!sent[3].names.includes('create_battle')&&!sent[3].names.includes('advance_battle'))
  assert.match(sent[4].messages.at(-1).content,/已推进战斗/)
  assert.match(sent[5].messages.at(-1).content,/只写一次/)
  assert.equal(s.getStats().battleExecCount,1)
  assert.equal(out.status,'TERMINAL_ACCEPTED')
})

test('交接和事件记忆依本轮实际出战区分灵兽与傀儡，纠正后不重打',()=>{
  const s=make(),ids=['player','npc_enemy_li']
  const start=s.execPlannerTool('create_battle',{battleType:'切磋',participants:ids.map((id,i)=>({id,team:i+1}))})
  assert.ok(start.accepted,start.error)
  const receipt=s.execPlannerTool('advance_battle',{orders:ids.map(id=>({id,主要:{类型:'跳过'},额外:{类型:'跳过'}}))})
  assert.match(receipt.situation,/沈青舟的灵兽「乘风」/)
  assert.match(receipt.situation,/厉无常的傀儡「藏雪」/)
  const [tool,args]=hand(1)
  args.beats[0].newFacts=['沈青舟的傀儡名为乘风']
  assert.match(s.execPlannerTool(tool,args).error,/随行类别/)
  args.beats[0].newFacts=['沈青舟的灵兽名为乘风']
  const plan=s.execPlannerTool(tool,args)
  assert.ok(plan.accepted,plan.error)
  assert.match(s.buildSettlementUserMessage('沈青舟放出乘风，厉无常放出藏雪。<panel id="1"/>'),/沈青舟的灵兽「乘风」/)
  const settle=summary=>s.execSettlementTool('submit_settlement',{verdict:'OK',memoryOps:{addEvents:[{
    type:'见闻',summary,participants:ids,knownBy:ids,keywords:['乘风']
  }]}})
  assert.match(settle('沈青舟傀儡乘风振翅。').errors[0].reason,/随行类别/)
  const ok=settle('沈青舟的灵兽乘风与厉无常的傀儡藏雪同场。')
  assert.ok(ok.accepted,JSON.stringify(ok.errors))
  assert.equal(s.getStats().battleExecCount,1)
})

test('初见人物原样回传档案字段不算补录，不能据此改写字段、恢复已丢弃字段或替代登场引文',()=>{
  function review(fields,extra={}){
    const s=make(),{id}=s.execPlannerTool('prepare_character',{create:{姓名:'林小满',L:1}}).result
    const [tool,args]=hand(0)
    args.refs={characters:[{id,fields:[]}]}
    args.scene.presentNpcIds=[id]
    assert.ok(s.execPlannerTool(tool,args).accepted)
    s.buildSettlementUserMessage('林小满回头。<character_profile id="'+id+'" panelId="1"><appearance>眉间一点红痣</appearance></character_profile>')
    const r=s.execSettlementTool('submit_settlement',{verdict:'OK',appearanceReviews:[{id,quote:'林小满回头',fields,...extra}]})
    return {s,r}
  }
  const fields={appearance:'眉间一点红痣'}
  const {s,r}=review(fields)
  assert.ok(r.accepted,JSON.stringify(r.errors))
  assert.equal(s.getCommitCandidate().finalSave.人物.林小满.npc信息.外貌,fields.appearance)
  assert.equal(review({appearance:'眉间一点黑痣'}).r.accepted,false)
  assert.equal(review(fields,{discard:['appearance']}).r.accepted,false)
  assert.equal(review(fields,{quote:fields.appearance}).r.accepted,false)
})

test('第三步截断只重发一次，不执行截断批中的调用，不改变原消息及总请求限制',async()=>{
  for(const again of [false,true]){
    const limits=[],sent=[],calls=[]
    const out=await runPlanDToolLoop({stage:'settle',route,tools:[{function:{name:'submit_settlement'}}],
      terminalTool:'submit_settlement',maxTurns:6,maxTokens:1400,systemPrompt:'核验',userContent:'存档',
      execTool(name,args){calls.push(args);return {accepted:true}},
      async hostSendRequest(_,messages,maxTokens){
        limits.push(maxTokens)
        sent.push(structuredClone(messages))
        return {choices:[{finish_reason:again||limits.length===1?'length':'tool_calls',message:{tool_calls:[{
          id:'s',type:'function',function:{name:'submit_settlement',arguments:JSON.stringify({n:limits.length})}
        }]}}]}
      }})
    assert.deepEqual(limits,[1400,4096])
    assert.deepEqual(sent[0],sent[1])
    assert.deepEqual(calls,again?[]:[{n:2}])
    assert.equal(out.terminalAttempts,again?0:1)
    assert.equal(out.status,again?'PAUSED_PROTOCOL_ERROR':'TERMINAL_ACCEPTED')
  }
})

test('同一回执重复读取不续期，空查九次内结束',async()=>{
  for(const q of [debit(1),['search_nodes',{query:'没有这座山'}]]){
    const {out}=await run(make(),[[load,{groups:['物品交易']}],...Array(7).fill(q),hand(q[0]==='change_assets'?1:0)])
    assert.equal(out.reqCount,9)
    assert.equal(out.status,'TERMINAL_ACCEPTED')
  }
})

test('规划耗时满一分钟时停止新增操作，保留交接与修正机会',async t=>{
  t.mock.timers.enable({apis:['Date'],now:1000})
  const queue=[[load,{groups:['物品交易']}],[submit,{}],hand(0)]
  const {sent,out}=await run(make(),queue,undefined,n=>{if(n===1)t.mock.timers.tick(60000)})
  assert.equal(out.status,'TERMINAL_ACCEPTED')
  assert.deepEqual(sent.slice(1).map(x=>x.names),[[submit],[submit]])
  assert.equal(out.usage.requests[0].elapsedMs,60000)
})

test('达到费用软限后只允许交接或修正交接，未知模型不套用 Flash 价格',async()=>{
  const usage={prompt_tokens:60000,prompt_cache_hit_tokens:0,completion_tokens:50}
  const {sent,out}=await run(make(),[[load,{groups:[]}],[submit,{}],hand(0)],usage)
  assert.equal(out.status,'TERMINAL_ACCEPTED')
  assert.deepEqual(sent.slice(1).map(x=>x.names),[[submit],[submit]])
  assert.ok(out.usage.requests[0].estimatedCny>0.10)
  assert.equal(flashEstimate({model:'other'},out.usage),null)
  assert.equal(flashEstimate(route,{prompt:1000000,cacheHit:1000000,completion:0}),0.04)
})

function spoils(n){
  const previousStat=createValleyState(data),p=previousStat.人物.厉无常
  p.寿元.年龄=p.寿元.寿命
  const ids=Array.from({length:n},(_,i)=>登记物品(previousStat,{类型:'杂物',名称:'战场拾物'+i,描述:'清单样本'}))
  for(const id of ids)p.持有.物品[id]=2
  const loot=战后遗留(previousStat,'沈青舟',{结局:{},逐轮:[{轮后:{厉无常:{离场:'寿尽'}}}]},'测试')
  const picks=ids.map((id,i)=>[loot.条目.findIndex(x=>x.id===id)+1,1+i%2])
  return {previousStat,ids,loot,text:搜刮意向(loot,picks)}
}

test('一百种战利品精确勾选只发交接，清单不复制给规划模型，原文和细账可核验',async()=>{
  const {previousStat,ids,loot,text}=spoils(100)
  const s=make({previousStat,recentPanels:[loot],playerInput:text})
  const {sent,out}=await run(s,[hand(1)])
  assert.equal(out.status,'TERMINAL_ACCEPTED')
  assert.deepEqual(sent.map(x=>x.names),[[submit]])
  assert.match(sent[0].messages[1].content,/共100项/)
  assert.ok(!sent[0].messages[1].content.includes(text))
  assert.equal(s.exportRecoveryDraft().playerInput,text)
  assert.ok(s.buildSettlementUserMessage('取走所选物品。<panel id="1"/>').includes(text))
  const settle=s.execSettlementTool('submit_settlement',{verdict:'OK'})
  assert.ok(settle.accepted,settle.error)
  const save=s.getCommitCandidate().finalSave
  ids.forEach((id,i)=>{
    assert.equal(save.人物.沈青舟.持有.物品[id],1+i%2)
    assert.equal(save.人物.厉无常.持有.物品[id]??0,1-i%2)
    assert.equal(previousStat.人物.厉无常.持有.物品[id],2)
  })
})

test('追加文字保留原意交模型决定，无法校验、已取完或离场不会自动领货',async()=>{
  const {previousStat,loot,text,ids}=spoils(2)
  const mixed=text+'\n等一下，只看看。'
  const s=make({previousStat,recentPanels:[loot],playerInput:mixed})
  const {sent,out}=await run(s,[[load,{groups:[]}],hand(0)])
  assert.equal(out.status,'TERMINAL_ACCEPTED')
  assert.ok(sent[1].names.includes('collect_loot'))
  assert.ok(sent[1].messages[1].content.includes(mixed))
  assert.equal(state(s).人物.沈青舟.持有.物品[ids[0]],undefined)
  assert.equal(make({previousStat,recentPanels:[],playerInput:text}).panelInput().loot,null)
  assert.equal(make({previousStat,recentPanels:[loot],playerInput:text.replace('拾物','改名')}).panelInput().loot,null)
  for(const mode of ['离场','已取完']){
    const stat=structuredClone(previousStat)
    if(mode==='离场')stat.地点.具体地点='已离开战场'
    else stat.展示已取={[loot.条目.find(x=>x.id===ids[0]).ref]:2}
    const stale=make({previousStat:stat,recentPanels:[loot],playerInput:text})
    const {out:failed,sent:requests}=await run(stale,[])
    assert.equal(failed.status,'PAUSED_VALIDATION_FAILED')
    assert.equal(requests.length,0)
    assert.equal(state(stale).人物.沈青舟.持有.物品[ids[0]],undefined)
  }
})

test('有效展示补齐交易组但不决定成交。长文中间的改口仍保留到第三步',async()=>{
  const s=make(),r=s.execPlannerTool('show_items',{step:1,scene:'药铺',items:[{form:'丹药',realm:'炼气',quality:'黄',name:'回气丹',quote:30}]})
  const ref=r.result.背包.明细[0].ref,panels=[s.getStats().panelsById[1]]
  const text='雪'.repeat(4000)+'我想购买「回气丹」【展示 '+ref+'】。现在先问价。'+'风'.repeat(4000)
  const t=make({previousStat:state(s),playerInput:text,recentPanels:panels})
  const {sent,out}=await run(t,[[load,{groups:[]}],hand(0)])
  assert.ok(sent[0].messages[1].content.includes(text)&&sent[1].messages[1].content.includes(text))
  assert.ok(sent[1].names.includes('change_assets'))
  assert.equal(out.status,'TERMINAL_ACCEPTED')
  assert.ok(t.buildSettlementUserMessage('只问价。').includes(text))
  assert.deepEqual(make({playerInput:text}).panelInput().groups,[])
})
