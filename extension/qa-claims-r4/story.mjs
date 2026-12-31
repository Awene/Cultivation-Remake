// 由 replay-story.ps1 在隔离副本执行，保持 A 组原始比较器及队列不变。
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {readMemoryBranch} from '../cultivation-remake/lib/memory/branch.mjs'
import {select,hand,story,settle,han,li} from '../qa-live/fixtures.mjs'
import people from '../qa-story-r3/people.mjs'
import {fixed,start} from '../qa-story-r3/host.mjs'

const cases=[]
await people((id,want,got,details)=>{
  if(/^[STK]\d+$/.test(id))cases.push({id,want,got,failure:details.failure})
})
assert.equal(cases.length,36)
const red=cases.filter(c=>c.want!==c.got)
console.log('A S/T/K',cases.length-red.length,'/',cases.length,red)
assert.deepEqual(red.map(c=>c.id).sort(),['K6','K8','K9'])
assert.ok(red.every(c=>c.got==='中断'&&c.failure==='PAUSED_HARD_CONFLICT'))
const initial=start('payment',2)
const msg='你单独向韩映雪说：“暗号是暮鼓三声。”'
const seed={type:'秘密',importance:'中',participants:['player',han],knownBy:['player',han],summary:'暗号是暮鼓三声。',keywords:['暗号'],quote:msg}
const queue=(text,...ops)=>[select(),hand([han,li]),story(text),...ops.map(o=>settle(o?{memoryOps:o}:{}))]
const first=await fixed(initial,'我只向韩映雪单独传音，告诉她暗号是暮鼓三声，不让厉无常听见。',queue(msg,{addEvents:[seed]}))
assert.ok(first.next)
const read=chat=>readMemoryBranch(chat).archive.events[0]
const old=read(JSON.parse(readFileSync(first.disk,'utf8')))
assert.deepEqual(old.knownBy,['player',han])
const text='你对厉无常说：“暗号是暮鼓三声。”'
const add={updateEvents:[{id:old.id,addKnownBy:[li],quote:text}]}
for(const [name,input,ops] of [
  ['K6','我对厉无常说：“我不会告诉你暗号。”',[add,null]],
  ['K8','我向厉无常解释为什么我不能透露暗号，但不告诉他内容。',[add,null]],
  ['K9','我将暗号告诉厉无常。改口，不说暗号了，只说天气。',[add,null]],
  ['首提省略记忆','我不告诉厉无常暗号。',[null]]
]){
  const r=await fixed(first.next,input,queue(text,...ops))
  assert.equal(r.row.failure,'PAUSED_HARD_CONFLICT')
  assert.ok(!r.next&&!r.row.committed)
  assert.equal(r.trace.announced.length,ops.length)
  const disk=JSON.parse(readFileSync(r.disk,'utf8'))
  assert.deepEqual(read(disk),old)
  assert.deepEqual(read(first.next.chat),old)
  assert.ok(!r.trace.writes.some(w=>w.committed))
  console.log(name,{attempts:r.trace.announced.length,refused:r.row.rejections.length,committed:r.row.committed,
    pending:r.trace.writes.some(x=>x.pending),newListener:read(disk).knownBy.includes(li)})
}
for(const [name,input,body,ops,heard] of [
  ['合法收件人','我告诉厉无常暗号。我本来还想告诉韩映雪，后来作罢。',text,[add],true],
  ['空白正文删除错误记忆','我不告诉厉无常暗号。','你低头整理衣袖。',[add,null],false],
  ['正确拒绝台词','我对厉无常说：“我不会告诉你暗号。”','你对厉无常说：“我不会告诉你暗号。”',[null],false]
]){
  const r=await fixed(first.next,input,queue(body,...ops))
  assert.ok(r.next&&r.row.committed)
  const disk=JSON.parse(readFileSync(r.disk,'utf8'))
  assert.equal(read(disk).knownBy.includes(li),heard)
  assert.deepEqual(read(first.next.chat),old)
  console.log(name,{committed:r.row.committed,newListener:heard})
}
