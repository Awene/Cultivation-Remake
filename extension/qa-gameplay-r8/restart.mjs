// Replay the original response groups into the mock user entry. Only the retry uses the supplied follow-up sender.
// The fixture is pinned and runs in Node. No host or release files are changed.
import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import {existsSync,readFileSync,writeFileSync} from 'node:fs'
import {group} from '../qa-gameplay-r7/cases.mjs'
const original=execFileSync('git',['show','557b5f7be1457785385de0de4270816b812ebfea:extension/qa-gameplay/host.mjs'],{encoding:'utf8'})
const file=resolve(process.env.REMAKE_B_FIXTURES,'host-b8-restart.mjs')
const at='    const result=await ctl.runFullTurn(order)'
assert.ok(original.includes(at))
const script=original.replace(at,[
  '    const first=await ctl.runFullTurn(order)',
  '    assert.equal(first.status,"PAUSED_VALIDATION_FAILED")',
  '    assert.equal(step,1)',
  '    st.chat=JSON.parse(saved)',
  '    const pending=structuredClone(st.chat.at(-1)),before=pending.variables[pending.swipe_id]',
  '    assert.ok(before.remake_pending&&!before.remake_meta)',
  '    const restart=createPlanDController({st,getStaticData:async()=>data,recoveryStore:store})',
  '    await restart.syncOwner()',
  '    sender.atRetry(first)',
  '    const result=await restart.retrySettlementOnly()',
  '    assert.equal(st.chat.length,chat.length+2)',
  '    assert.equal(pending.swipe_id,st.chat.at(-1).swipe_id)',
  '    assert.equal(pending.mes,st.chat.at(-1).mes)'
].join('\n')).replace('await ctl.controlSnapshot()','await restart.controlSnapshot()')
if(!existsSync(file))writeFileSync(file,script,{flag:'wx'})
assert.ok(readFileSync(file,'utf8')===script)
const {play}=await import(pathToFileURL(file))
export function response(g,provider){
 assert.ok(g&&!!g.prose===(provider==='gemini'),'unexpected replay phase')
 return {choices:[g.prose?{finish_reason:'stop',message:{role:'assistant',content:g.prose}}:
   {finish_reason:'tool_calls',message:{role:'assistant',content:null,tool_calls:g.tools}}]}
}
export async function resume(c,prior,sender){
 const chunks=group(prior)
 let first
 const route=async request=>{
   if(!first)return response(chunks.shift(),request.provider)
   assert.ok(request.provider==='deepseek'&&request.body.tools.some(t=>t.function.name==='submit_settlement'))
   return sender(request)
 }
 route.atRetry=r=>{assert.equal(chunks.length,0);first=r}
 const r=await play({...c.b,order:c.order},route)
 assert.ok(first)
 return r
}
