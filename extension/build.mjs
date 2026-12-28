// 离线构建脚本：将纯 ESM 5 模块引擎与静静态世界书/人物数据打包进 extension/cultivation-remake/
// 零 npm 依赖，运行后 TT 2.5.1 扩展完全脱离 Node，纯 WebView 独立运行。
// 用法：
//   node extension/build.mjs                # 构建雪谷切片数据 + 全套纯浏览器引擎
//   node extension/build.mjs --all-domains  # 附加打包全部 17 州世界书 JSON
//   node extension/build.mjs --check        # 检查产物中是否存在违禁 node:* 依赖

import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { parseYaml } from '../prototype/world/yaml-lite.mjs'
import { buildNpcCatalog } from './build-npcs.mjs'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const REMAKE_ROOT = path.resolve(__dirname, '..')
const EXT_DIR = path.join(__dirname, 'cultivation-remake')
const LIB_DIR = path.join(EXT_DIR, 'lib')
const DATA_DIR = path.join(EXT_DIR, 'data')

const allDomains = process.argv.includes('--all-domains')
const checkOnly = process.argv.includes('--check')

const PURE_PROTO_DIRS = [
  'arts',
  'character',
  'combat',
  'companions',
  'consumables',
  'crafting',
  'economy',
  'effects',
  'equipment',
  'growth',
  'inventory',
  'memory',
  'npc',
  'quests',
  'noncombat'
]

const WORLD_BROWSER_FILES = [
  'browser.mjs',
  'graph.mjs',
  'lore.mjs',
  'rumors.mjs',
  'tools.mjs',
  'vision.mjs',
  'yaml-lite.mjs'
]

function copyPureDir(srcDir, dstDir) {
  let count = 0
  fs.mkdirSync(dstDir, { recursive: true })
  for (const ent of fs.readdirSync(srcDir, { withFileTypes: true })) {
    if (ent.name === 'preview' || ent.name === 'evidence') continue
    const s = path.join(srcDir, ent.name)
    const d = path.join(dstDir, ent.name)
    if (ent.isDirectory()) {
      count += copyPureDir(s, d)
    } else if (ent.isFile() && ent.name.endsWith('.mjs')) {
      if (ent.name.endsWith('.test.mjs') || ent.name.startsWith('bench_') || ent.name.startsWith('validate_') || ent.name === 'demo.mjs' || ent.name.endsWith('-demo.mjs')) continue
      fs.copyFileSync(s, d)
      count++
    }
  }
  return count
}

function scanForNodeImports(dir) {
  const offenders = []
  const missingRelatives = []
  function walk(cur) {
    if (!fs.existsSync(cur)) return
    for (const ent of fs.readdirSync(cur, { withFileTypes: true })) {
      const full = path.join(cur, ent.name)
      if (ent.isDirectory()) walk(full)
      else if (ent.isFile() && (ent.name.endsWith('.mjs') || ent.name.endsWith('.js'))) {
        const text = fs.readFileSync(full, 'utf8')
        const m = text.match(/from\s+['"]node:[^'"]+['"]|require\(\s*['"]node:[^'"]+['"]\s*\)/g)
        if (m) offenders.push({ file: path.relative(EXT_DIR, full), matches: m })
        // 静态检查所有相对 import 目标是否存在，杜绝漏打包模块！
        for (const rm of text.matchAll(/from\s+['"](\.\.?\/[^'"]+)['"]/g)) {
          const target = path.resolve(path.dirname(full), rm[1])
          if (!fs.existsSync(target)) {
            missingRelatives.push({ file: path.relative(EXT_DIR, full), missing: rm[1] })
          }
        }
      }
    }
  }
  walk(dir)
  return { offenders, missingRelatives }
}

function rmDirSafe(dir) {
  if (!fs.existsSync(dir)) return
  for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, ent.name)
    if (ent.isDirectory()) rmDirSafe(p)
    else fs.unlinkSync(p)
  }
  fs.rmdirSync(dir)
}

