import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {gameplayRule} from './cultivation-remake/src/gameplay-receipts.mjs'
import {createTurnConsistency} from './cultivation-remake/src/turn-consistency.mjs'
import {createPlanDTurnSession} from './cultivation-remake/src/slice-session.mjs'
import {grantRelic} from './cultivation-remake/lib/character/relics.mjs'
import {guBattleOrders} from './cultivation-remake/src/relic-actions.mjs'

const player='沈青舟'
const processTurn=restored=>createTurnConsistency([gameplayRule],restored)
const denied={code:'ACTION_DENIED'},conflict={code:'RECEIPT_CONFLICT'}
const copy=x=>JSON.parse(JSON.stringify(x))
const read=n=>JSON.parse(readFileSync(new URL('./cultivation-remake/data/'+n+'.json',import.meta.url)))
const data={rawGraph:read('fanjie_graph'),loreDomains:read('lore_domains'),hanPreset:read('preset_han'),hanLore:read('lore_han')}

test('先拒绝转述的施蛊，原步骤改为最后点名的人，撤回不生成问心蛊回执',()=>{
  const save=createPlanDTurnSession(data,{}).exportRecoveryDraft().stagedSave
  save.presentNpcIds=['韩映雪','厉无常'].map(n=>save.人物[n].人物ID)
  grantRelic(save,player,'gu')
  const make=playerInput=>createPlanDTurnSession(data,{previousStat:save,playerInput})
  const cast=(session,targetName)=>session.execPlannerTool('use_relic',{op:'施蛊',targetName,step:1})
  const s=make('据说有人对厉无常施用问心蛊。现在我对韩映雪使用「问心蛊」。')
  assert.equal(cast(s,'厉无常').accepted,false)
  for(const other of ['旁人对韩映雪使用问心蛊。','我能对韩映雪用问心蛊吗'])
    assert.equal(cast(make(other),'韩映雪').accepted,false)
  const done=cast(s,'韩映雪')
  assert.equal(done.result.战外使用.灵宝.对象ID,save.人物.韩映雪.人物ID)
  assert.deepEqual(cast(s,'韩映雪'),done)
  const switched=make('我对韩映雪用问心蛊。收回刚才的决定，改对厉无常施用问心蛊。')
  assert.equal(cast(switched,'韩映雪').accepted,false)
  assert.equal(cast(switched,'厉无常').accepted,true)
  const vague=make('我对韩映雪使用问心蛊，再对厉无常使用问心蛊。')
  for(const n of ['韩映雪','厉无常'])assert.equal(cast(vague,n).accepted,false)
  assert.equal(vague.exportRecoveryDraft().stagedSave.天地灵宝.受蛊人,undefined)
})

test('受蛊人停手命令只按最后的实际发令，明确撤令和对其他人发令时沿用本人行动',()=>{
  const save={玩家名:player,人物:{[player]:{},温未央:{人物ID:'ally'}}}
  grantRelic(save,player,'gu')
  save.天地灵宝.受蛊人='ally'
  const state={参战:{温未央:{}}},args={rounds:1,orders:[{id:'ally',主要:{类型:'攻击'}}]}
  const order=text=>guBattleOrders(save,state,text,args)
  for(const line of ['我嘱咐温未央别再攻击。','我向温未央下令：“不要出手。”','我要求温未央住手。']){
    const [r]=order(line).orders
    assert.equal(r.主要.类型,'跳过')
    assert.equal(r.额外.类型,'跳过')
  }
  for(const line of ['我命令温未央停手。撤销命令。','我没要求温未央停手。','旁人要求温未央停手。','我命令师妹劝温未央停手。','我要求温未央不要停手。'])
    assert.deepEqual(order(line),args,line)
})

