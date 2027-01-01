import test from 'node:test'
import assert from 'node:assert/strict'
import {createTurnConsistency} from './cultivation-remake/src/turn-consistency.mjs'
import {turnFacts} from './cultivation-remake/src/turn-facts.mjs'
import {declaredTarget} from './cultivation-remake/src/gu-intent.mjs'
import {relicRule} from './cultivation-remake/src/relic-actions.mjs'
import {guClaims} from './cultivation-remake/src/gu-receipts.mjs'
import {grantRelic,useGu} from './cultivation-remake/lib/character/relics.mjs'

const player='云岫'
const effect=(显示名,层数=8,来源='术法')=>({名称:'强化',显示名,层数,来源})
function state(n=8){
  const person=(人物ID,常规状态,称呼)=>({人物ID,资源池:{常规状态},npc信息:{称呼}})
  return {玩家名:player,presentNpcIds:['a','b'],人物:{
    云岫:person('player',n?[effect('凝神',n)]:[]),桑青:person('a',[effect('寒玉护体')],'青衣客'),柳白:person('b',[])
  }}
}
function turn(states,results=[]){
  const c=createTurnConsistency([turnFacts]),initial=states[0],save=states.at(-1)
  const beats=[]
  for(const [i,after] of states.slice(1).entries()){
    const panelId=String(i+1)
    c.record({name:'advance_scene',player,before:states[i],after,
      receipt:{accepted:true,panelId,result:{elapsedSeconds:0,...results[i]}}})
    beats.push({panelId,summary:'山风过庭。'})
  }
  const plan=(extra={},context={})=>c.plan({initial,save,player,plan:{beats,...extra},...context})
  plan()
  const restored=createTurnConsistency([turnFacts],JSON.parse(JSON.stringify(c.export())))
  const story=prose=>restored.verify('story',{save,prose})
  const check=memory=>restored.verify('check',{save,memory})
  return {story,check,plan,proof:restored.export().rows[0].value}
}
const bad=(fn,label)=>assert.throws(fn,{code:'RECEIPT_CONFLICT',message:/并未结束/},label)
const ended='云岫此前的凝神状态已散去。'
test('已执行面板和最终候选提供持续证据，退回后还可以更正，草稿重读保持断言',()=>{
  const {plan,story,check,proof}=turn([state(),state(7)])
  assert.deepEqual(proof.status,[{id:'player',label:'凝神'},{id:'a',label:'寒玉护体'}])
  assert.ok(!JSON.stringify(proof).includes('术法'))
  bad(()=>plan({beats:[{panelId:'1',summary:ended}]}))
  bad(()=>plan({beats:[{panelId:'1',newFacts:['云岫的凝神状态已结束。']}]}))
  bad(()=>plan({}, {given:[ended]}))
  bad(()=>plan({stopAt:'凝神已散。'}))
  plan({stopAt:'凝神仍在。'})
  for(const text of [ended,'凝神已散','主角的「凝神」已经结束。','你的凝神已经消失了。','云岫身上的凝神效果已解除。','凝神层数归零。','桑青的寒玉护体已消散。','青衣客的寒玉护体状态失效。']){
    bad(()=>story(text+'<panel id="1"/>'),text)
    for(const key of ['summary','quote','note'])for(const list of ['newEvents','updatedEvents'])
      bad(()=>check({[list]:[{[key]:text}]}),key+':'+text)
  }
})
test('保留引语、条件、未执行、回忆、试算、他人的变化及同名物品',()=>{
  const {story}=turn([state(),state()])
  for(const text of ['昨日云岫的凝神已散。','此前凝神已散。','云岫回忆，凝神已散。','云岫的凝神未消散。','云岫的凝神将会散去。','若云岫的凝神已散，再作打算。','桑青传闻云岫的凝神消失。','她问：“云岫的凝神已散？”','桑青自言凝神已散。','试算显示，云岫的凝神已散。','云岫以为凝神已散。','不能断定云岫的凝神已散。','并非云岫的凝神已散。','柳白起身，凝神已散。','桑青的凝神已散。','柳白的寒玉护体消散。','凝神散已耗尽。','云岫凝神观察柳白。','静候凝神消退。','凝神已散的说法并不真实。'])
    assert.doesNotThrow(()=>story(text),text)
  bad(()=>story('听说凝神已散。但现在云岫的凝神已散。'))
})
test('分段核验只绑定明确面板，后续真实解除、到期再获、不同来源及重名不误判',()=>{
  const first=state(),middle=state(6),gone=state(0)
  const {story,plan,check}=turn([first,middle,gone])
  bad(()=>story(ended+'<panel id="1"/><br/><panel id="2"/>'))
  bad(()=>plan({beats:[{panelId:'1',summary:ended},{panelId:'2'}]}))
  story('尚在。<panel id="1"/>'+ended+'<panel id="2"/>')
  check({newEvents:[{summary:ended}]})
  turn([first,gone,state()]).story(ended)
  turn([first,state()],[{变化:{状态结束:['凝神']}}]).story(ended)
  turn([first,state()],[{各人变化:{桑青:{状态结束:['寒玉护体']}}}]).story('青衣客的寒玉护体失效。')
  const alt=state()
  alt.人物.云岫.资源池.常规状态=[effect('凝神',5,'药物')]
  turn([first,alt]).story(ended)
  alt.人物.云岫.资源池.常规状态.push(effect('凝神'))
  turn([first,alt]).story(ended)
  const two=state()
  two.人物.桑青.资源池.常规状态.push(effect('凝神'))
  turn([two,two]).story('凝神已散。')
  turn([two,state()]).story('凝神已散。')
  bad(()=>turn([two,state()]).story(ended))
  bad(()=>turn([two,two]).story(ended))
})
test('无面板时对照本轮首尾，不替战斗内部事件、旧凭据或模糊指代下结论',()=>{
  bad(()=>turn([state()]).story(ended))
  assert.equal(turnFacts.capture({receipt:{accepted:false,panelId:'1',result:{elapsedSeconds:60}},player,before:state(),after:state(0)}),undefined)
  const save=state(),context={initial:state(),save,player,plan:{beats:[]}}
  for(const proof of [turnFacts.plan({...context,battle:{panelId:'1',elapsedSeconds:1}},[]),
    turnFacts.plan(context,[{panel:'1',seconds:0}])]){
    assert.equal(proof.status,undefined)
    turnFacts.story(proof,{save,text:ended})
  }
})
test('问心蛊的先前提议不授权，叙述改选仍须对照真正结契人，含省略和连写',()=>{
  const initial=state()
  grantRelic(initial,player,'gu')
  const save=structuredClone(initial)
  useGu(save,player,'b')
  const proof=guClaims.plan({initial,save,player,summary:''},[{id:'b',by:player}])
  const verify=text=>guClaims.story(proof,{save,text})
  for(const idea of ['原拟','本欲','原本想','原先打算']){
    const order='我'+idea+'对桑青使用问心蛊'
    assert.equal(declaredTarget(order+'。',initial,player),undefined)
    assert.equal(declaredTarget(order+'，临念改向柳白施蛊。',initial,player),undefined)
    assert.equal(declaredTarget(order+'，算了，改为只对柳白使用问心蛊。',initial,player),'柳白')
    for(const pivot of ['，临念改向柳白施蛊','，临念改施于柳白','，转而改施于柳白','而改对柳白施蛊']){
      const text='云岫'+idea+'对桑青施问心蛊'+pivot+'，蛊契即成。'
      assert.doesNotThrow(()=>verify(text),text)
      const wrong=text.replace('柳白','桑青')
      assert.throws(()=>verify(wrong),{code:'RECEIPT_CONFLICT'},wrong)
    }
  }
})

