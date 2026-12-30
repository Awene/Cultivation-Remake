// node extension/pack-tt.mjs <库外空目录>，输出子目录 cultivation-remake 可直接装入 TT。
import {readFileSync,writeFileSync,copyFileSync,mkdirSync,readdirSync,existsSync} from 'node:fs'
import {join,resolve,sep,dirname} from 'node:path'
import {crc32} from 'node:zlib'
import {fileURLToPath} from 'node:url'
import {atlasData} from './art/月下问道/atlas-data.mjs'
import {greeting} from './cultivation-remake/src/entrance.mjs'
import {painting} from './cultivation-remake/ui/opening/paintings.mjs'
import {prosePaintings} from './cultivation-remake/ui/prose/media.mjs'
import {isHome} from './cultivation-remake/ui/opening/choices.mjs'
import {buildNpcCatalog} from './build-npcs.mjs'
import {parseYaml} from '../prototype/world/yaml-lite.mjs'

const root=fileURLToPath(new URL('../',import.meta.url))
if (!process.argv[2]) throw Error('请提供库外输出目录')
const target=resolve(process.argv[2],'cultivation-remake')
if ((target+sep).toLowerCase().startsWith(root.toLowerCase()) || existsSync(target))
  throw Error('请指定库外的新目录，避免覆盖现有扩展')
const source=join(root,'extension/cultivation-remake')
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
  copyFileSync(join(root,'extension/art',path),join(proseMedia,id+'.png'))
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

// 单独的空白入口卡。沿用玉阙原画的 PNG 数据，只附加 TT 读取的角色元数据。
const name='本格修仙-Remake'
const card={name,description:'修仙世界的叙事者。主角身份、场景和行动按本轮简报与存档。',personality:'',scenario:'',
  first_mes:greeting,mes_example:'',
  creator_notes:'搭配本格修仙 Remake 扩展。开局后用「本格行动」发送指令。',system_prompt:'',
  post_history_instructions:'',alternate_greetings:[],tags:[],creator:'Awene',character_version:'0.1',
  extensions:{cultivation_remake_bound:true,cultivation_remake_opening:true}}
const png=readFileSync(join(root,'extension/art',painting.jade))
const text=Buffer.from(JSON.stringify({spec:'chara_card_v2',spec_version:'2.0',data:card})).toString('base64')
const chunk=Buffer.from('tEXtchara\0'+text,'latin1')
const u32=n=>{const b=Buffer.alloc(4);b.writeUInt32BE(n);return b}
if(png.toString('ascii',png.length-8,png.length-4)!=='IEND') throw Error('开局原画格式异常')
writeFileSync(join(dirname(target),name+'.png'),Buffer.concat([
  png.subarray(0,-12),u32(chunk.length-4),chunk,u32(crc32(chunk)),png.subarray(-12)
]),{flag:'wx'})
console.log(target,domains.length+' 州，'+homes.length+' 处故乡')
