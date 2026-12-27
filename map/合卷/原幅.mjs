import { compose } from './拼卷.mjs'
import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import assert from 'node:assert/strict'
import { createCanvas, loadImage, GlobalFonts } from '@napi-rs/canvas'
import { volumes, region, all, items } from './编籍.mjs'
await import('../全图/题名.js')
const [world] = volumes
for (const [file,alias] of [['simkai.ttf','MapKai'],['STXINGKA.TTF','MapBrush']]) {
  assert(GlobalFonts.registerFromPath(process.env.WINDIR + '/Fonts/' + file, alias), '找不到 ' + file)
}
fs.mkdirSync('核对', {recursive:true})
const plan = titlePlan(all, 8, -1, true)
const named = new Set(plan.map(label => label.i))
const absent = items.filter(item => !item.buried && !named.has(item.i))
assert.deepEqual(absent.map(o => o.name), [], '四州题名缺项')
console.log('四州原幅题名', items.filter(o => named.has(o.i)).length, '处')
function letter(cv, {l,t,w,h}, s) {
  const ctx = cv.getContext('2d')
  ctx.save()
  ctx.scale(s,s)
  ctx.translate(-l,-t)
  subsurfaceMarks(ctx,all,s)
  const visible = plan.filter(({r}) => r[0]>=l && r[1]>=t && r[2]<=l+w && r[3]<=t+h)
  writeNames(ctx,all,visible,'MapKai,KaiTi,serif','MapBrush,MapKai,serif')
  ctx.restore()
}
function resize(im,width,height) {
  const cv = createCanvas(width,height), ctx = cv.getContext('2d')
  ctx.imageSmoothingQuality = 'high'
  ctx.drawImage(im,0,0,width,height)
  return cv
}
async function webp(file,cv,quality=96) {
  fs.writeFileSync(file+'.webp', await cv.encode('webp',quality))
}
async function preview(file,cv,width,height) {
  const small = resize(cv,width,height)
  fs.writeFileSync(file+'.jpg', await small.encode('jpeg',95))
}

if(!process.argv.includes('--只查')){
 const cv=await compose(world,8)
 // 与阅图器等序，四州卷底、题名原幅和下载图都取同一幅海面。
 const g=cv.getContext('2d')
 const {patches}=JSON.parse(fs.readFileSync('../潮海/海图.js','utf8').split(' = ')[1])
 for(const before of [true,false]){
   if(!before)g.drawImage(await loadImage('../潮海/薄染.webp'),0,0)
   for(const part of patches){
     if(Boolean(part.before)!==before)continue
     g.drawImage(await loadImage('../潮海/'+part.id+'.webp'),(part.l-world.l)*8,(part.t-world.t)*8,part.w*8,part.h*8)
   }
 }
 await webp('卷底',resize(cv,world.w*2,world.h*2),94)
 const base=createCanvas(region.w*8,region.h*8);base.getContext('2d').drawImage(cv,(world.l-region.l)*8,(world.t-region.t)*8)
 await webp('核对/四州底',base,94)
 letter(cv,world,8)
 await webp('凡界原幅',cv,95)
 await preview('凡界全览',cv,world.w*2,world.h*2)
 const cut=async (name,l,t,r,b,s)=>{
  let x=createCanvas((r-l)*s,(b-t)*s),c=x.getContext('2d')
  c.imageSmoothingQuality='high'
  c.drawImage(cv,(l-world.l)*8,(t-world.t)*8,(r-l)*8,(b-t)*8,0,0,x.width,x.height)
  if(s===8)await webp(name,x,96)
  else await preview(name,x,x.width,x.height)
 }
 await cut('四州原幅',282,87,1176,489,8)
 await cut('四州全览',282,87,1176,489,3)
 for(const a of Object.values(region.areas)){
   let [x,y,r,b]=a.box
   await cut(a.name+'全览',x-19,y-18,r+20,b+16,7)
 }
}
