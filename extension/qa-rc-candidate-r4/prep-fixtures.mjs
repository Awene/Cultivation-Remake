// Fresh QA directory only. No native launchers, host profiles or model credentials.
import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {createHash} from 'node:crypto'
import {readFileSync,writeFileSync,mkdirSync,readdirSync,cpSync,existsSync} from 'node:fs'
import {join,resolve} from 'node:path'
const [,,dir,source]=process.argv
const run=(cmd,...args)=>execFileSync(cmd,args,{encoding:'utf8'}).trim()
const read=f=>readFileSync(f,'utf8'),sha=x=>createHash('sha256').update(x).digest('hex')
const root=resolve(dir),out=(path,data)=>writeFileSync(join(root,path),data,{flag:'wx'})
const head='cff849ee0a07b5fcc378079c97bd78b164040916'
const proof=JSON.parse(read('extension/qa-rc-candidate-r3/verification.json'))
assert.equal(run('git','rev-parse',head+'^'),proof.runtime)
run('git','merge-base','--is-ancestor',head,'HEAD')
assert.ok(!existsSync(join(root,'original')))
const getRelease=key=>JSON.parse(read(join(root,'packs',key,'cultivation-remake/src/bundled.mjs')).trim().slice('export const bundled='.length)).manifest.releaseId
const current=getRelease('tt')
assert.ok(/^official\/[a-f0-9]{64}$/.test(current))
assert.equal(current,getRelease('regular'))
assert.equal(current,getRelease('full'))
console.log(current)
for(const [target,rev,qa,extra] of [
 ['original','a7b86364d500ee5021a222e39dc8ead6b6251fc2','qa-persistence',['extension/qa-backup-fixture.mjs']],
 ['audit','83e984ccee75be03f7d3945e556965d0807b0717','qa-persistence-r1',[]],
 ['second',proof.inputs['qa-persistence-r2'],'qa-persistence-r2',[]]]){
 const path=join(root,target),tar=join(root,target+'.tar')
 mkdirSync(path)
 const files=['extension/'+qa,...extra]
 run('git','-c','core.autocrlf=false','archive','--format=tar','--output='+tar,rev,...files)
 run('tar','-xf',tar,'-C',path)
 const entries=run('git','ls-tree','-r',rev,'--',...files).split(/\r?\n/)
 for(const line of entries){
   const [,oid,name]=line.match(/blob (\w+)\t(.+)$/)
   assert.equal(run('git','hash-object','--no-filters',join(path,name)),oid)
 }
 console.log(JSON.stringify({rev,files:entries.length}))
}
const fixture=join(root,'audit/extension/qa-persistence-r1/fixtures.mjs')
const old='official/3d38c594472791fd64e154327b9abda941899db4bf6bf54b78189436aecdf6e6'
assert.equal(read(fixture).split(old).length,2)
writeFileSync(fixture,read(fixture).replace(old,current))
const legacy=join(source,'d-legacy')
for(const [folder,names] of [
  ['r0-seeds',readdirSync(join(legacy,'r0-seeds')).filter(x=>x.endsWith('.json'))],
  ['tt-original',['tt-history.json','tt-reroll.json']]]){
 mkdirSync(join(root,folder))
 for(const name of names){
   const bytes=readFileSync(join(legacy,folder,name))
   if(name==='tt-history.json')assert.equal(sha(bytes),'51ecd94b88c292dc560928a0bb0e80477df790a86ea31f0c40df683468d3042b')
   out(join(folder,name),bytes)
   console.log(JSON.stringify({folder,name,bytes:bytes.length,sha:sha(bytes)}))
 }
}
// Replace only synthetic fixture construction with the exact earlier TT input. No changed assertions.
const q=join(root,'second/extension/qa-persistence-r2')
mkdirSync(join(root,'pinned'),{recursive:true})
if(!existsSync(join(root,'pinned/load.mjs')))cpSync(join(q,'load.mjs'),join(root,'pinned/load.mjs'))
assert.equal(read(join(q,'load.mjs')),read(join(root,'pinned/load.mjs')))
for(const name of ['intent','points','claims']){
 const file=name+'.json',items=JSON.parse(read(join(source,'pinned',file))),text=JSON.stringify(items)
 const ref=proof.realHost.D[name]
 assert.equal(sha(text),ref.inputDigest)
 assert.equal(items.length,ref.cases)
 out('pinned/'+file,text)
 const orig=read(join(q,name+'.mjs'))
 let s=orig
 if(name==='points')s=s.replace(/  const rows=chain[^\n]+\n  changes\.edit\?\.\(rows\)/,'  const rows=pinned.find(x=>x.name===name).rows')
 if(name==='claims')s=s.replace(/  const chat=chain[^\n]+/,'  const chat=pinned.find(x=>x.name===s.name).rows')
 if(name==='intent'){
   const declarations=s.match(/const source=chain[^\n]+\nconst original=[^\n]+\nconst before=last[^\n]+/)[0]
   s=s.replace(declarations,'').replace(" test('intent '",declarations.replace(/const source=chain[^\n]+/,'const source=pinned.find(x=>x.name===name).rows')+"\n test('intent '")
 }
 assert.notEqual(s,orig)
 assert.deepEqual(s.split('\n').filter(l=>l.includes('assert.')),orig.split('\n').filter(l=>l.includes('assert.')))
 const body="import {readFileSync} from 'node:fs'\nconst pinned=JSON.parse(readFileSync(new URL('./"+file+"',import.meta.url)))\n"+s
 out('pinned/'+name+'.mjs',body)
 console.log(JSON.stringify({name,cases:items.length,sha:sha(text)}))
}
