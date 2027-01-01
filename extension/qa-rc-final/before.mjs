// 用原始 R9 常规包复现首次偏差。只给旧 QA 脚本定位相同夹具，不加载最终候选实现。
import {execFileSync} from 'node:child_process'
import {readFileSync} from 'node:fs'
import {join,resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import {registerHooks} from 'node:module'
import assert from 'node:assert/strict'
globalThis.fetch=()=>assert.fail('offline')
const root=resolve(process.argv[2]),fixtures=join(root,'fixtures/extension')
process.env.REMAKE_B_PACK=join(root,'packs/regular')
process.env.REMAKE_B_FIXTURES=join(fixtures,'qa-gameplay')
const data='extension/qa-gameplay-r9/'
const exact=(f,sha)=>assert.equal(readFileSync(f,'utf8').replaceAll('\r',''),execFileSync('git',['show',sha],{encoding:'utf8'}))
for(const file of ['natural.ndjson','cross-floor.mjs','cross-floor.json','read.mjs'])
 exact(data+file,'d6d1294e30c04ac3558d880f17962c917716e5ff:'+data+file)
exact(join(fixtures,'qa-gameplay/host.mjs'),'557b5f7be1457785385de0de4270816b812ebfea:extension/qa-gameplay/host.mjs')
exact(join(fixtures,'qa-gameplay-r7/cases.mjs'),'983eb16f90c57936a79ee9bea357b1c532d57922:extension/qa-gameplay-r7/cases.mjs')
const release=JSON.parse(readFileSync('extension/qa-rc-candidate-r9/packages.json')).release
const load=f=>import(pathToFileURL(resolve(f)))
assert.equal((await load(join(process.env.REMAKE_B_PACK,'cultivation-remake/src/bundled.mjs'))).bundled.manifest.releaseId,release)
registerHooks({resolve(s,c,next){
 if(s==='../qa-gameplay-r7/cases.mjs')return {url:pathToFileURL(join(fixtures,'qa-gameplay-r7/cases.mjs')).href,shortCircuit:true}
 return next(s,c)
}})
const original=process.argv.splice(2)
await load(data+'cross-floor.mjs')
process.argv.push(...original)
const out=execFileSync(process.execPath,['extension/qa-rc-gu-final/replay.mjs',data,'--baseline'],{encoding:'utf8'})
assert.match(out,/gu original handoff denied/)
assert.match(out,/bind original first call denied/)
process.stdout.write(out)
