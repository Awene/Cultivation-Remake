// Usage: node extension/qa-rc-facts-r8/prepare.mjs <fresh directory> <built regular>
import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {createHash} from 'node:crypto'
import {existsSync,mkdirSync,readFileSync,readdirSync,symlinkSync,writeFileSync} from 'node:fs'
import {join,resolve,dirname} from 'node:path'
const base='9a4d6dfe5d55f2e4673d2f259223e950dfc72cbf',qa='983eb16f90c57936a79ee9bea357b1c532d57922'
const dir=resolve(process.argv[2]),root=resolve(process.argv[3])
assert.ok(!existsSync(dir))
const list=(folder,p='')=>readdirSync(folder,{withFileTypes:true}).flatMap(f=>{
  assert.ok(f.isFile()||f.isDirectory())
  return f.isFile()?[p+f.name]:list(join(folder,f.name),p+f.name+'/')
})
const sha=x=>createHash('sha256').update(x).digest('hex')
const files=list(root).sort()
const sha256=sha(files.map(f=>sha(readFileSync(join(root,f)))+'  '+f+'\n').join(''))
const read=file=>readFileSync(file,'utf8').replace(/\r\n/g,'\n')
for(const file of ['turn-facts','fact-audience','gu-receipts','elapsed-claims','slice-session']){
  const part='cultivation-remake/src/'+file+'.mjs'
  assert.equal(read(join(root,part))===read(join('extension',part)),true,file)
}
const pkg={packages:{regular:{files:files.length,sha256}}}
const add=(part,buf)=>{
  const file=join(dir,part)
  mkdirSync(dirname(file),{recursive:true})
  writeFileSync(file,buf,{flag:'wx'})
}
function extract(ref,folder,names){
  for(const name of names.split(' ')){
    const part=folder+'/'+name
    add(part,execFileSync('git',['show',ref+':'+part],{windowsHide:true,maxBuffer:32000000}))
  }
}
extract(base,'extension/qa-live','fixtures.mjs cases.mjs private.mjs')
extract(base,'prototype/p0','meow.mjs')
extract(base,'reference/Normal','Meowssiah-2.1.9-3.json')
extract('557b5f7be1457785385de0de4270816b812ebfea','extension/qa-gameplay','host.mjs r2-field.mjs')
extract('1b7c6b4dac3c0bb8c11a7660d73a20a42fdafdaa','extension/qa-gameplay-r4','cases.mjs')
extract('b24f30229ca614a312526c415be55d2c766ab0b9','extension/qa-gameplay-r5','scenes.mjs natural.ndjson')
extract('d33dfa9cadac3eff2a564833789b0202b4d950ba','extension/qa-gameplay-r6','cases.mjs natural.ndjson')
extract(qa,'extension/qa-gameplay-r7','cases.mjs natural.ndjson probes.json controls.mjs')
add('extension/qa-rc-candidate-r4/packages.json',JSON.stringify(pkg))
symlinkSync(join(root,'cultivation-remake'),join(dir,'extension/cultivation-remake'),'junction')
console.log(pkg)
