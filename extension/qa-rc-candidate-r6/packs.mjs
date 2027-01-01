import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {readFileSync,readdirSync,writeFileSync} from 'node:fs'
import {join,resolve} from 'node:path'
import {execFileSync} from 'node:child_process'
const [,,dir,op]=process.argv
const packs=resolve(dir,'packs'),source=resolve(dir,'checkout')
const sha=b=>createHash('sha256').update(b).digest('hex')
const read=f=>readFileSync(f,'utf8')
const release='official/35f169b91ed0604f5353fe513eeb5c080764859aafae37e1f83e24512ff169b4'
const head='cb80bae92014a4681be05bf892f2b1a84382af82'
const git=(...args)=>execFileSync('git',args,{cwd:source,encoding:'utf8'}).trim()
assert.equal(git('rev-parse','HEAD'),head)
const base='b66e644f9f4e8a1e1ce941f6a6a55c634ca5927e'
const sources=['a72356cf366c097d2d2be2fbb32f40e667c0da61','c962dc5aa2de96c0d1b9c12b64b8ff05203ad882']
assert.equal(git('rev-parse',head+'^1^1'),base)
assert.equal(git('rev-parse',head+'^1^2'),sources[0])
assert.equal(git('rev-parse',head+'^2'),sources[1])
for(const ref of sources){
 git('merge-base','--is-ancestor',base,ref)
 git('merge-base','--is-ancestor',ref,head)
 const files=git('-c','core.quotepath=false','diff','--name-only',base,ref).split(/\r?\n/)
 git('diff','--exit-code',ref,head,'--',...files)
}
const changed=git('diff','--name-only','cff849e',head,'--','extension/cultivation-remake').split(/\r?\n/)
const prior=JSON.parse(read(new URL('../qa-rc-candidate-r3/verification.json',import.meta.url)))
const list=(dir,path='')=>readdirSync(dir,{withFileTypes:true}).flatMap(f=>{
 assert.ok(f.isFile()||f.isDirectory())
 return f.isFile()?[path+f.name]:list(join(dir,f.name),path+f.name+'/')
})
const proof={runtime:head,release,changed,packages:{}}
const prefix='cultivation-remake/'
const load=(key,path)=>JSON.parse(read(join(packs,key,prefix,path)))
const master=load('tt','data/art-manifest.json')
for(const key of ['tt','regular','full']){
 const root=join(packs,key),files=list(root).sort(),lookup=new Map()
 const art=load(key,'data/art-manifest.json')
 assert.equal(art.packs.length,21)
 for(const file of files)lookup.set(file,sha(readFileSync(join(root,file))))
 const sum=files.map(f=>lookup.get(f)+'  '+f+'\n').join('')
 const raw=read(join(root,prefix,'src/bundled.mjs')).trim()
 const manifest=JSON.parse(raw.slice('export const bundled='.length)).manifest
 assert.equal(manifest.releaseId,release)
 const ref=prior.deliveries[key]
 for(const f of changed){
   const rel=f.slice('extension/'.length)
   assert.equal(lookup.get(rel),sha(readFileSync(join(source,f))),f)
 }
 const paths=new Set()
 for(const [i,group] of art.packs.entries()){
    assert.equal(group.bundled,key!=='tt')
    assert.deepEqual({...group,bundled:false},master.packs[i])
    const data=readFileSync(join(packs,'tt/art-packs',group.file))
    assert.equal(sha(data),group.sha256)
    for(const {path,offset,bytes} of group.files){
      paths.add(path)
      if(group.bundled)assert.equal(sha(data.subarray(offset,offset+bytes)),lookup.get(prefix+path),path)
    }
 }
 const artFiles=files.filter(f=>f.startsWith('art-packs/')).length
 const tiles=files.filter(f=>/\/(?:凡界瓦片|风物|潮海)\/[^/]+\.webp$/.test(f)).length
 assert.equal(artFiles,ref.art);assert.equal(tiles,ref.tiles);assert.equal(paths.size,ref.artFiles)
 const added=git('diff','--diff-filter=A','--name-only','cff849e',head,'--','extension/cultivation-remake').split(/\r?\n/).length
 assert.equal(files.length,ref.files+added)
 proof.packages[key]={files:files.length,artFiles,tiles,sha256:sha(sum),bundled:lookup.get(prefix+'src/bundled.mjs'),manifest:sha(JSON.stringify(manifest))}
 console.log(key,files.length,sha(sum))
 if(op==='create')writeFileSync(join(dir,key+'.sha256'),sum,{flag:'wx'})
}
const txt=JSON.stringify(proof,null,2)+'\n'
if(op==='create')writeFileSync(join(dir,'packages.json'),txt,{flag:'wx'})
else assert.deepEqual(proof,JSON.parse(read(new URL('./packages.json',import.meta.url))))
