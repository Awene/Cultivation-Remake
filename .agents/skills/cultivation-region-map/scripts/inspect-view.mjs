// 只读取本机的正式阅图页。用同一个视口截取无字地表和实际选线，所有输出放在新的临时目录。
import { mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createRequire } from 'node:module'

const map = new URL('../../../../map/', import.meta.url)
const { chromium } = createRequire(new URL('package.json', map))('playwright-core')
const [mode, ...queries] = process.argv.slice(2)
if (!queries.length || !(mode === 'auto' || Number(mode) > 0 && Number.isFinite(Number(mode))))
  throw Error('用法  node inspect-view.mjs 倍率或auto 地名或ID或X,Y或X,Y@路线 [更多目标...]')

const browser = await chromium.launch({channel:'msedge', headless:true})
try {
  const page = await browser.newPage({
    viewport:{width:1280, height:860}, reducedMotion:'reduce', deviceScaleFactor:1,
  })
  page.setDefaultTimeout(15000)
  const errors = []
  page.on('pageerror', e => errors.push(e.message))
  page.on('requestfailed', r => {
    if (!r.failure()?.errorText.includes('ABORTED')) errors.push(decodeURI(r.url()))
  })
  const ready = async () => {
    await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))))
    await page.waitForFunction(() => !raf && base.complete && view.width && [...cache.values()].every(i => i.complete))
    if (errors.length || await page.isVisible('#warning') ||
        !await page.evaluate(() => base.naturalWidth && [...cache.values()].every(i => i.naturalWidth)))
      throw Error('阅图页加载失败 ' + errors.join(' '))
  }
  await page.goto(new URL('凡界舆图.html', map).href)
  await ready()
  const out = mkdtempSync(join(tmpdir(), 'fanjie-'))
  console.log(out)
  const capture = async file => {
    await ready()
    await page.locator('#atlas').screenshot({
      path:join(out, file), style:'#stage > :not(#atlas) { visibility: hidden !important }',
    })
  }
  const shots = []
  for (const [index, query] of queries.entries()) {
    const info = await page.evaluate(({query,mode}) => {
      const match = query.match(/^(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)(?:@(.+))?$/)
      const key = match ? match[3] : query
      const found = key ? places.filter(o => o.kind !== 'retired' && (o.id === key || o.name === key)) : []
      if (key && found.length !== 1)
        throw Error(found.length ? '重名，请指定 ID ' + found.map(o => o.id).join(' ') : '找不到正式地点 ' + key)
      const o = found[0], line = o?.kind === 'line'
      if (match && key && !line) throw Error('@ 后需为路线 ' + key)
      if (mode === 'auto' && match) throw Error('指定坐标时请用数字倍率')
      const road = line && journey(o.i)
      const path = line ? (road?.path === o.i ? journeyPoints(road) : routePoints(o)) : null
      const x = match ? Number(match[1]) : o.x, y = match ? Number(match[2]) : o.y
      if (!(x >= l && x <= l+w && y >= t && y <= t+h)) throw Error('坐标超出凡界 ' + query)
      cancelAnimationFrame(animation)
      fit = labels = false
      active = over = -1
      activePart = hoveredPart = null
      if (mode === 'auto') {
        const points = path || (o.kind === 'area' ? o.points : [[x,y]])
        const xs = points.map(p => p[0]), ys = points.map(p => p[1])
        const a = Math.min(...xs), b = Math.max(...xs), c = Math.min(...ys), d = Math.max(...ys)
        view.x = (a+b)/2
        view.y = (c+d)/2
        view.s = Math.min(detail.z, view.width / (Math.max(b-a,o.w||0)+16),
          view.height / (Math.max(d-c,o.h||0)+16))
      } else {
        if (+mode < homeScale() || +mode > detail.z * 1.6) throw Error('倍率超出阅图范围 ' + mode)
        Object.assign(view, {x, y, s:+mode})
      }
      clampView()
      renderSoon()
      return {query, id:o?.id, kind:o?.kind, i:o?.i, center:[view.x,view.y], scale:view.s,
              ends:path ? [path[0],path.at(-1)] : undefined}
    }, {query,mode})
    const tag = String(index+1).padStart(2,'0')
    info.clean = tag + '-map.png'
    await capture(info.clean)
    if (info.kind === 'line') {
      await page.evaluate(i => { active = i; renderSoon() }, info.i)
      info.overlay = tag + '-line.png'
      await capture(info.overlay)
    }
    console.log(JSON.stringify(info))
    shots.push(info)
  }
  writeFileSync(join(out,'views.json'), JSON.stringify(shots,null,2)+'\n')
} finally {
  await browser.close()
}
