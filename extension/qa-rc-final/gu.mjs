// 在最终成包上复用原回放。去掉修复支的内存覆盖，不更改成功、拒绝和重载断言。
import {readFileSync,writeFileSync} from 'node:fs'
import {join,resolve} from 'node:path'
import {execFileSync} from 'node:child_process'
import assert from 'node:assert/strict'
const lab=resolve(process.argv[2]),pkg=join(lab,'packs/regular')
const read=f=>readFileSync(f,'utf8').replaceAll('\r','')
const dir='extension/qa-rc-gu-final',orig=read(dir+'/replay.mjs')
const source=execFileSync('git',['show','954a421e3775f12d9573f3f34a454fd88344a9dd:'+dir+'/replay.mjs'],{encoding:'utf8'})
assert.equal(orig,source)
for(const name of ['gu-intent','gu-receipts','fact-audience']){
 const p='cultivation-remake/src/'+name+'.mjs'
 assert.equal(read(join(pkg,p)),read(join('extension',p)))
}
const start=orig.indexOf('const patched=new Set()'),end=orig.indexOf('const fixture=')
assert.ok(start>0&&end>start)
const text=(orig.slice(orig.indexOf('import assert'),start)+orig.slice(end))
 .replace("import {registerHooks} from 'node:module'\n",'')
 .replace('assert.equal(patched.size,baseline?0:2)','assert.equal(baseline,false)')
assert.ok(!text.includes('registerHooks(')&&!text.includes('patched'))
const path=join(lab,'gu-actual-pack.mjs')
writeFileSync(path,text,{flag:'wx'})
const stdout=execFileSync(process.execPath,[path,'extension/qa-gameplay-r9'],{encoding:'utf8',
 env:{...process.env,REMAKE_B_PACK:pkg,REMAKE_B_FIXTURES:join(lab,'audience/extension/qa-gameplay')}})
assert.match(stdout,/gu committed b0f321f2b8405299/)
assert.match(stdout,/bind committed b0f321f2b8405299/)
process.stdout.write(stdout)
