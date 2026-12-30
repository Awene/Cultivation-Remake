// node doc/美术/山河人物志/导出预览.mjs <库外目录> [--battle]
// 文件版与库内 index.html 共用画稿和交互。仅内嵌本预览引用的图，不读取玩家存档。
import { readFileSync, mkdirSync, writeFileSync } from 'node:fs'
import { resolve, sep, join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { atlasIndexFiles } from '../../../extension/cultivation-remake/ui/opening/atlas.mjs'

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
const battle=process.argv.includes('--battle')
if(battle)scripts.push(inlineJS('../交锋战报/样例.js'),inlineJS('../交锋战报/拆招.js'))
else{
  // 和开局共用正式图籍清单，另取海图。阅图页的绘制脚本和控制器留在原页。
  const map='../../../map/'
  const files=atlasIndexFiles(read(map+'凡界舆图.html'))
  for(const file of [...files,'潮海/海图.js']){
    scripts.push(read(map+file).replace(/<\/script/gi,'<\\/script'))
  }
  // 全图卷底与雪谷近景随文件携带。其他地点继续按需从正式工程读高清瓦片和风物。
  const assets=['合卷/卷底.webp','州界/舒体.webp','04_辰州/风物/loc_fj_04_001.webp']
  for(const x of [11,12,13])for(const y of [2,3])assets.push('合卷/01-04_西陆/凡界瓦片/20-'+x+'-'+y+'.webp')
  scripts.push('globalThis.folioMapRoot='+JSON.stringify(pathToFileURL(join(root,'map')+sep).href),
    'globalThis.folioMapAssets={'+assets.map(path=>JSON.stringify(path)+':loadPicture("'+read(map+path,'base64')+'","image/webp")').join(',')+'}')
}
const html=read('index.html')
  .replace(/<script data-remake-preview src="([^"]+)"><\/script>/g,(_,path)=>'<script>'+inlineJS(path)+'</script>')
  .replace(/<link rel="stylesheet" href="([^"]+)">/g,(_,path)=>
    battle&&['消息.css','舆图.css'].includes(path)?'':'<style>'+inlineCSS(path)+'</style>')
  .replace(/<script defer src="([^"]+)"><\/script>/g,(_,path)=>{ scripts.push(inlineJS(path));return '' })
  .replace('<body>',battle?'<body data-battle-preview>':'<body>')
  .replace('<title>山河人物志 · 本格修仙</title>',battle?'<title>战况试阅 · 本格修仙</title>':'<title>山河人物志 · 本格修仙</title>')
  .replace('跳至楼层状态栏',battle?'跳至战况':'跳至楼层状态栏')
  .replace('</body>',()=>'<script>'+scripts.join('\n;\n')+'</script>\n</body>')

mkdirSync(out,{recursive:true})
const file=join(out,'本格修仙·山河人物志.html')
writeFileSync(file,html)
console.log(file)
