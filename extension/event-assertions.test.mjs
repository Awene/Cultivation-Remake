import test from 'node:test'
import assert from 'node:assert/strict'
import {captureBattleFacts,verifyCombatClaims} from './cultivation-remake/src/battle-claims.mjs'
import {guClaims} from './cultivation-remake/src/gu-receipts.mjs'
import {grantRelic,useGu} from './cultivation-remake/lib/character/relics.mjs'

const player='云岫',han='柳青',li='桑白'
const people=[{name:player,id:'player'},{name:han,id:'h'},{name:li,id:'l'}]
const arts={a:{名称:'玄水阵'},b:{名称:'长风阵'}}
const charge=(who=han,key='a',n=20)=>({行动者:who,阶段:'额外',事件:'结阵',功法:key,注灵:n,结成:n===20})
const battle=(...events)=>({
  facts:captureBattleFacts({逐轮:events.map(战报=>({耗时秒:1,战报}))},people,0,arts,{}),
  roundsSettled:events.length
})
const formed=battle([charge()]),none=battle([]),partial=battle([charge(han,'a',8)])
const denied=battle([{行动者:han,阶段:'额外',事件:'无效',未遂结阵:'a'}])
function check(proof,line,ok){
  for(const audience of ['交接','正文','记忆']){
    const run=()=>verifyCombatClaims(proof,[line],audience)
    if(ok)assert.doesNotThrow(run,line)
    else assert.throws(run,{code:'RECEIPT_CONFLICT'},line)
  }
}
test('正反描述按人、阵法、结果分别核对，未结成不等于未注灵',()=>{
  for(const no of ['未','尚未','没有','并未','未能','没能','未曾','不曾']){
    for(const verb of ['结成','布成','布下']){
      const line=han+no+verb+'玄水阵。'
      for(const x of [none,partial,denied])check(x,line,true)
      check(formed,line,false)
      check(formed,li+no+verb+'玄水阵。',true)
      check(formed,han+no+verb+'长风阵。',true)
    }
  }
  for(const x of [none,partial,denied])check(x,han+'已经布成玄水阵。',false)
  check(formed,han+'已经布成玄水阵。',true)
  check(formed,han+'的玄水阵未成形。',false)
  check(partial,han+'向玄水阵注入八点灵气，但没有结成玄水阵。',true)
  check(partial,han+'并未给玄水阵注入八点灵气。',false)
  check(partial,han+'给玄水阵注入八点灵气，但结成了玄水阵。',false)
  check(partial,han+'给长风阵注入八点灵气。',false)
})
test('没有发起、实际改令、注入未满和成功不可互相代用',()=>{
  for(const x of [formed,none,partial])check(x,han+'结阵失败。',false)
  check(denied,han+'结阵失败。',true)
  check(denied,han+'布置玄水阵失败。',true)
  check(denied,han+'布置长风阵失败。',false)
  check(denied,li+'结阵失败。',false)
  check(none,han+'未布阵。',true)
  check(partial,han+'未布阵。',false)
  check(formed,han+'未结阵。',false)
})
test('同句有转折，分句有不同主体，不能拿其他人的阵法背书',()=>{
  for(const sep of ['，','、','。','但','而']){
    check(formed,han+'未结成长风阵'+sep+han+'结成了玄水阵。',true)
    check(formed,han+'未结成长风阵'+sep+li+'结成了玄水阵。',false)
  }
  check(formed,han+'没有结成长风阵而是结成了玄水阵。',true)
  check(formed,han+'没有结成长风阵而是结成了青云阵。',false)
  check(formed,han+'结成玄水阵后，'+li+'没有结成长风阵。',true)
  check(formed,han+'和'+li+'都结成了玄水阵。',false)
  check(formed,han+'没有攻击对手却结成玄水阵。',true)
  check(formed,han+'命令'+li+'布下长风阵。',true)
  check(formed,'传闻'+han+'结成长风阵。'+li+'说道：“我没有结成。'+han+'结成了长风阵。”',true)
})
test('跨轮按轮取证，不能用下一轮的成功覆盖上一轮的否定',()=>{
  const two=battle([charge(han,'a',8)],[charge()])
  check(two,'第一轮柳青未结成玄水阵，第二轮柳青结成玄水阵。',true)
  check(two,'第一轮柳青结成玄水阵。',false)
  check(two,'第二轮柳青未结成玄水阵。',false)
  check(two,'柳青全程未结成玄水阵。',false)
  check(two,'第一轮柳青向玄水阵注入八点灵气，但未结成玄水阵。',true)
  check(two,'第二轮柳青向玄水阵注入二十点灵气，但未结成玄水阵。',false)
})
const initial={玩家名:player,人物:Object.fromEntries(people.map(({id,name})=>[name,{人物ID:id,npc信息:{}}]))}
grantRelic(initial,player,'gu')
const gu=(target,fresh=true)=>{
  const save=structuredClone(initial)
  if(target)useGu(save,player,target)
  const proof=guClaims.plan({initial:fresh?initial:save,save,player,summary:''},target&&fresh?[{id:target,by:player}]:[])
  return (text,ok)=>{
    for(const run of [
      ()=>guClaims.story(proof,{save,text}),
      ()=>guClaims.check(proof,{save,memory:{newEvents:[{summary:text}]}}),
      ()=>guClaims.check(proof,{save,memory:{updatedEvents:[{quote:text}]}})
    ]){
      if(ok)assert.doesNotThrow(run,text)
      else assert.throws(run,{code:'RECEIPT_CONFLICT'},text)
    }
  }
}
test('已结契、当轮结契或从未施术，第二次的否定都不能否认第一次',()=>{
  for(const run of [gu(),gu('h'),gu('h',false)]){
    for(const count of ['第二次','第2次','再次','再度','又一次','重新']){
      run('你没有'+count+'施蛊。',true)
      run('你并未'+count+'对柳青使用问心蛊。',true)
      run('你'+count+'施蛊成功。',false)
    }
    run('你没有第二次施蛊。柳青依旧站在原地。',true)
    run('你又施蛊成功。',false)
    run('你没有再次施蛊，但你又施蛊成功。',false)
    run('你没有再次施蛊，柳青随后击剑失败。',true)
  }
  gu('h')('你没有对柳青使用问心蛊。',false)
})
test('改换对象与并列受术者、目击者和后续命令分开，不能取句中第一个名字',()=>{
  for(const [target,old,next] of [['h',li,han],['l',han,li]]){
    const run=gu(target)
    for(const sep of ['、而改对','，而改对','而改对','而是向','，改向','。最终对']){
      run(player+'未对'+old+sep+next+'施下问心蛊。',true)
      run(player+'未对'+next+sep+old+'施下问心蛊。',false)
    }
    run('你向'+old+'、'+next+'施用问心蛊。',false)
    run('你没有向'+old+'施蛊，而是对'+next+'施蛊。',true)
    run('你未对'+next+'施下问心蛊。',false)
    run('你对'+next+'施下问心蛊后吩咐她叫住'+old+'。',true)
    run('你对'+next+'施下问心蛊，'+old+'仍未中蛊。',true)
    run('你对'+next+'施蛊，'+old+'也中蛊。',false)
    run('你对'+next+'施用问心蛊后让她尝试攻击'+old+'却失败了。',true)
    run('你未向'+old+'施蛊，而改向'+old+'施蛊。',false)
  }
})
test('旧事、提议、撤回和条件句都不构成新执行或失败回执',()=>{
  const run=gu()
  for(const line of ['你只是考虑对柳青施蛊。','若对柳青施蛊，她会听从命令。','你没有施蛊。','你取消了对柳青施蛊的打算。',
    '柳青说道：“你对桑白施蛊了？”','你在脑海中演练了对柳青使用问心蛊。'])run(line,true)
  for(const line of ['你对柳青施蛊。','你对柳青施蛊失败。','问心蛊施放失败。','柳青已中蛊。'])run(line,false)
})

