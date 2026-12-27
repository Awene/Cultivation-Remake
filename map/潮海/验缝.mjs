// 文件解码，校验相邻片各 8 px 共用画面在纸色上的显示差异。
import fs from 'node:fs'
import assert from 'node:assert/strict'
import {fileURLToPath} from 'node:url'
import {createCanvas,loadImage} from '@napi-rs/canvas'
process.chdir(fileURLToPath(new URL('.',import.meta.url)))
const g=createCanvas(1032,1032).getContext('2d')
let count=0,groups=[]
for(const z of [2,4,8]){
 let row=[]
 for(let j=0;j*1024<944*z;j++){
  let end
  for(let i=0;i*1024<1600*z;i++){
   const name=[z,i,j].join('-'),im=await loadImage('凡界瓦片/'+name+'.webp')
   assert.equal(im.width,1032);assert.equal(im.height,1032)
   count++
   g.fillStyle='#e9dac4';g.fillRect(0,0,1032,1032);g.drawImage(im,0,0)
   function compare(a,b,d){
    let sum=0,sq=0
    for(let p=0;p<a.length;p++)if((p&3)!==3){
     const v=Math.abs(a[p]-b[p]);sum+=v;sq+=v*v
    }
    groups.push({name,d,avg:sum/(a.length*.75),rms:Math.sqrt(sq/(a.length*.75))})
   }
   if(i)compare(end,g.getImageData(0,0,8,1032).data,'横')
   if(j)compare(row[i],g.getImageData(0,0,1032,8).data,'纵')
   end=g.getImageData(1024,0,8,1032).data
   row[i]=g.getImageData(0,1024,1032,8).data
  }
 }
}
groups.sort((a,b)=>b.avg-a.avg)
console.log(count,'张解码；接边',groups.length,'组，平均差',groups.reduce((a,b)=>a+b.avg,0)/groups.length,'最大组',groups[0])
fs.mkdirSync('核对',{recursive:true})
fs.writeFileSync('核对/接边.json',JSON.stringify(groups,null,1))
assert.equal(count,140)
assert(groups[0].avg<2,'需复查接边')
