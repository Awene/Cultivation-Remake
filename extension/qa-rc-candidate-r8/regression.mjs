// Exclusive portable TT slot only. Reuse R5's manifest, PID, profile and process guards.
import {readFileSync,writeFileSync,copyFileSync,mkdirSync,realpathSync} from 'node:fs'
import {join} from 'node:path'
import {pathToFileURL} from 'node:url'
import assert from 'node:assert/strict'
const [,,root,mode]=process.argv,base=realpathSync(root)
assert.ok(base.startsWith('F:\\Cultivation-Remake-ReleaseQA\\candidate-r8-'))
assert.ok(['life','joint','single'].includes(mode))
assert.equal(process.env.REMAKE_ART_TT_EXCLUSIVE,'1')
const local=s=>new URL(s,import.meta.url)
const read=s=>readFileSync(local(s+'.mjs'),'utf8').replaceAll('\r\n','\n')
const dir=join(base,'runner-'+mode)
mkdirSync(dir,{recursive:true})
let src=read('../qa-rc-candidate-r5/tt-live').replaceAll('candidate-r5-','candidate-r8-').replaceAll("'r5-'","'r8-'")
  .replace("'life','joint'","'life','joint','single'")
  .replace('resources.length,849','resources.length,pinned.packages.tt.files-22')
  .replace("'../qa-rc-candidate-r4/tt-webview.mjs'","'"+local('../qa-rc-candidate-r4/tt-webview.mjs').href+"'")
  .replace(/^import .*from '\.\/(joint-webview|checks).mjs'$/gm,'')
copyFileSync(join(base,'packages.json'),join(dir,'packages.json'))
if(mode==='life'){
 src=src.slice(0,src.indexOf('const source=mode'))+'const cases=[]\n'+src.slice(src.indexOf('const known=new'))
}else{
 src=src.slice(0,src.indexOf('const life=mode'))+read('../qa-rc-candidate-r7/browser')+'\n'+read('../qa-rc-candidate-r7/inspect')+'\n'+src.slice(src.indexOf('async function run(pass)'))
}
writeFileSync(join(dir,'tt-live.mjs'),src)
await import(pathToFileURL(join(dir,'tt-live.mjs')))
