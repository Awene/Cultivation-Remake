// 补充对照。先原样跑 R6 的 23 项。这里只在新副本中去掉一处错报遗体，复用原断言和核验回复。
import assert from 'node:assert/strict'
import {cpSync,mkdirSync,mkdtempSync,readFileSync,writeFileSync} from 'node:fs'
import {join,resolve} from 'node:path'
const ext=resolve(process.env.REMAKE_B_FIXTURES,'..')
const to=join(mkdtempSync(resolve(ext,'../../history-control-')),'extension')
mkdirSync(to)
for(const group of ['qa-gameplay','qa-gameplay-r4','qa-gameplay-r5','qa-live','qa-rc-candidate-r4','cultivation-remake'])
  cpSync(join(ext,group),join(to,group),{recursive:true})
for(const group of ['prototype','reference'])cpSync(join(ext,'..',group),join(to,'..',group),{recursive:true})
const file=join(to,'qa-gameplay-r5/natural.ndjson')
const source=readFileSync(file,'utf8'),rows=source.trim().split(/\r?\n/).map(JSON.parse)
const row=rows.find(x=>x.id==='command')
const old='厉无常的尸身倒在一旁雪地，无人收拾。'
assert.equal(row.queue[1][0],'submit_plan_handoff')
const beat=row.queue[1][1].beats[0]
assert.ok(beat.summary.endsWith(old))
beat.summary=beat.summary.slice(0,-old.length)
writeFileSync(file,rows.map(r=>JSON.stringify(r)).join('\n')+'\n')
assert.equal(source,readFileSync(join(ext,'qa-gameplay-r5/natural.ndjson'),'utf8'))
process.env.REMAKE_B_FIXTURES=join(to,'qa-gameplay')
await import('../qa-rc-core-r6/replay.mjs')
