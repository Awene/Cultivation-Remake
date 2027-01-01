import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {readFileSync,readdirSync,writeFileSync} from 'node:fs'
import {join,resolve} from 'node:path'
import {execFileSync} from 'node:child_process'
const [,,dir,op]=process.argv
const packs=resolve(dir,'packs'),source=resolve(dir,'checkout')
const sha=b=>createHash('sha256').update(b).digest('hex')
const read=f=>readFileSync(f,'utf8')
const release='official/374f327d3034e418cec9a3a0fa4f29c4b355b726444f4745662f726af65bd60b'
const head='5ce254d714197b405e6234c0445d1e58bd292199'
const git=(...args)=>execFileSync('git',args,{cwd:source,encoding:'utf8'}).trim()
assert.equal(git('rev-parse','HEAD'),head)
const base='8bc2794958c1a7983da0ee02f8e5213830a42bca'
const sources=['4599dd18d624848eb2ff24232f909569470d8cfc','1d90981a5b4bffcd54029fe9459c5f38e333bb50','b8ff5ed6fc0e52065498a62e2efc94358bdd5258','b61eaf3dd848186fec57024dca970352d0410fa7','d5ef53910db36ae3231144be7b7b8743c5ed49ee']
const shared=['slice-session','turn-requirements'].map(s=>'extension/cultivation-remake/src/'+s+'.mjs')
const additions=(ref,file)=>git('diff','--unified=0',base,ref,'--',file).split('\n').filter(s=>/^\+[^+]/.test(s))
assert.equal(git('rev-parse',head+'~5'),base)
for(const [n,ref] of sources.entries()){
 assert.equal(git('rev-parse',head+'~'+(4-n)+'^2'),ref)
 git('merge-base','--is-ancestor',base,ref)
 git('merge-base','--is-ancestor',ref,head)
 const files=git('-c','core.quotepath=false','diff','--name-only',base,ref).split(/\r?\n/)
 git('diff','--exit-code',ref,head,'--',...files.filter(f=>!shared.includes(f)))
}
for(const f of shared)assert.deepEqual(additions(head,f).sort(),sources.flatMap(ref=>additions(ref,f)).sort(),f)
assert.doesNotMatch(git('diff','--name-only',base,head),/\/art\/|\.(png|webp|jpg|jpeg)$/mi)

const changed=git('diff','--name-only','cff849e',head,'--','extension/cultivation-remake').split(/\r?\n/)
const prior=JSON.parse(read(new URL('../qa-rc-candidate-r3/verification.json',import.meta.url)))
const list=(dir,path='')=>readdirSync(dir,{withFileTypes:true}).flatMap(f=>{
 assert.ok(f.isFile()||f.isDirectory())
 return f.isFile()?[path+f.name]:list(join(dir,f.name),path+f.name+'/')
})
const proof={runtime:head,release,base,sources,changed,packages:{}}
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
