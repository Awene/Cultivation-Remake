// node extension/art/人物登场/导出.mjs [输出.html]
import {readFileSync,writeFileSync} from 'node:fs'
import {resolve} from 'node:path'
import {fileURLToPath} from 'node:url'
import {bundle} from '../物品展示/导出.mjs'

const entry=extra=>new URL(extra?'随身.html':'index.html',import.meta.url)
export function singlePage(extra=false){
  const page=entry(extra)
  return bundle(page).replace(/"(\.\.\/[^"\n]+\.(webp|png))"/g,(_,file,type)=>
    '"data:image/'+type+';base64,'+readFileSync(new URL(file,page),'base64')+'"')
}
if(import.meta.main){
  const extra=process.argv.includes('--kit')
  const path=resolve(process.argv.slice(2).find(n=>n!=='--kit')||(extra?'人物登场·随身试阅.html':'人物登场·分级试阅.html'))
  if(!/\.html?$/i.test(path)||[true,false].some(k=>path.toLowerCase()===fileURLToPath(entry(k)).toLowerCase()))throw Error('请另选 HTML 输出文件')
  writeFileSync(path,singlePage(extra))
  console.log(path)
}
