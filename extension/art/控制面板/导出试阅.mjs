// 从试阅入口展开主题、各页脚本与原画，便于直接双击或跨机审阅。
import {readFileSync,writeFileSync} from 'node:fs'
import {resolve,dirname,extname} from 'node:path'
import {fileURLToPath} from 'node:url'

const here=dirname(fileURLToPath(import.meta.url))
const out=process.argv[2]
if(!out||extname(out).toLowerCase()!=='.html')throw Error('请指定新的 .html 输出文件')
const read=src=>readFileSync(resolve(here,src),'utf8')
const scripts=[]
const dataURL=path=>{
  const mime={'.png':'image/png','.webp':'image/webp'}[extname(path)]
  if(!mime)throw Error('未识别图片 '+path)
  return 'url("data:'+mime+';base64,'+readFileSync(resolve(here,path)).toString('base64')+'")'
}
const html=read('index.html')
  .replace(/<link rel="stylesheet" href="([^"]+)">/g,(_,file)=>{
    const css=read(file).replace(/url\((['"])(\.\.\/[^'"]+)\1\)/g,(_match,_quote,path)=>dataURL(path))
    return '<style>\n'+css+'\n</style>'
  })
  .replace(/<script (data-remake-preview|defer) src="([^"]+)"><\/script>/g,(_,attr,file)=>{
    const source=read(file).replaceAll('</script','<\\/script')
    if(attr==='data-remake-preview')return '<script data-remake-preview>\n'+source+'\n</script>'
    scripts.push('<script>\n'+source+'\n</script>')
    return ''
  })
  .replace('</body>',()=>scripts.join('\n')+'\n</body>')
if(/(?:src|href)="(?!#)|url\(['"]?\.\.\//.test(html))throw Error('尚有外部资源')
writeFileSync(resolve(out),html,{flag:'wx'})
console.log(resolve(out),Buffer.byteLength(html)+' bytes')
