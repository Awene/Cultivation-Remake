// 准备私语专项已提取的小型宿主目录，只增补合成轨迹及 QA 观察器，无需复制图片。
import {readFileSync as read,writeFileSync as write,readdirSync,existsSync} from 'node:fs'
import {join,resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import assert from 'node:assert/strict'
const lab=resolve(process.argv[2]),dir=join(lab,'story/extension'),ext=resolve('extension')
const src=join(ext,'qa-story-r8'),here=join(dir,'qa-story-r8')
const pin=JSON.parse(read(join(lab,'packages.json')))
const old=JSON.parse(read(join(src,'manifest.json')))
assert.equal(pin.base,'dbba3636ec065d26de067aee614988d41c5c96f1')
assert.equal(pin.release,JSON.parse(read(join(lab,'story/origin.json'))).release)
const raw=f=>read(f,'utf8').replaceAll('\r','')
for(const file of readdirSync(src).filter(f=>f.endsWith('.json'))){
 const dest=join(here,file)
 if(!existsSync(dest))write(dest,read(join(src,file)),{flag:'wx'})
 else assert.deepEqual(JSON.parse(read(dest)),JSON.parse(read(join(src,file))))
}
assert.equal(raw(join(here,'cases.mjs')),raw(join(src,'cases.mjs')).replace(old.release,pin.release))
const host=join(dir,'qa-story-r3/host.mjs')
const code=raw(host)
assert.ok(code.includes('const a=JSON.parse(c.function.arguments)'))
write(host,code.replace('const a=JSON.parse(c.function.arguments)','let a;try{a=JSON.parse(c.function.arguments)}catch{continue}'))
const mod=file=>import(pathToFileURL(join(dir,'cultivation-remake/src',file+'.mjs')))
const {pinReference,bindSnapshot,stateHash}=await mod('snapshot')
const {bundled}=await mod('bundled')
const {dataFiles}=await mod('release-context')
const data=Object.fromEntries(Object.entries(dataFiles).map(([k,f])=>[k,JSON.parse(read(join(dir,'cultivation-remake/data',f+'.json')))]))
const [item]=JSON.parse(read(join(process.argv[3],'r7-input.json')))
assert.equal(item.name,'mixed')
item.rows=item.rows.slice(0,3)
const slot=item.rows.at(-1).variables[0],meta=slot.remake_meta
assert.equal(meta.releaseId,old.release)
assert.equal(meta.statHash,stateHash(slot))
bindSnapshot(meta,{...pinReference(Object.freeze(data),bundled.manifest),source:'turn',candidateId:meta.candidateId,parentCandidateId:null,parentRevision:null},'final-mixed')
assert.equal(meta.releaseId,pin.release)
assert.equal(meta.statHash,stateHash(slot))
write(join(here,'mixed.json'),JSON.stringify([item]),{flag:'wx'})
// 保留战斗脚本所有玩法断言，改为直读当次实际包，并核对它和源码完全相同。
const b=raw(join(ext,'qa-rc-battle-r9/replay.mjs'))
const start=b.indexOf('const overrides='),end=b.indexOf('const E=await load')
assert.ok(start>0&&end>start)
const pinCode=`const overrides=new Map()
for(const f of ['battle-receipts','battle-intent','turn-encounters']){
 const p='cultivation-remake/src/'+f+'.mjs'
 const text=readFileSync(join(root,p),'utf8')
 assert.equal(text,readFileSync(join('extension',p),'utf8'))
 assert.equal(text,readFileSync(join(process.argv[2],'../packs/tt',p),'utf8'))
 overrides.set(url(p),text)
}
`
const updated=(b.slice(0,start)+pinCode+b.slice(end)).replace(old.runtime,pin.runtime)
  .replace("hook.deregister()\nassert.equal(new Set(seen).size,3)","assert.equal(overrides.size,3)")
write(join(lab,'battle.mjs'),updated,{flag:'wx'})
