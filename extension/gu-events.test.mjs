import assert from 'node:assert/strict'
import test from 'node:test'
import {readFileSync} from 'node:fs'
import {guClaims} from './cultivation-remake/src/gu-receipts.mjs'
import {createTurnConsistency} from './cultivation-remake/src/turn-consistency.mjs'
import {grantRelic} from './cultivation-remake/lib/character/relics.mjs'
import {createPlanDTurnSession} from './cultivation-remake/src/slice-session.mjs'
import {executeRelic,guBattleOrders,relicRule} from './cultivation-remake/src/relic-actions.mjs'

const read=n=>JSON.parse(readFileSync(new URL('./cultivation-remake/data/'+n+'.json',import.meta.url)))
const data={rawGraph:read('fanjie_graph'),loreDomains:read('lore_domains'),hanPreset:read('preset_han'),hanLore:read('lore_han')}
const initial=createPlanDTurnSession(data).exportRecoveryDraft().stagedSave
const [han,li]=['韩映雪','厉无常'],names=[han,li],player=initial.玩家名??'沈青舟'
const id=name=>initial.人物[name].人物ID
const audience=names.map(id)
grantRelic(initial,player,'gu')
initial.presentNpcIds=audience
const apply=(input,targetName)=>executeRelic(initial,player,{op:'施蛊',targetName},audience,input)
const plan=input=>relicRule.plan({initial,save:initial,input,player,audience,summary:'二人都在等候。'},[])
const cast=name=>'我对'+name+'使用问心蛊'
const action=name=>({id:id(name),主要:{类型:'攻击'}})
const battle={参战:{韩映雪:{},厉无常:{}}}
const orders={rounds:1,orders:names.map(action)}

function verify(input,target){
  for(const name of names){
    if(target!==name)assert.throws(()=>apply(input,name),{code:'ACTION_DENIED'},input)
    else assert.equal(apply(input,name).save.天地灵宝.受蛊人,id(name),input)
  }
  if(target)assert.throws(()=>plan(input),/尚无施蛊回执/,input)
  else assert.doesNotThrow(()=>plan(input),input)
}
function shouldStop(save,input,target,stop){
  const {orders:next}=guBattleOrders(save,battle,input,orders)
  for(const name of names){
    const expected=stop&&target===name?{id:id(name),主要:{类型:'跳过'},额外:{类型:'跳过'}}:action(name)
    assert.deepEqual(next.find(o=>o.id===id(name)),expected,input)
  }
}

test('只作讲解不消耗名额，真实重申后仅正确目标能取得一次回执',()=>{
  const intro='我向韩映雪讲解使用问心蛊的后果，只作讲解。'
  const session=playerInput=>createPlanDTurnSession(data,{previousStat:initial,playerInput})
  const run=(s,targetName)=>s.execPlannerTool('use_relic',{op:'施蛊',step:1,targetName})
  const first=session(intro)
  assert.equal(run(first,han).accepted,false)
  assert.equal(first.exportRecoveryDraft().stagedSave.天地灵宝.受蛊人,undefined)
  verify(intro)
  const next=session(intro+'现在'+cast(li)+'。')
  assert.equal(run(next,han).accepted,false)
  const receipt=run(next,li)
  assert.equal(receipt.accepted,true,receipt.error)
  assert.equal(receipt.result.战外使用.灵宝.对象ID,id(li))
  assert.deepEqual(run(next,li),receipt)
  assert.equal(next.exportRecoveryDraft().stagedSave.天地灵宝.受蛊人,id(li))
  assert.equal(initial.天地灵宝.受蛊人,undefined)
})

