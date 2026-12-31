import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import {battleActs,authorizeBattle,verifyBattleActs} from './cultivation-remake/src/battle-receipts.mjs'
import {createPlanDTurnSession} from './cultivation-remake/src/slice-session.mjs'
import {createTurnConsistency} from './cultivation-remake/src/turn-consistency.mjs'
import {requirements} from './cultivation-remake/src/turn-requirements.mjs'

const player='顾修',initial={人物:{顾修:{},方海:{人物ID:'a'},秦川:{人物ID:'b'}}}
const state={参战:initial.人物}
const idle=id=>({id,主要:{类型:'跳过'},额外:{类型:'跳过'}})
const attack={id:'player',主要:{类型:'攻击',目标:'a',方式:'近身'}}
const turn=(input,orders=[attack],rounds=1)=>authorizeBattle({name:'advance_battle',input,initial,player,state,args:{orders,rounds}})
const open=(input,ids)=>authorizeBattle({name:'create_battle',input,initial,player,args:{battleType:'切磋',participants:ids.map(id=>({id}))}})

test('防守与攻击只更新本人的决定，保留明确招架和撤回的先后关系',()=>{
  for(const line of ['我只招架。','我先近身攻击。最终我不还手。','我只格挡。改为攻击。撤回上一步。','我只防御。我命令方海攻击。']){
    assert.throws(()=>turn(line),/防守/)
    assert.throws(()=>turn(line,[]),/防守/)
    turn(line,[idle('player'),{...attack,id:'a',主要:{...attack.主要,目标:'player'}}])
  }
  for(const line of ['我命令方海只防御。','方海只招架，我继续攻击。','我昨日不还手。','我明天只防守。','我只招架。最后决定近身攻击。','他问我：“你只招架吗？”'])
    turn(line)
  turn('双方交手两轮。首轮只招架，第二轮托管。',[idle('player')],2)
  assert.throws(()=>turn('交手两轮。更正为一轮。',[attack],2),/授权/)
})

test('观战、他人切磋、未来提议与本人重新参战分开',()=>{
  const input='我请方海与秦川比试。我不参加。'
  open(input,['a','b'])
  assert.throws(()=>open('我只在旁观战。',['player','a']),/参战/)
  assert.throws(()=>open(input,['player','a']),/参战/)
  assert.throws(()=>open('明天我与方海切磋。',['player','a']),/主角/)
  open('我只观战。但现在我决定与方海切磋。',['player','a'])
})

test('出手只归属实际行动者，格挡及反伤不算进攻，判定未命中仍是主动出手',()=>{
  const participants=[{id:'player',name:player},{id:'a',name:'方海'},{id:'b',name:'秦川'}]
  const reports=[{阶段:'主要',行动者:player,事件:'跳过'},{阶段:'额外',行动者:player,事件:'跳过'},
    {阶段:'主要',行动者:'方海',事件:'命中',结果:'未命中',目标:player},{阶段:'主要',行动者:player,事件:'反伤'},
    {阶段:'主要',行动者:'秦川',事件:'命中'}]
  const acts=battleActs({逐轮:[{耗时秒:1,战报:reports}]},participants,'a')
  assert.deepEqual(acts,[{id:'player',name:player,attacked:false},{id:'a',name:'方海',attacked:true}])
  verifyBattleActs(acts,'方海主动攻击。你只防守。你攻击力很强。你命令方海停手。你听说方海没有攻击。昨日顾修进攻。','正文')
  assert.throws(()=>verifyBattleActs(acts,'你近身攻击方海。','正文'),{code:'RECEIPT_CONFLICT'})
  assert.throws(()=>verifyBattleActs(acts,'方海始终只防守。','记忆'),{code:'RECEIPT_CONFLICT'})
  verifyBattleActs(undefined,'你发动攻势。','旧草稿')
  assert.deepEqual(battleActs({逐轮:[{耗时秒:0,战报:reports}]},participants,'a'),[])
})

test('从战斗工具到交接、正文、草稿恢复及记忆，只认执行过的动作；没有把内部凭据发给模型',()=>{
  const read=k=>JSON.parse(fs.readFileSync(new URL('./cultivation-remake/data/'+k+'.json',import.meta.url),'utf8'))
  const data={rawGraph:read('fanjie_graph'),loreDomains:read('lore_domains'),hanPreset:read('preset_han'),hanLore:read('lore_han')}
  const han='npc_fj_04_002'
  const s=createPlanDTurnSession(data,{playerInput:'我与韩映雪切磋一轮，我只招架。'})
  const participants=[{id:'player',team:1},{id:han,team:2}]
  assert.equal(s.execPlannerTool('create_battle',{battleType:'切磋',participants}).accepted,true)
  const request=orders=>s.execPlannerTool('advance_battle',{orders})
  assert.match(request([{...attack,主要:{...attack.主要,目标:han}},idle(han)]).error,/防守/)
  const report=request([idle('player'),idle(han)])
  assert.equal(report.roundsSettled,1)
  assert.equal(report.observedActs,undefined)
  const hand=summary=>s.execPlannerTool('submit_plan_handoff',{elapsedSeconds:0,scene:{presentNpcIds:[han]},stopAt:'收手',
    refs:{characters:[{id:han}]},beats:[{order:1,summary,panelId:report.panelId}]})
  assert.match(hand('你近身攻击韩映雪。').error,/实际跳过/)
  assert.equal(hand('双方试招一轮。').accepted,true)
  const draft=JSON.parse(JSON.stringify(s.exportRecoveryDraft()))
  const restored=createTurnConsistency(requirements,draft.turnEvidence)
  const combat=draft.turnEvidence.rows.find(x=>x.id==='combat').value
  assert.equal(combat.acts[0].attacked,false)
  const conflict={code:'RECEIPT_CONFLICT'}
  assert.throws(()=>restored.verify('story',{text:'你主动进攻。'}),conflict)
  for(const key of ['newEvents','updatedEvents'])
    assert.throws(()=>restored.verify('check',{save:draft.stagedSave,panels:draft.panelsById,memory:{[key]:[{summary:'你率先攻击韩映雪。'}]}}),conflict)
  s.buildSettlementUserMessage('你只防守。<panel id="1"/>')
  assert.equal(s.execSettlementTool('submit_settlement',{verdict:'OK'}).accepted,true)
  assert.equal(s.getCommitCandidate().finalSave.战况.已过轮数,1)
})
