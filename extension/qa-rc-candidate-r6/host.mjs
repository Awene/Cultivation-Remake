// 复用已验收的 R5 便携宿主。生成的副本仅存放在专用验收目录内。
import {readFileSync,writeFileSync,copyFileSync,mkdirSync,realpathSync} from 'node:fs'
import {execFileSync} from 'node:child_process'
import {join} from 'node:path'
import {pathToFileURL} from 'node:url'
import assert from 'node:assert/strict'
const [,,root,mode]=process.argv,base=realpathSync(root)
assert.ok(base.startsWith('F:\\Cultivation-Remake-ReleaseQA\\candidate-r6-'))
assert.ok(['life','joint','check'].includes(mode))
const local=s=>new URL(s,import.meta.url)
const read=s=>readFileSync(local('../qa-rc-candidate-r5/'+s+'.mjs'),'utf8').replaceAll('\r\n','\n')
function swap(s,a,b){
 assert.equal(s.split(a).length,2,a)
 return s.replace(a,()=>b)
}
const dir=join(base,'runner-'+mode)
mkdirSync(dir,{recursive:true})
const save=(key,s)=>writeFileSync(join(dir,key+'.mjs'),s)
if(mode==='check'){
 save('check',swap(read('native-check'),'checked,849','checked,851'))
 execFileSync(process.execPath,[join(dir,'check.mjs'),base,join(base,'native.json'),'life'],{stdio:'inherit'})
}else{
 let src=read('tt-live').replaceAll('candidate-r5-','candidate-r6-').replaceAll("'r5-'","'r6-'")
 src=swap(src,'resources.length,849','resources.length,851')
 src=swap(src,"'../qa-rc-candidate-r4/tt-webview.mjs'","'"+local('../qa-rc-candidate-r4/tt-webview.mjs').href+"'")
 copyFileSync(local('packages.json'),join(dir,'packages.json'))
 if(mode==='life'){
   src=src.replace(/^import .*from '\.\/(joint-webview|checks).mjs'$/gm,'')
   src=src.slice(0,src.indexOf('const source=mode'))+'const cases=[]\n'+src.slice(src.indexOf('const known=new'))
 }else{
   const {wire}=await import('./wire.mjs')
   const [runner,view]=wire(src,read('joint-webview'),swap)
   src=runner
   save('joint-webview',view)
   copyFileSync(local('checks.mjs'),join(dir,'checks.mjs'))
 }
 if(process.env.REMAKE_R6_EXCLUSIVE_HOST!=='1')throw Error('Use native.ps1 -ExclusiveHost only during the assigned slot')
 save('tt-live',src)
 await import(pathToFileURL(join(dir,'tt-live.mjs')))
}
