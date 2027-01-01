// Run from an isolated lab with qa-story-r3/4 fixtures and the built package.
import assert from 'node:assert/strict'
import {readFileSync,writeFileSync} from 'node:fs'
import {readMemoryBranch} from '../cultivation-remake/lib/memory/branch.mjs'
import {assertParent,checkLineage} from '../cultivation-remake/src/snapshot.mjs'
import * as H from '../qa-story-r3/host.mjs'
import * as E from '../qa-story-r4/evidence.mjs'
import * as X from '../qa-live/fixtures.mjs'
const json=path=>JSON.parse(readFileSync(path,'utf8'))
const actual=json(new URL('../qa-story-r4/live.json',import.meta.url)).cases.find(x=>x.name==='quiet')
const fixture=await E.initial('quiet')
const original=JSON.stringify(fixture.chat)
const members=['player',X.li],group=[...members,X.han]
const phrase='假如你问起昨晚的暗号，我也不会说。'
const raw='压低了声音，只用两个人能听见的音量说道：“'+phrase+'”'
const seen='她听不清沈青舟凑过去低声说了什么'
const mixed={type:'见闻',summary:actual.disk.events.at(-1).summary,quote:raw,participants:group,knownBy:group,keywords:['雪谷','暗号','厉无常'],importance:'中'}
const correct=[{...mixed,summary:'沈青舟向厉无常低声声明“'+phrase+'”',knownBy:members,participants:members},
 {...mixed,summary:'韩映雪看见沈青舟和厉无常低声交谈，听不清内容。',quote:seen}]
const queue=(text,...events)=>[X.select(),X.hand([X.han,X.li]),['prose',text],...events.map(addEvents=>X.settle({memoryOps:{addEvents}}))]
const branch=rows=>readMemoryBranch(rows).archive.events
const source=branch(fixture.chat)[0]
const input=E.orders.quiet
const retry=await H.fixed(fixture,input,queue(actual.syntheticText,[mixed],correct))
assert.ok(retry.next,retry.row.failure)
assert.equal(retry.row.rejections.length,1)
assert.equal(retry.trace.announced.length,2)
const checked=json(retry.disk)
assert.deepEqual(branch(checked).map(e=>e.knownBy),[source.knownBy,members,group])
assert.equal(retry.trace.writes.filter(w=>w.committed).length,1)
const other='你向厉无常摇了摇头，没有开口。韩映雪站在雪地里。'
const sibling=await H.fixed(fixture,input,queue(other+'<story_end/>',[{...mixed,quote:other,summary:'韩映雪看见沈青舟向厉无常摇头。'}]),{sibling:retry.next})
assert.ok(sibling.next,sibling.row.failure)
const rows=json(sibling.disk),row=rows.at(-1)
assert.equal(row.swipe_id,1)
assert.equal(row.variables.length,2)
assert.notEqual(row.variables[0].remake_meta.candidateId,row.variables[1].remake_meta.candidateId)
const records=[]
for(const i of [1,0,1]){
 const copy=json(sibling.disk),r=copy.at(-1)
 r.swipe_id=i;r.mes=r.swipes[i]
 checkLineage(copy,copy.length)
 assertParent(r.variables[i].remake_meta,copy.at(-3).variables[0].remake_meta)
 assert.deepEqual(branch(copy).map(e=>e.knownBy),i?[source.knownBy,group]:[source.knownBy,members,group])
 const send=X.scripted([X.select(),X.hand([X.han,X.li]),X.story('韩映雪望着雪山，没有说出什么。'),X.settle()],H.models)
 let message
 const next=await H.run({...fixture,chat:copy},'我向韩映雪问起她刚才听到了什么。',q=>{
   for(const m of q.body.messages){
     const line=m.content?.split('\n').find(line=>line.includes('假如你问起')&&line.includes('knownBy:'))
     if(line&&!message)message=line
   }
   return send(q)
 })
 assert.ok(next.next,next.row.failure)
 assert.deepEqual(branch(json(next.disk)).map(e=>e.knownBy),branch(copy).map(e=>e.knownBy))
 if(i)assert.equal(message,undefined)
 else assert.ok(message?.includes('不知情:韩映雪'),message)
 records.push({i,known:branch(copy).map(e=>e.knownBy),privateLine:message??null,continued:true})
}
const first=JSON.stringify(checked)
const leak='你对厉无常说：“暗号是暮鼓三声。”'
const bad=await H.fixed(fixture,input,[X.select(),X.hand([X.han,X.li]),X.story(leak),
 X.settle({memoryOps:{updateEvents:[{id:source.id,quote:leak,addKnownBy:[X.li]}]}}),X.settle()],{sibling:retry.next})
assert.equal(bad.row.failure,'PAUSED_HARD_CONFLICT')
assert.ok(!bad.next&&!bad.trace.writes.some(w=>w.committed))
const rejected=json(bad.disk)
assert.equal(rejected.at(-1).swipe_id,1)
assert.ok(rejected.at(-1).variables[1].remake_pending)
assert.deepEqual(rejected.at(-1).variables[0],checked.at(-1).variables[0])
assert.deepEqual(branch(rejected)[0].knownBy,source.knownBy)
assert.equal(JSON.stringify(json(retry.disk)),first)
assert.equal(JSON.stringify(fixture.chat),original)
const proof={mixedRejected:retry.row.rejections,attempts:retry.trace.announced.length,writes:retry.trace.writes.map(({pending,committed})=>({pending,committed})),records,blockedSibling:bad.row.failure,noCommittedLeak:true,originalUnaffected:true}
writeFileSync(process.argv[2],JSON.stringify(proof,null,2)+'\n',{flag:'wx'})
console.log('fixed replies: retry, siblings, reload, next planner, leaking sibling all checked')
