// 在临时浏览器中验收现版开卷、两种导出及回读。不会访问作者的本机草稿。
import assert from 'node:assert/strict'
import {chromium} from 'playwright-core'
import fs from 'node:fs'

const graph=JSON.parse(fs.readFileSync(new URL('凡界图谱.json',import.meta.url),'utf8'))
const browser=await chromium.launch({channel:'msedge',headless:true})
try {
  const p=await browser.newPage({viewport:{width:1140,height:780},acceptDownloads:true})
  const errors=[]
  p.on('pageerror',e=>errors.push(e.message))
  p.on('requestfailed',r=>{if(!r.failure().errorText.includes('ABORTED'))errors.push(decodeURI(r.url()))})
  p.on('dialog',d=>d.accept())
  await p.goto(new URL('../凡界舆图编辑器.html#02',import.meta.url).href)
  const ready=()=>p.waitForFunction(()=>typeof loaded!=='undefined' && loaded && view.w>0)
  await ready()
  const snapshot=()=>p.evaluate(()=>doc.items.map(({id,name,note,geom})=>[id,name,note,geom]))
  const before=await snapshot()
  const ids=new Set(before.filter(r=>r[3]).map(r=>r[0]))
  const lost=[...graph.nodes,...graph.routes,...graph.areas].filter(o=>!ids.has(o.legacyId))
  assert.deepEqual(lost.map(o=>o.name),[])
  // 检查底图，包括被新西陆替换但旧工程仍会引用的图层。
  const keys=await p.evaluate(()=>{
    const files=[]
    for(let j=0;j<=7;j++)for(let i=1;i<=13;i++)files.push('8-'+i+'-'+j)
    for(const sheet of sheets){
      const {frame:[,,w,h],prefix}=sheet
      for(const z of [2,4,8,16])
        for(let j=0;j*1024<h*z;j++)for(let i=0;i*1024<w*z;i++){
          const t=[z,i,j].join('-')
          if(!sheet.empty?.has(t))files.push(prefix+'-'+t)
        }
    }
    return files
  })
  for(let i=0;i<keys.length;i+=8){
    const bad=await p.evaluate(async list=>{
      const decoded=await Promise.all(list.map(k=>loadTile(k).ready))
      return list.filter((_,j)=>!decoded[j]?.naturalWidth)
    },keys.slice(i,i+8))
    assert.deepEqual(bad,[])
  }
  for(const kind of ['json','view']){
    const [dl]=await Promise.all([p.waitForEvent('download'),p.evaluate(t=>exportDesign(t),kind)])
    const file=await dl.path()
    await p.evaluate(()=>{doc.items[0].note='临时验收标记';save()})
    await p.locator('#file').setInputFiles({name:dl.suggestedFilename(),mimeType:kind==='json'?'application/json':'image/png',buffer:fs.readFileSync(file)})
    await p.waitForFunction(()=>doc.items[0].note!=='临时验收标记')
    const verify=async()=>{
      const rows=await snapshot()
      assert.equal(rows.length,before.length)
      const index=new Map(rows.map(r=>[r[0],r]))
      for(const row of before)assert.deepEqual(index.get(row[0]),row,row[1])
    }
    await verify()
    await p.reload()
    await ready()
    await verify()
  }
  assert.deepEqual(errors,[])
  console.log('开卷条目',before.length,'落点',ids.size,'底图分片',keys.length,'JSON 与 PNG 导入、保存、重载通过')
} finally {await browser.close()}
