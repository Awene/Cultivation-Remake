// 取三个连续脱敏回合与宿主观察器。只在新目录放回放所需的代码和数据，不复制贴图与地图瓦片。
import {execFileSync} from 'node:child_process'
import {readFileSync,writeFileSync,mkdirSync,cpSync,statSync} from 'node:fs'
import {resolve,join,dirname,extname} from 'node:path'
import assert from 'node:assert/strict'
const [,,dir,addon,mode]=process.argv
assert.ok(dir&&addon&&['before','after'].includes(mode))
const root=resolve(dir),src=resolve(addon)
const qa='e0dba1f23659f89e2401f9c7053624104ed6e02f'
const old='110f79837c27ef2a5c34a2ff7126f8f0075c5d28'
const git=(...args)=>execFileSync('git',args,{encoding:'utf8',windowsHide:true,maxBuffer:32e6})
const get=(sha,p)=>git('show',sha+':'+p)
const put=(file,data)=>{
  const name=join(root,file)
  mkdirSync(dirname(name),{recursive:true})
  writeFileSync(name,data,{flag:'wx'})
}
const code='lib/memory/disclosure.mjs'
const disk=p=>readFileSync(p,'utf8').replaceAll('\r','')
const blob=get(old,'prototype/memory/disclosure.mjs')
const live=disk(join(src,code))
assert.equal(live,mode==='before'?blob:disk('prototype/memory/disclosure.mjs'))
if(mode==='after')assert.notEqual(live,blob)
const frozen=JSON.parse(get(qa,'extension/qa-story-r8/manifest.json')).release
const release=JSON.parse(disk(join(src,'src/bundled.mjs')).trim().slice('export const bundled='.length)).manifest.releaseId
assert.match(release,/^official\/[a-f0-9]{64}$/)
assert.equal(release===frozen,mode==='before')
mkdirSync(root)
cpSync(src,join(root,'extension/cultivation-remake'),{recursive:true,filter:p=>statSync(p).isDirectory()||['.mjs','.js','.json','.css'].includes(extname(p))})
for(const f of ['extension/qa-live','prototype/p0/meow.mjs','reference/Normal/Meowssiah-2.1.9-3.json'])
  cpSync(f,join(root,f),{recursive:true})
for(const [group,rev,files] of [
  [3,'45cefd6af019452a65d02a52e9d583244127f05f',['host.mjs','live.json']],
  [4,'e5864c141bf472c3018c5f47bf7009b84299f96a',['evidence.mjs','live.json']],
  [6,'903f84f0e5416cedbdc1ed8de2038ba173dcb17e',['stories.mjs']],
  [8,qa,['budget.mjs','cases.mjs','quiet.json','reply.json','whisper.json','listener.json']]
])for(const name of files){
  const file='extension/qa-story-r'+group+'/'+name
  let value=get(rev,file)
  // 只更新本次包的加载标识。与 A8 相同的脱敏回包、工具参数及旧事件不变。
  if(name==='cases.mjs')value=value.replace(frozen,release)
  put(file,value)
}
put('extension/qa-story-r6/budget.mjs',"export * from '../qa-story-r8/budget.mjs'\n")
put('origin.json',JSON.stringify({mode,qa,old,release})+'\n')
console.log(mode,release)
