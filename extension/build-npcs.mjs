// 在离线构建时核对两套世界书。只打包本轮人物工具会读取的章节。
import fs from 'node:fs'
import { parseYaml } from '../prototype/world/yaml-lite.mjs'
import { hashText } from '../prototype/settlement/mvu-commit.mjs'

const root = new URL('../', import.meta.url)
function readYamlDir(dir) {
  const base = new URL(dir, root)
  return fs.readdirSync(base).filter(f => f.endsWith('.yaml')).sort()
    .map(f => parseYaml(fs.readFileSync(new URL(f, base), 'utf8')))
}

export function buildNpcCatalog() {
  const byHome = new Map()
  const ids = new Set()
  const entries = []
  for (const c of readYamlDir('lore/characters/')) {
    const key = c.homeNodeId + '/' + c.name
    if (!['普通人物','重要人物','核心人物'].includes(c.importance)) throw Error('人物书缺少合法 importance ' + key)
    if (byHome.has(key)) throw Error('重复人物书 ' + key)
    byHome.set(key, c)
  }
  for (const node of readYamlDir('lore/fanjie/').flatMap(pack => pack.nodes)) {
    for (const row of node.roster || []) {
      const key = node.id + '/' + row.name
      const c = byHome.get(key)
      const id = c?.id ?? row.npcId ?? 'npc_local_' + hashText(key)
      if (ids.has(id) || (row.npcId && row.npcId !== id)) throw Error('地点人物 ID 冲突 ' + key)
      ids.add(id)
      byHome.delete(key)
      const entry = {
        id, name: row.name, role: row.role, title: c?.title, aliases: c?.aliases,
        faction: c?.faction, homeNodeId: node.id, home: node.name,
        summary: c?.layers.rumor || row.summary, mode: c?.preset.mode ?? row.mode,
        layers: c && { public: c.layers.public, deep: c.layers.deep, close: c.layers.close },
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
        const {性别, ...args} = c?.preset.blueprintArgs ?? row.args
        if (args.姓名 !== row.name) throw Error('蓝图姓名不一致 ' + key)
        // 性别是人物书的描述字段，不是数值生成器参数。保留显式设定，缺省时按对应衣款生成。
        const gender = c?.gender ?? 性别
        if (gender && args.元阴 === undefined && args.元阳 === undefined)
          args[gender === '女' ? '元阴' : '元阳'] = c?.initialPurity ?? true
        entry.args = args
      }
      entries.push(entry)
    }
  }
  if (byHome.size) throw Error('未绑定常驻名单的人物书 ' + [...byHome.keys()].join('、'))
  return entries
}