if (!checkOnly) {
  const npcCatalog = buildNpcCatalog()
  rmDirSafe(LIB_DIR)
  rmDirSafe(DATA_DIR)
  fs.mkdirSync(LIB_DIR, { recursive: true })
  fs.mkdirSync(DATA_DIR, { recursive: true })

  let copied = 0
  for (const dirName of PURE_PROTO_DIRS) {
    copied += copyPureDir(
      path.join(REMAKE_ROOT, 'prototype', dirName),
      path.join(LIB_DIR, dirName)
    )
  }

  // 复制纯浏览器 balance/prices.mjs 与 companions/preview/model.mjs（被 growth/scales.mjs 与 character/profile/model.mjs 引用）
  const balDst = path.join(LIB_DIR, 'balance')
  fs.mkdirSync(balDst, { recursive: true })
  fs.copyFileSync(path.join(REMAKE_ROOT, 'prototype', 'balance', 'prices.mjs'), path.join(balDst, 'prices.mjs'))
  const compPreviewDst = path.join(LIB_DIR, 'companions', 'preview')
  fs.mkdirSync(compPreviewDst, { recursive: true })
  fs.copyFileSync(path.join(REMAKE_ROOT, 'prototype', 'companions', 'preview', 'model.mjs'), path.join(compPreviewDst, 'model.mjs'))
  copied += 2

  // 复制纯浏览器 world 模块（跳过含 node:fs 的 index.mjs / build-preview.mjs / sync-map.mjs）
  const worldDst = path.join(LIB_DIR, 'world')
  fs.mkdirSync(worldDst, { recursive: true })
  for (const f of WORLD_BROWSER_FILES) {
    fs.copyFileSync(path.join(REMAKE_ROOT, 'prototype', 'world', f), path.join(worldDst, f))
    copied++
  }

  // 复制纯浏览器 settlement 核心校验与提交引擎
  const settleDst = path.join(LIB_DIR, 'settlement')
  fs.mkdirSync(settleDst, { recursive: true })
  fs.copyFileSync(path.join(REMAKE_ROOT, 'prototype', 'settlement', 'mvu-commit.mjs'), path.join(settleDst, 'mvu-commit.mjs'))
  copied++

  // 离线预编译静态数据为纯 JSON（WebView 启动时直接 fetch JSON，零运行时 YAML/fs 开销）
  const rawGraph = JSON.parse(fs.readFileSync(path.join(REMAKE_ROOT, 'map/编图/凡界图谱.json'), 'utf8'))
  fs.writeFileSync(path.join(DATA_DIR, 'fanjie_graph.json'), JSON.stringify(rawGraph), 'utf8')

  const loreDir = path.join(REMAKE_ROOT, 'lore/fanjie')
  const domainFiles = allDomains
    ? fs.readdirSync(loreDir).filter(f => f.endsWith('.yaml')).sort()
    : ['04_辰州.yaml', '17_梵洲.yaml'] // 雪谷、问剑崖及断片残碑崖
  const parsedDomains = domainFiles.map(f => parseYaml(fs.readFileSync(path.join(loreDir, f), 'utf8')))
  fs.writeFileSync(path.join(DATA_DIR, 'lore_domains.json'), JSON.stringify(parsedDomains), 'utf8')
  fs.writeFileSync(path.join(DATA_DIR, 'characters.json'), JSON.stringify(npcCatalog), 'utf8')

  const hanPreset = JSON.parse(fs.readFileSync(path.join(REMAKE_ROOT, 'data/presets/characters/npc_fj_04_002_韩映雪.json'), 'utf8'))
  fs.writeFileSync(path.join(DATA_DIR, 'preset_han.json'), JSON.stringify(hanPreset), 'utf8')

  const hanLore = parseYaml(fs.readFileSync(path.join(REMAKE_ROOT, 'lore/characters/npc_fj_04_002_韩映雪.yaml'), 'utf8'))
  fs.writeFileSync(path.join(DATA_DIR, 'lore_han.json'), JSON.stringify(hanLore), 'utf8')

  console.log(`Built extension/cultivation-remake: ${copied} pure-ESM modules, ${parsedDomains.length} domain lore pack(s).`)
}

const { offenders, missingRelatives } = scanForNodeImports(EXT_DIR)
if (offenders.length) {
  console.error('FAIL: 扩展产物中发现禁用 node:* 依赖：', JSON.stringify(offenders, null, 2))
  process.exit(1)
}
if (missingRelatives.length) {
  console.error('FAIL: 扩展产物中存在缺失的相对模块引用：', JSON.stringify(missingRelatives, null, 2))
  process.exit(1)
}
console.log('PASS: 零 node:* 依赖与完整相对引用静态核验通过 ->', EXT_DIR)
