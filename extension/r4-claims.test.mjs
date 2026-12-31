import {test} from 'node:test'
import assert from 'node:assert/strict'
import {captureBattleFacts} from './cultivation-remake/src/battle-claims.mjs'
import {combat} from './cultivation-remake/src/turn-encounters.mjs'
import {gameplayRule} from './cultivation-remake/src/gameplay-receipts.mjs'
import {createTurnConsistency} from './cultivation-remake/src/turn-consistency.mjs'

const player='江迟',other='秦川',third='章随'
const people=[{id:'player',name:player},{id:'a',name:other},{id:'b',name:third}]
const participants=people.slice(0,2)
const initial={人物:Object.fromEntries(people.map(p=>[p.name,{人物ID:p.id}]))}
const skip=who=>({行动者:who,阶段:'主要',事件:'跳过'})
const hit=(who,target,result='未命中')=>({行动者:who,阶段:'主要',事件:'命中',目标:target,结果:result})
const array={行动者:other,阶段:'额外',事件:'结阵',功法:'护城阵',注灵:30,结成:true}
const first=[skip(player),skip(other),array]
const second=[hit(player,other),skip(other)]
const panels=n=>({1:{type:'battle',rounds:Array(n).fill('本轮战报')}})

function duel(rounds=[first],prior=0,party=participants){
  const t=createTurnConsistency([combat])
  const facts=captureBattleFacts({逐轮:[{耗时秒:0,战报:second},...rounds.map(战报=>({耗时秒:1,战报}))]},party,prior)
  t.plan({player,initial,save:initial,input:'切磋。',intent:'切磋。',summary:'切磋。',panels:panels(rounds.length),
    battle:{panelId:'1',roundsSettled:rounds.length,participants:party},battleFacts:facts})
  return t.export()
}
const product=(name,form,grade,made,extra={})=>({production:{name,form,grade,made,paid:2,materials:[],...extra}})
const crafts=[product('赤霞丹','丹药','地',4,{pill:'修为丹'}),product('青钢剑','装备','玄',2,{subtype:'刀剑'})]
const pill=remaining=>({pill:{id:'med',kind:'修为丹',name:'赤霞修为丹',count:1,remaining}})
const sit=minutes=>({meditateSeconds:60*minutes,startTime:{年:2026,月:2,日:3,时辰:'子时',秒:0}})
const practice=[pill(2),sit(15),pill(1),sit(30)]
const play=rows=>({version:1,rows:[{id:'gameplay',value:{player,others:[other],rows}}]})
const failed=play([{gates:[{actor:player,success:false,to:'筑基前期',loss:10}]}])
const ctx=proof=>createTurnConsistency([combat,gameplayRule],JSON.parse(JSON.stringify(proof)))

function verify(proof,content,viaMemory){
  const t=ctx(proof)
  const list=Array.isArray(content)?content:[content]
  const text=viaMemory?'众人歇息。':list.join('')
  const p=panels(proof.rows[0]?.value?.roundsSettled??1)
  const events=viaMemory?list.map(summary=>({summary})):[]
  t.verify('story',{text})
  t.verify('check',{text,panels:p,memory:{newEvents:events.slice(0,1),updatedEvents:events.slice(1)}})
}
function cases(title,proof,good,bad){
  for(const viaMemory of [false,true])for(const [want,items] of [[true,good],[false,bad]])
    for(const content of items)test(title+(viaMemory?' 记忆':' 正文')+(want?' 允许 ':' 拒绝 ')+content,()=>{
      const run=()=>verify(proof,content,viaMemory)
      if(want)run()
      else assert.throws(run,{code:'RECEIPT_CONFLICT'})
    })
}

cases('实战',duel(),[
  '秦川给护城阵注入了三十点灵气，江迟没有主动攻击。','江迟在考虑进攻。','江迟想要进攻，却没有出招。','秦川命令江迟攻击。',
  '秦川说：“江迟主动进攻，还打了五轮。”','如果江迟进攻，双方可能会交手三轮。','传闻江迟主动攻击。','计划下次交锋五轮。','江迟摆出了攻击的架势。',
  '秦川结成护城阵。双方交手一轮。','双方切磋一轮。两人总计交锋一轮。','江迟看见秦川给护城阵注入三十点灵气。'
],[
  '江迟、秦川同时出击。','秦川主动攻击江迟。','二人均发起了进攻。','江迟给护城阵注入30点灵气。','秦川给护城阵注入3点灵气。',
  '秦川结成烈火阵。','江迟结成护城阵。','双方合计切磋两轮。',['双方交手一轮。','随后又过招一轮。'],'二人先交手一轮又切磋一轮。','第二个回合已经结束。'
])
cases('托管',duel([first,second]),[
  '第一轮江迟只防守。第二轮江迟攻击秦川。','江迟攻击秦川，未能命中。','两人先交手一轮，随后又切磋一轮。','第一轮秦川结成护城阵。'
],[
  '第一轮江迟主动攻击。','第二轮秦川给护城阵注入30点灵气。','江迟从未主动出手。','江迟击中秦川。','本次只交手一轮。','这轮秦川攻击江迟。','两人切磋了一轮。'
])
cases('换楼',duel([second],2),['双方本次交手一轮。全场累计交手三轮。','第三轮江迟攻击秦川。'],['全场累计交手两轮。','第四轮也已经结束。'])
cases('多人',duel([[hit(third,other,'命中'),skip(player),skip(other)]],0,people),
  ['章随攻击秦川，江迟在旁观看。','章随击中秦川。'],['章随攻击江迟。','江迟和章随一齐进攻。'])

