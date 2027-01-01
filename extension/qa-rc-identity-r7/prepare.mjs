import fs from 'node:fs'
import {resolve,join} from 'node:path'
import {createHash} from 'node:crypto'
import {execFileSync} from 'node:child_process'
import assert from 'node:assert/strict'

// 复用既有三包清单、R3/R4 隔离宿主和测试夹具。补充 R7 实际模块及 R6 轨迹，不改旧脚本和原分支。
const root=resolve(process.argv[2]),local=process.argv.includes('--source')
const qa='903f84f0e5416cedbdc1ed8de2038ba173dcb17e'
const hash=file=>createHash('sha256').update(fs.readFileSync(file)).digest('hex')
execFileSync(process.execPath,['extension/qa-rc-visibility-r6/prepare.mjs',root,...(local?['--source']:[])],{stdio:'inherit'})
const manifest=local?{}:JSON.parse(fs.readFileSync(join(root,'packages.json')))
for(const k of local?['source']:['tt','regular','full']){
  const folder=join(root,'run-'+k,'extension')
  const modules={}
  for(const file of ['lib/npc/evidence.mjs','src/turn-requirements.mjs','src/noncombat-intent.mjs','src/relic-actions.mjs']){
    const sha=hash(join(folder,'cultivation-remake',file))
    assert.equal(sha,hash(join('extension/cultivation-remake',file)))
    if(file.startsWith('lib/'))assert.equal(sha,hash(join('prototype',file.slice(4))))
    modules[file]=sha
  }
  if(!local)Object.assign(manifest[k].modules,modules)
  for(const t of ['identity','identity-r7','visibility-r4','visibility-r5'])
    fs.copyFileSync('extension/'+t+'.test.mjs',join(folder,t+'.test.mjs'))
  const f='extension/qa-story-r6'
  const out=join(folder,'qa-story-r6')
  fs.mkdirSync(out)
  for(const file of ['stories.mjs','budget.mjs','ring.json','reveal.json','ring-probe.json','probe.json'])
    fs.writeFileSync(join(out,file),execFileSync('git',['show',qa+':'+f+'/'+file]))
  fs.copyFileSync('extension/qa-rc-identity-r7/replay.mjs',join(out,'r7.mjs'))
}
if(!local)fs.writeFileSync(join(root,'packages.json'),JSON.stringify(manifest,null,2)+'\n')
