import test from 'node:test'
import assert from 'node:assert/strict'
import {createTurnConsistency} from './cultivation-remake/src/turn-consistency.mjs'
import {guClaims} from './cultivation-remake/src/gu-receipts.mjs'
import {grantRelic,useGu} from './cultivation-remake/lib/character/relics.mjs'

const player='云岫',observer='a',target='b',pair=['player',target],all=[...pair,observer]
const person=人物ID=>({人物ID,npc信息:{}})
const save={玩家名:player,人物:{云岫:{人物ID:'player'},桑青:person(observer),柳白:person(target)}}
grantRelic(save,player,'gu')
useGu(save,player,target)
const entry=(summary,knownBy=all)=>({summary,knownBy,participants:all})
const prior={...entry('云岫对柳白施用问心蛊，蛊契当场结成。',pair),id:'old',type:'关系转折',participants:pair,status:'active'}
const privateCause=entry('云岫依蛊契命柳白伸手，桑青看见他伸手。')
const effect=entry('桑青看到柳白伸手，柳白仍想练剑。')
const c=createTurnConsistency([guClaims])
c.plan({initial:save,save,player,plan:{beats:[{summary:effect.summary,observableBy:all}]}})
const confirm=(memory,{text=effect.summary,input='我命柳白伸手。',events=[prior],turn=c}={})=>
  turn.verify('check',{save,text,input,memory,archive:{events}})
const fail=(...args)=>assert.throws(()=>confirm(...args),/手段与可见结果/)
test('未再施蛊时沿当前父楼的契约受众校验，整拍可见和参与名单都不能授权',()=>{
  const restored=createTurnConsistency([guClaims],JSON.parse(JSON.stringify(c.export())))
  for(const turn of [c,restored]){
    for(const item of [privateCause,{...effect,quote:prior.summary},{...effect,keywords:['蛊契']},
      entry('云岫依蛊契命柳白伸手，桑青猜测他不服气。')])fail({newEvents:[item]},{turn})
    fail({milestones:[{npcId:observer,text:privateCause.summary}]},{turn})
    confirm({newEvents:[effect,{...privateCause,knownBy:pair}]},{turn})
    confirm({newEvents:[effect]},{turn})
  }
  fail({updatedEvents:[{id:'public',note:privateCause.summary}]},{events:[prior,{...effect,id:'public'}]})
  fail({updatedEvents:[{id:prior.id,addKnownBy:[observer],quote:effect.summary}]})
  assert.deepEqual(prior.knownBy,pair)
})
test('父链选中的是公开契约或已获知者可照常记忆，未选、失效或他人事件不能串权',()=>{
  const memory={newEvents:[privateCause]}
  for(const events of [[],[{...prior,knownBy:all}],[{...prior,status:'corrected'}],
    [{...prior,summary:'云岫对桑青施用问心蛊。',participants:['player',observer]}]])confirm(memory,{events})
  fail(memory,{events:[prior,{...prior,id:'bad',knownBy:all,status:'corrected'}]})
  fail(memory,{events:[prior,{...effect,keywords:['问心蛊']}]})
  const guess=entry('桑青猜测柳白中了问心蛊。')
  confirm({newEvents:[{...guess,keywords:['问心蛊']}]})
  for(const summary of ['你不能再次施蛊。','云岫对桑青施用问心蛊。'])
    fail(memory,{events:[prior,entry(summary)]})
  fail(memory,{events:[prior,guess]})
  confirm({newEvents:[entry('三人谈论问心蛊的来历。')]})
})
test('另行披露须绑定当前发话人、内容和听者。猜测、只说动作、拒绝或没听清不授予私因',()=>{
  const told={newEvents:[entry('柳白中了问心蛊。')]}
  const input='我告诉桑青问心蛊的事。'
  const text='云岫告诉桑青：“柳白中了问心蛊。”'
  confirm(told,{text,input})
  confirm(told,{text:'你向桑青说明：“我对柳白施了问心蛊。”',input})
  for(const line of ['云岫告诉桑青：“柳白伸手了。”','云岫告诉柳白：“柳白中了问心蛊。”',
    '云岫告诉桑青：“柳白或许中了问心蛊。”',text+'桑青没听清。'])fail(told,{text:line,input})
  fail(told,{text,input:'我不告诉桑青问心蛊的事。'})
})
