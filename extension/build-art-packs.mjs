// 只处理 pack-tt 的全新暂存目录。图包仅顺序拼接图片，解包所需的索引始终随插件交付。
import {createHash} from 'node:crypto'
import {existsSync,mkdirSync,readFileSync,readdirSync,writeFileSync} from 'node:fs'
import {dirname,join,resolve} from 'node:path'
import {fileURLToPath} from 'node:url'
import {isHome} from './cultivation-remake/ui/opening/choices.mjs'
import {painting} from './cultivation-remake/ui/opening/paintings.mjs'
import {prosePaintings,proseFile} from './cultivation-remake/ui/prose/media.mjs'
import {artGroup,checkArtImage,checkArtManifest} from './cultivation-remake/src/art-packs.mjs'

// 浏览器空白 1×1 透明画布。保留原相对路径，未安装、脚本未就绪或离线时不触发缺图请求。
const blank={
  png:Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR4AWJiYGBgAAAAAP//XRcpzQAAAAZJREFUAwAADwADJDd96QAAAABJRU5ErkJggg==','base64'),
  webp:Buffer.from('UklGRkAAAABXRUJQVlA4WAoAAAAQAAAAAAAAAAAAQUxQSAIAAAAAAFZQOCAYAAAAMAEAnQEqAQABAAFAJiWkAANwAP79NmgA','base64')
}
const digest=bytes=>createHash('sha256').update(bytes).digest('hex')

export async function buildArtPacks(target,{split=false}={}) {
  target=resolve(target)
  const output=join(target,'data/art-manifest.json')
  const dir=join(dirname(target),'art-packs')
  if(target===fileURLToPath(new URL('./cultivation-remake',import.meta.url)) || existsSync(output))
    throw Error('请使用全新打包目录生成图集。')
  const graph=JSON.parse(readFileSync(join(target,'data/fanjie_graph.json'),'utf8'))
  const labels={heroes:'九族主角立绘',chapters:'开局十景',opening:'开局场景',prose:'正文插图'}
  const opening=['world.webp','states.webp','atlas.json']
  for(const [id,path] of Object.entries(painting)) opening.push(id+path.slice(path.lastIndexOf('.')))
  for(const {id,domain} of graph.nodes.filter(isHome)) {
    const key=artGroup('ui/opening/media/'+id+'.webp')
    const label=domain+'风物'
    if (!key?.startsWith('home-') || !domain || (labels[key] && labels[key]!==label))
      throw Error('故乡图籍与州名不匹配 '+id)
    labels[key]=label
    opening.push(id+'.webp')
  }
  const paths=[]
  for(const [group,names] of [['opening',opening],['prose',Object.keys(prosePaintings).map(proseFile)]]) {
    const base='ui/'+group+'/media/'
    const files=readdirSync(join(target,base),{withFileTypes:true})
    if(files.some(f=>!f.isFile()) || JSON.stringify(files.map(f=>f.name).sort())!==JSON.stringify(names.sort()))
      throw Error('打包图籍存在缺件或未登记文件 '+base)
    for(const name of names) if(name!=='atlas.json') paths.push(base+name)
  }

  const groups=new Map()
  for(const path of paths) {
    const id=artGroup(path)
    if(!id) checkArtImage(path,readFileSync(join(target,path)))
    else {
      if(!groups.has(id)) groups.set(id,[])
      groups.get(id).push(path)
    }
  }
  if(split) mkdirSync(dir) // 拒绝覆盖同级已有图包
  const manifest={version:1,packs:[]}
  for(const id of [...groups.keys()].sort()) {
    const chunks=[],files=[],seen=new Map()
    let bytes=0
    for(const path of groups.get(id)) {
      const data=readFileSync(join(target,path))
      checkArtImage(path,data)
      const hash=digest(data)
      if(!seen.has(hash)) {
        seen.set(hash,bytes)
        bytes+=data.length
        chunks.push(data)
      }
      files.push({path,offset:seen.get(hash),bytes:data.length})
    }
    const file=id+'.rart',content=Buffer.concat(chunks)
    manifest.packs.push({id,label:labels[id],bundled:!split,file,bytes,sha256:digest(content),files})
    if(split) writeFileSync(join(dir,file),content,{flag:'wx'})
  }
  checkArtManifest(manifest)
  if(split) for(const {files} of manifest.packs) for(const {path} of files)
    writeFileSync(join(target,path),blank[path.split('.').at(-1)])
  writeFileSync(output,JSON.stringify(manifest),{flag:'wx'})
  return manifest
}
