// 只投影第五版的图形与版式。试阅数据、本地底稿和试阅操作不进入插件。
import {readFileSync,writeFileSync} from 'node:fs'
const file=path=>new URL(path,import.meta.url)
const read=path=>readFileSync(file(path),'utf8').replaceAll('\r','')
const art='./art/控制面板/'
const icons=read(art+'面板.js').match(/  const paths=(\{[\s\S]*?\n  \})\n  const icon=/)?.[1]
if(!icons||!/^[\sa-zA-Z0-9{},.:+'-]+$/.test(icons))throw Error('请重新核对控制面板图标')
const assets={'雪谷巡山':'snow','问道路':'ascent','松雪':'scroll','人族_男':'face','卷末图笺':'atlas','观星台':'sky','云山':'cloud'}
const style=['面板','设置','目录'].map(x=>read(art+x+'.css')).join('\n')
  .replace(/url\(["']\.\.\/[^"']*\/([^/]+?)\.(?:webp|png)["']\)/g,(_,key)=>{
    if(!assets[key])throw Error('缺少图片 '+key)
    return 'var(--art-'+assets[key]+',none)'
  }).replaceAll(':root','.sheet').replace(/\bbody\b/g,'.sheet')
  .replace(/(\d*\.?\d+)rem\b/g,'calc($1 * var(--unit))')
const delta=read(art+'反馈片段.js').match(/  function differences\(before,after\)\{[\s\S]*?\n  \}/)?.[0]
if(!delta||!delta.includes('return changes'))throw Error('请核对反馈差异算法')
const util="const limit=600,chars=Array.from,stringify=v=>v==null?'':typeof v==='string'?v:JSON.stringify(v)\n"
const out='// 由 extension/build-control.mjs 生成\nexport const paths='+icons+'\nexport const theme='+JSON.stringify(style)+'\n'+util+'export '+delta.trim()+'\n'
const dest='./cultivation-remake/ui/control/library.mjs'
if(process.argv.includes('--check')){
  if(read(dest)!==out)throw Error('请同步正式控制面板版式')
}else writeFileSync(file(dest),out)
