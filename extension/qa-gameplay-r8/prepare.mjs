import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {createHash} from 'node:crypto'
import {cpSync,existsSync,readFileSync,readdirSync} from 'node:fs'
import {resolve,join} from 'node:path'
const revision='110f79837c27ef2a5c34a2ff7126f8f0075c5d28'
const release='official/e0e53ec052c64147b3f640abc631619e6f9028769a8a892b401fa69c2df9989a'
execFileSync('git',['merge-base','--is-ancestor',revision,'HEAD'])
execFileSync('git',['diff','--exit-code',revision,'--','extension/cultivation-remake','extension/qa-gameplay-r7','extension/qa-rc-facts-r8'])
const base=resolve(process.env.B8_LAB),root=resolve(process.env.REMAKE_B_PACK),dir=join(base,'f')
assert.equal(root,join(base,'regular'))
const list=(folder,p='')=>readdirSync(folder,{withFileTypes:true}).flatMap(f=>{
  assert.ok(f.isFile()||f.isDirectory())
  return f.isFile()?[p+f.name]:list(join(folder,f.name),p+f.name+'/')
})
const digest=bytes=>createHash('sha256').update(bytes).digest('hex')
function check(folder){
 const files=list(folder).sort()
 assert.equal(files.length,869)
 const hash=digest(files.map(n=>digest(readFileSync(join(folder,n)))+'  '+n+'\n').join(''))
 assert.equal(hash,'40e3a90894f72b52be5f963e2c8b7b94c9a8ee3543bb1bb39c4951388bfa7c06')
 const blob=readFileSync(join(folder,'cultivation-remake/src/bundled.mjs'),'utf8')
 assert.equal(JSON.parse(blob.slice('export const bundled='.length)).manifest.releaseId,release)
 console.log(revision,release,files.length,hash)
}
if(process.argv[2]==='--check'){check(root)}else{
 assert.ok(!existsSync(root)&&!existsSync(dir))
 const src=join(resolve(process.argv[2]),'regular')
 check(src)
 cpSync(src,root,{recursive:true,errorOnExist:true,force:false})
 check(root)
 execFileSync(process.execPath,['extension/qa-rc-facts-r8/prepare.mjs',dir,root],{stdio:'inherit'})
}
