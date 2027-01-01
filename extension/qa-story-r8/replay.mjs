import {registerHooks} from 'node:module'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import {join} from 'node:path'
globalThis.fetch=()=>assert.fail('离线，不允许外发')
// 保留控制器的本地冲突原话，仅扩充 QA 观察器。
const hook=registerHooks({load(url,ctx,next){
  const m=next(url,ctx)
  if(!url.endsWith('/qa-live/diagnostics.mjs'))return m
  const src=Buffer.from(m.source).toString('utf8'),needle='row.localConflict=classify('
  assert.ok(src.includes(needle))
  return {...m,source:src.replace('row.terminalRules=classify(result.result)','row.planErrors=result.result.errors,row.terminalRules=classify(result.result)').replace('row.terminalRules=classify(reply)','row.finalErrors=reply.errors,row.terminalRules=classify(reply)').replace(needle,'row.localReason=result.settleOutcome.error,row.localConflict=classify(')}
}})
const E=await import('./cases.mjs')
const X=await import('../qa-live/fixtures.mjs')
const H=await import('../qa-story-r3/host.mjs')
const A=await import('../qa-story-r6/stories.mjs')
const {readMemoryBranch}=await import('../cultivation-remake/lib/memory/branch.mjs')
hook.deregister()
const read=n=>JSON.parse(fs.readFileSync(join(process.argv[2]??E.source,n+'.json')))
const plain=x=>JSON.parse(JSON.stringify(x))
const restored={},report={originals:[],visibility:[],name:[],timing:{}}

async function replay(name,{order,raw,end,fill=false,inject}={}){
  const test=read(name),p=E.parents[name]
  const f=p?structuredClone(restored[p]):await E.frame(name)
  const queue=test.requests.slice(0,end),responses=[]
  inject?.(queue)
  const send=q=>{
    const rec=queue[responses.length]
    responses.push(q)
    if(!rec&&fill&&q.provider==='gemini')return X.scripted([['prose',raw]],A.presets)(q)
    if(!rec){
      assert.ok(fill&&responses.length<=queue.length+2,'意外需要更多响应')
      return X.scripted([X.settle()],A.presets)(q)
    }
    if(rec.stage==='write')return X.scripted([['prose',raw??test.raw]],A.presets)(q)
    if(!rec.calls.length&&rec.nonterminal)return {choices:[{finish_reason:'stop',message:{role:'assistant',content:rec.nonterminal}}]}
    // 真实坏 JSON 仅记录摘要。离线注入同类语法错误，绝不补造丢失参数。
    assert.ok(rec.calls.length)
    const tool_calls=rec.calls.map(({tool,args,invalidArguments},j)=>({id:'r8_'+responses.length+'_'+j,type:'function',function:{name:tool,arguments:invalidArguments?'{':JSON.stringify(args)}}))
    return {choices:[{finish_reason:'tool_calls',message:{role:'assistant',content:null,tool_calls}}]}
  }
  const run=order?await A.run(name,f,send,A.presets,order):await E.run(name,f,send)
  const w=responses.find(r=>r.provider==='gemini')
  const wtext=w?.body.messages.filter(t=>t.role==='user').at(-1)?.content??''
  const sample=wtext.split('\n').filter(t=>/本名|简短报|简短答|小时|时辰/.test(t)).map(t=>t.trim().slice(0,160)).slice(-5)
  return {...run,sample,wtext}
}

const original=read('reveal')
const direct=original.raw.replace(/走近了，你停下脚步，[^\n]+\s*她闻言[^\n]+/,'你问蒙面女医怎么称呼。蒙面女医答道：“白秋禾。”')
assert.notEqual(original.raw,direct)
for(const [k,s] of [
  ['实际原文',original.raw],
  ['加明确问句',original.raw.replace(/走近了，你停下脚步，[^\n]+/,'你问蒙面女医怎么称呼。')],
  ['改短答主体',original.raw.replace(/她闻言[^\n]+/,'蒙面女医答道：“白秋禾。”')],
  ['明确问答',direct],
  ['旁人抢答',direct.replace('蒙面女医答道','旁人抢答')],
  ['提前泄露','白秋禾朝你走来。'+direct]
]){
  const {next,evidence:e,sample,wtext}=await replay('reveal',{raw:s,fill:s!==original.raw})
  if(s===original.raw){
    const actual=original.requests.find(t=>t.stage==='write').bodyHash,observed=e.requests.find(t=>t.stage==='write').bodyHash
    report.reveal={actual,observed,exact:actual===observed,writer:wtext,reason:e.row.localReason??e.row.failure,stage:e.row.stage,record:e.disk.saved}
    console.log('writer',actual===observed,wtext.length)
  }
  console.log(k,!!next,e.row.failure,e.row.localReason,e.trace.brief)
  report.name.push({k,committed:!!next,failure:e.row.failure,local:e.row.localReason,sample,old:e.disk.first?.known,now:e.disk.current?.known})
}

