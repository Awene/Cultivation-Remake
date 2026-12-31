// 复用正式的纯浏览器组装器和官方 YAML。无需访问 TT 目录和玩家存档。
import { readFileSync, writeFileSync, readdirSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { createRequire } from 'node:module'
import { parseYaml } from '../../../prototype/world/yaml-lite.mjs'
import { buildNpcCatalog } from '../../../extension/build-npcs.mjs'
import { worldRules } from '../../../extension/cultivation-remake/src/world-rules.mjs'
import { createHash } from 'node:crypto'

const file=path=>new URL(path,import.meta.url)
const read=path=>readFileSync(file(path),'utf8')
const root='../../../extension/cultivation-remake/'
const json=name=>JSON.parse(read(root+'data/'+name+'.json'))
const lore='../../../lore/fanjie/'
const loreDomains=readdirSync(file(lore)).filter(f=>f.endsWith('.yaml')).sort().map(f=>parseYaml(read(lore+f)))
const npcCatalog=buildNpcCatalog(loreDomains)
const data={loreDomains,npcCatalog,rawGraph:json('fanjie_graph'),hanPreset:json('preset_han'),hanLore:json('lore_han')}
const id=createHash('sha256').update(JSON.stringify([worldRules,loreDomains,npcCatalog])).digest('hex').slice(0,16)
const {build}=createRequire(import.meta.url)(process.env.REMAKE_ESBUILD||'esbuild')
const compiled=await build({
  entryPoints:[fileURLToPath(file('组装.mjs'))],bundle:true,format:'iife',platform:'browser',
  target:'es2022',write:false,minify:true,legalComments:'none',charset:'utf8'
})
const code=compiled.outputFiles[0].text
const payload=JSON.stringify({id,worldRules,data}).replaceAll('<','\\u003c')
writeFileSync(file('本地底稿.js'),'// 自动生成，不接触真实存档。\nPanel.base='+payload+';\n'+code)
console.log('底稿',id,npcCatalog.length,'人',loreDomains.flatMap(d=>d.nodes).length,'处')