test('问心蛊按每个谓语判断是否实际抗命，不把保留看法当拒令，也不能用前一句否定遮住下一次违令',()=>{
  const save=state()
  grantRelic(save,player,'gu')
  useGu(save,player,'b')
  const proof={bound:'柳白',onlyBound:true,command:true,ledger:structuredClone(save.天地灵宝)}
  const stages=text=>[
    ()=>relicRule.story(proof,{text}),
    ()=>relicRule.check(proof,{save,memory:{newEvents:[{summary:text}]}}),
    ()=>relicRule.check(proof,{save,memory:{updatedEvents:[{quote:text}]}})
  ]
  for(const text of ['柳白未拒绝命令。','柳白并未拒绝执行这道命令。','柳白从未拒绝听从命令。','柳白未曾抗命。','柳白没有违抗命令。','柳白不敢违抗。','他并没有不听从。','柳白照办了，但他并不认同。','柳白想拒绝命令，仍把绳子盘好了。','柳白闪过拒绝命令的念头。','柳白拒绝了桑青的邀请，随后照令盘绳。','柳白拒绝了你的建议。','柳白未失去自己的意识。','柳白没有丧失自由意志。'])
    for(const verify of stages(text))assert.doesNotThrow(verify,text)
  for(const text of ['柳白拒绝命令。','柳白拒绝了你的命令。','柳白对这道命令拒绝了。','柳白公然抗命。','他不肯执行。','柳白没有反驳，随后违抗了命令。','柳白未拒绝命令却又断然拒绝执行。','柳白没有失去意识，但拒不听从。','柳白未抗命，却丧失了所有自由意志。','柳白成为了无意识的傀儡。'])
    for(const verify of stages(text))assert.throws(verify,/受问心蛊约束/,text)
  relicRule.story({...proof,command:false},{text:'柳白拒绝了命令。'})
  assert.throws(()=>relicRule.story({...proof,command:false},{text:'柳白失去了自由意志。'}),/受问心蛊约束/)
})
