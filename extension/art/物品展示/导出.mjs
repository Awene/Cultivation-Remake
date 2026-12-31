// node extension/art/物品展示/导出.mjs [物品展示·试阅.html]
import {readFileSync,writeFileSync} from 'node:fs'
import {resolve,extname} from 'node:path'
import {fileURLToPath} from 'node:url'

const entry=new URL('index.html',import.meta.url)
export function bundle(page=entry){
  const scripts=[]
  const inlineStyle=(_,src)=>{
    const file=new URL(src,page)
    const css=readFileSync(file,'utf8').replace(/url\(\s*["']?([^"'()\s]+)["']?\s*\)/g,(tag,key)=>{
      if(/^(data:|#|%23)/i.test(key))return tag
      const path=new URL(key,file)
      const type=extname(path.pathname).slice(1)
      if(path.protocol!=='file:'||!['png','webp'].includes(type))throw Error('未知画稿 '+key)
      return 'url("data:image/'+type+';base64,'+readFileSync(path,'base64')+'")'
    })
    return '<style>'+css+'</style>'
  }
  return readFileSync(page,'utf8')
    .replace(/<link rel="stylesheet" href="([^"]+)">/g,inlineStyle)
    .replace(/<script (data-remake-preview|defer) src="([^"]+)"><\/script>/g,(_,mode,src)=>{
      const code=readFileSync(new URL(src,page),'utf8').replace(/<\/script/gi,'<\\/script')
      if(mode==='data-remake-preview')return '<script data-remake-preview>'+code+'</script>'
      scripts.push('<script>\n'+code+'\n</script>')
      return ''
    })
    .replace('</body>',()=>scripts.join('\n')+'\n</body>')
}
if(import.meta.main){
  const path=resolve(process.argv[2]||'物品展示·试阅.html')
  if(!/\.html?$/i.test(path)||path.toLowerCase()===fileURLToPath(entry).toLowerCase())throw Error('请选择独立的 HTML 输出文件')
  writeFileSync(path,bundle())
  console.log(path)
}
