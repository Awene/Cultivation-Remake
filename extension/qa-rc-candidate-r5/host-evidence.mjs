import assert from 'node:assert/strict'
import {readFileSync,writeFileSync} from 'node:fs'
import {join} from 'node:path'
const [,,root,dest]=process.argv
const json=p=>JSON.parse(readFileSync(join(root,p),'utf8'))
const {evidence,failed}=json('native.json')
const {runtime,release}=json('packages.json')
assert.deepEqual(failed,[])
const receipt=(mode)=>evidence[mode].filter(x=>x.step==='readback').map(x=>{
  const {name,rows,committed,pending,recovery,sameDisk,slots,surface,disk}=x
  assert.ok(sameDisk)
  return {name,rows,committed,pending,recovery,sameDisk,slots,shownName:surface.display,alias:surface.alias,
    disclosed:disk.disclosed,remembered:disk.remembered}
})
const [startup,reloaded]=evidence.entry
const entry={sameDisk:startup.disk===reloaded.disk,
 imports:startup.events.filter(e=>e.step==='imported').map(({mode,release,outcome,same,added,name,dataName})=>({mode,release,outcome,same,added,name,dataName})),
 turns:startup.events.filter(e=>e.step==='result').map(({rows,verdict,prose,panels})=>({rows,verdict,prose,panels})),
 restart:reloaded.events.find(e=>e.step==='reloaded'),ambiguous:reloaded.events.find(e=>e.step==='twins-verdict').label}
assert.ok(entry.sameDisk&&entry.imports.every(x=>x.name&&x.dataName&&x.same))
const life=evidence.life.filter(e=>['button','death-panel','swipe','done'].includes(e.step))
const joint=json('joint-native.json')
assert.equal(joint.length,14)
const data={runtime,release,mode:'TT portable, synthetic saves, fixed local replies',realRequests:0,
 cost:{CNY:0,USD:0,reserved:0},entry,life,stream:receipt('stream'),siblings:receipt('siblings'),joint}
if(dest)writeFileSync(dest,JSON.stringify(data,null,2)+'\n')
console.log('Verified portable restart with fixed replies')
