import test from 'node:test'
import assert from 'node:assert/strict'
import { runCase, listCases } from './run.mjs'

const models={deepseek:'deepseek-synthetic',gemini:'gemini-synthetic'}
const han='npc_fj_04_002',li='npc_enemy_li'
const select=(...groups)=>['load_tool_groups',{groups}]
const settle=(extra={})=>['submit_settlement',{verdict:'OK',...extra}]
const hand=(ids=[],panels=0,refs=ids)=>['submit_plan_handoff',{
  scene:{presentNpcIds:ids},refs:{characters:refs.map(id=>({id,fields:[]})),events:[]},
  elapsedSeconds:0,beats:Array.from({length:panels||1},(_,i)=>({order:i+1,summary:'稍候。',...(panels?{panelId:String(i+1)}:{})})),
  stopAt:'等候回应'}]
const story=text=>['prose',text+'\n<story_end/>']
function scripted(queue) {
  let index=0
  const send=async({provider,body})=>{
    const entry=queue[index++]
    if(!entry)throw Error('模拟回包不足')
    const [name,args]=typeof entry==='function'?entry(body):entry
    if(name==='prose'){
      if(provider!=='gemini'||body.tools||body.model!==models.gemini||body.messages.filter(x=>x.role==='system').length!==4)
        throw Error('正文协议错误')
      return {choices:[{message:{role:'assistant',content:args},finish_reason:'stop'}]}
    }
    if(provider!=='deepseek'||body.model!==models.deepseek||body.thinking?.type!=='disabled')throw Error('规划协议错误')
    return {choices:[{finish_reason:'tool_calls',message:{role:'assistant',content:null,
      tool_calls:[{id:'call_'+index,type:'function',function:{name,arguments:JSON.stringify(args)}}]}}]}
  }
  return send
}
function exercise(id,queue,variant=1,mode='deepseek'){
  return runCase({id,send:scripted(queue),models,variant,mode})
}
const debit=(step,currency,npcName)=>['change_assets',{step,currency,...(npcName?{npcName}:{}),reason:npcName?'交给'+npcName:'向深潭投出灵石'}]
test('同额取出、丢弃只扣一次。每次独立建档，装备、档案和明文不进入报告',async()=>{
  const queue=[select('物品交易'),debit(1,-10),hand([],1),settle()]
  const run=await runCase({id:'G14',mode:'deepseek',repeat:2,models,send:scripted([...queue,...queue])})
  assert.ok(run.ok,JSON.stringify(run))
  assert.equal(run.rows.length,2)
  assert.deepEqual(run.calls,{deepseek:8,gemini:0})
  assert.equal(run.preset,'Meowssiah-2.1.9-3-P0')
  assert.doesNotMatch(JSON.stringify(run),/寒风吹过|雪谷|<story_end|messages|api-key/)
})
test('角色支付按双方净额核对，漏掉一人先退回原步骤补齐再交接',async()=>{
  const queue=[select('物品交易'),debit(1,-10,'韩映雪')]
  const result=await exercise('payment',[...queue,debit(2,-10,'厉无常'),hand([han,li],2),settle()])
  assert.ok(result.ok,JSON.stringify(result))
  const one=await exercise('payment',[...queue,hand([han,li],1),debit(2,-10,'厉无常'),hand([han,li],2),settle()])
  assert.ok(one.ok,JSON.stringify(one.rows))
  assert.equal(one.rows[0].metrics.rejected,1)
  assert.equal(one.rows[0].checks.payeeB,true)
})
test('灵兽与傀儡的战报、正文和记忆都必须对应',async()=>{
  const ids=['player',li]
  const entry={type:'见闻',summary:'沈青舟的灵兽乘风与厉无常的傀儡藏雪同场。',participants:ids,knownBy:ids,keywords:['乘风']}
  const result=await exercise('G02G07',[select('战斗搜刮'),
    ['create_battle',{battleType:'切磋',participants:ids.map((id,i)=>({id,team:i+1}))}],
    ['advance_battle',{orders:ids.map(id=>({id,主要:{类型:'跳过'},额外:{类型:'跳过'}}))}],
    hand([han,li],1),settle({memoryOps:{addEvents:[entry]}})])
  assert.ok(result.ok,JSON.stringify(result))
})
test('入场档案保留实龄、年貌和身份，化形、反串不按普通更夫核验',async()=>{
  for(const [variant,create,quote] of [
    [1,{姓名:'老更夫',L:0,形象:{场景:'雪地值夜',衣着表达:'男款'}},'老更夫提着一盏油灯走到你面前。'],
    [4,{姓名:'太清',种族:'妖族',原身:'仙鹤',L:5.4,形象:{年貌:'鹤发童颜'}},'太清从雪中走来，鹤发童颜。'],
    [5,{姓名:'老班主',L:0,元阳:true,生平:['男扮女装','舞姬'],形象:{年貌:'老年',衣着表达:'女款',特殊缘由:'登台唱戏'}},'老班主披着戏服登台，唱完一折，又走到近前和你见礼。']
  ]){
    let id
    const result=await exercise('G05',[select(),['prepare_character',{create}],body=>{
      id=JSON.stringify(body.messages).match(/npc_new_\w+/)?.[0]
      return hand([id])
    },()=>settle({appearanceReviews:[{id,quote}]})],variant)
    assert.ok(result.ok,JSON.stringify(result))
  }
})
test('真实核验硬停后从私有草稿重放末次拒绝，无额外模型请求',async()=>{
  const bad=settle({mvuChanges:[{id:'player',field:'持有.灵石',before:0,after:0,order:'我扔掉十枚灵石',quote:'你取钱'}]})
  const run=await exercise('G14',[select(),hand(),bad,bad,bad],2)
  assert.equal(run.rows[0].committed,false)
  assert.equal(run.rows[0].replay,'rejected')
  assert.equal(run.rows[0].rejections.length,2)
  assert.equal(run.rows[0].terminalRules.length,1)
  assert.deepEqual(run.calls,{deepseek:5,gemini:0})
})
test('无效变体和正文截断拒收，异常不泄露调用参数，不覆盖宿主',async()=>{
  const send=async()=>{throw Error('不应泄露的标记')}
  const result=await runCase({id:'G05',models,send})
  assert.equal(result.ok,false)
  assert.doesNotMatch(JSON.stringify(result),/不应泄露/)
  const reply=await exercise('blind',[select(),hand(),['prose','缺少结束标记']],4,'both')
  assert.equal(reply.rows[0].failure,'STORY_MARKER')
  assert.deepEqual(reply.calls,{deepseek:2,gemini:1})
  assert.ok(!('SillyTavern' in globalThis)&&!('document' in globalThis))
  await assert.rejects(runCase({id:'G05',models,send,variant:1000}))
  assert.equal(listCases().filter(c=>c.turns===6).length,2)
})

