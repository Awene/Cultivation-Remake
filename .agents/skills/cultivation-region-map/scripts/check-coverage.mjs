// 读取合卷时单独保留的精绘覆盖图。只有 alpha 有意义，整幅成图和 JPG 不能用于此检查。
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
const { PNG } = createRequire(new URL('../../../../新本格修仙世界地图/package.json', import.meta.url))(
  'pngjs',
)
const [file, frame, ...marks] = process.argv.slice(2)
if (!file || !frame) throw Error('用法  node check-coverage.mjs 拼接.png 左,上,宽,高 [重点左,上,宽,高 ...]')
const rect = (value) => {
  const r = value.split(',').map((v) => (v.trim() ? Number(v) : NaN))
  if (r.length !== 4 || !r.every(Number.isFinite) || r[2] <= 0 || r[3] <= 0)
    throw Error('无效范围 ' + value)
  return r
}
const [l, t, w, h] = rect(frame)
const { width: W, height: H, data } = PNG.sync.read(readFileSync(file))
const sx = W / w,
  sy = H / h
if (Math.abs(sx / sy - 1) > 0.01) throw Error('覆盖图的宽高比与取景框不符')
const threshold = 190
const alpha = (i) => data[4 * i + 3]
const unseen = new Uint8Array(W * H)
let delta = 0
for (let i = 0; i < unseen.length; i++) {
  if (alpha(i) < threshold) unseen[i] = 1
  if (alpha(i) < 255) delta++
}
if (!delta) console.warn('整幅不透明，请确认读入的是透明覆盖图')
if (delta === W * H && unseen.every(Boolean)) throw Error('全幅覆盖不足')
const p = (n) => Number(n.toFixed(3))
const reports = marks.map((value) => {
  const [x, y, a, b] = rect(value)
  if (x < l || y < t || x + a > l + w || y + b > t + h) throw Error('重点框出界 ' + value)
  const x0 = Math.floor((x - l) * sx),
    y0 = Math.floor((y - t) * sy)
  let missing = 0,
    min = 255
  for (let j = y0; j < Math.min(H, Math.ceil((y + b - t) * sy)); j++)
    for (let i = x0; i < Math.min(W, Math.ceil((x + a - l) * sx)); i++) {
      const k = j * W + i
      if (unseen[k]) missing++
      min = Math.min(min, alpha(k))
    }
  return { region: value, missing, min }
})
// 四连通的内部空隙单独排序。与外缘相通的空白可能是海面，沿岸关键细节用重点框复核。
const gaps = [],
  queue = new Int32Array(W * H)
for (let start = 0; start < unseen.length; start++) {
  if (!unseen[start]) continue
  let x0 = W,
    y0 = H,
    x1 = 0,
    y1 = 0,
    n = 0,
    min = 255
  function visit(i) {
    if (!unseen[i]) return
    unseen[i] = 0
    queue[n++] = i
  }
  visit(start)
  for (let k = 0; k < n; k++) {
    const i = queue[k],
      x = i % W,
      y = Math.floor(i / W)
    min = Math.min(alpha(i), min)
    x0 = Math.min(x0, x)
    x1 = Math.max(x1, x)
    y0 = Math.min(y0, y)
    y1 = Math.max(y1, y)
    if (x > 0) visit(i - 1)
    if (x + 1 < W) visit(i + 1)
    if (y > 0) visit(i - W)
    if (y + 1 < H) visit(i + W)
  }
  if (x0 > 0 && y0 > 0 && x1 < W - 1 && y1 < H - 1)
    gaps.push({
      pixels: n,
      min,
      region: [p(l + x0 / sx), p(t + y0 / sy), p((x1 - x0 + 1) / sx), p((y1 - y0 + 1) / sy)],
    })
}
console.log(
  JSON.stringify(
    {
      threshold,
      checks: reports,
      interiorCount: gaps.length,
      largest: gaps.sort((a, b) => b.pixels - a.pixels).slice(0, 16),
    },
    null,
    2,
  ),
)
if (reports.some((r) => r.missing)) process.exitCode = 1
