// 人物世界书 v2.2 批量质量校验脚本（校验 YAML 结构、三档红线、外观魅力与 NSFW 四维门控、地标存在性、静态 JSON 复现与防坍缩禁词）
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { parseYaml, createWorldSystem } from '../world/index.mjs'
import { 复现参数, 创建样本 } from './profile/model.mjs'
import { compileGeminiBrief } from '../memory/handoff.mjs'
import { MemoryEngine } from '../memory/memory.mjs'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const REMAKE_ROOT = path.resolve(__dirname, '../..')

const rawGraph = JSON.parse(fs.readFileSync(path.join(REMAKE_ROOT, 'map/编图/凡界图谱.json'), 'utf8'))
const domainDir = path.join(REMAKE_ROOT, 'lore/fanjie')
const domainPacks = fs.readdirSync(domainDir).filter(f => f.endsWith('.yaml')).sort()
  .map(f => parseYaml(fs.readFileSync(path.join(domainDir, f), 'utf8')))
const world = createWorldSystem(rawGraph, domainPacks)

// 建立 nodeId -> 真实地标名集合
const landmarksByNode = new Map()
for (const pack of domainPacks) {
  for (const n of pack.nodes || []) {
    const names = new Set([
      ...(n.public?.landmarks || []).map(l => l.name),
      ...(n.inside?.landmarks || []).map(l => l.name)
    ])
    landmarksByNode.set(n.id, names)
  }
}

const TITLE_SUFFIX_RE = /(真人|道君|道人|道长|老祖|禅师|大师|法王|尊者|上人|剑尊|仙子|圣女|圣子|大祭司|宗主|掌门|城主|阁主|长老|君|鬼母)$/

const FORBIDDEN_PATTERNS = [
  '但有界限', '所以你若真在', '蕾丝', '吊带袜', '下品灵石', '中品灵石', '上品灵石',
  '① ', '② ', '③ ',
  // v2.2 压测筛出的高频复读重灾区词条
  '指节轻叩', '指尖轻叩', '脂软似凝膏', '深潭玉壶', '浸水明玉', '薄雪融霜',
  '挺拔如削玉', '一线冷玉', '冷玉环', '朱砂樱桃', '重瓣莲花',
  '吸尘器', '液压钳', '震动棒', '橡胶轮胎', '费洛蒙'
]

const charDir = path.join(REMAKE_ROOT, 'lore/characters')
const files = fs.readdirSync(charDir).filter(f => f.endsWith('.yaml')).sort()
const errors = []
const report = []
const loadedLores = {}

