import fs from 'node:fs'
import assert from 'node:assert/strict'
import {join} from 'node:path'
import {createHash} from 'node:crypto'
import {source,orders} from './cases.mjs'
import {hold,bill} from './budget.mjs'
const path=process.argv[2]
const f=join(path,'budget.ndjson')
assert.ok(!fs.existsSync(join(path,'a8-live.running'))&&!fs.existsSync(join(path,'provider-stop')))
const rows=fs.readFileSync(f,'utf8').trim().split('\n').map(JSON.parse)
const mask=x=>x==='unavailable'?x:'sha256:'+createHash('sha256').update(x).digest('hex').slice(0,16)
const requests=[]
const freeze='110f79837c27ef2a5c34a2ff7126f8f0075c5d28'
const write=(name,data)=>fs.writeFileSync(join(source,name+'.json'),JSON.stringify(data,null,2)+'\n',{flag:'wx'})
for(let i=0;i<rows.length;i+=2){
  const {requestHash,provider,name,stage,max,bytes,currency}=rows[i]
  const pending={requestHash,...hold(provider,stage,max,bytes,requests),name,currency}
  assert.deepEqual(rows[i],pending)
  const r=rows[i+1]
  const paid=bill(pending,{prompt_tokens:r.input,completion_tokens:r.output,completion_tokens_details:{reasoning_tokens:r.reasoning},prompt_cache_hit_tokens:r.hit,cost:r.cost})
  for(const [k,v] of Object.entries(paid))assert.equal(r[k],v)
  assert.equal(r.servedModel,r.model)
  assert.equal(r.status,200)
  assert.ok(Object.hasOwn(orders,name))
  for(const id of ['requestId','responseId','providerResponseId'])r[id]=mask(r[id])
  requests.push(r)
}
for(const name of new Set(requests.map(r=>r.name))){
  const raw=JSON.parse(fs.readFileSync(join(path,name+'.json')))
  assert.equal(raw.order,orders[name])
  assert.equal(raw.row.committed,!!raw.next)
  delete raw.next
  const dest=join(source,name+'.json')
  if(fs.existsSync(dest))assert.deepEqual(JSON.parse(fs.readFileSync(dest)),raw)
  else write(name,raw)
}
write('ledger',{freeze,unit:'1e-9',requests})
