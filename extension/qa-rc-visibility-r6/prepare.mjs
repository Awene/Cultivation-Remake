import fs from 'node:fs'
import {join,resolve} from 'node:path'
import {execFileSync} from 'node:child_process'
import {createHash} from 'node:crypto'
import assert from 'node:assert/strict'

const root=resolve(process.argv[2])
const versions=['45cefd6af019452a65d02a52e9d583244127f05f','e5864c141bf472c3018c5f47bf7009b84299f96a','b3a10b9c608c5edee125c18c9ea057ac7c141eaf']
const original=(v,f)=>execFileSync('git',['show',v+':'+f],{maxBuffer:16*1024*1024})
const sha=b=>createHash('sha256').update(b).digest('hex')
const hash=f=>sha(fs.readFileSync(f))
function files(d,p=''){
  return fs.readdirSync(d,{withFileTypes:true}).flatMap(f=>{
    assert.ok(f.isFile()||f.isDirectory())
    return f.isFile()?[p+f.name]:files(join(d,f.name),p+f.name+'/')
  })
}
const artifacts={}
const local=process.argv.includes('--source')
for(const k of local?['source']:['tt','regular','full']){
  const folder=join(root,'packs',k),dest=join(root,'run-'+k)
  const product='extension/cultivation-remake'
  const pkg=local?product:join(folder,'cultivation-remake')
  if(!local){
    const list=files(folder).sort()
    const digest=sha(list.map(f=>hash(join(folder,f))+'  '+f+'\n').join(''))
    const release=JSON.parse(fs.readFileSync(join(pkg,'src/bundled.mjs'),'utf8').trim().slice('export const bundled='.length)).manifest.releaseId
    const modules={}
    for(const f of ['src/scene-visibility.mjs','src/slice-session.mjs','lib/memory/disclosure.mjs']){
      modules[f]=hash(join(pkg,f))
      assert.equal(modules[f],hash(join(product,f)))
      if(f.startsWith('lib/'))assert.equal(modules[f],hash('prototype/'+f.slice(4)))
    }
    if(artifacts.tt)assert.equal(release,artifacts.tt.release)
    artifacts[k]={release,modules,count:list.length,sha256:digest}
    console.log(k,list.length,digest,release)
  }
  fs.mkdirSync(dest)
  const cp=(from,to=from)=>fs.cpSync(from,join(dest,to),{recursive:true,errorOnExist:true,force:false})
  for(const d of ['src','lib','data','ui'])cp(join(pkg,d),product+'/'+d)
  // 旧断言按 prototype 相对路径导入。使用包内同一份模块，另补测试用备份工装和原始地志。
  for(const d of ['memory','npc'])cp(join(pkg,'lib',d),'prototype/'+d)
  for(const f of ['extension/qa-backup-fixture.mjs','prototype/world/yaml-lite.mjs','lore/fanjie','extension/qa-live','extension/qa-rc-visibility-r6/compare.mjs','prototype/p0/meow.mjs',
    'reference/Normal/Meowssiah-2.1.9-3.json',...['visibility-r6','relics','relic-battle','relic-furnace','disclosure-r5','r4-disclosure','memory'].map(s=>'extension/'+s+'.test.mjs')])cp(f)
  for(const [i,keys] of [
    ['host.mjs','live.json'],['evidence.mjs','live.json'],['stories.mjs','fixed.mjs','replay.mjs','budget.mjs','observed.json','fixed.json','replay.json']
  ].entries()){
    const p='extension/qa-story-r'+(i+3)
    fs.mkdirSync(join(dest,p))
    for(const key of keys)fs.writeFileSync(join(dest,p,key),original(versions[i],p+'/'+key))
  }
}
if(!local)fs.writeFileSync(join(root,'packages.json'),JSON.stringify(artifacts,null,2)+'\n')
