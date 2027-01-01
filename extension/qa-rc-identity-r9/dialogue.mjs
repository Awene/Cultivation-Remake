import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {registerHooks} from 'node:module'
const baseline=process.argv.includes('--frozen-r9')
if(baseline)registerHooks({load(url,ctx,next){
  const path=decodeURI(url).match(/extension\/cultivation-remake\/(?:src\/identity|lib\/npc\/evidence)\.mjs$/)?.[0]
  if(path)return {format:'module',shortCircuit:true,source:execFileSync('git',['show','f9dc9cea843eb7d0fb6f6ffd065b053b0b3825fa:'+path],{encoding:'utf8'})}
  return next(url,ctx)
}})
import {execFileSync} from 'node:child_process'
const {H,X,show,models}=await import('./offline.mjs')
const {buildOpening,openingMessage}=await import('../cultivation-remake/src/opening-state.mjs')
const {presetChoices}=await import('../cultivation-remake/ui/opening/choices.mjs')
const {projectFolio}=await import('../cultivation-remake/src/folio.mjs')
const {readMemoryBranch}=await import('../cultivation-remake/lib/memory/branch.mjs')

const source='e0dba1f23659f89e2401f9c7053624104ed6e02f:extension/qa-story-r8/'
const read=key=>JSON.parse(show(source+key+'.json'))

const id='npc_new_05b85b951e385dd3',player='柳南枝',listener='许砚'
const o=buildOpening(H.data,{...presetChoices(2),name:player,relic:'field',
  prose:'你刚到客店，陌生的药铺账房许砚正在院中长凳旁核账，墙头蹲着一只怕生的野猫。你没有告诉他姓名或来历。',
  partners:[{name:listener,sex:'男',race:'人族',L:1,relation:'陌生人',appearance:'灰衣账房，鼻梁架着眼镜',personality:'寡言谨慎，不爱寒暄，急着核完账簿'}]})
let f={chat:[openingMessage(o,'合成场景')],initial:o.save}
assert.equal(o.save.人物[listener].人物ID,id)
const hash=o=>createHash('sha256').update(JSON.stringify(o)).digest('hex')
const sample=k=>JSON.parse(show('c46ed06501315c8445c73aa37488f42ced254cb3:extension/qa-story-r9/'+k+'.json'))
async function play(frame,key){
  const a=['field','follow'].includes(key)?read(key):sample(key)
  let i=0,added=0
  const send=q=>{
    const rec=a.requests[i++]
    if(!rec){
      assert.equal(key,'reveal')
      assert.equal(++added,1)
      return X.scripted([X.settle()],models)(q)
    }
    if(rec.stage==='write'){
      if(!['field','follow'].includes(key))assert.equal(hash(q.body),rec.bodyHash,key)
      return X.scripted([['prose',a.raw]],models)(q)
    }
    const tool_calls=rec.calls.map(({tool,args,invalidArguments,invalid},j)=>({id:'r9_'+i+'_'+j,type:'function',function:{name:tool,arguments:invalidArguments||invalid?'{':JSON.stringify(args)}}))
    return {choices:[{finish_reason:'tool_calls',message:{role:'assistant',content:rec.nonterminal??null,tool_calls}}]}
  }
  const r=await H.run(structuredClone(frame),a.order,send,models)
  assert.equal(r.raw,a.raw)
  assert.equal(i,a.requests.length+added)
  console.log(key,r.row.failure??'committed','added',added)
  if(key==='reveal'&&baseline){
    assert.equal(r.row.failure,'PAUSED_HARD_CONFLICT')
    assert.ok(!r.next&&!added)
    const last=JSON.parse(readFileSync(r.disk,'utf8')).at(-1)
    assert.ok(!last.mes.includes(H.secret)&&last.variables[0].remake_pending&&!last.variables[0].remake_meta)
    return
  }
  assert.ok(r.next,r.row.localReason??r.row.failure)
  assert.equal(added,key==='reveal'?1:0)
  const chat=JSON.parse(readFileSync(r.disk,'utf8'))
  assert.deepEqual(chat,r.next.chat)
  assert.deepEqual(chat.slice(0,-2).map(m=>m.mes),frame.chat.map(m=>m.mes))
  if(key==='reveal'){
    const old=await H.surface(chat,2),now=await H.surface(chat)
    assert.ok(!old.known&&old.label===H.mask&&!old.folioName&&!old.rosterName)
    assert.ok(now.known&&now.label===H.secret&&now.count===1&&now.prior.includes(H.mask))
    console.log('reveal',old.label,now.label,now.kind)
  }else{
    const p=H.snapshot(r.next).人物.许砚
    assert.equal(p.人物ID,id)
    const value=key==='alias'&&!baseline?'小砚':'许砚'
    const face=projectFolio(H.snapshot(r.next)).people.find(x=>x.actor===id)
    assert.equal(face.name,value)
    assert.equal(p.npc信息.称呼??listener,value)
    assert.equal((await H.surface(chat,chat.length-1,id,listener)).roster,value)
    if(key==='nickname'||key==='alias')assert.equal((await H.surface(chat,chat.length-3,id,listener)).roster,listener)
    if(key==='alias'){
      const event=a.requests.at(-1).calls[0].args.memoryOps.addEvents[0]
      const entry=readMemoryBranch(chat).archive.events.find(t=>t.summary===event.summary)
      assert.deepEqual(entry.knownBy,event.knownBy)
    }
    console.log(id,value)
  }
  return r.next
}
for(const key of ['field','follow','share'])f=await play(f,key)
await play(f,'nickname')
await play(f,'alias')
await play(await H.seed(),'reveal')