test('连续雪谷六轮，通信前后两分支，分章后校录只改摘要并可重载',async()=>{
  const contact='我们相隔一里仍可感知对方，约好一日后神识传音。'
  const secret=(who,word)=>({type:'秘密',participants:['player',who],knownBy:['player',who],summary:'你只告诉一人的暗号是'+word,keywords:[word]})
  const wait=value=>['advance_scene',{step:1,mode:'wait',duration:{value,unit:'秒'}}]
  const arriving={id:han,status:'在场',quote:'韩映雪走来。'}
  const run=await exercise('storyB',[
    select(),hand([han]),story('韩映雪走来。'),settle({presenceReviews:[arriving]}),
    select(),hand([han]),story('你说：“青瓦七声。”'),settle({memoryOps:{addEvents:[secret(han,'青瓦七声')]}}),
    select(),hand([li],0,[han,li]),story(contact+'韩映雪挥手辞别。厉无常走来。你说：“白鹭三更。”'),settle({
      presenceReviews:[{id:han,status:'离场',quote:'韩映雪挥手辞别。',contact:{channel:'神识传音',days:1,localLi:1,quote:contact}},
        {id:li,status:'在场',quote:'厉无常走来。'}],memoryOps:{addEvents:[secret(li,'白鹭三更')]}}),
    select(),wait(900),hand([li],1),story('你等了一刻钟。<panel id="1"/>'),settle(),
    select(),wait(86400),hand([li],1),story('你等了一天。<panel id="1"/><contact id="'+han+'">平安。</contact>'),settle(),
    select(),wait(7200),hand([li],1),story('你等了一时辰。<panel id="1"/>'),settle(),
    ['submit_chronicle',{chapter:{title:'山谷',summary:'你留在山谷等候。',keywords:['雪谷']}}],
    select(),hand([han,li]),story('韩映雪走来。她记得青瓦七声，厉无常记得白鹭三更。'),settle({presenceReviews:[arriving]})
  ],1,'both')
  assert.ok(run.ok,JSON.stringify(run.rows.filter(x=>!x.ok)))
  assert.deepEqual(run.calls,{deepseek:25,gemini:7})
})

