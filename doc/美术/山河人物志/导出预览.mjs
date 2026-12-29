// node doc/美术/山河人物志/导出预览.mjs <库外目录>
// 文件版与库内 index.html 共用画稿和交互。仅内嵌本预览引用的图，不读取玩家存档。
import { readFileSync, mkdirSync, writeFileSync } from 'node:fs'
import { resolve, sep, join } from 'node:path'
import { fileURLToPath } from 'node:url'

if (!process.argv[2]) throw Error('请指定库外输出目录')
const root=fileURLToPath(new URL('../../../',import.meta.url))
const out=resolve(process.argv[2])
if((out+sep).toLowerCase().startsWith(root.toLowerCase())) throw Error('请将预览输出到库外')
const read=(name,encoding='utf8')=>readFileSync(new URL(name,import.meta.url),encoding)
const picture=/(['"])(\.\.?\/[^'"\n]+\.(webp|png))\1/g
const inlineCSS=path=>read(path).replace(picture,(_,quote,file,type)=>'"data:image/'+type+';base64,'+read(file,'base64')+'"')
const inlineJS=path=>read(path)
  .replace(picture,(_,quote,file,type)=>'loadPicture("'+read(file,'base64')+'","image/'+type+'")')
  .replace(/<\/script/gi,'<\\/script')

// 立绘只解码一次，切换页签时只在 DOM 中传递短地址。
function loadPicture(data,type){
  const bytes=Uint8Array.fromBase64 ? Uint8Array.fromBase64(data) : Uint8Array.from(atob(data),c=>c.charCodeAt(0))
  return URL.createObjectURL(new Blob([bytes],{type}))
}
const scripts=[loadPicture.toString()]
const html=read('index.html')
  .replace(/<script data-remake-preview src="([^"]+)"><\/script>/g,(_,path)=>'<script>'+inlineJS(path)+'</script>')
  .replace(/<link rel="stylesheet" href="([^"]+)">/g,(_,path)=>'<style>'+inlineCSS(path)+'</style>')
  .replace(/<script defer src="([^"]+)"><\/script>/g,(_,path)=>{ scripts.push(inlineJS(path));return '' })
  .replace('</body>',()=>'<script>'+scripts.join('\n;\n')+'</script>\n</body>')

mkdirSync(out,{recursive:true})
const file=join(out,'本格修仙·山河人物志.html')
writeFileSync(file,html)
console.log(file)