for(const n of ['gu','furnace']){
 const r=await replay(n)
 console.log(n,r.evidence.row.failure,JSON.stringify(r.evidence.row.planErrors)?.slice(0,440))
}


report.gu=[]
for(const text of ['未拒绝命令','并未拒绝命令','拒绝命令']){
 const r=await replay('gu',{fill:true,raw:E.guBody,inject:queue=>{
   const b=queue.at(-1).calls[0].args.beats[2]
   assert.ok(b.summary.includes('未拒绝命令'))
   b.summary=b.summary.replace('未拒绝命令',text)
 }})
 const e=r.evidence
 report.gu.push({text,writer:e.requests.some(r=>r.stage==='write'),error:e.row.planErrors,stop:e.row.failure,committed:e.row.committed})
}
console.log(report.gu)


assert.equal(report.reveal.exact,true)
assert.deepEqual(report.name.map(r=>r.committed),[false,false,false,true,false,false])
assert.deepEqual(report.gu.map(r=>r.writer),[false,true,false])
const names=[...new Set(read('ledger').requests.map(r=>r.name))]
for(const name of names){
  const x=read(name)
  const {evidence:e,next,sample}=await replay(name)
  assert.equal(e.raw,x.raw,name)
  assert.equal(e.row.failure,x.row.failure,name)
  assert.equal(e.row.committed,x.row.committed,name)
  assert.equal(e.requests.length,x.total,name)
  assert.deepEqual(plain(e.disk.saved??{}),x.disk.saved??{},name)
  const item={name,from:x.from,writer:x.requests.some(r=>r.stage==='write'),stored:!!next,
    failure:e.row.failure,local:e.row.localReason,planErrors:e.row.planErrors,settleErrors:e.row.finalErrors}
  if(next){
    assert.ok(e.oldTextUnchanged&&e.oldHashesUnchanged,name)
    for(const k of ['initial','cold','event','panels'])assert.deepEqual(plain(e[k]),x[k],name+' '+k)
    const selected=next.chat.at(-1)
    const slot=selected.variables[selected.swipe_id??0]
    assert.ok(slot.remake_meta&&!slot.remake_pending)
    item.selected=selected.swipe_id??0
    item.state=E.sha(e.cold)
    if(slot.stat_data.战况){
      item.rounds=slot.stat_data.战况.已过轮数
      item.formation=slot.stat_data.战况.阵法
      item.scene=slot.remake_meta.panels['1'].title
    }
    restored[name]=next
  }
  report.originals.push(item)
  console.log(name,!!next,e.row.failure??'',e.row.localReason??'')
}
if(names.includes('start')){
  const actual=report.originals.find(r=>r.name==='start')
  assert.equal(actual.rounds,1)
  assert.deepEqual(actual.formation,read('start-state').battle.阵法)
  const allow=E.authorized
  const control=await replay('start',{order:allow})
  report.control={order:allow,committed:!!control.next,turns:control.next&&H.snapshot(control.next).战况?.已过轮数,reason:control.evidence.row.failure}
  console.log('explicit',report.control)
}
if(names.includes('truce')){
  const order=read('truce').order
  report.truce=[]
  for(const phrase of ['结束这场切磋','到此为止','结束切磋']){
    const {next,evidence:e}=await replay('truce',{order:order.replace('结束这场切磋',phrase),end:phrase==='结束这场切磋'?undefined:-1,fill:true,
      raw:'谢云桥收势抱拳，林弦同意停战。两人就此停手。<panel id="1"/><story_end/>'})
    report.truce.push({phrase,committed:!!next,error:e.row.planErrors,reason:e.row.localReason,stage:e.row.stage,active:next&&!!H.snapshot(next).战况,time:next&&H.snapshot(next).时间})
  }
  console.log('truce',JSON.stringify(report.truce))
}
if(names.includes('brew')){
  const corrected=await replay('brew',{raw:read('brew').raw.replace('约莫一个时辰后','约莫半个时辰后'),fill:true})
  assert.ok(corrected.next)
  report.timing={inventory:corrected.evidence.inventory,initial:corrected.evidence.initial.time,after:corrected.evidence.cold.time}
  if(names.includes('review'))assert.deepEqual(plain(corrected.evidence.cold),read('review').initial)
}

