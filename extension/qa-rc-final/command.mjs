// 仅在目录中的 QA 观察器进行挂载，禁止加载替换产品代码的旧 overlay。
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs'
import {pathToFileURL} from 'node:url'
import {join,resolve} from 'node:path'
import assert from 'node:assert/strict'
const lab=resolve(process.argv[2]),out=join(lab,'gameplay')
const ext=resolve('extension'),src=join(ext,'qa-gameplay-r8')
process.env.REMAKE_B_PACK=join(lab,'packs/regular')
process.env.REMAKE_B_FIXTURES=join(lab,'audience/extension/qa-gameplay')
globalThis.fetch=()=>assert.fail('offline only')
const pin=JSON.parse(readFileSync(join(lab,'packages.json')))
const old=JSON.parse(readFileSync(join(lab,'audience/extension/qa-rc-candidate-r4/packages.json')))
assert.equal(pin.packages.regular.sha256,old.packages.regular.sha256)
const read=(p,file)=>readFileSync(join(p,file),'utf8').replaceAll('\r','')
mkdirSync(out,{recursive:true})
const file=p=>pathToFileURL(p).href
const run=async(name,s,...args)=>{
 const path=join(out,name+'.mjs')
 writeFileSync(path,s.replaceAll("'../qa-gameplay-r7/cases.mjs'","'"+file(join(ext,'qa-gameplay-r7/cases.mjs'))+"'"))
 process.argv.splice(2,Infinity,...args)
 await import(file(path))
}
const original=join(ext,'qa-rc-state-facts-r9')
const changed=['turn-facts','status-claims','slice-session','action-intent','gu-receipts','relic-actions']
for(const m of changed){
 const path='cultivation-remake/src/'+m+'.mjs'
 assert.equal(read(ext,path),read(process.env.REMAKE_B_PACK,path))
}
// 原版观察器核对六份模块使用情况。这里直接核实由实际包加载六份模块。
let overlay=read(original,'overlay.mjs')
const pos=overlay.indexOf('  resolve('),end=overlay.indexOf('    used.add(name)')
assert.ok(pos>0&&end>pos)
overlay=overlay.slice(0,pos)+`  load(url,ctx,next){
    if(url.startsWith(root)&&changed.includes(url.slice(root.length)))used.add(url.slice(root.length))
    return next(url,ctx)
  }
})
export const check=()=>assert.deepEqual(used,new Set(changed))
`
writeFileSync(join(out,'overlay.mjs'),overlay)
await run('command',read(original,'command.mjs'),src)
