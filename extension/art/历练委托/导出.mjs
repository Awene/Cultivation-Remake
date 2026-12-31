// node extension/art/历练委托/导出.mjs [输出文件.html]
import {mkdirSync,readFileSync,writeFileSync} from 'node:fs'
import {dirname,extname,resolve} from 'node:path'
import {fileURLToPath} from 'node:url'

const entry=new URL('index.html',import.meta.url)
const mime={'.png':'image/png','.webp':'image/webp','.svg':'image/svg+xml','.jpg':'image/jpeg','.woff2':'font/woff2'}
function inline(src,base){
  if(/^(data:|#|%23)/i.test(src))return src
  const url=new URL(src,base)
  const type=mime[extname(url.pathname).toLowerCase()]
  if(url.protocol!=='file:'||!type)throw Error('无法内嵌资源 '+src)
  return 'data:'+type+';base64,'+readFileSync(url,'base64')
}
function sheet(file){
  const url=new URL(file,entry)
  // 引号内的 data SVG 可以自带 url(%23...) 片段。
  // 合卷图册转成 data URL 后会超过浏览器的自定义属性长度上限。
  // 试阅只需交割图签，把图册直接交给 .emblem，避免在 --atlas 里丢图。
  let css=readFileSync(url,'utf8')
  if(file==='../楼末合卷/合卷.css'){
    const atlas=css.match(/--atlas:(url\([^)]+\));/)
    if(atlas)css=css.replace(atlas[0],'--atlas:none;')+'\n#bill .emblem{background-image:'+atlas[1]+'}\n'
  }
  return css.replace(/url\(\s*(?:'([^']*)'|"([^"]*)"|([^)\s]+))\s*\)/gi,
    (tag,single,double,bare)=>{
      const src=single??double??bare
      const data=inline(src,url)
      return src===data?tag:'url("'+data+'")'
    })
}

export function bundle(){
  const scripts=[]
  const html=readFileSync(entry,'utf8')
    .replace(/(<img\b[^>]*?\bsrc=")([^"]+)"/gi,(_,start,src)=>start+inline(src,entry)+'"')
    .replace(/<link rel="stylesheet" href="([^"]+)">/g,(_,src)=>'<style>\n'+sheet(src)+'\n</style>')
    .replace(/<script (data-remake-preview|defer) src="([^"]+)"><\/script>/g,(_,mode,src)=>{
      const code=readFileSync(new URL(src,entry),'utf8').replace(/<\/script/gi,'<\\/script')
      // 日夜偏好在首屏前读。内联脚本不支持 defer，其他脚本按原顺序移到正文之后。
      if(mode==='data-remake-preview')return '<script data-remake-preview>\n'+code+'\n</script>'
      scripts.push('<script>\n'+code+'\n</script>')
      return ''
    })
  return html.replace('</body>',()=>scripts.join('\n')+'\n</body>')
}

if(import.meta.main){
  const output=resolve(process.argv[2]||'历练委托·试阅.html')
  if(!/\.html?$/i.test(output)||output.toLowerCase()===fileURLToPath(entry).toLowerCase())
    throw Error('请给出独立的 HTML 输出路径，保留试阅源码 index.html')
  const html=bundle()
  mkdirSync(dirname(output),{recursive:true})
  writeFileSync(output,html)
  console.log(output)
}
