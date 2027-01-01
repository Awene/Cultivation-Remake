// Run the R9 repair assertions unchanged against the frozen regular package, without a source overlay.
import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {mkdirSync,readFileSync,writeFileSync,existsSync} from 'node:fs'
import {resolve,join} from 'node:path'
import {fileURLToPath} from 'node:url'
const lab=resolve(process.env.B9_LAB)
assert.equal(resolve(process.env.REMAKE_B_PACK),join(lab,'regular'))
const box=join(lab,'f/extension/qa-rc-state-facts-r9')
const root=fileURLToPath(new URL('../qa-rc-state-facts-r9/',import.meta.url))
const same=(dir,name,body)=>{
 const path=join(dir,name)
 if(!existsSync(path))writeFileSync(path,body,{flag:'wx'})
 assert.equal(readFileSync(path,'utf8'),body)
}
mkdirSync(box,{recursive:true})
for(const name of ['replay.mjs','command.mjs'])same(box,name,readFileSync(join(root,name),'utf8'))
same(box,'overlay.mjs',[
 "import assert from 'node:assert/strict'",
 "import {readFileSync} from 'node:fs'",
 "import {resolve} from 'node:path'",
 "globalThis.fetch=()=>assert.fail('offline only')",
 "const read=p=>readFileSync(p,'utf8').replaceAll('\\r','')",
 "export function check(){",
 " for(const m of ['action-intent','gu-receipts','relic-actions','turn-facts','status-claims','slice-session']){",
 "  const p='cultivation-remake/src/'+m+'.mjs'",
 "  assert.ok(read(resolve(process.env.REMAKE_B_PACK,p))===read(resolve('extension',p)),m)",
 " }",
 "}"
].join('\n'))
for(const name of ['replay.mjs','command.mjs'])
 execFileSync(process.execPath,[join(box,name),resolve(process.argv[2])],{stdio:'inherit',windowsHide:true})
