import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {actionFrames} from './cultivation-remake/src/action-intent.mjs'
import {allowMeditation} from './cultivation-remake/src/meditation-intent.mjs'
import {tradeIntent} from './cultivation-remake/src/trade-intent.mjs'
import {tradeRule} from './cultivation-remake/src/trade-receipts.mjs'
import {authorizeQuest,pickupLimit,checkPickup} from './cultivation-remake/src/quest-receipts.mjs'
import {declaredTarget} from './cultivation-remake/src/gu-intent.mjs'
import {authorizeBattle} from './cultivation-remake/src/battle-receipts.mjs'
import {authorizeProduction} from './cultivation-remake/src/production-receipts.mjs'
import {createPlanDTurnSession} from './cultivation-remake/src/slice-session.mjs'
import {dataFiles} from './cultivation-remake/src/release-context.mjs'
import {verifyDisclosures} from './cultivation-remake/lib/memory/disclosure.mjs'

const player='沈青舟'
const saved={玩家名:player,人物:{[player]:{持有:{灵石:100}},何明:{人物ID:'h',npc信息:{称呼:'掌柜'},持有:{灵石:5}},
  叶平:{人物ID:'y',npc信息:{称呼:'叶平'},持有:{灵石:5}}}}
const names=Object.keys(saved.人物)
const payments=input=>tradeIntent(input,saved,player)?.orders?.map(o=>[o.to,o.amount])??[]
const sit=input=>allowMeditation(input,player,saved)
const make=(input,n)=>authorizeProduction({name:'craft_batch',args:{quantity:n},player,before:saved,input},[])

test('限定回指的范围。撤回上一动作不改变另一域的付款、修炼、投料许可',()=>{
  const line='我先给叶平八枚灵石，然后投料六份，接着自己打坐一刻。我撤回上一步。'
  assert.equal(actionFrames(line,player,names).at(-1).undo,'接着自己打坐一刻')
  assert.throws(()=>sit(line),/打坐/)
  assert.deepEqual(payments(line),[['叶平',8]])
  make(line,6)
  assert.throws(()=>make(line,7),/投料/)
  const cancel='我给何明八枚灵石。我本人打坐一刻钟。撤回刚才的切磋。'
  assert.deepEqual(payments(cancel),[['何明',8]])
  sit(cancel)
})

test('明确主语交班与询问、过去、旁观、代办分开',()=>{
  for(const line of ['我看见何明正在打坐。','叶平入定一刻，我守在门外。','我昨日打坐一刻。','若我打坐一刻，会怎样？','我请叶平打坐。'])
    assert.throws(()=>sit(line),/打坐/,line)
  for(const line of ['叶平打坐结束，我自己再入定一刻。','我与何明一起入定。','上次何明打坐，而后我也入定一刻。'])
    sit(line)
  for(const line of ['我昨天给叶平八枚灵石。','我对何明说：“我给叶平八枚灵石。”','何明请我付给叶平八枚灵石。','我请何明替我给叶平八枚灵石。'])
    assert.deepEqual(payments(line),[],line)
})

test('两刻修炼可分段，重放不重复计时，超时不改变暂存，原步可小额重试',()=>{
  const data=Object.fromEntries(Object.entries(dataFiles).map(([name,n])=>[name,
    JSON.parse(readFileSync(new URL('./cultivation-remake/data/'+n+'.json',import.meta.url)))]))
  const session=createPlanDTurnSession(data,{playerInput:'我守门一刻，随后由我打坐两刻钟。'})
  const use=(step,value,unit='刻')=>session.execPlannerTool('meditate',{step,duration:{value,unit}})
  const first=use(1,1)
  assert.ok(first.accepted,first.error)
  assert.deepEqual(use(1,1),first)
  const save=()=>session.exportRecoveryDraft().stagedSave
  const before=save()
  assert.match(use(2,901,'秒').error,/时长/)
  assert.deepEqual(save(),before)
  assert.ok(use(2,15,'分').accepted)
  assert.match(use(3,1,'秒').error,/时长/)
})

test('同额按人逐笔分配，反序、复述和合计可以共用事实，追加必须有新回执',()=>{
  assert.deepEqual(payments('我给叶平和何明各六枚灵石。撤回第一笔。'),[['何明',6]])
  const proof={player,rows:[{id:'h',to:'何明',delta:-6,items:[]},{id:'y',to:'叶平',delta:-6,items:[]}]}
  const check=text=>tradeRule.story(proof,{text,save:saved})
  check('叶平和何明各收下六枚灵石。你共付十二枚灵石。')
  check('何明收下六枚灵石。你付给何明六枚灵石。')
  assert.throws(()=>check('叶平收下六枚灵石。叶平又收下六枚灵石。'),/收款/)
  assert.throws(()=>check('何明收了六枚。你把六枚灵石抛入山谷。'),/弃置/)
})

