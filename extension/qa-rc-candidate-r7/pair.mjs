// Keep both pin-point replays. A planned theft can no longer yield the old panel.
// Replay the actual invalid tool first, remove only its stale references, then
// feed the original memory proposals and the same legitimate split responses.
import {readFileSync,writeFileSync} from 'node:fs'
import {join} from 'node:path'
import {pathToFileURL} from 'node:url'
import assert from 'node:assert/strict'
const base=process.argv[2],dir=join(base,'story/extension/qa-story-r6')
const file=new URL('../qa-rc-disclosure-r7/replay.mjs',import.meta.url)
let s=readFileSync(file,'utf8').replaceAll('\r\n','\n')
function sub(a,b){
 assert.equal(s.split(a).length,2,a)
 s=s.replace(a,()=>b)
}
sub('const hash=s=>',`assert.equal(String(ring.requests[2].calls[0].args.beats[0].panelId),'1')
delete ring.requests[2].calls[0].args.beats[0].panelId
assert.ok(ring.raw.includes('<panel id="1"/>'))
ring.raw=ring.raw.replace('<panel id="1"/>','')
const hash=s=>`)
sub('if(m.role===\'tool\'&&m.content.includes(\'非战斗\')&&!receipt)','if(m.role===\'tool\'&&m.content.includes(\'盗取\')&&!receipt&&m.content.startsWith("{"))')
sub('assert.deepEqual(receipt,probe.receipt)',"assert.ok(!receipt.accepted&&receipt.error.includes('盗取'));assert.deepEqual(Object.keys(e.panels??{}),['start'])")
sub('assert.deepEqual(JSON.parse(JSON.stringify(e.panels)),ring.panels)','')
sub("X.select(),[probe.check.tool,probe.check.args],['submit_plan_handoff'","X.select(),['submit_plan_handoff'")
sub('e.row.rejections.length,correct?1:0','e.row.rejections.length,(match?1:0)+(correct?1:0)')
const name=join(dir,'pair.mjs')
writeFileSync(name,s)
process.argv[2]=join(base,'pair.json')
await import(pathToFileURL(name))
