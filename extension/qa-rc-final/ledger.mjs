// 只读重算 A、B 两组以往两轮脱敏账本，没有连接加载或请求。
import {readFileSync} from 'node:fs'
import {execFileSync} from 'node:child_process'
import assert from 'node:assert/strict'
const out=[], run=p=>execFileSync(process.execPath,['extension/qa-'+p+'.mjs'],{encoding:'utf8'})
for(const i of [8,9]){
 const story='story-r'+i+'/',summary=run(story+'check-cost')
 const {requests}=JSON.parse(readFileSync('extension/qa-'+story+'ledger.json'))
 for(const provider of ['deepseek','gemini']){
  const rows=requests.filter(r=>r.provider===provider)
  const sum=k=>rows.reduce((n,r)=>n+r[k],0)
  const count=rows.length,input=sum('input'),output=sum('output'),cached=sum('hit'),reasoning=sum('reasoning')
  const estimated=provider==='deepseek'
  const value=estimated?((input-cached)*2000+cached*40+output*8000)/1e9:rows.reduce((n,r)=>n+Math.round(r.cost*1e12),0)/1e12
  const conservative=sum('charged')/1e9
  assert.ok(summary.includes(provider+' '+count+' ')&&summary.includes('observed: '+value)&&summary.includes('charged: '+conservative))
  out.push({round:i,group:'A',provider,count,input,output,cached,reasoning,estimated,value,conservative})
 }
 const {requests:count,input,cached,output,reasoning,tariffCNY:value,upperCNY:conservative,unresolved,geminiUSD}=JSON.parse(run('gameplay-r'+i+'/fees'))
 assert.equal(unresolved,0);assert.equal(geminiUSD,0)
 out.push({round:i,group:'B',provider:'deepseek',count,input,output,cached,reasoning,estimated:true,value,conservative})
}
const total={}
for(const [provider,currency] of [['deepseek','CNY'],['gemini','USD']]){
 const rows=out.filter(r=>r.provider===provider),sum=k=>rows.reduce((n,r)=>n+Math.round(r[k]*1e9),0)/1e9
 total[currency]={count:sum('count'),value:sum('value'),conservative:sum('conservative'),estimated:rows.every(r=>r.estimated)}
}
assert.equal(total.USD.count,30);assert.equal(total.CNY.count,285)
console.log(JSON.stringify({historical:out,total,unknown:0}))
