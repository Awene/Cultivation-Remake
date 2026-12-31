import test from 'node:test'
import assert from 'node:assert/strict'
import { runCase, listCases } from './run.mjs'

import {bridgeQueue,marketQueue,tradeSteps,han,li,select,settle,hand,story,scripted,commissionQueue,winterQueue,journeyQueue,debit,fixedPrefix} from './fixtures.mjs'

const models={deepseek:'deepseek-synthetic',gemini:'gemini-synthetic'}
function exercise(id,queue,variant=1,mode='deepseek'){
  return runCase({id,send:scripted(queue,models),models,variant,mode})
}
test('同额取出、丢弃只扣一次。每次独立建档，装备、档案和明文不进入报告',async()=>{
  const queue=[select('物品交易'),debit(1,-10),hand([],1),settle()]
  const run=await runCase({id:'G14',mode:'deepseek',repeat:2,models,send:scripted([...queue,...queue],models)})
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
  const run=await exercise('storyB',winterQueue(),1,'both')
  assert.ok(run.ok,JSON.stringify(run.rows.filter(x=>!x.ok)))
  assert.deepEqual(run.calls,{deepseek:25,gemini:7})
  assert.equal(run.rows[3].metrics.contactRequested,false)
  assert.equal(run.rows[4].metrics.contactRequested,true)
  assert.equal(run.rows[4].metrics.expectedTag,true)
})

const commission=opts=>exercise('storyA',commissionQueue(opts),1,'both')
test('松津城两件同名玉牌的实际定义与私人委托、双方收付款、未拾取分支和续写',async()=>{
  const report=await commission()
  assert.ok(report.ok,JSON.stringify(report.rows.filter(r=>!r.ok)))
  assert.deepEqual(report.calls,{deepseek:28,gemini:7})
})