if(!baseline){
  const {identityScope}=await import('../cultivation-remake/src/identity.mjs')
  const {publicIntroductions}=await import('../cultivation-remake/lib/npc/evidence.mjs')
  function proof(frame,key,npc){
    const save=H.snapshot(frame),sampled=sample(key)
    const plan=sampled.requests.flatMap(r=>r.calls??[]).findLast(r=>r.tool==='submit_plan_handoff').args
    const scope=(input=sampled.order,people=[npc])=>identityScope(save,[],input,people,plan)
    const attempt=(line,s=scope())=>{
      const calls=[]
      publicIntroductions(structuredClone(save),line,[npc],{},(...args)=>calls.push(args),s.answerTarget)
      return calls.map(([id,label])=>[id,label])
    }
    return {line:sampled.raw,scope,attempt}
  }
  const x=proof(f,'alias',id)
  assert.deepEqual(x.attempt(x.line),[[id,'小砚']])
  for(const line of [x.line.replace('他说道','我说道'),x.line.replace('他说道','她说道'),
    x.line.replace('他把算盘','我把算盘'),x.line.replace('他把算盘','许砚的同伴把算盘'),
    x.line.replace('我叫小砚','我叫柳南枝'),x.line.replace('我叫小砚，以后就这么叫我吧','熟人叫小砚')]){
    assert.deepEqual(x.attempt(line),[])
  }
  assert.deepEqual(x.attempt(x.line,x.scope('我没有要求他改称。')),[])
  assert.deepEqual(x.attempt(x.line,x.scope(undefined,[id,'other'])),[])
  const y=proof(await H.seed(),'reveal',H.id)
  assert.deepEqual(y.attempt(y.line),[[H.id,H.secret]])
  for(const line of [y.line.replace('目光在沈青舟脸上','目光在旁人脸上'),
    y.line.replace('目光在沈青舟脸上','沈青舟开口，目光在沈青舟脸上'),
    y.line.replace('蒙面女医闻言','蒙面女医的徒弟闻言'), H.secret+'站在路边。'+y.line]){
    assert.throws(()=>y.scope().check(line,[]),/未公开姓名/)
    assert.ok(!y.scope().preview(line).includes(H.secret))
  }
  assert.throws(()=>y.scope('她仍然保持匿名。').check(y.line,[]),/未公开姓名/)
  assert.throws(()=>y.scope(undefined,[H.id,'other']).check(y.line,[]),/未公开姓名/)
  console.log('说话人、插话、错指、改口权限、多人及提前泄名反例通过')
}