test('警戒不得冒领同伴打坐，主动加入或交班后本人修炼可照常执行',()=>{
  const before={人物:{[player]:{},月琴:{人物ID:'ally'}}}
  const act=input=>processTurn().authorize({name:'meditate',args:{},input,player,before})
  for(const text of ['请同门打坐，我替他们把风。','由我护法，众人吐纳。','我先打坐。算了，我去守夜。','我不打坐。','由月琴入定。'])
    assert.throws(()=>act(text),denied,text)
  for(const text of ['我和同伴们一起打坐。','同伴们先打坐，随后我也开始打坐。','我先入定，伙伴也打坐。','主角先守夜，之后由我静修。','我与月琴一同打坐。'])
    assert.doesNotThrow(()=>act(text),text)
})

function batch(step,paid,made,partial=false){
  const bag=(stock,n)=>({人物:{[player]:{人物ID:'player',持有:{物品:{药材:stock,药丸:n}}}}})
  const before=bag(20,2),after=bag(20-paid,2+made)
  return {player,name:'craft_batch',args:{step,quantity:paid,recipeId:'药方'},before,after,
    receipt:{result:{reason:partial?'中断':undefined,生产:{消耗:paid,实际:made,材料:['药材'],产物ID:'药丸',产物:{名称:'玉丸'}}}}}
}

test('按实际投料累计额度，退回超额后仍能用同一步补齐，分清投料、产出与中断',()=>{
  const t=processTurn(),input='本轮最多投入九份，不再追加。'
  const run=n=>t.authorize({player,input,name:'craft_batch',args:{quantity:n}})
  run(4)
  t.record(batch(1,4,8))
  assert.throws(()=>run(6),denied)
  run(5)
  const step=batch(2,5,6,true)
  const fake=structuredClone(step)
  fake.after.人物[player].持有.物品.药丸++
  assert.throws(()=>t.record(fake),/实际入库/)
  t.record(step)
  assert.throws(()=>run(1),denied)
  t.plan({summary:'投料共九份，共得十四枚玉丸。',player,save:step.after})
  const restored=processTurn(copy(t.export()))
  restored.verify('story',{text:'若能产出十八枚玉丸就好了。实际上共得十四枚玉丸。'})
  assert.throws(()=>restored.verify('story',{text:'合计收得十八枚玉丸。'}),conflict)
  assert.throws(()=>restored.verify('check',{memory:{updatedEvents:[{summary:'一共制成了十七枚玉丸。'}]}}),conflict)
})

test('重读冲关回执后拒绝错误正文与事件，核验纠正可继续，先败后成不互相否定',()=>{
  const failed={成功:false,原境界:'筑基前期',目标境界:'筑基中期',当前境界:'筑基前期',增寿:0}
  const made={...failed,成功:true,当前境界:'筑基中期',增寿:10}
  const state=stage=>({人物:{[player]:{人物ID:'player',修炼进度:{大境界:'筑基',小境界:stage}},同门甲:{人物ID:'other'}}})
  const prepared=events=>{
    const t=processTurn(),after=state(events.at(-1).成功?'中期':'前期')
    t.record({player,args:{step:1},before:state('前期'),after,receipt:{result:{修炼:{自动突破:events}}}})
    t.plan({player,summary:'闭关试炼。',save:after,audience:['other']})
    return processTurn(copy(t.export()))
  }
  const t=prepared([failed]),ok='冲关未成，尚未突破。'
  const verify=(text,summary=ok)=>t.verify('check',{text,memory:{newEvents:[{summary}]}})
  assert.throws(()=>verify('你已踏入筑基中期。'),conflict)
  assert.throws(()=>verify(ok,'沈青舟延寿二十年。'),conflict)
  verify('若能成功晋升便可增寿十年。沈青舟未能突破。')
  verify('同门甲已经成功突破。沈青舟仍在筑基前期。')
  const next=prepared([failed,made])
  next.verify('check',{text:'沈青舟突破失败，排毒后成功晋升至筑基中期，增寿十年。'})
  assert.throws(()=>next.verify('check',{text:'沈青舟晋升至筑基后期。'}),conflict)
})
