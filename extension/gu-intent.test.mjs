import assert from 'node:assert/strict'
import test from 'node:test'
import {executeRelic,guBattleOrders,relicRule} from './cultivation-remake/src/relic-actions.mjs'
import {readFileSync} from 'node:fs'
import {createPlanDTurnSession} from './cultivation-remake/src/slice-session.mjs'
import {grantRelic} from './cultivation-remake/lib/character/relics.mjs'

const player='徐青'
const read=n=>JSON.parse(readFileSync(new URL('./cultivation-remake/data/'+n+'.json',import.meta.url)))
const data={rawGraph:read('fanjie_graph'),loreDomains:read('lore_domains'),hanPreset:read('preset_han'),hanLore:read('lore_han')}
const example=createPlanDTurnSession(data,{}).exportRecoveryDraft().stagedSave.人物.韩映雪
const actor=(id,称呼)=>({...example,人物ID:id,npc信息:{称呼}})
const initial={玩家名:player,人物:{徐青:{},方宁:actor('a','方姑娘'),方宁远:actor('b','方掌柜'),木七:actor('c','方掌柜')}}
grantRelic(initial,player,'gu')
const audience=['a','b','c']
const cast=(input,targetName='方宁')=>executeRelic(initial,player,{op:'施蛊',targetName},audience,input)
const hand=input=>relicRule.plan({initial,save:initial,input,player,audience,summary:'桥头无人交手。'},[])
const used=cast('我对方姑娘施用问心蛊。').save

test('问心蛊核对当前唯一发起人和目标，只有明确本人施用才要求回执',()=>{
  for(const line of ['听说师父给方宁使用问心蛊。','村长对方宁使用问心蛊。','我请方宁远给方宁施用问心蛊。',
    '我告诉村长我对方宁使用问心蛊。','我确认方宁使用问心蛊。','我对方掌柜使用问心蛊。',
    '我上个月给方宁使用问心蛊。','我对方宁使用问心蛊。撤销刚才的决定。']){
    assert.throws(()=>cast(line),{code:'ACTION_DENIED'},line)
    assert.doesNotThrow(()=>hand(line),line)
  }
  assert.throws(()=>cast('我给方宁远使用问心蛊。'),{code:'ACTION_DENIED'})
  assert.equal(cast('我给方宁远使用问心蛊。','方宁远').save.天地灵宝.受蛊人,'b')
  for(const line of ['我对方姑娘施用问心蛊。','我对方宁使用问心蛊。我撤销对木七的施蛊决定。',
    '我对方姑娘施用问心蛊。我想购买一瓶药。撤回刚才的决定。',
    '方宁远对木七使用问心蛊。现在我对方宁使用「问心蛊」。']){
    assert.throws(()=>hand(line),/尚无施蛊回执/,line)
    assert.equal(cast(line).save.天地灵宝.受蛊人,'a',line)
  }
  assert.equal(initial.天地灵宝.受蛊人,undefined)
})

test('命令只约束本人发给受蛊者的动作，转告对象和撤令范围分别解析',()=>{
  const args={rounds:1,orders:[{id:'b',主要:{类型:'跳过'}},{id:'a',主要:{类型:'攻击'}}]}
  const state={参战:{方宁:{},方宁远:{}}}
  for(const line of ['我命令方宁远停手。','方宁远命令方宁停手。','村长要求方宁停手。','我请师父命令方宁停手。',
    '我命令方宁远通知方宁停手。','我命令方宁通知木七停手。','我不命令方姑娘停手。',
    '我要求木七和方姑娘停手。我撤销给方宁的命令。','我命令方宁停手。撤回命令。'])
    assert.deepEqual(guBattleOrders(used,state,line,args),args,line)
  for(const line of ['我命令木七、方姑娘停手。','我向木七和方宁下令：“别再攻击。”',
    '我向方宁发出命令：“立即停手。”','我要求方宁停手。我买药。撤销刚才的决定。',
    '我要求方宁停手。我撤销对方宁远的命令。','我要求方宁停手。我取消购买装备的决定。',
    '我命令方宁停手。木七命令方宁继续攻击。','我要求方宁停手。我命令木七进攻。撤回刚才的命令。']){
    const {orders}=guBattleOrders(used,state,line,args)
    assert.deepEqual(orders[0],args.orders[0],line)
    assert.deepEqual(orders[1],{id:'a',主要:{类型:'跳过'},额外:{类型:'跳过'}},line)
  }
})