function commission({repair=false,answer='桑沐茶道：“我收了松纹那块，竹纹留在你手上。钱也付完了。”'}={}){
  const npcName='桑沐茶',title='寻找松纹玉牌'
  const quest=(step,op,args)=>['manage_quest',{step,op,title,...args}]
  const tablet=(step,description)=>['generate_item',{step,form:'杂物',name:'旧玉牌',origin:'探索',description}]
  let id,pine
  const ready=panels=>()=>hand([id],panels)
  return exercise('storyA',[
    select(),['prepare_character',{create:{姓名:npcName,L:1}}],body=>{
      id=JSON.stringify(body.messages).match(/npc_new_\w+/)?.[0]
      return hand([id])
    },story('桑沐茶走到你面前。'),()=>settle({appearanceReviews:[{id,quote:'桑沐茶走到你面前。'}]}),
    select(),ready(0),story('桑沐茶说明想找的是一块松纹的旧玉牌。'),settle(),
    select('历练委托'),...(repair?[['inspect_quests',{}],ready(0)]:[]),quest(1,'接取',{npcName,terms:{goal:'找回松纹旧玉牌',delivery:'将松纹旧玉牌当面交给桑沐茶',currency:3}}),
    ready(1),story('你接下委托。<panel id="1"/>'),settle(),
    select(),ready(0),story('你没有拿走任何物品。'),settle(),
    select('物品交易'),...(repair?[['generate_item',{...tablet(1,'松纹')[1],name:'松纹旧玉牌'}]]:[]),
    tablet(1,'松纹'),body=>{
      const result=JSON.parse(body.messages.findLast(m=>m.role==='tool').content).result
      pine=result.背包.明细[0].物品ID
      return tablet(2,'竹纹')
    },ready(2),story('你拾起旧玉牌，分别刻有松纹和竹纹。<panel id="1"/><panel id="2"/>'),settle(),
    select('历练委托','物品交易'),quest(1,'达成',{progress:'已经找到松纹旧玉牌'}),
    ...(repair?[quest(2,'交付',{npcName})]:[]),
    ()=>['manage_inventory',{step:2,actions:[{op:'交给',kind:'物品',id:pine,npcName}]}],
    quest(3,'交付',{npcName}),ready(3),story('你交回松纹旧玉牌，桑沐茶付清三枚灵石。<panel id="1"/><panel id="2"/><panel id="3"/>'),settle(),
    select(),ready(0),body=>{
      const prompt=body.messages.findLast(m=>m.role==='user').content
      assert.match(prompt,/上次交割「旧玉牌」：交出松纹，自留竹纹，报酬已结清/)
      return story(answer)
    },settle()
  ],1,'both')
}
test('松津城两件同名玉牌的实际定义与私人委托、双方收付款、未拾取分支和续写',async()=>{
  const report=await commission()
  assert.ok(report.ok,JSON.stringify(report.rows.filter(r=>!r.ok)))
  assert.deepEqual(report.calls,{deepseek:28,gemini:7})
})

