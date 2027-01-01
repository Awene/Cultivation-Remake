import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {rates,hold,bill} from '../qa-story-r6/budget.mjs'
const read=n=>JSON.parse(readFileSync(new URL(n+'.json',import.meta.url)))
const {requests,unit,freeze}=read('ledger')
assert.equal(freeze,'9a4d6dfe5d55f2e4673d2f259223e950dfc72cbf')
assert.equal(unit,'1e-9')
const past=[]
for(const r of requests){
  const {provider:p,name,stage,bytes,max}=r
  const test=read(name)
  assert.ok(test.total<=15&&requests.filter(a=>a.name===name&&a.provider==='gemini').length<=1)
  assert.equal(r.id,past.length)
  assert.equal(test.requests.length,test.total)
  assert.equal(requests.filter(x=>x.name===name).length,test.total)
  const q=test.requests[r.id-test.first]
  assert.equal(q.stage,stage)
  if(p==='deepseek')assert.equal(r.requestHash,q.bodyHash)
  else assert.equal(r.route,'Google AI Studio')
  const pending=hold(p,stage,max,bytes,past)
  const expected=bill(pending,{prompt_tokens:r.input,completion_tokens:r.output,prompt_cache_hit_tokens:r.hit,
    completion_tokens_details:{reasoning_tokens:r.reasoning},cost:r.cost})
  for(const [k,v] of Object.entries(expected))assert.equal(r[k],v,'Row '+r.id+' / '+k)
  for(const k of ['requestId','providerResponseId','modelVersion','responseId','system_fingerprint','servedModel','finish_reason','native_finish_reason','route'])
    assert.ok(typeof r[k]==='string'&&r[k].length>0)
  for(const k of ['requestHash','responseHash'])assert.match(r[k],/^[0-9a-f]{64}$/)
  assert.equal(r.status,200)
  assert.equal(r.servedModel,r.model)
  assert.equal(r.currency,p==='gemini'?'USD':'CNY')
  past.push(expected)
}
assert.ok(past.length>0)
console.log('total',past.length)
for(const [p,rate] of Object.entries(rates)){
  const rows=requests.filter(r=>r.provider===p)
  const sum=k=>rows.reduce((n,r)=>n+r[k],0)
  const acct=rows.reduce((n,r)=>n+Math.round((r.cost??0)*1e12),0)/1e12
  const observed=p==='deepseek'?((sum('input')-sum('hit'))*2000+sum('hit')*40+sum('output')*8000)/1e9:acct
  console.log(p,rows.length,{input:sum('input'),hit:sum('hit'),output:sum('output'),reasoning:sum('reasoning'),observed,
    maxHold:Math.max(...rows.map(x=>x.reserved))/1e9,charged:sum('charged')/1e9,balance:(rate.limit-sum('charged'))/1e9})
  const tryHold=paid=>hold(p,p==='gemini'?'write':'plan',4096,100,paid)
  const edge=rate.limit-tryHold([]).reserved
  const prev=charged=>[{state:'billed',provider:p,charged}]
  assert.ok(tryHold(prev(edge)))
  assert.throws(()=>tryHold(prev(edge+1)))
  assert.throws(()=>tryHold([{state:'reserved'}]))
  assert.throws(()=>tryHold(Array(rate.maxCalls).fill(prev(1)[0])))
}
