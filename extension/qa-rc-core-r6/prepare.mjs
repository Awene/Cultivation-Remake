// node extension/qa-rc-core-r6/prepare.mjs <含 packs 的新目录> <运行提交>
import {execFileSync} from 'node:child_process'
import {cpSync,readFileSync,writeFileSync,mkdirSync} from 'node:fs'
import {join,resolve} from 'node:path'
import assert from 'node:assert/strict'

const [,,dir,commit]=process.argv
assert.ok(dir&&/^[a-f0-9]{40}$/.test(commit))
const root=resolve(dir)
const a=join(root,'story'),b=join(root,'offline')
const base='b66e644f9f4e8a1e1ce941f6a6a55c634ca5927e'
const A='b3a10b9c608c5edee125c18c9ea057ac7c141eaf'
const B='b24f30229ca614a312526c415be55d2c766ab0b9'
const run=(...args)=>execFileSync('git',args,{encoding:'utf8',windowsHide:true}).trim()
run('merge-base','--is-ancestor',base,commit)
// 沿用分包 SHA-256、改动源码和 B3/B4/D4 夹具检查，用本轮发行标识替代旧包的加载标识。
execFileSync(process.execPath,['extension/qa-rc-core-r5/prepare.mjs',root,commit],{stdio:'inherit',windowsHide:true})
const proof=JSON.parse(readFileSync(join(b,'extension/qa-rc-candidate-r4/packages.json'),'utf8'))
const baseline=JSON.parse(run('show',base+':extension/qa-rc-candidate-r5/packages.json'))
assert.notEqual(proof.release,baseline.release)
const changed=run('diff','--name-only',base,commit,'--','extension/cultivation-remake').split(/\r?\n/)
for(const k of ['tt','regular','full']){
  for(const file of changed){
    const got=readFileSync(join(root,'packs',k,file.slice('extension/'.length)),'utf8').replaceAll('\r','').trim()
    assert.equal(got,run('show',commit+':'+file).replaceAll('\r',''))
  }
}
function extract(path,ref,group,files){
  const tar=join(path,group+'.tar')
  const names=files.map(f=>'extension/qa-'+group+'/'+f)
  run('-c','core.autocrlf=false','archive','--format=tar','--output='+tar,ref,'--',...names)
  execFileSync('tar',['-xf',tar,'-C',path],{windowsHide:true})
  for(const f of names)assert.equal(run('hash-object','--no-filters',join(path,f)),run('rev-parse',ref+':'+f))
}
extract(b,B,'gameplay-r5',['scenes.mjs','controls.mjs','negative.mjs','retarget.mjs','natural.ndjson','usage.ndjson','replay.mjs'])
mkdirSync(a)
for(const entry of ['extension/qa-live','prototype/p0/meow.mjs','reference/Normal/Meowssiah-2.1.9-3.json'])
  cpSync(join(b,entry),join(a,entry),{recursive:true})
cpSync(join(root,'packs/tt/cultivation-remake'),join(a,'extension/cultivation-remake'),{recursive:true})
extract(a,A,'story-r5',['fixed.mjs','stories.mjs','budget.mjs'])
extract(a,'e5864c141bf472c3018c5f47bf7009b84299f96a','story-r4',['evidence.mjs','live.json'])
extract(a,'45cefd6af019452a65d02a52e9d583244127f05f','story-r3',['host.mjs','live.json'])
// A5 prepare.mjs 原有的观察器兼容步骤。原始工具调用及断言保持不变。
const host=join(a,'extension/qa-story-r3/host.mjs'),src=readFileSync(host,'utf8')
const token='const a=JSON.parse(c.function.arguments)'
assert.equal(src.split(token).length,2)
writeFileSync(host,src.replace(token,'let a;try{a=JSON.parse(c.function.arguments)}catch{continue}'))
writeFileSync(join(root,'core-r6.json'),JSON.stringify({...proof,baseline:base,changed,refs:{...proof.refs,A5:A,B5:B}},null,2)+'\n',{flag:'wx'})