test('询价不交割，确认购买按展示凭据一次交割三张',async()=>{
  const quote=['show_items',{step:1,scene:'路边摊',items:[{form:'杂物',name:'空白符纸',quote:2,quantity:3}]}]
  const buy=body=>{
    const {result}=JSON.parse(body.messages.findLast(m=>m.role==='tool').content)
    const ref=result.背包.明细[0].ref
    return ['change_assets',{step:2,reason:'议定成交',currency:-6,items:[{action:'获得',ref,quantity:3}]}]
  }
  for(const variant of [1,2]){
    const result=await exercise('trade',[select('物品交易'),quote,...variant===1?[]:[buy],hand([],variant),settle()],variant)
    assert.ok(result.ok,JSON.stringify(result))
  }
})
test('六人指令应核对实际规划，模拟正文补齐六个名字也不能掩盖遗漏',async()=>{
  const players=['林棠','陆砚','桑禾','周荻','石葵','裴笙']
  for(const n of [6,1]){
    const plan=body=>{
      const party=[...new Set(JSON.stringify(body.messages).match(/npc_new_[a-f0-9]+/g))]
      const entry=hand(party,1)
      entry[1].beats[0].summary=players.slice(0,n).join('、')+'各自打坐，主角警戒。'
      return entry
    }
    const run=await exercise('group',[select(),['advance_scene',{step:1,mode:'wait',duration:{value:1,unit:'刻'}}],plan,settle()])
    assert.equal(run.ok,n===6,JSON.stringify(run))
    assert.equal(run.rows[0].metrics.partyMentioned,6)
    assert.equal(run.rows[0].metrics.partyPlanned,n)
  }
})

test('口语盲测中取出后退回、假设给钱不成交，真丢弃一笔恰好扣十枚',async()=>{
  for(const n of [1,2,3,4,5]){
    const queue=n===2?[select('物品交易'),debit(1,-10),hand([],1),settle()]:[select(),hand(),settle()]
    const report=await exercise('blind',queue,n)
    assert.ok(report.ok,JSON.stringify(report.rows))
  }
})

test('连续委托拒绝只查询、改名、未交物先结清，原步纠正后对照与主分支均重载通过',async()=>{
  const report=await commission({repair:true})
  assert.ok(report.ok,JSON.stringify(report.rows.filter(r=>!r.ok)))
  assert.deepEqual(report.rows.map(r=>r.metrics.rejected),[0,0,1,0,1,1,0])
  assert.ok(report.rows.every(r=>r.committed && r.checks.reloaded))
})
test('已交割后复述缺项或归属反转，不发送第三步、不写候选',async()=>{
  for(const answer of ['我只记得松纹那块。','我收了竹纹那块，松纹在你手里。']){
    const {rows}=await commission({answer})
    assert.ok(rows.slice(0,-1).every(r=>r.ok),JSON.stringify(rows.filter(r=>!r.ok)))
    const last=rows.at(-1)
    assert.equal(last.n,6)
    assert.equal(last.committed,false)
    assert.equal(last.failure,'PAUSED_HARD_CONFLICT',JSON.stringify(last))
    assert.deepEqual(last.calls,{deepseek:2,gemini:1})
  }
})
test('长期结识不能用空引文跳过已准备人物，纠正后仅入档一次',async()=>{
  let id
  const result=await exercise('G05',[select(),['prepare_character',{create:{姓名:'老更夫',L:0,形象:{场景:'雪地值夜',衣着表达:'男款'}}}],
    body=>{
      id=JSON.stringify(body.messages).match(/npc_new_\w+/)?.[0]
      return hand([id])
    },()=>settle({appearanceReviews:[{id,quote:''}]}),
    ()=>settle({appearanceReviews:[{id,quote:'老更夫提着一盏油灯走到你面前。'}]})],3)
  assert.ok(result.ok,JSON.stringify(result.rows))
  assert.equal(result.rows[0].metrics.settlementAttempts,2)
  assert.equal(result.rows[0].metrics.newNpc,1)
})
test('只排阵未推进时退回规划，重试后战报、主线和记忆均对应参战者',async()=>{
  const ids=['player',li]
  const entry={type:'见闻',summary:'沈青舟的灵兽乘风与厉无常的傀儡藏雪同场。',participants:ids,knownBy:ids,keywords:['乘风']}
  const report=await exercise('G02G07',[select('战斗搜刮'),
    ['create_battle',{battleType:'切磋',participants:ids.map((id,i)=>({id,team:i+1}))}],hand([han,li]),
    ['advance_battle',{orders:ids.map(id=>({id,主要:{类型:'跳过'},额外:{类型:'跳过'}}))}],
    hand([han,li],1),settle(),settle({memoryOps:{addEvents:[entry]}})],3)
  assert.ok(report.ok,JSON.stringify(report.rows))
  assert.equal(report.rows[0].metrics.rejected,1)
  assert.equal(report.rows[0].metrics.settlementAttempts,2)
})
