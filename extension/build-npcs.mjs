// 在离线构建时核对两套世界书。只打包本轮人物工具会读取的章节。
import fs from 'node:fs'
import { parseYaml } from '../prototype/world/yaml-lite.mjs'
import { resolveBlueprintArgs } from '../prototype/world/npc-blueprint.mjs'

const root = new URL('../', import.meta.url)
// S2 之前的地点蓝图编号快照。它防止原位置误换人，姓名或常驻地变更后仍沿用名册写明的 ID。
const originalIds = JSON.parse(fs.readFileSync(new URL('prototype/world/fanjie-local-ids.json', root), 'utf8'))
function readYamlDir(dir) {
  const base = new URL(dir, root)
  return fs.readdirSync(base).filter(f => f.endsWith('.yaml')).sort()
    .map(f => parseYaml(fs.readFileSync(new URL(f, base), 'utf8')))
}

export function buildNpcCatalog(domains = readYamlDir('lore/fanjie/')) {
  const byHome = new Map()
  const ids = new Map(), bindings = new Set()
  const entries = []
  for (const c of readYamlDir('lore/characters/')) {
    const key = c.homeNodeId + '/' + c.name
    if (!['普通人物','重要人物','核心人物'].includes(c.importance)) throw Error('人物书缺少合法 importance ' + key)
    if (byHome.has(key)) throw Error('重复人物书 ' + key)
    byHome.set(key, c)
  }
  for (const node of domains.flatMap(pack => pack.nodes)) {
    for (const row of node.roster || []) {
      const key = node.id + '/' + row.name
      if (bindings.has(key)) throw Error('同一地点重复绑定姓名 ' + key)
      bindings.add(key)
      const c = byHome.get(key)
      const id = c ? c.id : row.npcId
      if (typeof id !== 'string' || !id || id !== id.trim() || id === 'player')
        throw Error('人物须有独立的有效 ID，纯地点蓝图请填写 npcId ' + key)
      if (Object.hasOwn(row,'npcId') && row.npcId !== id) throw Error('人物书与名册 ID 冲突 ' + key)
      if (Object.hasOwn(originalIds,key) && originalIds[key] !== id)
        throw Error('原地点人物 ID 不符 ' + key + '，请核对 ' + originalIds[key])
      if (ids.has(id)) throw Error('重复人物 ID ' + id + '：' + ids.get(id) + '、' + key)
      ids.set(id,key)
      byHome.delete(key)
      const entry = {
        id, name: row.name, role: row.role, title: c?.title, aliases: c?.aliases,
        faction: c?.faction, homeNodeId: node.id, home: node.name,
        summary: c?.layers.rumor || row.summary, mode: c?.preset.mode ?? row.mode,
        gender: c?.gender,
        layers: c && { public: c.layers.public, deep: c.layers.deep, close: c.layers.close, nsfw: c.layers.nsfw },
        marital: c?.marital, importance: c?.importance ?? '普通人物'
      }
      if (entry.mode === 'preset') {
        if (row.mode !== 'preset' || row.npcId !== id || row.args || row.tool || !c?.preset.file)
          throw Error('定稿人物须在地点按 npcId 引用 ' + key)
        const preset = JSON.parse(fs.readFileSync(new URL(c.preset.file, root), 'utf8'))
        if (preset.人物ID !== id || preset.人物.姓名 !== row.name) throw Error('预设身份不一致 ' + key)
        entry.preset = {人物: preset.人物, 物品库: preset.物品库, 功法库: preset.功法库, 签名覆写: preset.签名覆写}
      } else {
        if (row.mode !== 'blueprint' || row.tool !== 'generate_character') throw Error('无效人物蓝图 ' + key)
        entry.args = resolveBlueprintArgs(row, c)
      }
      entries.push(entry)
    }
  }
  if (byHome.size) throw Error('未绑定常驻名单的人物书 ' + [...byHome.keys()].join('、'))
  return entries
}
