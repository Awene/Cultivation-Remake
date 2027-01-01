import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
const read=file=>readFileSync(new URL(file,import.meta.url),'utf8').trim().split(/\r?\n/).map(JSON.parse)
export const usage=read('usage.ndjson'),events=read('natural.ndjson')
const sum=(rows,key)=>rows.reduce((s,x)=>s+x[key],0)
let spent=0
for(const [i,row] of usage.entries()){
  assert.equal(row.seq,i+1)
  assert.equal(row.prior,spent)
  assert.equal(row.hold,2500000)
  assert.ok(spent+row.hold<=4000000)
  assert.ok(row.limit>0&&row.limit<=4096&&row.bytes>0&&row.bytes<=300000)
  assert.ok(row.hold*10>=(1100000*2+row.limit*8)*11)
  assert.ok(row.input>0&&row.input<=1100000&&row.output>0&&row.output<=row.limit&&row.reasoning===0)
  assert.ok(Number.isSafeInteger(row.cached)&&row.cached>=0&&row.cached<=row.input)
  assert.ok(row.requested==='deepseek-flash'&&row.served===row.requested&&row.status===200)
  assert.equal(row.finish,'tool_calls')
  assert.match(row.fingerprint,/^[a-f0-9]{32}$/)
  for(const field of ['requestHash','requestId','responseId'])assert.match(row[field],/^[a-f0-9]{16}$/)
  assert.equal(row.upper,Math.ceil((row.input*2+row.output*8)*11/10))
  assert.ok(row.upper<=row.hold)
  spent+=row.upper
  // January 1 is a public holiday in China. Reservations always assume the full peak cache-miss rate.
  for(const v of [row.startUtc,row.serverUtc])assert.equal(new Date(Date.parse(v)+8*3600000).toISOString().slice(0,10),'2027-01-01')
  row.tariff100=(row.input-row.cached)*100+row.cached*2+row.output*400
}
assert.ok(usage.length>0&&usage.length<=56)
assert.ok(spent<=4000000)
assert.deepEqual([...new Set(usage.map(r=>r.id))],events.map(e=>e.id))
const totals=rows=>({requests:rows.length,...Object.fromEntries(['input','cached','output','reasoning'].map(k=>[k,sum(rows,k)])),
  tariffCNY:sum(rows,'tariff100')/1e8,upperCNY:sum(rows,'upper')/1e6})
export const ledger={...totals(usage),unresolved:0,remainingCNY:(4000000-spent)/1e6,geminiUSD:0,
  stages:Object.fromEntries(['choose','plan','verify'].map(s=>[s,usage.filter(x=>x.stage===s).length])),
  scenes:events.map(({id,groups,stages})=>{
    const charges=usage.filter(x=>x.id===id)
    assert.ok(charges.length<=14)
    assert.deepEqual([...new Set(groups)],charges.map(x=>x.seq))
    assert.deepEqual(stages.map(s=>s.phase),charges.map(s=>s.stage))
    return {id,seq:[charges[0].seq,charges.at(-1).seq],...totals(charges)}
  })}
console.log(JSON.stringify(ledger))