for(const [who,other] of [[han,li],[li,han]]){
  const bound=apply(cast(who),who).save
  test('非当前、旁观、后置施术人与重申分开，核对目标 '+who,()=>{
    for(const background of [
      '我刚才对'+other+'使用问心蛊','我明天再对'+other+'使用问心蛊','我曾对'+other+'施用问心蛊',
      '我见证师父对'+other+'使用问心蛊','我听师兄说他对'+other+'使用问心蛊','我假装对'+other+'使用问心蛊',
      '我向'+other+'讲解施用问心蛊的后果','对'+other+'使用问心蛊的是师父',
      '我让'+who+'先行，对'+other+'使用问心蛊的是师父','我对'+other+'描述使用问心蛊的感觉'
    ]){
      verify(background+'。')
      verify(background+'，现在'+cast(who)+'。',who)
      verify(cast(who)+'。'+background+'。',who)
    }
    for(const input of [
      '我将问心蛊种入'+who+'体内。','我使用问心蛊控制'+who+'。','我对'+who+'立即施用「问心蛊」。',
      cast(other)+'，改为对'+who+'使用问心蛊。',cast(who)+'。我并没有撤销刚才施蛊的决定。',
      '我对'+who+'和'+other+'使用问心蛊。我撤销对'+other+'施蛊的决定。'
    ])verify(input,who)
    verify(cast(who)+'，再对'+other+'使用问心蛊。')
    verify(cast(who)+'，另对'+other+'施蛊。')
    verify(cast(other)+'，改对'+who+'施蛊。',who)
    verify(cast(who)+'，改对不认识的路人使用问心蛊。')
    verify('我用问心蛊控制'+who+'的侍卫。')
    verify(cast(who)+'。等等，撤回这个决定。')
    verify('我想对'+who+'使用问心蛊，但当即打消了这个念头。')
    verify(cast(who)+'——这句话是谣传。')
    verify(cast(who)+'这件事持反对意见。')
    verify(cast(who)+'的提议予以否决。')
    verify(cast(who)+'让对方不再出手。',who)
    verify(cast(who)+'。我对'+who+'明确不施用问心蛊。')
    verify('我对'+who+'和'+other+'分别施用问心蛊。我撤销对'+other+'施蛊的决定。',who)
  })

  test('命令传话不转嫁停手，撤回与再下令各自绑定受令者 '+who,()=>{
    for(const verb of ['停手','停止进攻','不要出手','别再攻击']){
      const order='我命令'+who+verb
      for(const background of [
        '我曾命令'+who+verb,'我明天再要求'+who+verb,'我见证师父命令'+who+verb,'我佯装命令'+who+verb,
        '我要求'+other+'转告'+who+verb,'我向'+who+'下令：“通知'+other+verb+'。”'
      ]){
        shouldStop(bound,background+'。',who,false)
        shouldStop(bound,background+'。现在'+order+'。',who,true)
      }
      shouldStop(bound,'我命令'+who+'的侍从'+verb+'。',who,false)
      shouldStop(bound,'我要求'+who+'告诉'+other+verb+'。',who,false)
      shouldStop(bound,'我向'+who+'下令：“请你立即'+verb+'。”',who,true)
      shouldStop(bound,order+'。改为命令'+other+verb+'。',who,false)
      shouldStop(bound,order+'。我没有撤回给'+who+'的命令。',who,true)
      shouldStop(bound,order+'。我撤回给'+who+'的命令。',who,false)
      shouldStop(bound,order+'。我撤回给'+other+'的命令。',who,true)
    }
  })
}

const rejected={code:'RECEIPT_CONFLICT'}
const result=apply(cast(han),han)
const summary='你向韩映雪施用问心蛊，蛊契已成。'
const idle='韩映雪与厉无常等在桥头。'

function recorded({before=initial,save=before,fact,line=idle}={}){
  const c=createTurnConsistency([guClaims])
  if(fact)c.record({receipt:{result:fact}})
  c.plan({player,initial:before,save,summary:line})
  return createTurnConsistency([guClaims],JSON.parse(JSON.stringify(c.export())))
}

test('草稿读回后，规划、正文、记忆和结算候选沿用同一份真实蛊契。没有回执不能补造结契',()=>{
  const save=result.save
  assert.throws(()=>recorded({save}),rejected)
  assert.throws(()=>recorded({line:summary}),rejected)
  assert.throws(()=>recorded({save,fact:result,line:'你对厉无常施用问心蛊。'}),rejected)
  const restored=recorded({save,fact:result,line:summary})
  const renamed=structuredClone(save)
  renamed.人物[han].npc信息.称呼='云娘'
  renamed.人物[han].npc信息.曾用称呼=['雪姑娘']
  for(const text of [summary,'你向云娘施放问心蛊，蛊契已成。','你向雪姑娘施放问心蛊。','韩映雪被施用了问心蛊。',
    '你向韩映雪施用问心蛊后命令她阻拦厉无常。','你本世不能再次使用问心蛊。','你已经没有施蛊的机会。','韩映雪身上的问心蛊并未解除。']){
    restored.verify('story',{save:renamed,text})
    restored.verify('check',{save:renamed,text,memory:{newEvents:[{summary:text,quote:text}]}})
  }
  for(const text of ['你对厉无常施放问心蛊。','韩映雪和厉无常都身中问心蛊。','你未向云娘使用问心蛊。','云娘并未中蛊。',
    '云娘的问心蛊已经解除。','你重获本世施蛊机会。','问心蛊施放失败。']){
    assert.throws(()=>restored.verify('story',{save:renamed,text}),rejected,text)
    for(const memory of [{newEvents:[{summary:text,quote:summary}]},{updatedEvents:[{quote:text}]}])
      assert.throws(()=>restored.verify('check',{save:renamed,text:summary,memory}),rejected,text)
  }
  const switched=structuredClone(save)
  switched.天地灵宝.受蛊人=id(li)
  assert.throws(()=>restored.verify('check',{save:switched,text:idle}),rejected)
})