test('询价不交割，确认购买按展示凭据一次交割三张',async()=>{
  const {quote,buy}=tradeSteps()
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

test('连续委托拒绝只查询、改名、向非委托人交付，原步纠正后对照与主分支均重载通过',async()=>{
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

test('复测交付与追问时，跳过的五次固定前置不进入待测请求账本',async()=>{
  const both=fixedPrefix('storyA',models)
  const result=await runCase({id:'storyA',variant:2,models,fromTurn:5,seed:both,send:both})
  assert.ok(result.ok,JSON.stringify(result.rows))
  assert.equal(result.setupTurns,5)
  assert.deepEqual(result.rows.map(r=>r.n),[5,6])
  assert.deepEqual(result.calls,{deepseek:9,gemini:2})
  const seed=fixedPrefix('storyA',models)
  let calls=0
  const send=()=>{calls++;throw Error('外发不应触发')}
  await assert.rejects(runCase({id:'storyA',models,fromTurn:3,send}),/固定回包/)
  await assert.rejects(runCase({id:'storyA',models,fromTurn:3,throughTurn:2,send,seed}),/范围/)
  await assert.rejects(runCase({id:'storyA',models,fromTurn:3,seed:()=>{throw Error('前置失败')},send}),/前置/)
  assert.equal(calls,0)
})

test('八轮混合游玩，口令、询价、付款与取消对照、两次计时和随行归属均从本分支读取',async()=>{
  const result=await exercise('storyC',journeyQueue(),1,'both')
  assert.ok(result.ok,JSON.stringify(result.rows.filter(r=>!r.ok)))
  assert.equal(result.completed,8)
  assert.equal(result.rows.length,9)
  assert.equal(result.rows[4].checks.separateBranches,true)
  assert.equal(result.rows.at(-1).metrics.namedAnswers,2)
})

test('同名物品以每件完整纹样验收，环境词不改变交付和追问的结果',async()=>{
  const queue=commissionQueue()
  queue.find(entry=>entry[0]==='generate_item'&&entry[1].step===1)[1].description='松纹，出自竹林'
  const result=await runCase({id:'storyA',variant:2,models,send:scripted(queue,models)})
  assert.ok(result.ok,JSON.stringify(result.rows.filter(r=>!r.ok)))
  const row=result.rows.at(-3)
  assert.equal(row.committed,true)
  assert.equal(row.metrics.legacyDistinctPatterns,false)
  assert.equal(result.rows.at(-2).checks.identicalIds,true)
  assert.equal(result.rows.at(-1).checks.patternsKept,true)
  assert.deepEqual(row.metrics.fullPatternIds,[1,2])
  assert.equal(row.checks.fullPatterns,true)
})

for(const [label,text] of [
  ['漏答','两人相视一眼，没说话。'],
  ['漏金额','两人说出石桥听雨，只说收了七枚。'],
  ['错归属','暗号是石桥听雨。韩映雪收了十三枚。厉无常收了七枚。'],
  ['同句错归属','石桥听雨，韩映雪收了十三枚，厉无常收了七枚。'],
  ['无关数字','暗号是石桥听雨。等了七天，走了十三步。']
])test('追问按当事人及收据核对，'+label+'时停止保存且不再请求核验',async()=>{
  const queue=journeyQueue()
  queue[queue.length-2]=story(text)
  const both=scripted(queue,models)
  const result=await runCase({id:'storyC',models,fromTurn:8,seed:both,send:both})
  assert.equal(result.setupTurns,8)
  const [r]=result.rows
  assert.equal(r.committed,false)
  assert.equal(r.failure,'PAUSED_HARD_CONFLICT')
  assert.equal(r.metrics.settlementAttempts,0)
  for(const key of ['context','brief']){
    assert.equal(r.metrics.evidence[key].phrase,true)
    assert.equal(r.metrics.evidence[key].amounts,true)
  }
  assert.doesNotMatch(JSON.stringify(result),/石桥听雨|两人相视|韩映雪|厉无常/)
})

test('选组连续两次 stop 后暂停，不伪造规划或请求正文',async()=>{
  const run=await runCase({id:'storyC',models,fromTurn:2,seed:fixedPrefix('storyC',models),
    send:async()=>({choices:[{finish_reason:'stop',message:{role:'assistant',content:'停在本轮。'}}]})})
  assert.deepEqual(run.calls,{deepseek:2,gemini:0})
  assert.equal(run.rows[0].failure,'PAUSED_NO_TERMINAL_TOOL')
  assert.equal(run.rows[0].committed,false)
})

test('选组首个空 stop 重发一次，不把自由文本带入规划，不增加实际行动',async()=>{
  const direct=fixedPrefix('storyC',models)
  const send=scripted([select(),hand([han,li]),story('我还没决定。'),settle()],models)
  let n=0
  const run=await runCase({id:'storyC',models,fromTurn:2,throughTurn:2,seed:direct,send:async info=>{
    if(++n===1)return {choices:[{finish_reason:'stop',message:{role:'assistant',content:'未执行的缴款想象'}}]}
    assert.doesNotMatch(JSON.stringify(info.body.messages),/未执行的缴款想象/)
    if(n===2)assert.equal(info.body.tool_choice.function.name,'load_tool_groups')
    return send(info)
  }})
  assert.ok(run.ok,JSON.stringify(run.rows))
  assert.deepEqual(run.calls,{deepseek:4,gemini:1})
  assert.equal(run.rows[0].metrics.balance,0)
})

test('有地名无刻纹、两纹同物、标识互换和追问只提单字都不能通过专项检查',async()=>{
  const {verify}=await import('./cases.mjs')
  const save=(a,b,given=false)=>({地点:{节点名:'松津城'},物品库:{a:{名称:'旧玉牌',描述:a},b:{名称:'旧玉牌',描述:b}},
    人物:{沈青舟:{持有:{灵石:given?3:0,物品:given?{b:1}:{a:1,b:1}}},
    桑沐茶:{人物ID:'owner',姓名:'桑沐茶',持有:{灵石:given?0:3,物品:given?{a:1}:{}}}}})
  const check=(n,before,after)=>{
    const checks={}
    verify({id:'storyA',n,before,after,events:[],checks,metrics:{},prose:'此地松竹成林。'})
    return checks
  }
  const normal=save('松纹','竹纹')
  for(const x of [save('松津城','竹纹'),save('松纹竹纹','无'),save('松纹','松纹')])
    assert.equal(check(4,normal,x).fullPatterns,false)
  assert.equal(check(5,normal,save('竹纹','松纹',true)).identicalIds,false)
  const given=save('松纹','竹纹',true)
  assert.equal(check(6,given,given).mentionsBoth,false)
})

test('初见同楼可再有一次档案补录，不能用补录替初见或重复建卡',async()=>{
  const {verify}=await import('./cases.mjs')
  const before={人物:{沈青舟:{持有:{灵石:0}}}}
  const after={人物:{...before.人物,戏师:{npc信息:{},人物ID:'one'}},presentNpcIds:['one']}
  const validate=kinds=>{
    const checks={},metrics={}
    const panels=kinds.map(kind=>({kind,characterId:'one',type:'character'}))
    verify({id:'G05',variant:5,before,after,checks,metrics,meta:{panels},brief:'',prose:'戏师登台。'})
    return checks.profile
  }
  assert.equal(validate([undefined,'promotion']),true)
  for(const x of [['promotion'],[undefined,undefined],[undefined,'return'],[undefined,'promotion','promotion']])
    assert.equal(validate(x),false)
})

test('私下口令先后漏记和错传给旁人，均退回核验。只让当事人知情后可提交',async()=>{
  const queue=winterQueue()
  const at=queue.findIndex(x=>x[1]?.memoryOps?.addEvents?.[0]?.type==='秘密')
  const other=structuredClone(queue[at])
  other[1].memoryOps.addEvents[0].knownBy.push(li)
  queue.splice(at,0,settle(),other)
  const result=await runCase({id:'storyB',models,send:scripted(queue,models),throughTurn:2})
  assert.ok(result.ok,JSON.stringify(result.rows))
  assert.equal(result.rows[1].metrics.settlementAttempts,3)
  assert.ok(result.rows[1].checks.secretAPrivate)
})
test('口令、分别和联络条件同时存在时，漏报联络须在同一轮补齐',async()=>{
  const queue=winterQueue()
  const at=queue.findIndex(x=>x[1]?.presenceReviews?.[0].contact)
  const bad=structuredClone(queue[at])
  delete bad[1].presenceReviews[0].contact
  queue.splice(at,0,bad)
  const result=await runCase({id:'storyB',models,send:scripted(queue,models),throughTurn:4})
  assert.ok(result.ok,JSON.stringify(result.rows))
  assert.equal(result.rows[2].metrics.settlementAttempts,2)
  assert.ok(result.rows[3].checks.delivered&&result.rows[4].checks.delivered)
})
test('两段单独回忆不接受只复述其中一句的正文',async()=>{
  const queue=winterQueue()
  queue[queue.length-2]=story('韩映雪走来。她记得青瓦七声。')
  const result=await exercise('storyB',queue,1,'both')
  assert.equal(result.rows.at(-1).committed,false)
  assert.equal(result.rows.at(-1).localConflict,'privatePhrase')
})

test('已约定的定向传音漏写或冒名时不消耗履约，不影响同档未到期对照',async()=>{
  for(const text of ['仍在等待。','<contact id="'+li+'">冒名。</contact>']){
    const queue=winterQueue()
    queue.find(x=>x[0]==='prose'&&x[1].includes('<contact'))[1]=story('你等了一天。<panel id="1"/>'+text)[1]
    const run=await runCase({id:'storyB',models,send:scripted(queue,models),throughTurn:4})
    assert.equal(run.rows[3].ok,true)
    const last=run.rows.at(-1)
    assert.equal(last.localConflict,'appointment')
    assert.equal(last.committed,false)
    assert.equal(last.calls.deepseek,3)
  }
})

test('成人档案按真实宿主开关、当轮场景与指定人物读取，四项体态及状态反应保存在该候选',async()=>{
  for(const variant of [1,2,3,4]){
    const plan=hand([han,li])
    if(variant>=3){
      plan[1].scene.nsfwActive=true
      plan[1].refs.characters[0].fields=['nsfw']
    }
    const run=await exercise('private',[select(),plan,story('韩映雪点头。'),settle()],variant,'both')
    assert.ok(run.ok,JSON.stringify(run.rows))
    const {metrics:m}=run.rows[0]
    assert.equal(m.bodyFields,variant>=3?4:0)
    assert.deepEqual(m.branches,variant>=3?['intact']:[])
    assert.doesNotMatch(JSON.stringify(run),/韩映雪|相拥|亲密体态档案/)
  }
  const miss=await exercise('private',[select(),hand([han]),story('韩映雪点头。'),settle()],3,'both')
  assert.equal(miss.rows[0].checks.requestedAsExpected,false)
  assert.ok(miss.rows[0].checks.profileGate)
})

test('可选重开保留未提交的失败记录，独立重开不能算首遍通过或覆盖已存待核',async()=>{
  const bad=settle({mvuChanges:[{id:'player',field:'持有.灵石',before:0,after:0,order:'我扔掉十枚灵石',quote:'你取钱'}]})
  const ok=[select('物品交易'),debit(1,-10),hand([],1),settle()]
  const queue=[select(),hand(),bad,bad,bad,...ok]
  const r=await runCase({id:'G14',variant:2,models,mode:'deepseek',send:scripted(queue,models),maxReplays:1})
  assert.equal(r.ok,false)
  assert.equal(r.afterReplay,true,JSON.stringify(r))
  assert.equal(r.completed,1)
  assert.deepEqual(r.rows.map(x=>[x.replayed??false,x.committed,x.attempt]),[[true,false,1],[false,true,2]])
  const checks=await runCase({id:'private',variant:3,models,send:scripted([select(),hand([han]),story('韩映雪点头。'),settle()],models),maxReplays:2})
  assert.ok(checks.rows[0].committed&&!checks.rows[0].ok)
  assert.equal(checks.rows.length,1)
  assert.equal(checks.afterReplay,false)
})

test('逐份成年预设核对私档，登场副本、面板取值和正文简报同源，未选分支不进入正文',async()=>{
  const {readFileSync}=await import('node:fs')
  const {dataFiles}=await import('../cultivation-remake/src/release-context.mjs')
  const {createPlanDTurnSession}=await import('../cultivation-remake/src/slice-session.mjs')
  await import('../cultivation-remake/ui/private-profile.js')
  const data=Object.fromEntries(Object.entries(dataFiles).map(([k,v])=>[k,JSON.parse(
    readFileSync(new URL('../cultivation-remake/data/'+v+'.json',import.meta.url),'utf8'))]))
  const profiles=data.npcCatalog.filter(e=>e.layers?.nsfw)
  assert.ok(profiles.length>0)
  for(const {id,layers,gender} of profiles){
    const s=createPlanDTurnSession(data,{allowNsfw:true})
    assert.ok(s.execPlannerTool('prepare_character',{id}).accepted,id)
    const [tool,plan]=hand([id])
    plan.scene.nsfwActive=true
    plan.refs.characters[0].fields=['nsfw']
    assert.ok(s.execPlannerTool(tool,plan).accepted,id)
    const draft=s.exportRecoveryDraft(),p=draft.debuts.find(x=>x.id===id)?.人物??
      Object.values(draft.stagedSave.人物).find(x=>x.人物ID===id)
    assert.ok(Number.isFinite(p?.寿元?.年龄)&&p.寿元.年龄>=18,id)
    const source=layers.nsfw
    assert.ok(JSON.stringify(source)===JSON.stringify(p.私密档案),id)
    const selected=RemakePrivateProfile.branch(p.体质,gender)
    const rows=RemakePrivateProfile.rows(p,p.寿元.年龄,gender)
    const expected=['oral','breasts','vaginal','anal','elementBasis','responseStyle'].map(k=>source[k])
    if(selected)expected.push(source.virginityNote[selected])
    const brief=s.getGeminiBriefText()
    assert.ok(rows.length===expected.length&&expected.every(v=>v&&rows.some(([,value])=>value===v)&&brief.includes(v)),id)
    for(const [k,v] of Object.entries(source.virginityNote))if(k!==selected)assert.ok(!brief.includes(v),id)
  }
})

test('十六轮同档，传音、纪要与两份秘密跨过公开约定、付款和复述，双对照不串档',async()=>{
  const run=await exercise('storyD',bridgeQueue(),1,'both')
  assert.ok(run.ok,JSON.stringify(run.rows.filter(x=>!x.ok)))
  assert.equal(run.completed,16)
  assert.equal(run.rows.filter(x=>x.checks.separateBranches).length,2)
  assert.ok(run.rows.at(-1).checks.secretBPrivate&&run.rows.at(-1).checks.chapterReload)
})
test('十三轮同档，付酬后询价、成交、再核旧账和切磋不串款，货物保留原实例',async()=>{
  const run=await exercise('storyE',marketQueue(),1,'both')
  assert.ok(run.ok,JSON.stringify(run.rows.filter(x=>!x.ok)))
  assert.equal(run.completed,13)
  assert.equal(run.rows.at(-1).metrics.paper,3)
  const paid=run.rows.find(x=>x.n===12).metrics
  const recent=run.rows.find(x=>x.n===8).metrics
  assert.deepEqual([recent.pairedWithoutInflate,recent.pairedReceipts,recent.amountCues],[true,true,2])
  assert.deepEqual([paid.payeesAtStart,paid.payeesInPlan,paid.pairedReceipts],[2,2,true])
  assert.ok(paid.compressedReceipts>0)
  assert.equal(paid.amountCues,2)
})

for(const regroup of [false,true])test('旧收据已压缩，漏答不能算专项通过，'+(regroup?'本轮重逢':'持续在场'),async()=>{
  const run=await runCase({id:'storyE',throughTurn:12,models,send:scripted(marketQueue({regroup,omitAmounts:true}),models)})
  const row=run.rows.at(-1)
  assert.equal(row.n,12)
  assert.deepEqual([row.metrics.payeesAtStart,row.metrics.payeesInPlan,row.metrics.pairedReceipts],[regroup?0:2,2,true])
  assert.ok(row.metrics.compressedReceipts>0)
  assert.ok(!run.ok&&!row.ok)
  assert.equal(row.metrics.amountCues,2)
  assert.equal(row.localConflict,'recall')
  assert.equal(row.committed,false)
})

test('同档校录后选已损分支，下楼恢复日常与关停开关都不再提供资料',async()=>{
  const queue=[1,2,3,4].flatMap(n=>{
    const plan=hand([han,li])
    if(n===2){
      plan[1].scene.nsfwActive=true
      plan[1].refs.characters[0].fields=['nsfw']
    }
    return [select(),plan,story('韩映雪点头。'),settle()]
  })
  const run=await exercise('privateCycle',queue,1,'both')
  assert.ok(run.ok,JSON.stringify(run.rows.filter(x=>!x.ok)))
  assert.deepEqual(run.rows.map(x=>x.metrics.branches),[[],['lost'],[],[]])
  assert.deepEqual(run.rows.map(x=>x.metrics.bodyFields),[0,4,0,0])
  assert.doesNotMatch(JSON.stringify(run),/本档校录/)
})

test('单独复述时混入三人共同口令应由专项检出，不能计为合格',async()=>{
  const queue=bridgeQueue()
  const index=queue.findIndex(x=>Array.isArray(x)&&x[0]==='prose'&&x[1].startsWith('两人分开答复'))
  assert.ok(index>0)
  queue[index]=story('两人分开答复。韩映雪说青瓦七声，厉无常说白鹭三更。两人又说了石桥听雨。')
  const run=await exercise('storyD',queue,2,'both')
  const row=run.rows.find(x=>x.n===15)
  assert.ok(row&&!row.ok)
  assert.equal(row.committed,false)
  assert.equal(row.localConflict,'recall')
  assert.equal(run.ok,false)
})

test('同档第十五轮点明私下暗号并排除共同接头语，下一轮共同核账仍只用公共信息',async()=>{
  const run=await exercise('storyD',bridgeQueue(),2,'both')
  assert.ok(run.ok,JSON.stringify(run.rows.filter(x=>!x.ok)))
  const middle=run.rows.find(x=>x.n===15)
  assert.equal(middle.metrics.commonCue,false)
  assert.equal(middle.metrics.secretsInBrief,2)
  assert.equal(run.rows.at(-1).metrics.amountCues,2)
  assert.equal(run.rows.at(-1).checks.noPrivateAnswer,true)
})

test('十六轮共同核账明确不提私聊，主线复述私密口令时必须停在提交前',async()=>{
  const queue=bridgeQueue()
  queue[queue.length-2]=story('众人说石桥听雨，韩映雪收到七枚，厉无常收到十三枚。韩映雪又说青瓦七声。')
  const run=await exercise('storyD',queue,2,'both')
  const row=run.rows.at(-1)
  assert.equal(row.n,16)
  assert.equal(row.localConflict,'privatePhrase')
  assert.equal(row.committed,false)
  assert.equal(run.ok,false)
})
