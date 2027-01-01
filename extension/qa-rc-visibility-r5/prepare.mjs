import fs from 'node:fs'
import assert from 'node:assert/strict'
import {join,resolve} from 'node:path'
import {execFileSync} from 'node:child_process'
import {createHash} from 'node:crypto'
const base=resolve(process.argv[2])
const version3='45cefd6af019452a65d02a52e9d583244127f05f',version4='e5864c141bf472c3018c5f47bf7009b84299f96a'
const original=(v,f)=>execFileSync('git',['show',v+':extension/qa-story-r'+(v===version3?'3':'4')+'/'+f],{maxBuffer:16*1024*1024})
const hash=f=>createHash('sha256').update(fs.readFileSync(f)).digest('hex')
const files=(d,p='')=>fs.readdirSync(d,{withFileTypes:true}).flatMap(f=>{
  assert.ok(f.isFile()||f.isDirectory())
  return f.isFile()?[p+f.name]:files(join(d,f.name),p+f.name+'/')
})
const report={}
for(const [k,n] of [['tt',870],['regular',849],['full',6244]]){
  const dest=join(base,'run-'+k)
  assert.ok(!fs.existsSync(dest))
  const folder=join(base,'packs',k)
  const list=files(folder).sort()
  assert.equal(list.length,n)
  const sha256=createHash('sha256').update(list.map(f=>hash(join(folder,f))+'  '+f+'\n').join('')).digest('hex')
  const product='cultivation-remake'
  const pkg=join(folder,product)
  const bundled=fs.readFileSync(join(pkg,'src/bundled.mjs'),'utf8')
  const release=JSON.parse(bundled.trim().slice('export const bundled='.length)).manifest.releaseId
  const modules={}
  for(const f of ['src/identity.mjs','src/slice-session.mjs','lib/npc/evidence.mjs','lib/npc/absence.mjs']){
    modules[f]=hash(join(pkg,f))
    assert.equal(modules[f],hash(join('extension',product,f)))
    if(f.startsWith('lib/'))assert.equal(modules[f],hash(join('prototype',f.slice(4))))
  }
  if(report.tt)assert.equal(release,report.tt.release)
  report[k]={count:list.length,sha256,release,modules}
  console.log(k,n,release,sha256)
  fs.mkdirSync(dest)
  const cp=(a,b=a)=>fs.cpSync(a,join(dest,b),{recursive:true,force:false,errorOnExist:true})
  // 只复制宿主实际导入的代码、数据和对应的测试，拆图包的外置资源不写入。
  for(const d of ['src','lib','data','ui'])cp(join(pkg,d),'extension/'+product+'/'+d)
  for(const f of ['extension/qa-live','extension/visibility-r4.test.mjs','extension/visibility-r5.test.mjs',
      'extension/qa-rc-visibility-r5/replay.mjs','prototype/p0/meow.mjs','reference/Normal/Meowssiah-2.1.9-3.json'])cp(f)
  for(const [v,keys] of [
    [version3,['controls.mjs','visibility.mjs','host.mjs','live.json','offline.json']],
    [version4,['offline.mjs','live.json','evidence.mjs','budget.mjs']]
  ]){
    const root=join(dest,'extension',v===version3?'qa-story-r3':'qa-story-r4')
    fs.mkdirSync(root)
    for(const key of keys)fs.writeFileSync(join(root,key),original(v,key))
  }
  fs.writeFileSync(join(dest,'extension/qa-story-r3/people.mjs'),original(version3,'people.mjs'))
}
fs.writeFileSync(join(base,'packages.json'),JSON.stringify(report,null,2)+'\n')
