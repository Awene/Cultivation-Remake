// R9 只核对脱敏用量，无网络、无凭据。金额为十亿分之一元或美元。
import assert from 'node:assert/strict'
export const rates={
  deepseek:{model:'deepseek-flash',limit:6500000000,maxCalls:160,context:1048576,in:2000,out:8000},
  gemini:{model:'google/gemini-4-hydrogen',limit:2000000000,maxCalls:12,context:1048576,in:750,out:3750}
}
const count=n=>Number.isSafeInteger(n)&&n>=0
const plus=n=>Math.ceil(n*11/10)
export function checkBody(p,body){
  const m=rates[p]
  assert.ok(body.model===m.model&&body.stream===false&&count(body.max_tokens)&&body.max_tokens>0&&body.max_tokens<=4096)
  const gm=p==='gemini'
  const keys=['model','messages','stream','max_tokens',...(gm?['temperature','top_p','reasoning_effort']:['tool_choice','tools','thinking'])]
  assert.ok(Object.keys(body).every(k=>keys.includes(k)))
  assert.ok(Array.isArray(body.messages)&&body.messages.length>0)
  if(gm){
    assert.ok(body.reasoning_effort==='low'&&body.messages.length<=32)
    for(const item of body.messages){
      assert.ok(['system','assistant','user'].includes(item.role))
      assert.ok(Object.keys(item).every(k=>k==='role'||k==='content'))
      assert.ok(typeof item.content==='string'&&item.content.isWellFormed())
    }
    body={...body,stream:true,provider:{only:['google-ai-studio/flex'],allow_fallbacks:false,require_parameters:true,
      max_price:{prompt:0.75,completion:3.75,request:0}},service_tier:'flex'}
  }else{
    assert.ok(body.thinking?.type==='disabled'&&body.tools.every(x=>x.type==='function'))
    assert.ok(body.messages.every(m=>typeof m.content==='string'||m.content===null&&m.tool_calls))
  }
  const raw=JSON.stringify(body)
  const bytes=Math.max(...['NFC','NFKC','NFD','NFKD'].map(f=>Buffer.byteLength(raw.normalize(f))),Buffer.byteLength(raw))
  assert.ok(bytes<=(gm?65536:131072))
  return {body,bytes}
}
export function hold(provider,stage,max,bytes,past){
  const r=rates[provider]
  assert.ok(past.every(x=>x.state==='billed')&&count(max)&&max>0&&max<=4096&&count(bytes)&&bytes>0)
  assert.ok(provider==='gemini'?bytes<=65536&&stage==='write':bytes<=131072)
  const prev=past.filter(x=>x.provider===provider)
  const spent=prev.reduce((n,x)=>n+x.charged,0)
  assert.ok(prev.length<r.maxCalls&&prev.every(x=>count(x.charged)&&x.charged>0))
  const reserved=Math.ceil((r.context*r.in+2*max*r.out)*105/100)
  assert.ok(spent+reserved<=r.limit)
  return {id:past.length,provider,model:r.model,stage,max,bytes,spent,reserved,charged:reserved,state:'reserved'}
}
export function bill(row,u){
  const r=rates[row.provider],input=u?.prompt_tokens,output=u?.completion_tokens
  const hit=u?.prompt_cache_hit_tokens??u?.prompt_tokens_details?.cached_tokens??0
  const reasoning=u?.completion_tokens_details?.reasoning_tokens??0
  const cost=row.provider==='gemini'?u?.cost:null
  assert.ok(row.state==='reserved'&&count(input)&&input>0&&input<=r.context&&count(output)&&output<=row.max)
  assert.ok(count(hit)&&hit<=input&&count(reasoning)&&reasoning<=row.max)
  if(row.provider==='gemini')assert.ok(Number.isFinite(cost)&&cost>=0)
  const charged=plus(Math.max(input*r.in+(output+reasoning)*r.out,Math.ceil((cost??0)*1e9)))
  assert.ok(charged>0&&charged<=row.reserved)
  return {...row,input,output,hit,reasoning,cost,charged,state:'billed',remaining:r.limit-row.spent-charged}
}
