import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {H,X,baseline,show,models} from './offline.mjs'
const {buildOpening,openingMessage}=await import('../cultivation-remake/src/opening-state.mjs')
const {presetChoices}=await import('../cultivation-remake/ui/opening/choices.mjs')
const {projectFolio}=await import('../cultivation-remake/src/folio.mjs')
const {readMemoryBranch}=await import('../cultivation-remake/lib/memory/branch.mjs')
const {publicIntroductions}=await import('../cultivation-remake/lib/npc/evidence.mjs')
const source='2ec21253a5dc92d6a86df26121d3f5cc08f9201d:extension/qa-story-r8/'
const read=key=>JSON.parse(show(source+key+'.json'))
const ref=read('evidence').alias
const id='npc_new_05b85b951e385dd3',player='柳南枝',listener='许砚'
const o=buildOpening(H.data,{...presetChoices(2),name:player,relic:'field',
  prose:'你刚到客店，陌生的药铺账房许砚正在院中长凳旁核账，墙头蹲着一只怕生的野猫。你没有告诉他姓名或来历。',
  partners:[{name:listener,sex:'男',race:'人族',L:1,relation:'陌生人',appearance:'灰衣账房，鼻梁架着眼镜',personality:'寡言谨慎，不爱寒暄，急着核完账簿'}]})
let f={chat:[openingMessage(o,'合成场景')],initial:o.save}
assert.equal(o.save.人物[listener].人物ID,id)
const hash=o=>createHash('sha256').update(JSON.stringify(o)).digest('hex')
const lineage=f=>f.chat.map(row=>[row.mes,row.swipe_id,row.swipes,row.variables?.map(s=>s.remake_meta?.statHash)])
let previous,fromFollow
for(const {name,affinity,label,nickname} of ref.floors){
  const test=read(name),history=lineage(f)
  const requested=test.requests.find(t=>t.stage==='write').bodyHash
  let i=0,writer
  const send=q=>{
    const rec=test.requests[i++]
    assert.ok(rec,'不为旧样本添加任何补报')
    if(rec.stage==='write'){
      writer=hash(q.body)
      if(name==='check'&&!baseline){
        // 唯一变化必须是两处投影抬头。只在独立比较副本里换回旧字样，原文和历史均不修改。
        const body=JSON.stringify(q.body)
        const before=body.replace('主角与许砚的共同经历','主角与柳南枝的共同经历')
          .replace('许砚此前公开资料','柳南枝此前公开资料')
        assert.notEqual(writer,requested)
        assert.ok(body.includes('主角与许砚的共同经历')&&body.includes('许砚此前公开资料'))
        assert.equal(hash(JSON.parse(before)),requested)
      }else assert.equal(writer,requested)
      return X.scripted([['prose',test.raw]],models)(q)
    }
    const tool_calls=rec.calls.map(({tool,args,invalidArguments},j)=>({id:'r8_'+i+'_'+j,type:'function',
      function:{name:tool,arguments:invalidArguments?'{':JSON.stringify(args)}}))
    return {choices:[{finish_reason:'tool_calls',message:{role:'assistant',content:null,tool_calls}}]}
  }
  const r=await H.run(structuredClone(f),test.order,send,models,{key:listener})
  assert.ok(r.next,r.row.failure||'未提交')
  assert.equal(r.raw,test.raw)
  assert.equal(i,test.requests.length)
  const chat=JSON.parse(readFileSync(r.disk,'utf8'))
  assert.deepEqual(chat,r.next.chat)
  f={...f,chat}
  assert.deepEqual(lineage(f).slice(0,history.length),history)
  const s=H.snapshot(f),info=s.人物[listener].npc信息
  const view=await H.surface(chat,chat.length-1,id,listener)
  const face=projectFolio(s).people.find(p=>p.actor===id)
  console.log(name,i,writer===requested?'原摘要':'仅两处抬头纠正',writer,face.name,view.roster,info.好感度)
  assert.equal(s.玩家名,player)
  assert.equal(projectFolio(s).people.find(p=>p.actor==='player').name,player)
  assert.equal(s.人物[listener].人物ID,id)
  assert.equal(info.好感度,affinity)
  assert.equal(info.称呼,baseline?nickname:undefined)
  const expected=baseline?label:listener
  assert.deepEqual([face.name,face.rawName,view.roster],[expected,expected,expected])
  if(name==='follow'){
    previous=structuredClone(s)
    fromFollow=structuredClone(f)
  }
  if(['share','check'].includes(name)){
    const prior=previous.人物[listener].npc信息
    assert.equal(info.姓名已公开,prior.姓名已公开)
    assert.deepEqual(info.曾用称呼,prior.曾用称呼)
    const original=read('share').requests.at(-1).calls[0].args.memoryOps.addEvents[0]
    const entry=readMemoryBranch(chat).archive.events.find(e=>e.summary===original.summary)
    assert.ok(entry)
    assert.deepEqual(entry.knownBy,original.knownBy)
  }
}
assert.deepEqual(ref.floors.map(t=>t.name),['field','follow','share','check'])
for(const [i,t] of ref.floors.entries()){
  const snapshot=await H.surface(f.chat,2*(i+1),id,listener)
  assert.equal(snapshot.roster,baseline?t.label:listener)
}
assert.equal(ref.minimal.length,4)
for(const [i,{text,result}] of ref.minimal.entries()){
  const s=structuredClone(previous)
  publicIntroductions(s,text,s.presentNpcIds,{})
  assert.equal(s.人物[listener].npc信息.称呼??null,baseline?result:[null,null,null,'小砚'][i])
}
console.log('四楼、四条短句均符合',baseline?'R8 错写证据':'R9 正确归属')

// 只对新代码做额外合成正反例，均从未发生错写的第二楼重新出发。
if(!baseline){
  for(const [order,line,alias] of [
    ['我向许砚报了化名梨花。','你对许砚说：“我叫梨花。”许砚点点头。',undefined],
    ['我向许砚和檐下避雨的几位客人自报家门。','我向许砚和檐下的客人说：“我叫柳南枝。”许砚继续打算盘。',undefined],
    ['许砚自称小砚，我点头。','许砚对我说：“我叫小砚。”我点头。','小砚'],
    ['我自称梨花，许砚自称小砚。','我对许砚说：“我叫梨花。”许砚朝我笑道：“我叫小砚。”','小砚']
  ]){
    const r=await H.fixed(structuredClone(fromFollow),order,[X.select(),X.hand([id]),X.story(line),X.settle()])
    assert.ok(r.next,r.row.failure??order)
    const chat=JSON.parse(readFileSync(r.disk,'utf8'))
    const s=H.snapshot({...fromFollow,chat})
    assert.equal(s.人物[listener].npc信息.称呼,alias)
    assert.equal(projectFolio(s).people.find(p=>p.actor===id).name,alias??listener)
    assert.equal((await H.surface(chat,4,id,listener)).roster,listener)
    assert.equal((await H.surface(chat,6,id,listener)).roster,alias??listener)
  }
  console.log('四条独立模拟楼层，玩家自报、多人、NPC 外号、连续互报均正确')
}
