// 在全新 QA 子目录复用提交中的原始固定脚本。只替换冻结包的版本与文件清单，不改用例。
import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {createHash} from 'node:crypto'
import {cpSync,readFileSync,writeFileSync,readdirSync,mkdirSync} from 'node:fs'
import {resolve,join,relative} from 'node:path'

const [,,path,commit]=process.argv
assert(path&&/^[a-f0-9]{40}$/.test(commit),'需要测试工作目录和运行代码的完整 SHA')
const root=resolve(path),job=join(root,'offline'),packs=join(root,'packs')
const git=(...args)=>execFileSync('git',args,{encoding:'utf8',windowsHide:true,maxBuffer:32e6}).trim()
const read=p=>readFileSync(p,'utf8').replaceAll('\r','')
const sha=p=>createHash('sha256').update(p).digest('hex')
const frozen='1e4dd6f7ca3097c94f3a6ea89598dbbea89e96c5'
git('merge-base','--is-ancestor',frozen,commit)
assert.equal(git('diff','--name-only',commit,'HEAD','--','extension/cultivation-remake'),'')
const refs={B:'1b7c6b4dac3c0bb8c11a7660d73a20a42fdafdaa',B3:'557b5f7be1457785385de0de4270816b812ebfea',D:'08cf507acf39563ad701a34eff5de5c4f5c07a7f'}
const manifest=JSON.parse(git('show',frozen+':extension/qa-rc-candidate-r4/packages.json'))
const changed=git('diff','--name-only',frozen,commit,'--','extension/cultivation-remake').split('\n')
const listing={}
let release
for(const name of ['tt','regular','full']){
 const folder=join(packs,name),addon=join(folder,'cultivation-remake')
 const list=readdirSync(folder,{recursive:true,withFileTypes:true}).flatMap(e=>{
  assert(e.isDirectory()||e.isFile())
  return e.isFile()?[relative(folder,join(e.parentPath,e.name)).replaceAll('\\','/')]:[]
 }).sort()
 const bundle=read(join(addon,'src/bundled.mjs')).trim()
 const id=JSON.parse(bundle.slice('export const bundled='.length)).manifest.releaseId
 release??=id
 assert.equal(id,release)
 assert.match(id,/^official\/[a-f0-9]{64}$/)
 for(const f of changed){
   assert.equal(read(join(addon,f.slice('extension/cultivation-remake/'.length))).trim(),git('show',commit+':'+f).replaceAll('\r',''),f)
 }
 const lines=list.map(p=>sha(readFileSync(join(folder,p)))+'  '+p+'\n').join('')
 listing[name]={files:list.length,sha256:sha(lines)}
}
assert.notEqual(manifest.release,release)
mkdirSync(job)
function extract(ref,tag,...files){
 const tar=join(job,tag+'.tar')
 git('-c','core.autocrlf=false','archive','--format=tar','--output='+tar,ref,...files)
 execFileSync('tar',['-xf',tar,'-C',job],{windowsHide:true})
 for(const file of git('ls-tree','-r','--name-only',ref,'--',...files).split('\n'))
  if(file.endsWith('.mjs'))assert.equal(git('hash-object','--no-filters',join(job,file)),git('rev-parse',ref+':'+file))
}
extract(refs.B3,'B3','extension/qa-gameplay')
extract(refs.B,'B',...['cases','fixed','audit','intent'].map(n=>'extension/qa-gameplay-r4/'+n+'.mjs'))
extract(refs.D,'D','extension/qa-persistence-r4')
extract(commit,'runtime','extension/qa-live','prototype/p0/meow.mjs','reference/Normal/Meowssiah-2.1.9-3.json')
cpSync(join(packs,'regular','cultivation-remake'),join(job,'extension/cultivation-remake'),{recursive:true})
const meta=join(job,'extension/qa-rc-candidate-r4')
mkdirSync(meta)
const descriptor=JSON.stringify({runtime:commit,release,packages:listing,refs,changed},null,2)
writeFileSync(join(meta,'packages.json'),descriptor,{flag:'wx'})
const file=join(job,'extension/qa-persistence-r4/prepare.mjs')
const before=read(file)
const pin="export const ref=JSON.parse(git('show',frozen+':extension/qa-rc-candidate-r4/packages.json'))"
assert.equal(before.split(pin).length,2)
writeFileSync(file,before.replace(pin,"export const ref=JSON.parse(readFileSync(new URL('../qa-rc-candidate-r4/packages.json',import.meta.url),'utf8'))"))
console.log(descriptor)
