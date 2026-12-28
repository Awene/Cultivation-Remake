import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { createPlanDTurnSession, PLAN_D_PLANNER_TOOLS, PLAN_D_SETTLEMENT_TOOLS } from './cultivation-remake/src/slice-session.mjs'
import { readMemoryBranch } from './cultivation-remake/lib/memory/branch.mjs'
import { hashText } from './cultivation-remake/lib/settlement/mvu-commit.mjs'

const read=name=>JSON.parse(fs.readFileSync(new URL('./cultivation-remake/data/'+name+'.json',import.meta.url),'utf8'))
const data={rawGraph:read('fanjie_graph'),loreDomains:read('lore_domains'),hanPreset:read('preset_han'),hanLore:read('lore_han'),npcCatalog:read('characters')}
const home='loc_fj_04_001', town='loc_fj_04_017', gate='loc_fj_04_008'
const plan=(locations=[])=>({elapsedSeconds:0,scene:{presentNpcIds:[]},refs:{locations,characters:[],events:[]},
  beats:[{order:1,summary:'停步看雪。'}],stopAt:'等候回应'})
const make=(options={},source=data)=>createPlanDTurnSession(source,options)
const query=(s,name,args)=>s.execPlannerTool(name,args)
const state=s=>s.exportRecoveryDraft().stagedSave

test('三项查询只给规划，坏参数被拒绝，不扣行动、时间或生成面板',()=>{
  const s=make(),save=state(s)
  for(const [name,bad] of [
    ['get_location',[{},null,[],{nodeId:home,mode:'planner'},{nodeId:home,discoveredIds:[home]},{nodeId:'__proto__'}]],
    ['query_travel',[{toNodeId:home},{toNodeId:town,realm:'化神'},{toNodeId:town,fromNodeId:town},{toNodeId:1}]],
    ['get_floor_excerpt',[{floor:-1},{floor:'2'},{floor:1.5},{floor:2,offset:-1},{floor:2,swipe:1}]]
  ]) {
    assert.equal(PLAN_D_PLANNER_TOOLS.filter(x=>x.function.name===name).length,1)
    assert.equal(PLAN_D_SETTLEMENT_TOOLS.some(x=>x.function.name===name),false)
    for (const args of bad) assert.equal(query(s,name,args).accepted,false,JSON.stringify(args))
  }
  assert.deepEqual(state(s),save)
  assert.deepEqual(Object.keys(s.exportRecoveryDraft().panelsById),['start'])
})

test('远方索引保留命中地点，地点卡只给公开地标与简介，隐蔽地点不能借引用转给正文',()=>{
  const playerInput='师尊，听说天光之门开了，赤州绝行岭怎么绕？还有悬蹄麂是什么妖兽？'
  const s=make({playerInput}), before=state(s)
  const prompt=s.buildPlanningUserMessage()
  assert.match(prompt,/远方索引[\s\S]*绝行岭天堑屏障[\s\S]*loc_fj_04_008 天光之门/)
  const result=query(s,'get_location',{nodeId:home})
  assert.ok(result.ok,result.error)
  assert.equal(result.node.name,'天玄剑宗')
  assert.ok(result.node.landmarks.some(l=>l.name==='万剑坪'))
  assert.doesNotMatch(JSON.stringify(result),/铸剑阁·内炉|gmLayers|secrets|npcBias|combatEnv/)
  assert.doesNotMatch(JSON.stringify(query(s,'get_location',{nodeId:gate})),/观星仙舟残骸|可用掉落|gmLayers/)
  assert.deepEqual(state(s),before)

  const hidden={...data,loreDomains:[...data.loreDomains,{nodes:{
    [gate]:{id:gate,hidden:true,name:'天光之门',public:{overview:'不可外传的暗门景观。'}}
  }}]}
  const h=make({playerInput},hidden)
  assert.ok(!query(h,'search_nodes',{query:'天光之门'}).items.some(n=>n.id===gate))
  assert.equal(query(h,'get_location',{nodeId:gate}).accepted,false)
  assert.equal(query(h,'query_travel',{toNodeId:gate}).accepted,false)
  assert.ok(query(h,'submit_plan_handoff',plan([gate])).accepted)
  assert.doesNotMatch(h.getGeminiBriefText(),/不可外传的暗门景观/)
})