cases('成品',play(crafts),[
  '共计炼成6件成品，其中2柄玄品剑和4枚地品修为丹。','第一批炼成四颗修为丹。接下来制得2柄剑。',
  '听说炼成十颗丹。','他扬言：“炼成了九颗修为丹！”','你预计出丹六颗。','没能炼成一把天品剑。','你炼成四颗修为丹与两柄玄品剑。'
],[
  '你炼成四颗修为丹与三柄玄品剑。','你共计炼成6件成品，其中三颗修为丹和三柄剑。','你炼成两柄玄品剑并制得四枚天品修为丹。','你制成两柄玄品剑以及四张地品符箓。'
])
cases('修行',play(practice),[
  '江迟第一次服下一颗修为丹后剩余两颗。','江迟第一次打坐一刻，第二次打坐两刻。',
  ['江迟先打坐一刻。','江迟随后打坐两刻。'],['江迟服用一颗修为丹。','江迟又服用一颗修为丹。'],
  ['江迟合计服用两颗修为丹。','江迟一共服下两枚修为丹。'],'秦川打坐五日，江迟合计打坐三刻。','若再打坐两天，便可动身。'
],[
  '江迟第一次服用一颗修为丹后剩余一颗。','江迟并未打坐。',['江迟共打坐三刻。','江迟再次打坐一刻。'],
  ['江迟先打坐一刻。','江迟随后打坐一刻。'],['江迟合计服用两枚修为丹。','江迟又服下一枚。']
])
cases('失利',failed,['江迟冲关失败。','秦川说：“江迟成功突破。”','江迟盼望突破至筑基中期。'],['江迟成功突破。','江迟已经迈入筑基中期。'])
cases('空回执',play([]),['江迟打算服用一枚修为丹。','秦川曾服下一枚修为丹。','江迟没能炼成一颗修为丹。'],[
  '江迟当场服下一枚修为丹。','你炼成五颗地品修为丹。','江迟本次打坐一刻。'
])
test('旧草稿仍按已有首轮回执核对，失败后重试不改证据',()=>{
  const proof=duel()
  delete proof.rows[0].value.facts
  proof.rows[0].value.acts=[{name:player,id:'player',attacked:false}]
  const t=ctx(proof)
  assert.throws(()=>t.verify('story',{text:'你主动攻击。'}),{code:'RECEIPT_CONFLICT'})
  t.verify('story',{text:'你只防守。'})
  assert.deepEqual(t.export(),proof)
})

cases('空回执与历史',play([]),[
  '主角问道：“秦川能否打坐三刻？”','你打坐三刻？','你曾经炼成五柄长剑。','倘若你晋升至筑基后期，便可入门。'
],['你当场迈入筑基后期。'])
cases('主动出手未中',duel([second]),[
  '江迟攻击秦川却未命中。','江迟的攻击落空。','江迟出手但没有击中秦川。'
],['江迟命中秦川。','江迟跳过了全部行动。'])
cases('主动出手命中',duel([[hit(player,other,'命中')]]),[
  '江迟击中秦川。','秦川没有反击。'
],['江迟攻击秦川却落空。'])
cases('部分注灵',duel([[{...array,结成:false}]]),[
  '秦川给护城阵注入了三十点灵气。','秦川没有结成护城阵。','江迟望着秦川布下的阵纹。'
],['秦川成功结成护城阵。'])
test('只查未执行时也进入缺回执核验，取回快照能正常改写',()=>{
  const t=createTurnConsistency([gameplayRule])
  t.plan({player,summary:'只清点药材。',save:initial})
  const proof=t.export()
  assert.throws(()=>verify(proof,'你炼成三枚修为丹。',true),{code:'RECEIPT_CONFLICT'})
  verify(proof,'你只清点药材，未炼成修为丹。',true)
  assert.deepEqual(t.export(),proof)
})
