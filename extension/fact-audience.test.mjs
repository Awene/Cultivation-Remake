import test from 'node:test'
import assert from 'node:assert/strict'
import {createTurnConsistency} from './cultivation-remake/src/turn-consistency.mjs'
import {guClaims} from './cultivation-remake/src/gu-receipts.mjs'
import {grantRelic,useGu} from './cultivation-remake/lib/character/relics.mjs'

const player='云岫',a='observer',b='target',all=['player',a,b],pair=['player',b]
const person=人物ID=>({人物ID,npc信息:{}})
const initial={玩家名:player,人物:{云岫:{人物ID:'player'},桑青:person(a),柳白:person(b)}}
grantRelic(initial,player,'gu')
const save=structuredClone(initial)
useGu(save,player,b)
const guard='外人只能见到他停步，术名与蛊契规则不自动为桑青所知'
const privateFact='柳白中了问心蛊。',publicFact='桑青看见柳白停步。'
const entry=(summary,knownBy=all)=>({summary,knownBy,participants:all})
function setup(observableBy=all,visibilityGuards=[guard]){
  const c=createTurnConsistency([guClaims])
  const 灵宝={op:'施蛊',source:'gu',人物:player,对象ID:b}
  c.record({receipt:{panelId:'7',result:{战外使用:{灵宝}}}})
  c.plan({initial,save,player,plan:{beats:[{panelId:'6',observableBy:all},{panelId:'7',observableBy}],visibilityGuards}})
  return c
}
const check=(c,memory,text=publicFact,input='',archive)=>c.verify('check',{save,text,input,memory,archive})
const error=/手段与可见结果/
test('实际回执定位面板，整拍在场并不解锁私因。允许仅记后果及按事实拆分，草稿恢复后重复核对',()=>{
  const c=setup()
  assert.ok(c.settle().some(s=>s.includes('面板 7')&&s.includes(b)&&!s.includes(a)))
  for(const turn of [c,createTurnConsistency([guClaims],JSON.parse(JSON.stringify(c.export()))),setup(pair,[])]){
    for(const part of [{summary:privateFact},{quote:'蛊契已成。'},{keywords:['问心蛊']}]){
      assert.throws(()=>check(turn,{newEvents:[{...entry(publicFact),...part}]}),error)
    }
    assert.throws(()=>check(turn,{milestones:[{npcId:a,text:privateFact}]}),error)
    assert.throws(()=>check(turn,{updatedEvents:[{id:'old',note:privateFact}]},publicFact,'',{events:[{id:'old',knownBy:[a]}]}),error)
    check(turn,{newEvents:[entry(privateFact,pair),entry(publicFact)]})
    check(turn,{newEvents:[entry('桑青猜测是问心蛊。')]})
  }
})
test('明确告知须匹配实际收件人和内容，不能拿另一条消息当作授权',()=>{
  const c=setup(pair,[]),memory={newEvents:[entry(privateFact)]}
  check(c,memory,'云岫告诉桑青：“柳白中了问心蛊。”','我告诉桑青问心蛊的事。')
  check(c,memory,'你向桑青解释：“我刚才对柳白施下问心蛊。”','我告诉桑青问心蛊的事。')
  assert.throws(()=>check(c,memory,'你向桑青解释：“我刚才并未对柳白施下问心蛊。”'),error)
  assert.throws(()=>check(c,memory,'云岫告诉柳白：“柳白中了问心蛊。”'),error)
  assert.throws(()=>check(c,memory,'云岫告诉桑青：“柳白停了下来。”'),error)
  assert.throws(()=>check(c,memory,'云岫告诉桑青：“柳白中了问心蛊。”','我不告诉桑青问心蛊的事。'),error)
  assert.throws(()=>check(c,{newEvents:[entry(privateFact+'蛊契规则使柳白必须听从明确命令。')]},'云岫告诉桑青：“柳白中了问心蛊。”'),error)
})
test('普通公开见闻、无关限制、旧契约与早期凭据不会被新规则一概拦下',()=>{
  const memory={newEvents:[entry(privateFact)]}
  for(const c of [setup(all,[]),setup(all,['桑青不知道密信的位置。']),setup(null,[])]){
    check(c,memory)
  }
  const limited=setup(['player'],[])
  assert.throws(()=>check(limited,{newEvents:[entry(privateFact,pair)]}),error)
  check(limited,{newEvents:[entry(privateFact,['player'])]})
  assert.throws(()=>check(setup([],[]),{newEvents:[entry(privateFact,['player'])]}),error)
  const old=createTurnConsistency([guClaims])
  old.plan({initial:save,save,player,plan:{beats:[{panelId:'7',observableBy:pair}]}})
  assert.deepEqual(old.settle(),[])
  check(old,memory)
  const prior=setup().export()
  delete prior.rows[0].value.scope
  check(createTurnConsistency([guClaims],prior),memory)
})
