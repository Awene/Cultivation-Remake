import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {readFileSync,writeFileSync,readdirSync,mkdirSync,cpSync} from 'node:fs'
import {join,resolve} from 'node:path'
import {createHash} from 'node:crypto'
const root=resolve(process.argv[2])
const git=(...args)=>execFileSync('git',args,{encoding:'utf8'}).trim()
const sha=b=>createHash('sha256').update(b).digest('hex')
const proof={},refs={
 'qa-story':'e865570711f87da00876a85bd3fb751ab87489f3',
 'qa-story-r1':'10b2d4b1de9187929d841e1d429b7235d429095a',
 'qa-story-r2':'07e23b4fdd7607d83ce5c59df1cf077fe7558cc0',
 'qa-story-r3':'45cefd6af019452a65d02a52e9d583244127f05f',
 'qa-story-r4':'e5864c141bf472c3018c5f47bf7009b84299f96a'
}
const tests=['disclosure-r5','r4-disclosure','identity','intent-scope','person-evidence']
const template=join(root,'template')
mkdirSync(template)
for(const [dir,rev] of Object.entries(refs)){
 const paths=git('ls-tree','-r','--name-only',rev,'extension/'+dir).split(/\r?\n/).filter(f=>/\.mjs$|\/live.json$|\/r3-results.tsv$/.test(f))
 assert.ok(paths.length)
 const tar=join(root,dir+'.tar')
 git('-c','core.autocrlf=false','archive','--output='+tar,rev,'--',...paths)
 execFileSync('tar',['-xf',tar,'-C',template])
}
for(const k of ['extension/qa-live','reference/Normal/Meowssiah-2.1.9-3.json','prototype/p0/meow.mjs',...tests.map(t=>'extension/'+t+'.test.mjs')])
 cpSync(k,join(template,k),{recursive:true})
cpSync('extension/qa-claims-r4/story.mjs',join(template,'extension/qa-story-r3/r4-disclosure.mjs'))
cpSync('extension/qa-rc-disclosure-r5/siblings.mjs',join(template,'extension/qa-story-r4/siblings.mjs'))
const list=(dir,prefix='')=>readdirSync(dir,{withFileTypes:true}).flatMap(d=>{
 assert.ok(d.isFile()||d.isDirectory())
 return d.isFile()?[prefix+d.name]:list(join(dir,d.name),prefix+d.name+'/')
})
for(const kind of ['tt','regular','full']){
 const pack=join(root,'packs',kind),source=join(pack,'cultivation-remake')
 const files=list(pack).sort(),digest=sha(files.map(f=>sha(readFileSync(join(pack,f)))+'  '+f+'\n').join(''))
 const file='lib/memory/disclosure.mjs',code=readFileSync(join(source,file))
 assert.deepEqual(code,readFileSync('prototype/memory/disclosure.mjs'))
 assert.deepEqual(code,readFileSync('extension/cultivation-remake/'+file))
 const raw=readFileSync(join(source,'src/bundled.mjs'),'utf8')
 const manifest=JSON.parse(raw.trim().slice('export const bundled='.length)).manifest
 proof[kind]={files:files.length,digest,disclosure:sha(code),release:manifest.releaseId}
 const lab=join(root,'tests-'+kind)
 cpSync(template,lab,{recursive:true})
 cpSync(source,join(lab,'extension/cultivation-remake'),{recursive:true})
 for(const folder of ['memory','npc'])cpSync(join(source,'lib',folder),join(lab,'prototype',folder),{recursive:true})
 console.log(kind,proof[kind])
}
assert.equal(new Set(Object.values(proof).map(p=>p.release)).size,1)
writeFileSync(join(root,'packages.json'),JSON.stringify(proof,null,2)+'\n',{flag:'wx'})
