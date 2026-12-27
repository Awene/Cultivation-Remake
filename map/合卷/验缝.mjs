import fs from 'node:fs'
import {fileURLToPath} from 'node:url'
import {createCanvas,loadImage} from '@napi-rs/canvas'
import assert from 'node:assert/strict'
process.chdir(fileURLToPath(new URL('.',import.meta.url)))
const {w,h}=JSON.parse(fs.readFileSync('01-04_西陆/图籍.js','utf8').split(' = ')[1])
const tile=1024, border=4, width=tile+2*border
const c=createCanvas(width,width).getContext('2d')
for(const s of [2,4,8,20,36]){
 const top=[], stats=[]
 for(let j=0;j*tile<h*s;j++){
  let left
  for(let i=0;i*tile<w*s;i++){
   const file='01-04_西陆/凡界瓦片/'+s+'-'+i+'-'+j+'.webp'
   const im=await loadImage(file)
   c.clearRect(0,0,width,width)
   c.drawImage(im,0,0)
   function compare(a,b,direction){
    let diff=0,large=0,used=0
    for(let k=0;k<a.length;k+=4){
     if((a[k+3]|b[k+3])===0)continue
     const d=Math.abs(a[k+3]-b[k+3])
     const dist=(Math.abs(a[k]-b[k])+Math.abs(a[k+1]-b[k+1])+Math.abs(a[k+2]-b[k+2]))/3
     const value=d+dist*Math.min(a[k+3],b[k+3])/255
     diff+=value
     if(value>16)large++
     used++
    }
    stats.push({i,j,direction,mean:diff/Math.max(1,used),large,used})
   }
   if(i)compare(left,c.getImageData(0,0,8,width).data,'左')
   if(j)compare(top[i],c.getImageData(0,0,width,8).data,'上')
   left=c.getImageData(tile,0,8,width).data
   top[i]=c.getImageData(0,tile,width,8).data
  }
 }
 const worst=stats.filter(o=>o.used>200).sort((a,b)=>b.mean-a.mean)[0]
 console.log(s,stats.length,worst)
 assert.ok(!worst||worst.mean<5)
}