for (const file of files) {
  const full = path.join(charDir, file)
  const rawText = fs.readFileSync(full, 'utf8')
  const c = parseYaml(rawText)
  loadedLores[c.id] = c

  const err = (msg) => errors.push(`${file}: ${msg}`)
  if (!c.id || !c.name) err('缺少 id 或 name')
  if (TITLE_SUFFIX_RE.test(c.name || '')) err(`name「${c.name}」包含称号后缀！正式姓名与 title 必须严格分离`)
  if (c.title === undefined) err('缺少 title 字段（称号，无称号时填 ""）')
  if (!['T1', 'T2'].includes(c.tier)) err(`无效 tier: ${c.tier}`)
  if (!['女', '男'].includes(c.gender)) err(`无效 gender: ${c.gender}`)
  if (!world.graph.nodeById.has(c.homeNodeId)) err(`homeNodeId 不存在于凡界图谱: ${c.homeNodeId}`)

  const validLandmarks = landmarksByNode.get(c.homeNodeId) || new Set()
  for (const lm of c.homeLandmarks || []) {
    if (!validLandmarks.has(lm)) err(`homeLandmarks「${lm}」不存在于节点 ${c.homeNodeId} 的正式地标表中`)
  }

  // 红线：仅 T1 女性写 appearanceDetails 与门控 layers.nsfw，其他全部严禁出现
  const hasAppDetails = Boolean(c.layers?.public?.appearanceDetails)
  const hasNsfw = Boolean(c.layers?.nsfw)
  if (c.tier === 'T1' && c.gender === '女') {
    if (!hasAppDetails) err('T1 女性缺少 public.appearanceDetails')
    if (!hasNsfw) {
      err('T1 女性缺少门控 layers.nsfw')
    } else {
      if (c.layers.nsfw.gate?.nsfwOnly !== true) err('T1 女性 layers.nsfw.gate.nsfwOnly 必须为 true')
      for (const nk of ['elementBasis', 'oral', 'breasts', 'vaginal', 'anal', 'responseStyle', 'virginityNote']) {
        if (!c.layers.nsfw[nk]) err(`T1 女性 layers.nsfw 缺少字段 ${nk}`)
      }
      const vn = c.layers.nsfw.virginityNote
      if (!vn || typeof vn !== 'object' || !vn.intact || !vn.lost) {
        err('T1 女性 layers.nsfw.virginityNote 必须同时具备 intact 与 lost 两条（无论初始元阴真假，供运行时按态拼装）')
      }
    }
  } else {
    if (hasAppDetails) err(`${c.tier} ${c.gender}性严禁编写 public.appearanceDetails`)
    if (hasNsfw) err(`${c.tier} ${c.gender}性严禁编写 layers.nsfw`)
  }

  // 婚配与初始元阴/元阳校验（v2.3）
  if (c.marital && ['已婚', '有道侣'].includes(c.marital.status) && !c.marital.spouse) {
    err(`marital.status=${c.marital.status} 时必须填写 spouse 配偶名`)
  }
  if (c.tier === 'T1') {
    if (typeof c.initialPurity !== 'boolean') err('T1 人物必须显式设定 initialPurity (true|false)')
  } else if (c.tier === 'T2') {
    const hasMaritalPurity = ['已婚', '有道侣', '丧偶', '离异'].includes(c.marital?.status)
    if (c.initialPurity !== undefined && !hasMaritalPurity) {
      err('T2 未婚人物默认省略 initialPurity，交由运行时正文自编')
    }
    if (c.preset?.mode === 'blueprint' && !hasMaritalPurity) {
      if (c.preset.blueprintArgs?.元阴 !== undefined || c.preset.blueprintArgs?.元阳 !== undefined) {
        err('T2 未婚人物 blueprintArgs 不应硬填 元阴/元阳，须省略交由运行时生成')
      }
    }
  }

  // 红线：T2 严禁出现 layers.close；T1 必须包含有效 close
  const hasClose = Boolean(c.layers?.close)
  if (c.tier === 'T2' && hasClose) err('T2 人物严禁编写 layers.close 亲密/托付层')
  if (c.tier === 'T1') {
    if (!hasClose || !['romance', 'bond'].includes(c.layers.close.type)) err('T1 人物缺少合法 layers.close (type: romance|bond)')
  }

  // v2.0 必填字段：voice + situation + deep.anchors + secrets
  const pub = c.layers?.public || {}
  if (!pub.voice?.style || !pub.voice?.samples?.length) err('缺少 public.voice 声口与原声例句')
  if (!pub.stylePreference) err('缺少 public.stylePreference（取代旧 defaultClothing）')
  if (!c.layers?.situation?.agenda || !c.layers?.situation?.hooks?.length) err('缺少 layers.situation.agenda 或 hooks')
  if (!c.layers?.deep?.core || !c.layers?.deep?.anchors?.length) err('缺少 layers.deep.core 或 anchors')
  if (!c.secrets?.length) err('缺少 secrets 规划暗面')

  // 违禁词扫描
  for (const bad of FORBIDDEN_PATTERNS) {
    if (rawText.includes(bad)) err(`命中禁词/旧卡八股词：「${bad}」`)
  }

  // 静态 JSON 预设复现校验
  if (c.preset?.mode === 'preset') {
    const pPath = path.join(REMAKE_ROOT, c.preset.file || '')
    if (!fs.existsSync(pPath)) {
      err(`静态预设文件不存在: ${c.preset.file}`)
    } else {
      const pText = fs.readFileSync(pPath, 'utf8')
      const pObj = JSON.parse(pText)
      if (pObj.人物ID !== c.id) err(`预设 JSON 人物ID (${pObj.人物ID}) 与 YAML id (${c.id}) 不一致`)
      if (pObj.人物?.姓名 !== c.name) err(`预设 JSON 人物.姓名 (${pObj.人物?.姓名}) 与 YAML name (${c.name}) 不一致`)
      if ((pObj.称号 ?? pObj.人物?.称号 ?? '') !== (c.title ?? '')) err(`预设 JSON 称号 (${pObj.称号 ?? pObj.人物?.称号 ?? ''}) 与 YAML title (${c.title ?? ''}) 不一致`)
      const purityField = c.gender === '男' ? '元阳' : '元阴'
      if (typeof c.initialPurity === 'boolean' && pObj.生成入参?.[purityField] !== c.initialPurity) {
        err(`预设 JSON 生成入参.${purityField} (${pObj.生成入参?.[purityField]}) 与 YAML initialPurity (${c.initialPurity}) 不一致`)
      }
      const [, seed, req] = 复现参数(pText)
      const repro = 创建样本(req, seed)
      if (JSON.stringify(repro.p.属性) !== JSON.stringify(pObj.人物.属性)) {
        err(`预设 JSON (${c.preset.file}) 无法通过 复现参数() 精确复现`)
      }
    }
  } else if (c.preset?.mode === 'blueprint') {
    if (!c.preset.blueprintArgs?.姓名) err('blueprint 模式缺少 blueprintArgs')
  } else {
    err(`未知 preset.mode: ${c.preset?.mode}`)
  }

  const hanChars = (rawText.match(/[\u4e00-\u9fff]/g) || []).length
  report.push({
    file, id: c.id, name: c.name, title: c.title, tier: c.tier, gender: c.gender,
    presetMode: c.preset?.mode, hasAppDetails, hasNsfw, closeType: c.layers?.close?.type || 'none',
    hanChars
  })
}

