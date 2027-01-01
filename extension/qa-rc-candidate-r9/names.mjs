import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
const load=p=>import(pathToFileURL(resolve('extension',p+'.mjs')))
const {H,X}=await load('qa-rc-identity-r9/offline')
const {projectFolio}=await load('cultivation-remake/src/folio')
const base=await H.seed()
const original=H.snapshot(base),player=projectFolio(original).people.find(p=>p.actor==='player').name
assert.ok(player&&player!==H.secret)
const first=await H.fixed(structuredClone(base),'我又在药铺见到蒙面女医，向她报了自己的本名'+player+'，不问她的名字。',H.back('你对蒙面女医说：“我叫'+player+'。”蒙面女医点了点头。'))
function reload(before,r){
  console.log('turn',r.row.committed,r.row.failure??'-',r.row.localReason??'-')
  assert.ok(r.row.committed&&r.next)
  const chat=JSON.parse(readFileSync(r.disk,'utf8'))
  assert.deepEqual(chat,r.next.chat)
  assert.deepEqual(chat.slice(0,before.chat.length),before.chat)
  return {...r.next,chat}
}
const f=reload(base,first),prior=await H.surface(f.chat)
assert.equal(prior.roster,H.mask)
assert.ok(!prior.known&&prior.label===H.mask)
const order='我向蒙面女医请教：“你叫什么名字？”她愿意当面告诉我自己的本名，只简短答了姓名。'
const second=await H.fixed(structuredClone(f),order,[X.select(),X.hand([H.id]),X.story('你问蒙面女医怎么称呼。蒙面女医答道：“白秋禾。”'),X.settle()])
const g=reload(f,second),fresh=await H.surface(g.chat)
assert.ok(fresh.known&&fresh.label===H.secret&&fresh.roster===H.secret&&fresh.count===1)
assert.deepEqual(await H.surface(g.chat,f.chat.length-1),prior)
const names=s=>Object.fromEntries(projectFolio(s).people.map(p=>[p.actor,p.name]))
const before=names(H.snapshot(f)),after=names(H.snapshot(g))
assert.equal(before.player,player)
assert.equal(before[H.id],H.mask)
assert.deepEqual(after,{...before,[H.id]:H.secret})
console.log(JSON.stringify({player,listener:prior.roster,answer:fresh.roster,priorUnchanged:true,oneChanged:true}))
