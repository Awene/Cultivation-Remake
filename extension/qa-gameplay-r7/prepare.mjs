// From the QA branch root. One private regular pack; only the pinned fixture files, never a Tavern profile.
import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {createHash} from 'node:crypto'
import {cpSync,existsSync,mkdirSync,readFileSync,readdirSync,symlinkSync,writeFileSync} from 'node:fs'
import {join,resolve,dirname} from 'node:path'
const frozen='9a4d6dfe5d55f2e4673d2f259223e950dfc72cbf',runtime='5ce254d714197b405e6234c0445d1e58bd292199'
const proof=JSON.parse(readFileSync(new URL('../qa-rc-candidate-r7/packages.json',import.meta.url)))
const git=(...args)=>execFileSync('git',args,{windowsHide:true,maxBuffer:32000000})
const text=(...args)=>git(...args).toString().trim()
assert.equal(proof.runtime,runtime)
assert.equal(text('rev-parse',frozen+'^'),runtime)
git('merge-base','--is-ancestor',frozen,'HEAD')
assert.equal(text('diff','--name-only',runtime,'HEAD','--','extension/cultivation-remake'),'')
const lab=resolve(process.env.B7_LAB),root=join(lab,'regular'),work=join(lab,'f')
const reuse=process.argv[2]==='--reuse'
if(!reuse){
 assert.ok(!existsSync(work)&&!existsSync(root))
 cpSync(resolve(process.argv[2],'regular'),root,{recursive:true,errorOnExist:true,force:false})
}
const list=(dir,p='')=>readdirSync(dir,{withFileTypes:true}).flatMap(f=>{
 assert.ok(f.isFile()||f.isDirectory())
 return f.isFile()?[p+f.name]:list(join(dir,f.name),p+f.name+'/')
})
const sha=x=>createHash('sha256').update(x).digest('hex')
const files=list(root).sort(),hash=sha(files.map(f=>sha(readFileSync(join(root,f)))+'  '+f+'\n').join(''))
assert.equal(files.length,proof.packages.regular.files)
assert.equal(hash,proof.packages.regular.sha256)
const bundle=readFileSync(join(root,'cultivation-remake/src/bundled.mjs'),'utf8').trim()
assert.equal(JSON.parse(bundle.slice('export const bundled='.length)).manifest.releaseId,proof.release)
const add=(rel,b)=>{
 const file=join(work,rel)
 if(reuse)return assert.ok(readFileSync(file).equals(Buffer.from(b)))
 mkdirSync(dirname(file),{recursive:true});writeFileSync(file,b,{flag:'wx'})
}
function extract(ref,dir,names){
 for(const n of names.split(' ')){
   const f=dir+'/'+n
   add(f,git('show',ref+':'+f))
   assert.equal(text('hash-object','--no-filters',join(work,f)),text('rev-parse',ref+':'+f))
 }
}
extract(runtime,'extension/qa-live','fixtures.mjs cases.mjs private.mjs')
extract(runtime,'prototype/p0','meow.mjs')
extract(runtime,'reference/Normal','Meowssiah-2.1.9-3.json')
extract('557b5f7be1457785385de0de4270816b812ebfea','extension/qa-gameplay','host.mjs r2-field.mjs')
extract('1b7c6b4dac3c0bb8c11a7660d73a20a42fdafdaa','extension/qa-gameplay-r4','cases.mjs')
extract('b24f30229ca614a312526c415be55d2c766ab0b9','extension/qa-gameplay-r5','scenes.mjs natural.ndjson')
extract('d33dfa9cadac3eff2a564833789b0202b4d950ba','extension/qa-gameplay-r6','cases.mjs natural.ndjson')
add('extension/qa-rc-candidate-r4/packages.json',JSON.stringify(proof))
if(!reuse)symlinkSync(join(root,'cultivation-remake'),join(work,'extension/cultivation-remake'),'junction')
console.log({runtime,frozen,hash,files:files.length,release:proof.release})
