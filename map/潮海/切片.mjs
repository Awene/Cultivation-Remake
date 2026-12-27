// 给读图器的全域薄染层。只缩放一次，裁切时从同一整幅取出四边各四像素。
import fs from 'node:fs'
import {createCanvas as cv,loadImage} from '@napi-rs/canvas'
import {fileURLToPath} from 'node:url'
import assert from 'node:assert/strict'
process.chdir(fileURLToPath(new URL('.',import.meta.url)))
const base=await loadImage('薄染.webp')
assert(base.width===12800&&base.height===7552)
fs.mkdirSync('凡界瓦片',{recursive:true})
let count=0,size=0
const tile=cv(1032,1032),g=tile.getContext('2d')
for(const z of [2,4,8]){
 const w=1600*z,h=944*z,src=z===8?base:cv(w,h)
 if(z!==8){const c=src.getContext('2d');c.imageSmoothingQuality='high';c.drawImage(base,0,0,w,h)}
 for(let j=0;j*1024<h;j++)for(let i=0;i*1024<w;i++){
  const file='凡界瓦片/'+[z,i,j].join('-')+'.webp'
  g.clearRect(0,0,1032,1032)
  const x=i*1024-4,y=j*1024-4
  const a=Math.max(0,x),b=Math.max(0,y),dx=Math.min(w,x+1032)-a,dy=Math.min(h,y+1032)-b
  g.drawImage(src,a,b,dx,dy,a-x,b-y,dx,dy)
  const buf=await tile.encode('webp',97)
  fs.writeFileSync(file,buf)
  count++;size+=buf.length
 }
 console.log(z+'x 累计 '+count+' 片')
}
assert.equal(count,140)
console.log('合计',Math.round(size/1048576*10)/10,'MB')
