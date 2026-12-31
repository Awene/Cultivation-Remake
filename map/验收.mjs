// 独立的 file:// 浏览器会话。只检查当前正式页实际选择的层，避免误把退役卷当成缺图。
import {chromium} from 'playwright-core'
import {fileURLToPath, pathToFileURL} from 'node:url'
import path from 'node:path'
import fs from 'node:fs'
import assert from 'node:assert/strict'
process.chdir(fileURLToPath(new URL('.',import.meta.url)))
async function required(page){
  await page.goto(pathToFileURL(path.resolve('凡界舆图.html')).href)
  await page.waitForFunction(()=>typeof interactive!=='undefined'&&base.naturalWidth&&!raf)
  return await page.evaluate(()=>{
    const art=[...new Set(interactive.map(plateFor))]
    const tiles=new Set()
    // 在专用验收页遍历每档实际启用的图层，包含叠色与整张底图。
    const saved=paintLevel, scale=view.s
    try {
      paintLevel=({w,h},z,prefix='')=>{
        const folder=tileDirs.get(prefix)
        for(let j=0;j*tile<h*z;j++)for(let i=0;i*tile<w*z;i++)
          tiles.add(folder+'/凡界瓦片/'+[z,i,j].join('-')+'.webp')
      }
      // 直接枚举精绘层，避免连续改倍率时只看到缩放缓存。
      for(const z of [...scales,12,24]){
        view.s=z/dpr
        const [x,y]=pixel([l,t])
        paintTerrain(x,y,view.s)
      }
      for(const z of scales)for(let j=0;j*tile<h*z;j++)for(let i=0;i*tile<w*z;i++){
        const key=[z,i,j].join('-')+'.webp'
        tiles.add('云水/青潮/凡界瓦片/'+key)
        if(z>2)tiles.add('云水/行卷/凡界瓦片/'+key)
      }
    } finally {paintLevel=saved;view.s=scale;paint()}
    return {tiles:[...tiles],art,shore:tides.patches.map(k=>'潮海/'+k.id+'.webp'),
      domains:domains.length,points:interactive.filter(x=>x.kind==='point').length,entries:interactive.length}
  })
}
const browser=await chromium.launch({channel:'msedge',headless:true})
try {
  const page=await browser.newPage({reducedMotion:'reduce'})
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  page.on('requestfailed',r=>{if(!r.failure().errorText.includes('ABORTED'))errors.push(decodeURI(r.url()))})
  const data=await required(page)
  const extras=[...data.shore,'云水/远海.webp','云水/纸雾.webp','合卷/卷底.webp','全图/地志封面.webp','州界/晕染.webp','州界/舒体.webp',
    await page.getAttribute('#original','href')]
  const files=[...data.tiles,...data.art,...extras]
  assert.deepEqual(files.filter(f=>!fs.existsSync(f)),[],'正式图缺件')
  // 分批加载，避免同时常驻数千张高清图片。
  const bad=await page.evaluate(async({files,tileCount})=>{
    let n=0
    const faults=[]
    async function check(){
      while(n<files.length){
        const i=n++,src=files[i],im=new Image()
        im.src=src
        try{
          await im.decode()
          if(i<tileCount && (im.naturalWidth!==tile+8 || im.naturalHeight!==tile+8))faults.push(src+' 瓦片尺寸')
          if(i===files.length-1 && (im.naturalWidth!==12800 || im.naturalHeight!==7552))faults.push(src+' 原幅尺寸')
        }catch{faults.push(src)}
      }
    }
    await Promise.all(Array.from({length:5},check))
    return faults
  },{files,tileCount:data.tiles.length})
  assert.deepEqual(bad,[])
  assert.deepEqual(errors,[])
  console.log('分州',data.domains,'地点',data.points,'正式瓦片',data.tiles.length,'地志图',data.art.length,'补岸',data.shore.length,'图像解码通过')
} finally {await browser.close()}
