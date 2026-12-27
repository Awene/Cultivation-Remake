import {chromium} from 'playwright-core'
import {fileURLToPath} from 'node:url'
import fs from 'node:fs'
import assert from 'node:assert/strict'
import {createCanvas as cv,loadImage} from '@napi-rs/canvas'
process.chdir(fileURLToPath(new URL('.',import.meta.url)))
fs.mkdirSync('核对',{recursive:true})
const b=await chromium.launch({channel:'msedge',headless:true}),errors=[]
try{
 const url=new URL('../凡界舆图.html',import.meta.url).href
 const open=async(width,height,d=1)=>{
  const p=await b.newPage({viewport:{width,height},deviceScaleFactor:d,reducedMotion:'reduce'})
  p.on('pageerror',e=>{errors.push(e.message);console.warn(e.message)})
  p.on('requestfailed',r=>{if(!r.failure().errorText.includes('ABORTED'))errors.push(r.url())})
  await p.goto(url)
  return p
 }
 const ready=async p=>p.waitForFunction(()=>Boolean(zhou)&&!raf&&!!base.naturalWidth&&[...cache.values(),...shoreArt.values()].every(im=>im.complete&&im.naturalWidth)&&performance.now()>350,null,{timeout:10000})
 const nav=async p=>p.evaluate(()=>{
   const read=sel=>[...document.querySelectorAll(sel)].map(el=>[el.id||el.tagName,el.getBoundingClientRect()]).filter(([,r])=>r.width>0)
   const rect=read('header h1, header .volume, header nav > *')
   const faults=[]
   for(let i=0;i<rect.length;i++){
    const [id,a]=rect[i]
    if(a.x<0||a.right>innerWidth+.5||a.top<0||a.bottom>document.querySelector('header').offsetHeight)faults.push(id)
    for(let [n,r]of rect.slice(i+1))if(a.right-r.left>.2&&r.right-a.left>.2&&a.bottom-r.top>.2&&r.bottom-a.top>.2)faults.push(id+' x '+n)
   }
   return faults
 })
 const p=await open(1440,920)
 await ready(p)
 const widths=[320,340,360,375,390,411,430,540,640,690,691,720,768,810,920,1024,1160,1221,1280,1351,1366,1440,1560,1680,1751,1800,1920,2021,2140,2241,2400,2560]
 let bad=[]
 for(const width of widths){
  await p.setViewportSize({width,height:870});let probs=await nav(p)
  if(probs.length)bad.push([width,probs])
 }
 console.log('导航',widths.length,'异常',JSON.stringify(bad))
 await p.close()
 if(!process.argv.includes('--排版')){
 for(let [width,height,d]of [[1450,900,1],[390,844,2]]){
  const q=await open(width,height,d)
  await ready(q)
  const state=async()=>q.evaluate(()=>[view.x,view.y,view.s,active,labels,$('#borders').ariaPressed,plan.length])
  async function snap(s){
   await q.waitForTimeout(240);await ready(q)
   assert(await q.isHidden('#warning'))
   const shot=await q.screenshot({path:'核对/'+width+s+'.jpg',quality:96})
   if(width>600||s==='丁'){
    const im=await loadImage(shot),a=width>600?1090:390,c=cv(a,Math.round(a*height/width))
    const g=c.getContext('2d');g.imageSmoothingQuality='high';g.drawImage(im,0,0,a,c.height)
    fs.writeFileSync('核对/'+s+width+'.jpg',await c.encode('jpeg',94))
   }
  }
  const v=await state()
  assert.equal(v[5],'false');assert.equal(v[6],0)
  await snap('甲')
  await q.click('#borders');await snap('丁')
  assert.deepEqual(await state(),v.with(5,'true'))
  await q.click('#labels');await ready(q)
  assert.deepEqual(await state(),v.with(5,'true').with(4,false))
  await q.click('#labels')
  // 按实际比例尺穿越题名切换阈值。390px 屏幕放大三次仍只有 0.64。
  const steps = Math.ceil(Math.log((width <= 760 ? .65 : 1.65) / v[2]) / Math.log(1.4))
  for(let j=0;j<steps;j++){
   await q.click('#plus');await ready(q)
   const now=await state()
   assert.equal(now[5],'true')
   if(j+1<steps) assert.equal(now[6],0)
  }
  await snap('近览')
  assert.ok((await state())[6]>0)
  await q.click('#home');await ready(q);assert.deepEqual(await state(),v.with(5,'true'))
  await q.click('#borders');await ready(q);assert.deepEqual(await state(),v)
  console.log(width,v)
  await q.close()
 }
 }
 assert.deepEqual(errors,[]);assert.deepEqual(bad,[])
}finally{await b.close()}
