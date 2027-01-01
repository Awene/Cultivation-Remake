// 核对 R7 美术冻结清单，并逐个解出本轮图包条目。参数为本轮 QA 目录、上一轮的 candidate-r7-art-verify-9a4d6df 目录。
import {readFileSync as read,readdirSync,writeFileSync,existsSync} from 'node:fs'
import {resolve,join} from 'node:path'
import {pathToFileURL} from 'node:url'
import {execFileSync} from 'node:child_process'
import {createHash} from 'node:crypto'
import assert from 'node:assert/strict'
import {painting} from '../cultivation-remake/ui/opening/paintings.mjs'
import {checkArtManifest} from '../cultivation-remake/src/art-packs.mjs'
const [dir,prior]=process.argv.slice(2).map(x=>resolve(x))
for(const name of ['packages.json','tt.sha256','regular.sha256','full.sha256'])
  assert.ok(!existsSync(join(dir,name)),'新建清单仅限新目录。原包复查请用 frozen.mjs。')
const runtime='110f79837c27ef2a5c34a2ff7126f8f0075c5d28'
const base='b492ba58895ee390d9c474e420695aaf247354af', sources=["cb4591fb280e764230e074cdced968b74731eac2","b447e9d58281546fe46596f05f0e340f51daaa94","140ca44b213ca249e8d6504125b6ee8951014e7d","0211dc1533f0ff68a19ff18b2172e1e3c82ab279","983eb16f90c57936a79ee9bea357b1c532d57922"]
const sha=x=>createHash('sha256').update(x).digest('hex')
const git=(...args)=>execFileSync('git',['-c','core.quotePath=false',...args],{encoding:'utf8'}).trim()
const previous=JSON.parse(read(new URL('../qa-rc-candidate-r7-art/packages.json',import.meta.url)))
let head=runtime
for(const ref of sources.slice().reverse()){
  const [parent,other]=git('show','-s','--format=%P',head).split(' ')
  assert.equal(other,ref)
  git('merge-base','--is-ancestor',ref,runtime)
  head=parent
}
assert.equal(head,base)
const diff=(a,b)=>git('diff','--name-only',a,b,'--','extension/cultivation-remake').split('\n')
const release='official/e0e53ec052c64147b3f640abc631619e6f9028769a8a892b401fa69c2df9989a'
const delta=diff(base,runtime)
git('diff','--exit-code',runtime,'HEAD','--','extension/cultivation-remake','extension/art','prototype','lore')
const ui=delta.filter(f=>f.startsWith('extension/cultivation-remake/')).map(f=>f.slice('extension/'.length))
assert.equal(ui.length,10)
const images=new Map(Object.keys(painting).filter(k=>k.startsWith('relic-')).map(k=>['ui/opening/media/'+k+'.webp',sha(read(join('extension/art',painting[k])))]))
assert.equal(images.size,9)
const list=(root,p='')=>readdirSync(join(root,p),{withFileTypes:true}).flatMap(e=>{
  assert.ok(e.isFile()||e.isDirectory())
  return e.isDirectory()?list(root,p+e.name+'/'):[p+e.name]
})
const prefix='cultivation-remake/',packs=join(dir,'packs')
const proof={base,runtime,sources,release,delta,packages:{}}
let master
for(const kind of ['tt','regular','full']){
  const prev=previous.packages[kind],priorList=read(join(prior,kind+'.sha256'),'utf8')
  assert.equal(sha(priorList),prev.sha256)
  const old=new Map(priorList.trimEnd().split('\n').map(line=>[line.slice(66),line.slice(0,64)]))
  assert.equal(old.size,prev.files)
  const root=join(packs,kind),plugin=join(root,prefix)
  const files=new Map(list(root).sort().map(f=>[f,sha(read(join(root,f)))]))
  const sum=[...files].map(([f,s])=>s+'  '+f+'\n').join('')
  const diffs=[...files.keys()].filter(f=>files.get(f)!==old.get(f))
  assert.deepEqual([...old.keys()].filter(f=>!files.has(f)),[])
  assert.deepEqual(diffs,[...ui,prefix+'src/bundled.mjs'].sort())
  assert.equal(files.size,prev.files+1)
  for(const path of ui)assert.equal(files.get(path),sha(read(join('extension',path))))
  const {bundled}=await import(pathToFileURL(join(plugin,'src/bundled.mjs')))
  const {bundled:r7}=await import(pathToFileURL(join(prior,'packs',kind,prefix,'src/bundled.mjs')))
  assert.equal(sha(read(join(prior,'packs',kind,prefix,'src/bundled.mjs'))),prev.bundled)
  assert.equal(bundled.manifest.releaseId,release)
  const {implementation,rulesVersion,contentVersion,files:data,manifestHash}=bundled.manifest
  assert.equal(bundled.artHash,r7.artHash)
  assert.equal(rulesVersion,r7.manifest.rulesVersion)
  assert.equal(contentVersion,r7.manifest.contentVersion)
  assert.notEqual(implementation,r7.manifest.implementation)
  assert.deepEqual(data,r7.manifest.files)
  const ids={rulesVersion,implementation,contentVersion,manifestHash,filesHash:sha(JSON.stringify(data))}
  proof.ids??=ids
  assert.deepEqual(proof.ids,ids)
  const manifest=JSON.parse(read(join(plugin,'data/art-manifest.json')))
  checkArtManifest(manifest)
  assert.equal(bundled.artHash,sha(JSON.stringify(manifest)))
  assert.equal(manifest.packs.length,21)
  master??=manifest.packs
  const paths=new Set()
  for(const [index,pack] of manifest.packs.entries()){
    assert.equal(pack.bundled,kind!=='tt')
    assert.deepEqual({...pack,bundled:false},master[index])
    const content=read(join(packs,'tt/art-packs',pack.file))
    assert.equal(sha(content),pack.sha256)
    for(const {path,offset,bytes} of pack.files){
      const hash=sha(content.subarray(offset,offset+bytes))
      if(pack.bundled)assert.equal(hash,files.get(prefix+path))
      if(!images.has(path))continue
      assert.equal(pack.id,'opening')
      assert.equal(hash,images.get(path))
      assert.ok(!paths.has(path))
      paths.add(path)
    }
  }
  assert.equal(paths.size,9)
  proof.packages[kind]={files:files.size,sha256:sha(sum),bundled:files.get(prefix+'src/bundled.mjs'),artHash:bundled.artHash,
    manifest:sha(JSON.stringify(bundled.manifest)),identical:files.size-diffs.length,changed:diffs}
  writeFileSync(join(dir,kind+'.sha256'),sum,{flag:'wx'})
  console.log(kind,files.size,diffs.length,sha(sum))
}
writeFileSync(join(dir,'packages.json'),JSON.stringify(proof,null,2)+'\n',{flag:'wx'})
