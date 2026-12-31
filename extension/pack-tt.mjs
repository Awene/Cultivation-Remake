// node extension/pack-tt.mjs <库外空目录>，输出子目录 cultivation-remake 可直接装入 TT。
import {readFileSync,writeFileSync,copyFileSync,mkdirSync,readdirSync,existsSync} from 'node:fs'
import {join,resolve,sep,dirname} from 'node:path'
import {execFileSync} from 'node:child_process'
import {checkBuildInputs,writeRelease} from './build-release.mjs'
import {buildArtPacks} from './build-art-packs.mjs'
import {fileURLToPath} from 'node:url'
import {atlasData} from './art/月下问道/atlas-data.mjs'
import {entryTemplate,encodeEntryPng} from './cultivation-remake/src/entry-template.mjs'
import {images} from './cultivation-remake/ui/status/media.mjs'
import {atlasIndexFiles} from './cultivation-remake/ui/opening/atlas.mjs'
import {painting} from './cultivation-remake/ui/opening/paintings.mjs'
import {prosePaintings,proseFile} from './cultivation-remake/ui/prose/media.mjs'
import {isHome} from './cultivation-remake/ui/opening/choices.mjs'
import {buildNpcCatalog} from './build-npcs.mjs'
import {parseYaml} from '../prototype/world/yaml-lite.mjs'

const root=fileURLToPath(new URL('../',import.meta.url))
if (!process.argv[2]) throw Error('请提供库外输出目录')
const target=resolve(process.argv[2],'cultivation-remake')
if ((target+sep).toLowerCase().startsWith(root.toLowerCase()) || existsSync(target))
  throw Error('请指定库外的新目录，避免覆盖现有扩展')
const source=join(root,'extension/cultivation-remake')
// 源码和生成物须来自同一工作树。只检查，不在打包时重写交付副本。
for(const script of ['build-folio.mjs','build-prose.mjs','build-control.mjs'])
  execFileSync(process.execPath,[join(root,'extension',script),'--check'],{cwd:root,stdio:'inherit'})
const implementation=checkBuildInputs(root,source)
const media=join(target,'ui/opening/media')
const read=f=>readFileSync(f,'utf8')
const homes=JSON.parse(read(join(source,'data/fanjie_graph.json'))).nodes.filter(isHome)
const atlas=atlasData()
const lore=join(root,'lore/fanjie')
const domains=readdirSync(lore).filter(f=>f.endsWith('.yaml')).sort().map(f=>parseYaml(read(join(lore,f))))
const npcCatalog=buildNpcCatalog(domains)
atlas.gazetteer=Object.fromEntries(homes.map(({id})=>{
  if (!atlas.points[id] || !atlas.gazetteer[id]) throw Error('缺少故乡图籍或地志 '+id)
  return [id,atlas.gazetteer[id]]
}))
function copyTree(dir,out) {
  mkdirSync(out,{recursive:true})
  for (const file of readdirSync(dir,{withFileTypes:true})) {
    const from=join(dir,file.name),to=join(out,file.name)
    if (file.isDirectory()) copyTree(from,to)
    else if (file.isFile()) copyFileSync(from,to)
  }
}
copyTree(source,target)
const proseMedia=join(target,'ui/prose/media')
mkdirSync(proseMedia,{recursive:true})
for(const [id,path] of Object.entries(prosePaintings))
  copyFileSync(join(root,'extension/art',path),join(proseMedia,proseFile(id)))
mkdirSync(media,{recursive:true})
for (const [id,path] of Object.entries(painting)) {
  copyFileSync(join(root,'extension/art',path),join(media,id+path.slice(path.lastIndexOf('.'))))
}
for (const {id,domain} of homes)
  copyFileSync(join(root,'map',id.slice(7,9)+'_'+domain,'风物',id+'.webp'),join(media,id+'.webp'))
copyFileSync(join(root,'map/合卷/卷底.webp'),join(media,'world.webp'))
copyFileSync(join(root,'map/州界/舒体.webp'),join(media,'states.webp'))
writeFileSync(join(media,'atlas.json'),JSON.stringify({...atlas,image:'media/world.webp',titles:'media/states.webp'}))
writeFileSync(join(target,'data/lore_domains.json'),JSON.stringify(domains))
writeFileSync(join(target,'data/characters.json'),JSON.stringify(npcCatalog))

const book=join(target,'ui/status/book')
mkdirSync(join(book,'media'),{recursive:true})
for(const [name,file] of Object.entries(images))copyFileSync(join(root,'extension/art',file),join(book,'media',name))
const indexes=atlasIndexFiles(read(join(root,'map/凡界舆图.html'))).filter(x=>!x.includes('旧索引'))
// 常规包只带远海与纸雾。行卷和青潮沿用完整包的凡界瓦片目录。
for(const path of [...indexes,'潮海/海图.js','云水/远海.webp','云水/纸雾.webp']){
  const dest=join(book,'map',path)
  mkdirSync(dirname(dest),{recursive:true})
  copyFileSync(join(root,'map',path),dest)
}
if(process.argv.includes('--full-map')){
  for(const path of readdirSync(join(root,'map'),{recursive:true})){
    if(!/(?:^|[\\/])(?:凡界瓦片|风物|潮海)[\\/][^\\/]+\.webp$/.test(path))continue
    const dest=join(book,'map',path)
    mkdirSync(dirname(dest),{recursive:true})
    copyFileSync(join(root,'map',path),dest)
  }
}else writeFileSync(join(target,'ui/status/media.mjs'),'export const images='+JSON.stringify(images)+'\nexport const fullMap=false\n')
const art=await buildArtPacks(target,{split:process.argv.includes('--split-art')})
const {manifest}=await writeRelease(target,implementation,art)
const png=readFileSync(join(root,'extension/art',painting.jade))
writeFileSync(join(dirname(target),entryTemplate.name+'.png'),encodeEntryPng(png),{flag:'wx'})
console.log(target,manifest.releaseId,domains.length+' 州，'+homes.length+' 处故乡')