test('否定和确实执行的宾语分别绑定，前后置名单与改口可以省略同一谓语',()=>{
  const yes=gu('h'),no=gu()
  for(const line of ['你没有对桑白施蛊，改对柳青。','你未向桑白施蛊而改向柳青。','你没有对桑白施蛊，而是向柳青施下问心蛊。']){
    yes(line,true)
    no(line,false)
  }
  yes('你向柳青当着桑白的面施下问心蛊。',true)
  yes('你向桑白当着柳青的面施下问心蛊。',false)
  yes('你并未向桑白施蛊，随后改向柳青递水。',true)
  no('你并未向柳青、桑白施用问心蛊。',true)
  no('你并未向桑白施蛊，随后改向柳青递水。',true)
  no('你取消了对柳青使用问心蛊。',true)
  yes('你取消了对柳青使用问心蛊。',false)
  yes('柳青的蛊契当场结成。',true)
  yes('柳青的蛊契并未结成。',false)
  yes('桑白的蛊契并未结成。',true)
  yes('你没有第二次施蛊而是又施蛊成功。',false)
})
test('未发生的其他行为和叙述背景不应制造结阵、失败或否认的事实',()=>{
  for(const proof of [none,formed]){
    for(const text of ['柳青想起昨日结成的玄水阵。','柳青若能布下长风阵就好了。','柳青打算布下长风阵。',
      '柳青走进原有的玄水阵。','柳青与桑白结成同盟后走出长风阵。','柳青准备好法器，并看着桑白。'])check(proof,text,true)
  }
  check(formed,'柳青给玄水阵注入二十点灵气，随后向桑白解释结阵方法。',true)
  check(formed,'柳青给玄水阵注入二十点灵气后未结成玄水阵。',false)
  check(formed,'柳青给玄水阵注入二十点灵气，却布成了长风阵。',false)
  check(formed,'柳青没有结成长风阵，随后布下玄水阵。',true)
  check(formed,'柳青没有结成长风阵，随后布下青云阵。',false)
  check(formed,'柳青未结成玄水阵却投出飞刀。',false)
  check(formed,'柳青看见桑白结成玄水阵。',false)
})

test('阵法作宾语时检查准确名称，动作目标和见证人不是布阵者',()=>{
  const book={...arts,b:{名称:'长风阵',类型:'阵法'}}
  const attack=battle([{行动者:han,阶段:'主要',事件:'命中',目标:'长风阵',结果:'未命中'}])
  const line='柳青发动攻击冲向长风阵。'
  assert.doesNotThrow(()=>verifyCombatClaims(attack,[line],'正文',book))
  assert.throws(()=>verifyCombatClaims(none,[line],'正文',book),/没有该次主动出手/)
  for(const line of ['柳青终于结识了一名懂长风阵的道友。','柳青闪过桑白发动的长风阵。'])
    assert.doesNotThrow(()=>verifyCombatClaims(none,[line],'正文',book),line)
  for(const line of ['柳青发动长风阵。','柳青结长风阵。','柳青已施展长风阵。'])
    assert.throws(()=>verifyCombatClaims(none,[line],'记忆',book),{code:'RECEIPT_CONFLICT'},line)
  check(formed,'云岫看着柳青结成玄水阵。',true)
  check(formed,'柳青看着云岫结成玄水阵。',false)
})
