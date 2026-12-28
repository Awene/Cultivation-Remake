import test from 'node:test'
import assert from 'node:assert/strict'
import { stageMilestones, milestonesFor, replayMilestones } from './cultivation-remake/lib/memory/milestones.mjs'
import { MemoryEngine } from './cultivation-remake/lib/memory/memory.mjs'
import { readMemoryBranch } from './cultivation-remake/lib/memory/branch.mjs'
import { hashText } from './cultivation-remake/lib/settlement/mvu-commit.mjs'

const id='npc_a',other='npc_b',important='重要人物',core='核心人物'
const event=(i,extra={})=>({id:'e'+i,floor:i,participants:['player',id],knownBy:['player',id],status:'active',
  summary:'第'+i+'次雪夜一起饮茶。',...extra})
const pick={npcId:id,newEvent:1}
function fixture(n,grade=important) {
  const events=Array.from({length:n},(_,i)=>event(i+1))
  const rows=events.map((e,i)=>({id:'m'+(i+1),floor:e.floor,eventIds:[e.id],text:e.summary}))
  const mem=new MemoryEngine({events,npcMilestones:{[id]:rows},currentFloor:n+1})
  const save={人物:{青衫客:{人物ID:id,npc信息:{重要性:grade}},白衣客:{人物ID:other,npc信息:{重要性:core}}}}
  const ctx={mem,save,appeared:[id,other],newEvents:[event(n+1)],updatedEvents:[],floor:n+1,swipe:0}
  return {rows,mem,ctx,stage:ops=>stageMilestones(ops,ctx)}
}

test('首次共同经历即可入选。保留双方知情的转折与小事，不能选择秘密、非参与者、离场者和普通人',()=>{
  const {stage,ctx,mem}=fixture(0)
  assert.equal(stage([pick])[0].text,'第1次雪夜一起饮茶。')
  assert.equal(mem.archive.events.length,0)
  for (const patch of [{knownBy:[id]},{knownBy:['player']},{participants:['player']},{status:'corrected'},{floor:9}]) {
    ctx.newEvents=[event(1,patch)]
    assert.throws(()=>stage([pick]),/知情/)
  }
  ctx.newEvents=[event(1)]
  ctx.appeared=[]
  assert.throws(()=>stage([pick]),/出场/)
  assert.throws(()=>fixture(0,'普通人物').stage([pick]),/重要或核心/)
  assert.throws(()=>stageMilestones({},ctx),/数组/)
})

test('按人物等级限制条数和总字数，合并后仍可查每条原事，不能悄悄替换或跨人合并',()=>{
  for (const [grade,n,chars] of [[important,5,200],[core,10,400]]) {
    const {stage,rows,mem,ctx}=fixture(n,grade)
    assert.throws(()=>stage([pick]),/上限/)
    const merge={...pick,mergeIds:['m1'],text:'两次雪夜饮茶，各自替对方留了一杯。'}
    const ops=stage([merge])
    const store=new Map([[id,rows]])
    replayMilestones(store,ops)
    const after=store.get(id)
    assert.equal(after.length,n)
    assert.deepEqual(after.at(-1).eventIds,['e1','e'+(n+1)])
    assert.ok(mem.eventById.has('e1'))
    assert.equal(rows[0].id,'m1')
    assert.throws(()=>stage([{...merge,mergeIds:['m1','m1']}]),/mergeIds/)
    assert.throws(()=>stage([{...merge,npcId:other}]),/mergeIds/)
    assert.throws(()=>stage([{...merge,mergeIds:[],text:'另外编造'}]),/沿用/)
    assert.throws(()=>stage([{...merge,remove:['m2']}]),/删除/)
    assert.throws(()=>stage([{npcId:id,mergeIds:['m1'],text:'抹掉旧事'}]),/至少选择两条/)
    assert.throws(()=>stage([{...merge,text:'合'.repeat(chars)}]),/上限/)
    const compact=stage([pick,{npcId:id,mergeIds:['m1','m2'],text:'前两次均是雪夜饮茶。'}])
    assert.equal(compact.length,2)
    assert.throws(()=>stage([merge,merge]),/mergeIds/)
    const single=fixture(0,grade)
    single.ctx.newEvents=[event(1,{summary:'茶'.repeat(chars)})]
    assert.equal(single.stage([pick])[0].text.length,chars)
    single.ctx.newEvents[0].summary+='。'
    assert.throws(()=>single.stage([pick]),/上限/)
    assert.equal(ctx.newEvents[0].id,'e'+(n+1))
  }
})

