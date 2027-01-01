import fs from 'node:fs'
import {join,resolve} from 'node:path'
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {execFileSync} from 'node:child_process'
const freeze='110f79837c27ef2a5c34a2ff7126f8f0075c5d28'
const base='45cefd6af019452a65d02a52e9d583244127f05f'
const run=(...args)=>execFileSync('git',args,{encoding:'utf8'})
const [input,out]=process.argv.slice(2).map(x=>resolve(x))
assert.ok(!out.startsWith(input)&&!out.startsWith(process.cwd())&&!fs.existsSync(out))
const proof=JSON.parse(fs.readFileSync('extension/qa-story-r8/manifest.json'))
assert.equal(freeze,proof.runtime)
run('diff','--exit-code',proof.runtime,'--','extension/cultivation-remake','extension/qa-live','prototype/p0')
const hash=b=>createHash('sha256').update(b).digest('hex')
const list=(d,p='')=>fs.readdirSync(d,{withFileTypes:true}).flatMap(f=>{
  assert.ok(f.isFile()||f.isDirectory())
  return f.isFile()?[p+f.name]:list(join(d,f.name),p+f.name+'/')
})
for(const sha of proof.sources)run('merge-base','--is-ancestor',sha,proof.runtime)
fs.mkdirSync(out)
for(const [kind,count] of [['tt',890],['regular',869],['full',6264]]){
  const d=join(input,kind),all=list(d).sort(),checks=proof.packages[kind]
  const digest=hash(all.map(f=>hash(fs.readFileSync(join(d,f)))+'  '+f+'\n').join(''))
  assert.equal(digest,checks.sha256)
  assert.equal(all.length,count);assert.equal(checks.files,count)
  const bundle=fs.readFileSync(join(d,'cultivation-remake/src/bundled.mjs'),'utf8').trim()
  assert.equal(JSON.parse(bundle.slice('export const bundled='.length)).manifest.releaseId,proof.release)
  for(const f of proof.delta){
    const raw=fs.readFileSync(join(d,f.slice(10))),local=fs.readFileSync(f)
    if(/\/ui\/status\/book\/volume\.(css|js)$/.test(f))assert.equal(raw.toString().replaceAll('\r\n','\n'),local.toString().replaceAll('\r\n','\n'),f)
    else assert.ok(raw.equals(local),f)
  }
  console.log(kind,count,digest,proof.release)
}
const src=join(input,'tt/cultivation-remake')
const cp=(a,b=a)=>fs.cpSync(a,join(out,b),{recursive:true,force:false,errorOnExist:true})
cp(src,'extension/cultivation-remake')
for(const f of list(src))assert.ok(fs.readFileSync(join(src,f)).equals(fs.readFileSync(join(out,'extension/cultivation-remake',f))))
for(const f of ['extension/qa-live','extension/visibility-r6.test.mjs','extension/relics.test.mjs','extension/relic-battle.test.mjs','extension/relic-furnace.test.mjs','prototype/p0/meow.mjs','reference/Normal/Meowssiah-2.1.9-3.json','extension/qa-story-r8','extension/identity-r7.test.mjs','extension/identity-r8.test.mjs'])cp(f)
for(const f of ['host.mjs','live.json']){
  const dest=join(out,'extension/qa-story-r3',f)
  fs.mkdirSync(join(dest,'..'),{recursive:true})
  let src=run('show',base+':extension/qa-story-r3/'+f)
  // 旧观察器遇到非 JSON 工具参数会先于产品抛错。观察跳过该条，原响应原封不动传给产品。
  if(f==='host.mjs'){
    const hook='const a=JSON.parse(c.function.arguments)'
    assert.ok(src.includes(hook))
    src=src.replace(hook,'let a;try{a=JSON.parse(c.function.arguments)}catch{continue}')
  }
  fs.writeFileSync(dest,src)
}

assert.equal(proof.runtime,'110f79837c27ef2a5c34a2ff7126f8f0075c5d28')
assert.equal(proof.release,'official/e0e53ec052c64147b3f640abc631619e6f9028769a8a892b401fa69c2df9989a')
const past='e5864c141bf472c3018c5f47bf7009b84299f96a'
for(const key of ['evidence.mjs','live.json']){
  const f='extension/qa-story-r4/'+key
  fs.mkdirSync(join(out,'extension/qa-story-r4'),{recursive:true})
  fs.writeFileSync(join(out,f),run('show',past+':'+f))
}

const mixed=JSON.parse(fs.readFileSync(join(input,'..','r7-input.json')))[0]
assert.equal(mixed.name,'mixed')
fs.writeFileSync(join(out,'extension/qa-story-r8/mixed.json'),JSON.stringify([mixed]))
const qa6='903f84f0e5416cedbdc1ed8de2038ba173dcb17e'
fs.mkdirSync(join(out,'extension/qa-story-r6'),{recursive:true})
fs.writeFileSync(join(out,'extension/qa-story-r6/budget.mjs'),"export * from '../qa-story-r8/budget.mjs'\n")
for(const file of ['stream.mjs','stories.mjs']){
  const f='extension/qa-story-r6/'+file
  fs.mkdirSync(join(out,'extension/qa-story-r6'),{recursive:true})
  fs.writeFileSync(join(out,f),run('show',qa6+':'+f))
}
