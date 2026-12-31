import {readFileSync,writeFileSync,readdirSync} from 'node:fs'
import {join} from 'node:path'
import {createHash} from 'node:crypto'
import {parseYaml} from '../prototype/world/yaml-lite.mjs'
import {entryRevision} from './cultivation-remake/src/entry-template.mjs'
import {dataFiles,describeRelease,shellVersion} from './cultivation-remake/src/release-context.mjs'
const read=path=>readFileSync(path,'utf8').replaceAll('\r\n','\n')
const json=path=>JSON.parse(read(path))
const hash=value=>createHash('sha256').update(value).digest('hex')

// 只允许本次源码及其一致的镜像进入包。外层按钮和可选美术不决定游戏发行身份。
export function checkBuildInputs(root,dir) {
  const sources={fanjie_graph:'map/编图/凡界图谱.json',
    preset_han:'data/presets/characters/npc_fj_04_002_韩映雪.json',lore_han:'lore/characters/npc_fj_04_002_韩映雪.yaml'}
  for(const [name,source] of Object.entries(sources)) {
    const input=join(root,source)
    const expected=source.endsWith('yaml')?parseYaml(read(input)):json(input)
    if (JSON.stringify(json(join(dir,'data',name+'.json')))!==JSON.stringify(expected))
      throw Error('请重建不匹配的资料 '+source)
  }
  const files={}
  for (const path of readdirSync(join(dir,'lib'),{recursive:true}).sort()) {
    if (!path.endsWith('.mjs')) continue
    const text=read(join(dir,'lib',path))
    if (text!==read(join(root,'prototype',path))) throw Error('规则镜像不一致 '+path)
    files['lib/'+path.replaceAll('\\','/')]=hash(text)
  }
  for(const path of ['slice-session','folio-context','folio-edit','settlement-inventory','settlement-fallback','save-codec','opening-state','planner-groups','physique-action','reincarnation'])
    files[path]=hash(read(join(dir,'src',path+'.mjs')))
  return hash(JSON.stringify(files))
}

export async function writeRelease(dir,implementation,art) {
  const data=Object.fromEntries(Object.entries(dataFiles).map(([key,name])=>[key,json(join(dir,'data',name+'.json'))]))
  const manifest=await describeRelease(data,{entryRevision,implementation})
  const bundled={shellVersion,manifest,artHash:hash(JSON.stringify(art))}
  writeFileSync(join(dir,'src/bundled.mjs'),'export const bundled='+JSON.stringify(bundled)+'\n')
  return bundled
}