// 运行时门控联检 1（默认 SFW 模式）：验证 handoff.mjs 对 v2.2 人物的门控裁切、零泄密，以及 layers.nsfw 0 字节拦截！
const dummyMem = new MemoryEngine({ volumes: [], chapters: [], events: [], floors: {} })
const baseHandoff = {
  scene: { nodeId: 'loc_fj_04_001', specificPlace: '天玄殿', timeAnchor: '7217年冬', timeAdvance: '半盏茶', presentNpcIds: ['npc_fj_04_002', 'npc_fj_04_001', 'npc_fj_11_003'] },
  refs: {
    locations: ['loc_fj_04_001'],
    characters: [
      { id: 'npc_fj_04_002', fields: ['appearance', 'manner', 'deep', 'confession', 'companion', 'nsfw'] },
      { id: 'npc_fj_04_001', fields: ['appearance', 'manner', 'deep', 'confession', 'companion', 'nsfw'] },
      { id: 'npc_fj_11_003', fields: ['appearance', 'manner', 'confession', 'nsfw'] }
    ],
    events: [],
    mvu: []
  },
  beats: [{ order: 1, summary: '初见寒暄试探。', panelId: null, newFacts: [], observableBy: ['player'] }],
  factsLocked: ['初见无冲突'],
  visibilityGuards: ['不知暗面'],
  writingFuel: { sensory: ['殿外寒风'], subtextCues: ['目光打量'], pacing: '平缓', doNotInvent: ['不添路人'] },
  profilesToGenerate: [],
  stopAt: '停在问话后。'
}
const baseMvu = {
  player: { 姓名: '沈青舟', 境界: '元婴初期', 着装: '青衫', 武器外观: '折扇', 气色: '完好', 灵石量级: '宽裕' },
  npcs: {
    npc_fj_04_002: { 可见境界: '元婴中期', 着装: '赤赭狐毛劲装', 气色: '完好', 好感度: 10, 道侣: false, 元阴: true, 关系: '初见' },
    npc_fj_04_001: { 可见境界: '化神后期', 着装: '旧麻棉剑氅', 气色: '懒散', 好感度: 70, 道侣: false, 关系: '忘年交' },
    npc_fj_11_003: { 可见境界: '元婴前期', 着装: '焦糖帆布工装', 气色: '精干', 好感度: 80, 道侣: false, 关系: '交易对象' }
  }
}

