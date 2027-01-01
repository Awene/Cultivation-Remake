import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {createHash} from 'node:crypto'
import {cpSync,existsSync,readFileSync,readdirSync} from 'node:fs'
import {resolve,join} from 'node:path'
const revision='f9dc9cea843eb7d0fb6f6ffd065b053b0b3825fa'
const release='official/a4f96ca52243ab7568ef87513e93c20e9331e3ff667719ab8ebc799a6bf90ff9'
execFileSync('git',['merge-base','--is-ancestor',revision,'HEAD'])
execFileSync('git',['diff','--exit-code',revision,'--','extension/cultivation-remake','extension/qa-gameplay-r7','extension/qa-rc-facts-r8'])
const base=resolve(process.env.B9_LAB),root=resolve(process.env.REMAKE_B_PACK),dir=join(base,'f')
assert.equal(root,join(base,'regular'))
const list=(folder,p='')=>readdirSync(folder,{withFileTypes:true}).flatMap(f=>{
  assert.ok(f.isFile()||f.isDirectory())
  return f.isFile()?[p+f.name]:list(join(folder,f.name),p+f.name+'/')
})
const digest=bytes=>createHash('sha256').update(bytes).digest('hex')
function check(folder){
 const files=list(folder).sort()
 assert.equal(files.length,870)
 const hash=digest(files.map(n=>digest(readFileSync(join(folder,n)))+'  '+n+'\n').join(''))
 assert.equal(hash,'046d231a2dc0b5dc830d8f0ea6225b2ec21c51ea99d5bb3abf31ce6958487013')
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