test('可补选旧事件。已更正、未知或重复事件不入选，明确获知后才可入选',()=>{
  const {ctx,stage}=fixture(2)
  const old={npcId:id,eventId:'e1'}
  assert.throws(()=>stage([old]),/精选/)
  ctx.mem.archive.npcMilestones[id]=[]
  assert.equal(stage([old])[0].eventId,'e1')
  assert.throws(()=>stage([old,old]),/精选/)
  assert.throws(()=>stage([{...old,eventId:'x'}]),/知情/)
  assert.throws(()=>stage([{...old,newEvent:1}]),/只能选/)
  ctx.updatedEvents=[{id:'e1',status:'corrected'}]
  assert.throws(()=>stage([old]),/更正/)
  ctx.mem.eventById.get('e1').knownBy=[id]
  ctx.updatedEvents=[]
  assert.throws(()=>stage([old]),/知情/)
  ctx.updatedEvents=[{id:'e1',addKnownBy:['player']}]
  assert.equal(stage([old])[0].eventId,'e1')
  assert.deepEqual(ctx.mem.eventById.get('e1').knownBy,[id])
})

test('降级只缩小可见范围，再次升级恢复原条目。旧档没有事件来源时不自动交给正文',()=>{
  const {mem,rows}=fixture(10,core)
  assert.equal(milestonesFor(mem,id,important).length,5)
  assert.equal(milestonesFor(mem,id,'普通人物').length,0)
  assert.equal(milestonesFor(mem,id,core).length,10)
  rows.push({floor:1,label:'无来源',text:'旧版预制条目'})
  assert.deepEqual(milestonesFor(mem,id,core).map(m=>m.id),rows.slice(0,10).map(m=>m.id))
  mem.eventById.get('e1').knownBy=[id]
  assert.equal(milestonesFor(mem,id,core).length,9)
})

test('当前候选重放合并与更正，换回候选只恢复共同祖先，重新加载不重复入账',()=>{
  const chat=[]
  const append=(floor,swipe,mes,delta,parent)=>({remake_meta:{floor,swipe,commitVersion:'v'+floor+swipe,
    textHash:hashText(mes),memoryParent:parent,memoryDelta:delta}})
  const first={newEvents:[event(1)],milestones:fixture(0).stage([pick])}
  chat.push({mes:'第一夜',variables:[append(0,0,'第一夜',first,null)]})
  const root=readMemoryBranch(chat)
  const {ctx}=fixture(1)
  ctx.mem=new MemoryEngine(root.archive)
  const merged=stageMilestones([{...pick,mergeIds:[first.milestones[0].id],text:'连着两个雪夜饮茶。'}],ctx)
  const delta={newEvents:ctx.newEvents,milestones:merged}
  chat.push({mes:'第二夜',swipe_id:0,variables:[
    append(1,0,'第二夜',delta,root.key),append(1,1,'离开',{},root.key)
  ]})
  const get=()=>milestonesFor(new MemoryEngine(readMemoryBranch(structuredClone(chat)).archive),id,important)
  assert.deepEqual(get()[0].eventIds,['e1','e2'])
  assert.equal(get().length,1)
  chat[1].swipe_id=1
  chat[1].mes='离开'
  assert.deepEqual(get()[0].eventIds,['e1'])
  chat[1].swipe_id=0
  chat[1].mes='第二夜'
  const correction={updatedEvents:[{id:'e1',status:'corrected'}]}
  chat.push({mes:'更正',variables:[append(2,0,'更正',correction,readMemoryBranch(chat).key)]})
  assert.deepEqual(get(),[])
  assert.equal(readMemoryBranch(chat).archive.events.length,2)
})