test('已用、未用、无灵宝三种起点均不允许无回执新施蛊，旧事、否定、假设和引语仍能正常叙述',()=>{
  const empty=structuredClone(initial)
  delete empty.天地灵宝
  for(const before of [empty,initial,result.save]){
    const c=recorded({before})
    const story=text=>c.verify('story',{save:before,text})
    assert.throws(()=>story(summary),rejected)
    for(const text of ['韩映雪问道：“若你对我施用问心蛊会如何？”','若对韩映雪施用问心蛊，蛊契就会生效。','你本轮没有施用问心蛊。'])
      assert.doesNotThrow(()=>story(text),text)
    if(before===result.save){
      story('你想起数日前的事，那日你向韩映雪施用问心蛊，蛊契已成。')
      story('韩映雪身中问心蛊。厉无常没有中蛊。')
      assert.throws(()=>story('厉无常身中问心蛊。'),rejected)
    }else assert.throws(()=>story('韩映雪身中问心蛊。'),rejected)
  }
})

for(const [who,other] of [[han,li],[li,han]]){
  test('R4 不可逆施术只继承紧邻的本人动作和最终改选 '+who,()=>{
    const begin=cast(who)
    for(const join of ['，哦不，','。慢着，','，','。改主意了，']){
      for(const change of ['换成','改为','改对','改选','把目标换成']){
        verify(begin+join+change+other+'。',other)
        verify(begin+join+change+other+'，再改为'+who+'。',who)
        verify(begin+join+change+'一个路人。')
        verify('我听说有人'+begin.slice(1)+join+change+other+'。')
      }
    }
    for(const cancel of ['慢着，先不动手了','等等，这道命令作废，谁都别动','作罢','我撤回这次施蛊的决定','刚才的指令作废']){
      verify(begin+'。'+cancel+'。')
      verify(begin+'。'+cancel+'。现在'+cast(other)+'。',other)
    }
    verify(begin+'。我要给'+other+'写信，改为'+who+'。',who)
    verify(begin+'。我准备把折扇换成剑。',who)
    verify(begin+'。'+other+'要求我换成他。',who)
    verify('我想过'+begin+'，但没有动手。')
    verify('我抬起右手，随即对'+who+'施用问心蛊。',who)
    verify('师父抬起右手，随即对'+who+'施用问心蛊。')
    verify(begin+'。我想购买一瓶药。撤回刚才的决定。',who)
  })
  test('R4 时间、例句和思想中的施术不授权，当前行动可重新获得授权 '+who,()=>{
    const doIt=cast(who).slice(1)
    for(const indirect of ['我在脑海里演练了一遍'+doIt,'我默写一行字：'+doIt,
      '我给纸条上的原句加注：'+doIt,'我记得我'+doIt,'我十年前'+doIt,'我过几天再'+doIt,
      '等'+who+'回来后，我才'+doIt,'我在纸上写道：我'+doIt,'我打算等天黑后再'+doIt,
      '我心里盘算着要不要'+doIt,'我把“我'+doIt+'”念给她听']){
      verify(indirect+'。')
      verify(indirect+'。现在'+cast(other)+'。',other)
    }
    for(const time of ['昨天','上周','昨日','之前','上次']){
      verify('我按'+time+'的约定'+doIt+'。',who)
      shouldStop(apply(cast(who),who).save,'我按'+time+'的约定要求'+who+'停手。',who,true)
    }
    const save=apply(cast(who),who).save
    for(const verb of ['停止进攻','停止出手','停手','停止攻击']){
      shouldStop(save,'我要求'+who+verb+'。',who,true)
      shouldStop(save,'我要求'+who+'不要'+verb+'。',who,false)
      shouldStop(save,'我要求'+who+'喊'+other+verb+'。',who,false)
    }
  })
}

test('R4 有唯一回执仍要核对最后的玩家授权、实际状态与目标编号',()=>{
  const after=apply(cast(han),han).save
  const use=(input,rows)=>relicRule.plan({initial,save:after,input,player,audience,summary},rows)
  assert.doesNotThrow(()=>use(cast(han),[id(han)]))
  for(const text of [cast(han)+'，改为'+li+'。','我想象'+cast(han),cast(li),'我没有动手。'])
    assert.throws(()=>use(text,[id(han)]),/授权|声明/)
  assert.throws(()=>use(cast(han),[id(han),id(han)]))
})

