import assert from 'node:assert/strict'
import {readFileSync,writeFileSync,mkdirSync,cpSync} from 'node:fs'
import {resolve,join} from 'node:path'
import {execFileSync} from 'node:child_process'
import {createHash} from 'node:crypto'
if(!process.argv.includes('--prepared'))await import('../qa-rc-visibility-r6/prepare.mjs')

// 复用 R6 取证目录、既有固定回放与逐包校验。只提取脱敏脚本和合成输入。
const origin='903f84f0e5416cedbdc1ed8de2038ba173dcb17e'
const lab=resolve(process.argv[2]),source=process.argv.includes('--source')
const file=join(lab,'packages.json')
const packs=source?{}:JSON.parse(readFileSync(file))
const hash=p=>createHash('sha256').update(readFileSync(p)).digest('hex')
for(const kind of source?['source']:['tt','regular','full']){
  const root=join(lab,'run-'+kind)
  const dir='extension/qa-story-r6'
  mkdirSync(join(root,dir))
  for(const name of ['ring.json','quiet.json','ring-probe.json','probe.json','budget.mjs','stories.mjs']){
    const p=dir+'/'+name
    writeFileSync(join(root,p),execFileSync('git',['show',origin+':'+p],{maxBuffer:8*1024*1024}))
  }
  const people='extension/qa-story-r3/people.mjs'
  writeFileSync(join(root,people),execFileSync('git',['show','45cefd6af019452a65d02a52e9d583244127f05f:'+people]))
  cpSync('extension/qa-claims-r4/story.mjs',join(root,'extension/qa-story-r3/r4-disclosure.mjs'))
  cpSync('extension/qa-rc-disclosure-r5/siblings.mjs',join(root,'extension/qa-story-r4/siblings.mjs'))
  for(const f of ['extension/qa-rc-disclosure-r7/replay.mjs','extension/visibility-r7.test.mjs'])
    cpSync(f,join(root,f),{force:false,errorOnExist:true})
  for(const f of ['src/slice-session.mjs','src/scene-visibility.mjs','lib/memory/disclosure.mjs','lib/settlement/mvu-commit.mjs']){
    const path='extension/cultivation-remake/'+f
    const digest=hash(join(root,path))
    assert.equal(digest,hash(path))
    if(f.startsWith('lib/'))assert.equal(digest,hash('prototype/'+f.slice(4)))
    if(!source)packs[kind].modules[f]=digest
  }
}
if(!source)writeFileSync(file,JSON.stringify(packs,null,2)+'\n')
