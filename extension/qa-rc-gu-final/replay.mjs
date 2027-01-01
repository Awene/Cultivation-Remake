// Offline: --baseline reproduces both failures. Otherwise load only the two patched modules.
import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {readFileSync} from 'node:fs'
import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import {registerHooks} from 'node:module'
globalThis.fetch=()=>assert.fail('offline only')
const baseline=process.argv.includes('--baseline')
const git=spec=>execFileSync('git',['show',spec],{encoding:'utf8'})
const read=n=>JSON.parse(git('c46ed06501315c8445c73aa37488f42ced254cb3:extension/qa-story-r9/'+n+'.json'))
const gu=read('gu'),bind=read('bind')
const root=pathToFileURL(resolve(process.env.REMAKE_B_PACK,'cultivation-remake/src')+'/').href
const patched=new Set()
if(!baseline)registerHooks({load(url,ctx,next){
  if(!['gu-intent','gu-receipts'].some(n=>url===root+n+'.mjs'))return next(url,ctx)
  const name=url.slice(root.length)
  patched.add(name)
  return {format:'module',shortCircuit:true,source:readFileSync(new URL('../cultivation-remake/src/'+name,import.meta.url),'utf8')}
}})
const fixture=resolve(process.argv[2],'gu-order.mjs')
assert.ok(readFileSync(fixture,'utf8').replaceAll('\r','')===git('d6d1294e30c04ac3558d880f17962c917716e5ff:extension/qa-gameplay-r9/gu-order.mjs'))
const {makeOrder}=await import(pathToFileURL(fixture))
const {executeRelic}=await import(root+'relic-actions.mjs')
const {play}=await import(pathToFileURL(resolve(process.env.REMAKE_B_FIXTURES,'host.mjs')))
const {b,target}=makeOrder()
assert.equal(patched.size,baseline?0:2)
assert.deepEqual(bind.initial.at,b.before.presentNpcIds)
const args=bind.requests[1].calls[0].args
const use=(order,state=b.before,name=args.targetName)=>executeRelic(state,state.玩家名,{...args,targetName:name},bind.initial.at,order)
const plain=use(bind.order.replace('用一次','用'))
assert.equal(plain.save.天地灵宝.受蛊人,target)
if(baseline)assert.throws(()=>use(bind.order),/唯一目标/)
else{
  const used=use(bind.order)
  assert.deepEqual(used,plain)
  assert.throws(()=>use(bind.order,used.save),/已使用/)
  assert.throws(()=>use(bind.order,b.before,'林弦'),/唯一目标/)
  assert.throws(()=>use(bind.order.replace('周砚用一次','周砚和林弦用一次')),/唯一目标/)
}
const prose='谢云桥对周砚使用问心蛊，蛊契已成。<panel id="1"/>周砚听令把草绳盘好放在檐下。他没有拒绝命令，依自己的想法说：“扎轻的可以，太重就不妥了。”<story_end/>'
const handoff=gu.requests.at(-1).calls[0]
assert.match(handoff.args.beats.at(-1).summary,/矫饰见解/)
for(const test of [gu,bind]){
  // After a successful first use, the later model replies to "not applied" are no longer applicable.
  const queue=structuredClone(test===gu?gu.requests:bind.requests.slice(0,2))
  if(test===bind&&!baseline){
    const final=structuredClone(handoff)
    final.args.beats[0].summary='谢云桥只对周砚施用问心蛊，蛊契结成。'
    queue.push({calls:[final]})
  }
  if(test===bind&&baseline){console.log('bind original first call denied');continue}
  const limit=queue.length
  let i=0
  const r=await play({chat:b.chat,order:test.order},({provider})=>{
    const req=queue[i++]
    if(i===limit+1){
      assert.equal(provider,'gemini')
      return {choices:[{finish_reason:'stop',message:{role:'assistant',content:prose}}]}
    }
    assert.ok(i<=limit+2&&provider==='deepseek')
    const calls=req?req.calls:[{tool:'submit_settlement',args:{verdict:'OK'}}]
    const tool_calls=calls.map(({tool,args},j)=>({id:'gu_'+i+'_'+j,type:'function',function:{name:tool,arguments:JSON.stringify(args)}}))
    return {choices:[{finish_reason:'tool_calls',message:{role:'assistant',content:null,tool_calls}}]}
  })
  if(baseline){
    assert.equal(r.committed,false)
    assert.match(JSON.stringify(r.result.result.errors),/不可解除/)
    assert.equal(i,limit)
    console.log('gu original handoff denied')
    continue
  }
  assert.equal(r.committed,true,JSON.stringify(r.result.result?.errors))
  assert.equal(i,limit+2)
  assert.equal(r.after.天地灵宝.受蛊人,target)
  assert.equal(r.log.flatMap(x=>x.calls).filter(x=>x.name==='use_relic').length,1)
  assert.ok(r.next.includes('周砚中问心蛊')&&r.next.includes('保留性格和自由意识'))
  assert.throws(()=>use(test.order,r.after),/已使用/)
  assert.equal(r.prose,prose)
  console.log(test.name,'committed',r.meta.statHash,target)
}