test('传播须同一动作、说话人和对象，不能把别处的口令拼进来或剪去否定语',()=>{
  const event={id:'s',type:'秘密',knownBy:['player','h'],summary:'暗号是秋水照影。'}
  function pass(text,quote=text,input='我在旁等候。'){
    verifyDisclosures({events:[event]},{updatedEvents:[{id:'s',addKnownBy:['y'],quote}]},saved,text,input)
  }
  pass('你没有插嘴，何明对叶平说：“暗号是秋水照影。”')
  pass('何明把原来的暗号告诉了叶平，随后他拒绝了邀约。')
  assert.throws(()=>pass('假如何明把原来的暗号告诉叶平。','何明把原来的暗号告诉叶平。'),/addKnownBy/)
  assert.throws(()=>pass('手札上写着：“何明把原来的暗号告诉叶平。”','何明把原来的暗号告诉叶平。'),/addKnownBy/)
  assert.throws(()=>pass('何明向叶平介绍山路，接着对你说：“暗号是秋水照影。”'),/addKnownBy/)
  assert.throws(()=>pass('何明对叶平说了暗号最后两个字。'),/addKnownBy/)
  assert.throws(()=>pass('你把原先的暗号告诉叶平。',undefined,'我仅将暗号告诉何明。'),/addKnownBy/)
  assert.throws(()=>pass('你把原先的暗号告诉叶平。',undefined,'我只向叶平透露暗号的前两个字。'),/addKnownBy/)
})

test('曾用称呼和当前称呼指向同一收款人，碰撞时保留澄清路径',()=>{
  const before=structuredClone(saved)
  before.人物.何明.npc信息.曾用称呼=['老何']
  const request={name:'change_assets',before,initial:before,player,input:'我先给老何五枚灵石，再给他五枚。',args:{npcName:'何明',currency:-5}}
  const prior=[{id:'h',delta:-5}]
  tradeRule.authorize(request,prior)
  assert.throws(()=>tradeRule.authorize(request,[...prior,...prior]),/金额/)
  before.人物.叶平.npc信息.称呼='老何'
  assert.throws(()=>tradeRule.authorize(request,[]),/多人/)
  tradeRule.authorize({...request,input:'我按上次的约定付给何明五枚灵石。'},[])
  assert.equal(actionFrames('委托已经结清。',player,names)[0].delegate,false)
})

test('提问与旁观不能安排本人切磋，明确加入或只安排 NPC 时可以继续',()=>{
  const join=(input,ids)=>authorizeBattle({name:'create_battle',input,initial:saved,player,
    args:{battleType:'切磋',participants:ids.map(id=>({id}))}})
  assert.throws(()=>join('听闻何明昨日与人切磋。',['player','h']),/切磋/)
  assert.throws(()=>join('如果我和何明切磋会怎样？',['player','h']),/切磋/)
  join('听说他们曾经切磋。现在我与何明切磋一轮。',['player','h'])
  join('我旁观何明和叶平切磋。',['h','y'])
})

test('短句撤回只指向上一动作，保留明确反悔后的重申、他人动作与否定撤回',()=>{
  const take=input=>authorizeQuest({input,name:'manage_quest',initial:saved,player,args:{op:'接取'}})
  const reject={code:'ACTION_DENIED'}
  for(const undo of ['撤回','现在取消','撤销上一条','我撤回上一步']){
    assert.throws(()=>take('我接下委托，'+undo),reject)
    assert.throws(()=>sit('我接下委托，自己打坐，'+undo),/打坐/)
    take('我接下委托，自己打坐，'+undo)
    assert.deepEqual(payments('我给叶平八枚灵石，'+undo),[])
    const item=pickupLimit('我只取走梨花铜符，'+undo,player)
    assert.throws(()=>checkPickup(item,{名称:'铜符',描述:'刻有梨花'},1),reject)
    checkPickup(item,{名称:'铜符',描述:'刻有杏花'},1)
    assert.ok(!declaredTarget('我对何明使用问心蛊，'+undo,saved,player))
  }
  take('我接下委托，撤回。不过我现在决定接单。')
  take('我接下委托。我不撤回刚才的话。')
  take('我接下委托，何明取消。')
  sit('我先打坐一刻，叶平打坐，撤回。')
  assert.equal(declaredTarget('我对何明使用问心蛊，我不撤回。',saved,player),'何明')
})