if(names.includes('whisper')){
  report.whisper=[]
  const w=read('whisper')
  report.listener={order:w.order,actual:w.raw,plan:w.requests.filter(t=>t.stage==='plan').at(-1).calls,
    attempts:w.requests.filter(t=>t.stage==='settle').map((t,i,a)=>({args:t.calls[0].args,
      tool:t.calls[0].tool,receipt:a[i+1]?.receipt?.preview?JSON.parse(a[i+1].receipt.preview):report.originals.find(t=>t.name==='whisper').settleErrors,
      source:a[i+1]?'实际返回下一笔的回执':'原样离线回放取得末次诊断'})),
    old:w.initial.archive,persisted:w.disk.saved}
  report.listener.positive=w.raw.replace('趁着厉无常走远，','')
  assert.notEqual(report.listener.positive,w.raw)
  const direct=await replay('whisper',{raw:report.listener.positive})
  report.listener.sameTools={committed:!!direct.next,attempts:direct.evidence.row.metrics.settlementAttempts,
    error:direct.evidence.row.finalErrors,archive:direct.evidence.cold?.archive}
  console.log('sameTools',!!direct.next)
  for(const binding of ['原文','明确主体','仅换代词','只去旁观从句'])for(const scope of ['韩映雪','厉无常','只有主角']){
    const text=read('whisper').raw
    const raw=binding==='原文'?text:binding==='只去旁观从句'?report.listener.positive:binding==='明确主体'?text.replace('他趁着厉无常走远，略微放慢半步','沈青舟略微放慢半步'):text.replace('他趁着厉无常','沈青舟趁着厉无常')
    const p=await replay('whisper',{raw,inject:q=>{
      const args=q.at(-1).calls[0].args, evt=args.memoryOps.addEvents[0]
      args.memoryOps.addEvents=[evt]
      delete args.memoryOps.milestones
      evt.summary='沈青舟对韩映雪耳语，约定到了渡口就用青灯两盏作记号。'
      evt.quote='“到了渡口，咱俩就用青灯两盏作记号。”'
      evt.knownBy=scope==='韩映雪'?['player','npc_fj_04_002']:scope==='厉无常'?['player','npc_enemy_li']:['player']
      evt.participants=['player','npc_fj_04_002']
      report.listener.controls??={}
      report.listener.controls[scope]=structuredClone(args)
      for(const step of q.filter(x=>x.stage==='settle'))step.calls[0].args=structuredClone(args)
    }})
    const e=p.evidence
    report.whisper.push({binding,scope,commit:!!p.next,error:e.row.finalErrors,last:e.cold?.archive.at(-1),attempts:e.row.metrics?.settlementAttempts})
  }
  console.log('private',report.whisper.map(x=>x.binding+x.scope+x.commit))
}
// 每个权限检查都重新克隆同一条已提交的候选，用实际角色 ID 核对后续工具与作者材料。
async function probe(name,who,actor,event){
  const f=structuredClone(restored[name])
  const hand=X.hand(H.snapshot(f).presentNpcIds)
  hand[1].refs.events=[{id:event.id,audience:[actor],mode:'summary'}]
  const scripted=X.scripted([X.select(),hand,X.story('你抬眼看天，原地等了一会儿。'),X.settle()],A.presets)
  let reason
  const {evidence:e}=await A.run('probe',f,q=>{
    const reply=q.body.messages.findLast(t=>t.role==='tool')?.content
    if(reply?.includes('"accepted":false'))reason=JSON.parse(reply).error
    return scripted(q)
  },A.presets,'我在原地等了一会儿。')
  const planner=e.requests.find(r=>r.stage==='plan')?.memory?.filter(t=>t.includes(event.id))??[]
  const writer=e.requests.find(r=>r.stage==='write')?.memory??[]
  const allowed=event.knownBy.includes('player')&&event.knownBy.includes(actor)
  const sent=writer.filter(m=>m.includes('调用'))
  assert.equal(!!sent.length,allowed,name+' '+who+' '+event.id)
  assert.ok(planner.length&&e.requests.some(r=>r.stage==='write'),name+' 未执行到简报')
  report.visibility.push({name,who,actor,id:event.id,permitted:event.knownBy.includes(actor),allowed,planner,writer:sent,reason,
    handoffRejected:e.row.rejections?.some(r=>r.tool==='submit_plan_handoff'),writerReached:e.requests.some(r=>r.stage==='write')})
}
for(const [name,f] of Object.entries(restored)){
  const s=H.snapshot(f),events=readMemoryBranch(f.chat).archive.events
  for(const [who,p] of Object.entries(s.人物)){
    if(!p.人物ID||!p.npc信息||p.已故)continue
    for(const event of events.slice(-5))await probe(name,who,p.人物ID,event)
  }
}
console.log('references',report.visibility.length)
// 以下断言锁定冻结版的实际偏差，不代表这些行为符合预期。
assert.equal(report.originals.length,23)
assert.equal(report.originals.filter(r=>r.writer).length,20)
assert.equal(Object.keys(restored).length,17)
assert.equal(report.control.turns,1)
assert.deepEqual(report.truce.map(t=>t.committed),[false,true,true])
assert.ok(report.truce.slice(1).every(t=>!t.active&&t.time.秒===1))
assert.ok(!report.whisper.some(t=>t.scope==='厉无常'&&t.commit))
assert.deepEqual(report.whisper.filter(t=>t.scope==='韩映雪').map(t=>t.commit),[false,true,false,true])
assert.equal(report.listener.sameTools.attempts,1)
assert.deepEqual(report.listener.sameTools.archive.at(-1).knownBy,['player','npc_fj_04_002'])
assert.equal(report.visibility.length,34)
assert.equal(read('practice').cold.time.秒-read('practice').initial.time.秒,900)
assert.equal(read('practice').cold.bag,read('walk').cold.bag)
assert.ok(read('practice').cold.people.谢云桥.progress>0)
assert.equal(read('onlooker').cold.relic.受蛊人,read('onlooker').cold.people.周砚.id)
assert.equal(read('onlooker').initial.relic.受蛊人,read('onlooker').cold.relic.受蛊人)
for(const name of ['deleted','snow']){
  const r=read(name)
  assert.ok(!r.cold.oldMark&&!r.cold.people.厉无常)
  assert.equal(r.initial.bag,r.cold.bag)
}
assert.ok(!read('ring').row.tools.includes('noncombat_check'))
assert.equal(read('ring').cold.archive.length,2)
assert.match(read('check').raw,/柳南枝/)
// 玩家口头自报不能当听者改称。以下记录冻结版本实际产生的错误，供修复方翻转断言。
const {currentRoster}=await import('../cultivation-remake/src/ui.mjs')
const {publicIntroductions}=await import('../cultivation-remake/lib/npc/evidence.mjs')
report.alias={floors:[],minimal:[]}
for(const name of ['field','follow','share','check']){
  const f=restored[name]
  const person=H.snapshot(f).人物.许砚
  const roster=currentRoster(f.chat).find(p=>p.id===person.人物ID)
  report.alias.floors.push({name,id:person.人物ID,label:roster.label,nickname:person.npc信息.称呼,affinity:person.npc信息.好感度})
}
assert.deepEqual(report.alias.floors.map(t=>t.label),['许砚','许砚','柳南枝','柳南枝'])
for(const text of ['我对许砚说：“我叫柳南枝。”','我对许砚说：“我叫梨花。”','我转过脸：“我叫柳南枝。”','许砚对我说：“我叫小砚。”']){
  const s=structuredClone(H.snapshot(restored.follow))
  publicIntroductions(s,text,s.presentNpcIds,{})
  report.alias.minimal.push({text,result:s.人物.许砚.npc信息.称呼??null})
}
assert.deepEqual(report.alias.minimal.map(t=>t.result),['柳南枝','梨花',null,'小砚'])
const outfile=join(process.argv[2]??E.source,'evidence.json')
if(fs.existsSync(outfile)&&!process.argv[2])assert.deepEqual(plain(report),JSON.parse(fs.readFileSync(outfile)))
else fs.writeFileSync(outfile,JSON.stringify(report,null,2)+'\n')
