// 只读。区内判定用外接框，宁可包含跨区候选，也不按中心点裁掉一条路。
import { readFileSync } from 'node:fs'
import { crc32 } from 'node:zlib'

const [path, mode, ...rest] = process.argv.slice(2)
const fail = (message) => {
  throw new Error(message)
}
if (!path || rest.length) fail('用法  node inspect-draft.mjs 工程文件 [左,上,宽,高 | --full]')
const decode = (bytes) => JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes))
function readDraft(buf) {
  if (buf[0] !== 137) return decode(buf)
  if (buf.subarray(0, 8).toString('hex') !== '89504e470d0a1a0a') fail('PNG 文件头无效')
  const tag = Buffer.from('FanjieDraft\0\0\0\0\0')
  for (let pos = 8; pos + 12 <= buf.length;) {
    const end = pos + 8 + buf.readUInt32BE(pos)
    if (end + 4 > buf.length) fail('PNG 区块不完整')
    if (
      buf.toString('ascii', pos + 4, pos + 8) === 'iTXt' &&
      buf
        .subarray(pos + 8, end)
        .subarray(0, tag.length)
        .equals(tag)
    ) {
      if (crc32(buf.subarray(pos + 4, end)) !== buf.readUInt32BE(end))
        fail('FanjieDraft 校验失败，请使用原始导出')
      return decode(buf.subarray(pos + 8 + tag.length, end))
    }
    pos = end + 4
  }
  fail('没有凡界编辑器的 FanjieDraft，请查找工程 JSON 或原始 PNG')
}
const doc = readDraft(readFileSync(path))
const legacy = doc.format === 'fan-jie/24547/05@1'
if (
  (!legacy && doc.format !== 'fan-jie/24547/world@2') ||
  !Array.isArray(doc.items) ||
  (doc.atlas?.seed != null && String(doc.atlas.seed) !== '24547')
)
  fail('不匹配 G 24547 编辑器工程，请核对版本和种子')
const full = mode === '--full'
const box = mode && !full ? mode.split(',').map((v) => (v.trim() ? Number(v) : NaN)) : null
if (box && (box.length !== 4 || !box.every(Number.isFinite) || box[2] <= 0 || box[3] <= 0))
  fail('取景框需要 G 坐标左,上,宽,高')
const ids = new Set(),
  candidates = [],
  discarded = []
let unplaced = 0
for (const item of doc.items) {
  const { id, name, type, state, note, geom, flow } = item
  if (!id || ids.has(id)) fail('编号缺失或重复 ' + id)
  ids.add(id)
  if (geom == null) {
    unplaced++
    continue
  }
  const { kind, points, radiusG } = geom
  const minimum = new Map([
    ['point', 1],
    ['line', 2],
    ['area', 3],
  ]).get(kind)
  if (
    !minimum ||
    !Array.isArray(points) ||
    points.length < minimum ||
    (kind === 'point' && points.length !== 1) ||
    !points.every((p) => Array.isArray(p) && p.length === 2 && p.every(Number.isFinite))
  )
    fail('点线面坐标无效 ' + id)
  const x = points.map((p) => p[0]),
    y = points.map((p) => p[1])
  if (radiusG !== undefined && (kind !== 'point' || !Number.isFinite(radiusG) || radiusG <= 0))
    fail('地点绘制半径无效 ' + id)
  const r = radiusG ?? 0
  const bounds = [Math.min(...x) - r, Math.min(...y) - r, Math.max(...x) + r, Math.max(...y) + r]
  if (
    box &&
    (bounds[0] > box[0] + box[2] || bounds[2] < box[0] || bounds[1] > box[1] + box[3] || bounds[3] < box[1])
  )
    continue
  const row = { id, name, type, state, note, kind, flow, bounds }
  if (r) Object.assign(row, { centerG: points[0], radiusG: r, radiusPixels: r * 8 })
  if (state === '舍弃') discarded.push(row)
  else candidates.push(row)
}
const areaNotes = legacy ? { 5: { intro: doc.intro, remark: doc.remark } } : doc.areaNotes
const report = {
  format: doc.format,
  exportedAt: doc.exportedAt,
  focus: doc.atlas?.focus,
  areaNotes,
  frame: box,
  total: doc.items.length,
  unplaced,
  matched: candidates.length,
  discarded,
  candidates,
}
console.log(JSON.stringify(full ? doc : report, null, 2))