test('问路沿用实际赶路算法，转场后从暂存落点重查，不透露隐藏的中途站',()=>{
  const s=make(), before=state(s)
  const route=query(s,'query_travel',{toNodeId:town})
  assert.equal(route.fromNodeId,home)
  assert.equal(route.straight.seconds,122053)
  assert.equal(route.commercial.available,true)
  assert.deepEqual(state(s),before)
  const move=query(s,'advance_scene',{mode:'travel',step:1,method:'御空',nodeId:town})
  assert.equal(move.panelId,'1')
  assert.equal(move.result.elapsedSeconds,route.straight.seconds)
  const after=state(s)
  assert.equal(query(s,'query_travel',{toNodeId:home}).fromNodeId,town)
  assert.deepEqual(state(s),after)

  const weak=structuredClone(before)
  weak.人物.沈青舟.修炼进度.大境界='炼气'
  const slow=make({previousStat:weak})
  const walk=query(slow,'query_travel',{toNodeId:town})
  assert.equal(walk.straight.available,false)
  assert.ok(walk.commercial.seconds>route.commercial.seconds)
  const arrive=query(make(),'advance_scene',{mode:'travel',step:1,method:'陆海通行',nodeId:town})
  assert.ok(arrive.accepted,arrive.error)
  assert.equal(arrive.result.elapsedSeconds,route.commercial.seconds)

  const mid='loc_fj_04_059', toNodeId='loc_fj_01_001'
  const normal=query(make(),'query_travel',{toNodeId})
  assert.match(JSON.stringify(normal),/深渊裂口/)
  const rawGraph=structuredClone(data.rawGraph)
  rawGraph.nodes.find(x=>x.id===mid).hidden=true
  const h=make({},{...data,rawGraph})
  assert.equal(query(h,'get_location',{nodeId:mid}).accepted,false)
  const masked=query(h,'query_travel',{toNodeId})
  assert.ok(masked.ok)
  assert.doesNotMatch(JSON.stringify(masked),/深渊裂口|loc_fj_04_059/)
  assert.equal(masked.commercial.seconds,normal.commercial.seconds)
})

function history(text,canRead=()=>true){
  const action='玩家未公开指令。'
  const chat=[{mes:'开场白'},{is_user:true,mes:action}]
  const event={id:'e',type:'约定',summary:'归还旧物的期限已谈妥。',knownBy:['player'],participants:['player'],status:'active',floor:2}
  const slot=(mes,swipe)=>({remake_meta:{floor:2,swipe,textHash:hashText(mes),inputHash:hashText(action),
    commitVersion:'version'+swipe,memoryParent:null,memoryDelta:{newEvents:[event]}}})
  const other='另一个候选的内容。'
  chat.push({mes:text,swipes:[other,text],swipe_id:1,variables:[slot(other,0),slot(text,1)]})
  const create=()=>{
    const {archive,key,readFloor}=readMemoryBranch(chat,chat.length,{canRead})
    return make({floor:chat.length+1,memoryArchive:archive,memoryParent:key,readFloor})
  }
  return {chat,create}
}
const lookup=(s,floor=2,offset=0)=>query(s,'get_floor_excerpt',{floor,offset})

test('回查只读已提交助手主线，按字分页，不回填玩家输入、档案、私下切镜或其他候选',()=>{
  const first='山'.repeat(1199)+'🌙'
  const text=first+'<panel id="1"/>树下相见。<character_profile id="x"><appearance>私密资料</appearance></character_profile><cutaway id="x">旁人密语</cutaway>'
  const {chat,create}=history(text)
  const s=create(), before=structuredClone(chat)
  const event=query(s,'search_memory',{query:'归还旧物'}).items[0]
  assert.equal(event.hasRawExcerpt,true)
  const page=lookup(s,event.floor)
  assert.equal(page.text,first)
  assert.equal(page.nextOffset,1200)
  const last=lookup(s,2,page.nextOffset)
  assert.equal(last.text,'树下相见。')
  assert.equal(last.nextOffset,undefined)
  assert.equal(lookup(s,2,2000).found,false)
  for(const i of [1,3,4,6]) assert.equal(lookup(s,i).found,false)
  assert.deepEqual(chat,before)
  assert.ok(query(s,'submit_plan_handoff',plan()).accepted)
  assert.doesNotMatch(s.getGeminiBriefText(),/树下相见|私密资料|旁人密语|玩家未公开指令/)
  assert.doesNotMatch(JSON.stringify(s.exportRecoveryDraft()),/树下相见|私密资料|旁人密语/)
  const forged=make({floor:5,memoryArchive:{floors:{2:{text:'伪造来源'}}}})
  assert.equal(lookup(forged).found,false)
})

test('回查不得跨线、读草稿或在查询期间切候选、改文、换聊天后读取陈旧结果',()=>{
  for (const change of ['swipe','edit','input','draft','append','switch']) {
    let active=true
    const {chat,create}=history('原候选主线。',()=>active)
    const s=create(),msg=chat[2]
    assert.equal(lookup(s).text,'原候选主线。')
    if(change==='swipe') { msg.swipe_id=0; msg.mes=msg.swipes[0] }
    if(change==='edit') msg.mes='被改的版本。'
    if(change==='input') chat[1].mes='更改玩家行动。'
    if(change==='draft') msg.variables[1].remake_pending=true
    if(change==='append') chat.push({mes:'未经结算的草稿'})
    if(change==='switch') active=false
    const result=lookup(s)
    assert.ok(!result.found && !result.text,change)
    if(change==='swipe') assert.equal(lookup(create()).text,'另一个候选的内容。')
    if(change==='edit'||change==='draft') assert.equal(lookup(create()).found,false)
  }
})
