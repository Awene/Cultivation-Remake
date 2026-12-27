// 在隔离浏览器里读取编辑器和正式图，不接触作者浏览器的本机草稿。
// node 编图/核对图志.mjs [--strict] [--draft 已导出的草稿.json]
import { chromium } from 'playwright-core'
import fs from 'node:fs'
import { execFileSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import path from 'node:path'
import assert from 'node:assert/strict'
import { parseYaml } from '../../prototype/world/yaml-lite.mjs'

const args = process.argv.slice(2)
const draftPath = args.includes('--draft') ? path.resolve(args[args.indexOf('--draft') + 1]) : null
process.chdir(fileURLToPath(new URL('../', import.meta.url)))
const read = name => JSON.parse(fs.readFileSync(name,'utf8').replace(/^\uFEFF/, ''))
const graph = read('编图/凡界图谱.json')
const lock = read('编图/编号映射.json').items
const errors = []
function check(ok, ...msg) {
  if (!ok) errors.push(msg.join(' · '))
}
function index(rows, key, source) {
  const result = new Map()
  for (const o of rows) {
    check(o[key] && !result.has(o[key]), source, '编号缺失或重复', o[key], o.name)
    result.set(o[key], o)
  }
  return result
}
const eq = (a,b) => JSON.stringify(a) === JSON.stringify(b)
const point = index(graph.nodes, 'legacyId', '图谱地点')
const areas = index(graph.areas, 'legacyId', '图谱范围')
const routes = index(graph.routes, 'legacyId', '交通线')
const registered = index(Object.values(lock),'worldId','编号表')
const runtime = '../extension/cultivation-remake/data/'
if (fs.existsSync(runtime+'fanjie_graph.json')) check(eq(read(runtime+'fanjie_graph.json'),graph), '扩展图谱与正式图谱不一致')
if (fs.existsSync(runtime+'lore_domains.json')) {
  for (const d of read(runtime+'lore_domains.json')) {
    const file = '../lore/fanjie/'+d.domain.code+'_'+d.domain.name+'.yaml'
    check(eq(d,parseYaml(fs.readFileSync(file,'utf8'))), file, '扩展内已打包的世界书与来源不一致')
  }
}
const ids = index([...graph.nodes,...graph.junctions], 'id', '交通节点')
for (const r of graph.routes) {
  check(r.from === r.via[0] && r.to === r.via.at(-1) && r.via.length >= 2 && r.from !== r.to, r.name,'路线端点')
  for (const id of r.via) check(ids.has(id),r.name,'不存在的节点',id)
  check(new Set(r.via).size === r.via.length, r.name, '重复停靠')
}
for (const [a,b] of graph.overland) check(ids.has(a)&&ids.has(b), a, b, '越野边缺节点')
check(!graph.stats.unSnappedRoutes && !graph.stats.dupNodes, '存在断路或重名', graph.stats.unSnappedRoutes,graph.stats.dupNodes)
const logical = new Set(['strait-x-suyuboat','fusang-westsea','canghai-westabysslane','canghai-southouterlane','canghai-eastdock-branch'])
const browser = await chromium.launch({channel:'msedge',headless:true})
const url = name => new URL('../'+name,import.meta.url).href
try {
  const map = await browser.newPage()
  map.on('pageerror', err => errors.push(err.message))
  await map.goto(url('凡界舆图.html'))
  await map.waitForFunction(()=> typeof interactive!=='undefined' && Boolean(window.FANJIE_LORE))
  const display = await map.evaluate(()=>items.filter(o=>['point','area','line'].includes(o.kind)).map(o=>({
    id:o.id,name:o.name,kind:o.kind,points:o.points,worldId:o.worldId,hasLore:!!FANJIE_LORE.nodes[o.id],
    textMatches:o.text===FANJIE_LORE.nodes[o.id]?.text
  })))
  const book = index(display, 'id','正式图')
  for(const n of [...graph.nodes,...graph.areas,...graph.routes]){
    const o = book.get(n.legacyId)
    if(!o && logical.has(n.legacyId)) continue
    check(o && n.name===o.name, n.id,n.name,'正式图缺项或异名',o?.name)
    if(o?.kind==='point') check(o.worldId===n.id && o.hasLore && o.textMatches,n.id,'地志未正确绑定')
  }
  const run = async(draft, label) => {
    const editor = await browser.newPage()
    editor.on('pageerror', err => errors.push(err.message))
    if (draft) await editor.addInitScript(d => {
      if (decodeURIComponent(location.pathname).endsWith('05区兴趣点编辑器.html')) {
        const key='fan-jie-24547-z05.v1'
        if (!localStorage.getItem(key)) localStorage.setItem(key,JSON.stringify(d))
      }
    },draft)
    await editor.goto(url('05区兴趣点编辑器.html'))
    const results = async()=>{
      await editor.waitForFunction(()=>typeof loaded!=='undefined' && loaded && typeof handoff==='function')
      return editor.evaluate(()=>handoff().items.filter(o=>o.geom && o.type!=='批注'))
    }
    const list = await results()
    if (draft) {
      await editor.reload()
      check(eq(list,await results()),label,'重开草稿发生二次变动')
    }
    const placed = index(list,'id',label)
    index(list,'worldId',label+'永久编号')
    for(const d of list){
      const rec = lock[d.id], o=book.get(d.id)
      check(rec && registered.has(d.worldId) && d.worldId===rec.worldId && rec.name===d.name,label,'锁定表不一致',d.id,d.name,d.worldId)
      if (d.type==='屏障'||d.name==='屏障') continue
      check(o ? (o.name===d.name && o.kind===d.geom.kind) : logical.has(d.id),label,d.name,'正式地图无对应项或同号异名',o?.name)
      if(d.geom.kind==='point') {
        const n=point.get(d.id)
        check(n && n.id===d.worldId && n.name===d.name && n.type===d.type && n.domain===d.domainName && eq(n.coord,d.geom.points[0]) && eq(o?.points?.[0],n.coord),label,'地点编号、名称、类型、坐标或归属不同',d.name)
      } else if(d.geom.kind==='area') {
        check(eq(areas.get(d.id)?.points,d.geom.points)&&eq(o?.points,d.geom.points),label,d.name,'区域范围有差异')
      } else {
        const r=routes.get(d.id)
        if (['商路','洞穴','水域'].includes(d.type)) check(r && r.name===d.name && r.id===d.worldId && r.type===d.type,label,d.name,'路线不一致')
        else check(!r,label,d.name,'非通行地物误入交通网')
        let i=0
        for(const p of d.geom.points) if (eq(p,o?.points[i])) i++
        check(!o||i===o.points.length,label,d.name,'缺少正式图路线控制点')
      }
    }
    for(const id of new Set([...point.keys(),...areas.keys(),...routes.keys(),...book.keys()])) check(placed.has(id),label,'缺少标点',id,book.get(id)?.name)
    console.log(label, '地点', list.filter(x=>x.geom.kind==='point').length, '圈地',areas.size,'交通线',routes.size)
    await editor.close()
  }
  await run(null,'默认编辑器')
  if (draftPath) await run(read(draftPath),'旧稿迁移')
  console.log('正式图图文、圈地、线条总计',book.size)
} finally { await browser.close() }
if(errors.length) console.error(errors.join('\n'))
assert.equal(errors.length,0,'图志核对未通过')
execFileSync('python',['-X','utf8','地志/编录.py','--check',...(args.includes('--strict')?['--strict']:[])],{stdio:'inherit'})