const sfwBrief = compileGeminiBrief(baseHandoff, {
  world, mem: dummyMem, characterLoresById: loadedLores, mvuState: baseMvu, allowNsfw: false
})

if (!sfwBrief.briefText.includes('外观魅力细节') || !sfwBrief.briefText.includes('原声例句')) {
  errors.push('handoff 编译器未正确展开 v2.2 appearanceDetails 或 voice.samples')
}
if (!sfwBrief.briefText.includes('[托付转向]')) {
  errors.push('handoff 编译器未正确解锁莫决云 bond.turning 托付转向层')
}
if (sfwBrief.briefText.includes('亲密体态档案') || sfwBrief.briefText.includes('口腔唇舌')) {
  errors.push('SFW 门控失效：allowNsfw=false 时 layers.nsfw 渗入了 Gemini 简报！')
}
if (!sfwBrief.securityLog.some(l => l.includes('韩映雪.nsfw'))) {
  errors.push('SFW 模式下韩映雪.nsfw 未记录拦截日志')
}
if (!sfwBrief.securityLog.some(l => l.includes('公输绫.confession'))) {
  errors.push('T2 人物公输绫高好感请求 confession 未被拦截')
}
// 动态检查所有 secrets 文本绝不泄漏到 Gemini 简报
for (const c of Object.values(loadedLores)) {
  for (const sec of c.secrets || []) {
    const snippet = String(sec.text || '').slice(0, 12)
    if (snippet.length >= 6 && sfwBrief.briefText.includes(snippet)) {
      errors.push(`暗面泄密：${c.name} 的 secrets 片段「${snippet}」渗入 Gemini 简报！`)
    }
  }
}

// 运行时门控联检 2（NSFW 激活模式）：验证 T1 女性正确解锁 4 维 nsfw + 按元阴状态只拼装 intact 或 lost，而 T1 男与 T2 女仍被拦截！
const nsfwBriefIntact = compileGeminiBrief(
  { ...baseHandoff, scene: { ...baseHandoff.scene, nsfwActive: true } },
  { world, mem: dummyMem, characterLoresById: loadedLores, mvuState: baseMvu, allowNsfw: true }
)
if (!nsfwBriefIntact.briefText.includes('亲密体态档案') || !nsfwBriefIntact.briefText.includes('口腔唇舌') || !nsfwBriefIntact.briefText.includes('后庭特征')) {
  errors.push('NSFW 激活模式下未正确放行韩映雪的四维 layers.nsfw')
}
if (!nsfwBriefIntact.briefText.includes('元阴未泄反应') || nsfwBriefIntact.briefText.includes('元阴已失/熟稔反应')) {
  errors.push('元阴=true 拼装分流异常：应只拼装 intact 而不包含 lost')
}
const lostMvu = {
  ...baseMvu,
  npcs: { ...baseMvu.npcs, npc_fj_04_002: { ...baseMvu.npcs.npc_fj_04_002, 元阴: false } }
}
const nsfwBriefLost = compileGeminiBrief(
  { ...baseHandoff, scene: { ...baseHandoff.scene, nsfwActive: true } },
  { world, mem: dummyMem, characterLoresById: loadedLores, mvuState: lostMvu, allowNsfw: true }
)
if (!nsfwBriefLost.briefText.includes('元阴已失/熟稔反应') || nsfwBriefLost.briefText.includes('元阴未泄反应')) {
  errors.push('元阴=false 拼装分流异常：应只拼装 lost 而不包含 intact')
}
if (!nsfwBriefIntact.securityLog.some(l => l.includes('莫决云.nsfw')) || !nsfwBriefIntact.securityLog.some(l => l.includes('公输绫.nsfw'))) {
  errors.push('NSFW 激活模式下未正确拦截 T1 男性或 T2 女性的 nsfw 字段')
}

console.log(JSON.stringify({
  checkedCount: report.length,
  errorCount: errors.length,
  report,
  sfwSecurityLog: sfwBrief.securityLog,
  nsfwSecurityLog: nsfwBriefIntact.securityLog,
  errors
}, null, 2))
if (errors.length) process.exit(1)
console.log('PASS: All character worldbooks v2.3 + JSON presets + SFW/NSFW & purity-branch gating verified!')
