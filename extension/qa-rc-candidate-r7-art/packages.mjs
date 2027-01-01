// 核对 R7 冻结清单，并逐个解出本轮图包条目。参数为本轮 QA 目录、上一轮的 rc-5ce254d 目录。
import {readFileSync as read,readdirSync,writeFileSync} from 'node:fs'
import {resolve,join} from 'node:path'
import {pathToFileURL} from 'node:url'
import {execFileSync} from 'node:child_process'
import {createHash} from 'node:crypto'
import assert from 'node:assert/strict'
import {painting} from '../cultivation-remake/ui/opening/paintings.mjs'
import {checkArtManifest} from '../cultivation-remake/src/art-packs.mjs'
const [dir,prior]=process.argv.slice(2).map(x=>resolve(x))
const runtime='ffa5f1411b658253196425db930bb90761bc4672'
const merge='fccb588d254f62b674f4a24998633715dc934c28',base='9a4d6dfe5d55f2e4673d2f259223e950dfc72cbf',art='cb701c888b8b73430a28bcbfc5aea97c0dfd6278'
const sha=x=>createHash('sha256').update(x).digest('hex')
const git=(...args)=>execFileSync('git',['-c','core.quotePath=false',...args],{encoding:'utf8'}).trim()
const previous=JSON.parse(read(new URL('../qa-rc-candidate-r7/packages.json',import.meta.url)))
const parents=git('show','-s','--format=%P',merge)
assert.equal(parents,base+' '+art)
assert.equal(git('show','-s','--format=%P',runtime),merge)
for(const commit of [previous.runtime,...previous.sources,art])git('merge-base','--is-ancestor',commit,runtime)
const diff=(a,b)=>git('diff','--name-only',a,b).split('\n')
const approved=diff(base,merge)
assert.deepEqual(approved,diff(art+'^',art))
assert.equal(approved.length,18)
git('diff','--exit-code',art,merge,'--',...approved)
const integration=diff(merge,runtime)
assert.deepEqual(integration,['style.css','ui/opening/relics.css','ui/opening/relics.mjs'].map(f=>'extension/cultivation-remake/'+f))
const delta=diff(base,runtime)
git('diff','--exit-code',runtime,'HEAD','--','extension/cultivation-remake','extension/art','prototype','lore')
const ui=delta.filter(f=>f.startsWith('extension/cultivation-remake/')).map(f=>f.slice('extension/'.length))
assert.equal(ui.length,9)
const images=new Map(Object.keys(painting).filter(k=>k.startsWith('relic-')).map(k=>['ui/opening/media/'+k+'.webp',sha(read(join('extension/art',painting[k])))]))
assert.equal(images.size,9)
const list=(root,p='')=>readdirSync(join(root,p),{withFileTypes:true}).flatMap(e=>{
  assert.ok(e.isFile()||e.isDirectory())
  return e.isDirectory()?list(root,p+e.name+'/'):[p+e.name]
})
const prefix='cultivation-remake/',packs=join(dir,'packs')
const proof={base,runtime,merge,art,release:previous.release,delta,integration,packages:{}}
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
  assert.deepEqual(diffs,[...ui,...[...images.keys()].map(x=>prefix+x),prefix+'src/bundled.mjs',prefix+'data/art-manifest.json',...kind==='tt'?['art-packs/opening.rart']:[]].sort())
  assert.equal(files.size,prev.files+11)
  for(const path of ui)assert.equal(files.get(path),sha(read(join('extension',path))))
  const {bundled}=await import(pathToFileURL(join(plugin,'src/bundled.mjs')))
  const {bundled:r7}=await import(pathToFileURL(join(prior,'packs',kind,prefix,'src/bundled.mjs')))
  assert.equal(sha(read(join(prior,'packs',kind,prefix,'src/bundled.mjs'))),prev.bundled)
  assert.equal(bundled.manifest.releaseId,previous.release)
  assert.equal(sha(JSON.stringify(bundled.manifest)),prev.manifest)
  assert.notEqual(r7.artHash,bundled.artHash)
  assert.deepEqual({...bundled,artHash:r7.artHash},r7)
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
    manifest:prev.manifest,identical:files.size-diffs.length,changed:diffs}
  writeFileSync(join(dir,kind+'.sha256'),sum)
  console.log(kind,files.size,diffs.length,sha(sum))
}
writeFileSync(join(dir,'packages.json'),JSON.stringify(proof,null,2)+'\n')