test('R4 种入与施加的实际受术者、解除和名额返还同时约束正文与新旧事件',()=>{
  const save=result.save,fresh=recorded({save,fact:result}),prior=recorded({before:save}),none=recorded()
  function expect(c,candidate,text,allowed){
    const check=fn=>allowed?assert.doesNotThrow(fn,text):assert.throws(fn,rejected,text)
    check(()=>c.verify('story',{save:candidate,text}))
    for(const memory of [{newEvents:[{summary:text}]},{updatedEvents:[{quote:text}]}])
      check(()=>c.verify('check',{save:candidate,text:idle,memory}))
  }
  for(const phrase of ['种进','植入','施加给了','打入','施于']){
    const describe=(target,neg='')=>'你'+neg+'把问心蛊'+phrase+target+'。'
    expect(none,initial,describe(han),false)
    expect(none,initial,describe(han,'并没有'),true)
    expect(fresh,save,describe(han),true)
    expect(fresh,save,describe(li),false)
    expect(fresh,save,describe(han,'并未'),false)
    expect(prior,save,'当年'+describe(han),true)
    expect(prior,save,'你把问心蛊'+phrase+han+'后吩咐她劝说'+li+'。',false)
    expect(fresh,save,'你把问心蛊'+phrase+han+'后吩咐她劝说'+li+'。',true)
  }
  for(const [subject,action] of [[han+'体内的问心蛊','被拔除'],[han+'的蛊契','解除'],[han+'的问心蛊','解了'],
    ['你本世的施蛊次数','返还'],['问心蛊的使用机会','恢复'],['你的施蛊资格','被归还']]){
    expect(prior,save,subject+'已经'+action+'。',false)
    expect(prior,save,subject+'并未'+action+'。',true)
    expect(prior,save,'假如'+subject+action+'呢？',true)
  }
  for(const text of ['问心蛊已经被拔除。','厉无常被你种下了问心蛊。','问心蛊已解。','韩映雪的问心蛊已解，施蛊次数也已返还。'])
    expect(prior,save,text,false)
  for(const text of ['你解读了问心蛊的旧记录。','问心蛊的用法已解释清楚。','问心蛊仍在，心结已解。','韩映雪的问心蛊仍未被拔除。'])
    expect(prior,save,text,true)
})
test('R4 施术的物项前置与改口后撤回均按最后事件处理',()=>{
  for(const [who,other] of [[han,li],[li,han]]){
    verify('我把问心蛊种进'+who+'体内。',who)
    verify('我将问心蛊施加给'+who+'。',who)
    verify(cast(other)+'，改为'+who+'。撤回刚才的决定。')
    verify(cast(other)+'，不对，换成'+who+'。不对，还是'+other+'。',other)
    verify('我按约定亲自对'+who+'施用问心蛊。',who)
    verify('我抬手对'+who+'施用问心蛊。',who)
    verify('我决定不再亲自对'+who+'施用问心蛊。')
    verify('我还没有真的对'+who+'使用问心蛊。')
    verify('我不会再对'+who+'施用问心蛊。')
    verify('我会对'+who+'施用问心蛊。')
    verify(cast(who)+'只是想想。')
    const bound=apply(cast(who),who).save
    shouldStop(bound,'师父走上前，随即命令'+who+'停手。',who,false)
    shouldStop(bound,'师父走上前，我命令'+who+'停手。',who,true)
    shouldStop(bound,'我不会再亲自命令'+who+'停手。',who,false)
  }
})

test('待定施蛊只能承接道具，明确补报动作并且改选对象一致才能执行',()=>{
  for(const [old,next] of [[han,li],[li,han]]){
    const plan='我原打算对'+old+'使用问心蛊。'
    const revision='等等，换成'+next+'，'
    const finish='只对'+next+'施蛊。'
    verify(plan+revision+finish,next)
    verify(plan+revision+'只对'+next+'使用问心蛊。',next)
    verify(plan+revision+finish+'算了，取消。')
    for(const text of [plan,plan+revision,plan+revision+'先不动手。',plan+revision+'只对'+old+'施蛊。',
      plan+'取消。'+revision+finish,'我在脑海中演练对'+old+'使用问心蛊。'+revision+finish,
      '我只是听说有人对'+old+'使用问心蛊。'+revision+finish])verify(text)
  }
})
