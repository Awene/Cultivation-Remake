// 在手定的窄带里让分界绕开墨线。源、汇分别锁在指定区域最内和最外侧。
import { createCanvas } from '@napi-rs/canvas'
export function chooseSeam(outline, W, H, margin, base, art, penalty) {
  const mask = createCanvas(W, H),
    c = mask.getContext('2d')
  c.beginPath()
  for (const [x, y] of outline) c.lineTo(x, y)
  c.closePath()
  c.fillStyle = 'white'
  c.fill()
  c.lineJoin = 'round'
  c.strokeStyle = '#888'
  c.lineWidth = margin * 2
  c.stroke()
  const buf = c.getImageData(0, 0, W, H).data
  const keys = new Int32Array(W * H),
    nodes = []
  for (let i = 0; i < keys.length; i++) {
    const tone = buf[4 * i]
    if (buf[i * 4 + 3] < 128) {
      keys[i] = 1
      continue
    }
    if (tone >= 225) {
      keys[i] = 0
      continue
    }
    keys[i] = nodes.length + 2
    nodes.push(i)
  }
  const head = Array.from({ length: nodes.length + 2 }, () => [])
  function link(i, j, capacity) {
    if (i === j) return
    const a = { to: j, cap: capacity },
      b = { to: i, cap: capacity }
    a.rev = b
    b.rev = a
    head[i].push(a)
    head[j].push(b)
  }
  function tone(a, p) {
    return a[4 * p + 1]
  }
  const score = new Float32Array(W * H)
  for (const i of nodes) {
    const L = tone(base, i),
      R = tone(art, i)
    const step = (a) =>
      Math.abs(tone(a, i + 1) - tone(a, i - 1)) + Math.abs(tone(a, i + W) - tone(a, i - W))
    const gradient = i > W && i < W * (H - 1) ? step(base) + step(art) : 0
    const weight = penalty ? penalty[i * 4 + 3] / 255 : 0
    score[i] =
      3 +
      Math.min(25, Math.abs(L - R)) ** 1.3 +
      0.23 * gradient +
      0.035 * Math.max(0, 414 - L - R) +
      weight * 300
  }
  for (const i of nodes) {
    const a = keys[i]
    const edges = []
    if (i % W) edges.push(i - 1)
    if (i % W < W - 1) edges.push(i + 1)
    if (i >= W) edges.push(i - W)
    if (i < W * (H - 1)) edges.push(i + W)
    for (const j of edges) {
      const b = keys[j]
      if (b < 2) link(a, b, score[i])
      else if (b > a) link(a, b, (score[i] + score[j]) * 0.5)
    }
  }
  const dist = new Int32Array(head.length),
    iter = new Int32Array(head.length),
    q = new Int32Array(head.length)
  function bfs() {
    dist.fill(-1)
    dist[0] = 0
    q[0] = 0
    let end = 1
    for (let pos = 0; pos < end; pos++) {
      let i = q[pos]
      for (const e of head[i]) {
        if (e.cap > 1e-6 && dist[e.to] < 0) {
          dist[e.to] = dist[i] + 1
          q[end++] = e.to
        }
      }
    }
    return dist[1] >= 0
  }
  function dfs(i, max) {
    if (i === 1) return max
    for (; iter[i] < head[i].length; iter[i]++) {
      const e = head[i][iter[i]]
      if (e.cap > 1e-6 && dist[e.to] === dist[i] + 1) {
        const flow = dfs(e.to, Math.min(max, e.cap))
        if (flow > 1e-6) {
          e.cap -= flow
          e.rev.cap += flow
          return flow
        }
      }
    }
    return 0
  }
  while (bfs()) {
    iter.fill(0)
    while (dfs(0, 1e6) > 1e-6) {}
  }
  const pix = c.createImageData(W, H)
  for (let i = 0; i < keys.length; i++) {
    pix.data[i * 4 + 3] = dist[keys[i]] >= 0 ? 255 : 0
  }
  c.putImageData(pix, 0, 0)
  return mask
}
