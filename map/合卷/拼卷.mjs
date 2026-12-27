import {createCanvas,loadImage} from '@napi-rs/canvas'
import {volumes,region} from './编籍.mjs'
const [world]=volumes, {tile}=world
async function addVolume(ctx, box, s, area, scale) {
  const left = Math.max(0, Math.floor((box.l-area.l)*scale/tile))
  const top = Math.max(0, Math.floor((box.t-area.t)*scale/tile))
  const right = Math.min(box.l+box.w-area.l, area.w)*scale
  const bottom = Math.min(box.t+box.h-area.t, area.h)*scale
  const k = s/scale
  for (let y=top; y*tile<bottom; y++) for (let x=left; x*tile<right; x++) {
    const part = await loadImage('../'+area.dir+'/凡界瓦片/'+[scale,x,y].join('-')+'.webp')
    const a = (area.l-box.l)*s + x*tile*k, b = (area.t-box.t)*s + y*tile*k
    ctx.save()
    ctx.beginPath()
    ctx.rect(a,b, Math.min(tile,area.w*scale-x*tile)*k, Math.min(tile,area.h*scale-y*tile)*k)
    ctx.clip()
    ctx.drawImage(part,a-4*k,b-4*k,(tile+8)*k,(tile+8)*k)
    ctx.restore()
  }
}
export async function compose(box,s,sheet) {
  const cv = createCanvas(box.w*s, box.h*s), ctx = cv.getContext('2d')
  ctx.imageSmoothingQuality = 'high'
  for (const volume of [...volumes.filter(v=>!v.indexOnly),{dir:'合卷/01-04_西陆',...region}]) {
    await addVolume(ctx,box,s,volume,volume === world || s <= 8 ? 8 : volume.mid)
    if (volume.wash) await addVolume(ctx,box,s,volume.wash,volume.wash.z)
    if (volume!==world && volume.detail && s > 8) {
      await addVolume(ctx,box,s,{dir:volume.dir,...volume.detail},volume.detail.mid)
    }
  }
  if(sheet)ctx.drawImage(sheet.image,(sheet.l-box.l)*s,(sheet.t-box.t)*s,sheet.w*s,sheet.h*s)
  return cv
}
