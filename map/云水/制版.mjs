// 以正式卷底及无字合卷为输入，只生成本目录的图层。坐标沿用画幅左上角为零的 1600 × 944 格。
import {createCanvas as cv,loadImage} from '@napi-rs/canvas'
import {compose} from '../合卷/拼卷.mjs'
import {volumes} from '../合卷/编籍.mjs'
import {fileURLToPath} from 'node:url'
import fs from 'node:fs'
import assert from 'node:assert/strict'
const dest=p=>fileURLToPath(new URL(p,import.meta.url))
const input=p=>dest('../'+p)
const read=p=>fs.readFileSync(p,'utf8')
const w=1600,h=944,Z=8,W=w*Z,H=h*Z
console.time('制版')
const [world]=volumes
assert.deepEqual([world.w,world.h],[w,h])
const full=await compose(world,Z), ctx=full.getContext('2d')
const {patches}=JSON.parse(read(input('潮海/海图.js')).split(' = ')[1])
for (const before of [true,false]) {
  if(!before)ctx.drawImage(await loadImage(input('潮海/薄染.webp')),0,0)
  for(const p of patches)if(Boolean(p.before)===before)
    ctx.drawImage(await loadImage(input('潮海/'+p.id+'.webp')),(p.l-world.l)*Z,(p.t-world.t)*Z,p.w*Z,p.h*Z)
}

const thumbnail=await loadImage(input('合卷/卷底.webp'))
const mini=cv(w*2,h*2),ms=mini.getContext('2d')
ms.drawImage(thumbnail,0,0)
const n=w*h,sea=new Float32Array(n),coast=new Float32Array(n),raw=ms.getImageData(0,0,2*w,2*h).data
const clamp=x=>Math.max(0,Math.min(1,x)),sm=x=>{x=clamp(x);return x*x*(3-2*x)},mix=(a,b,t)=>a+(b-a)*t
const point=(x,y,a,b,s,t)=>Math.hypot((x-a)/s,(y-b)/t)
const random=(()=>{let seed=1289;return ()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)})()
const noise=Float32Array.from({length:65536},()=>random()*2-1)
function grain(x,y){
 const a=Math.floor(x),b=Math.floor(y),ax=sm(x-a),ay=sm(y-b),i=a+b*193
 return mix(mix(noise[i&65535],noise[i+1&65535],ax),mix(noise[i+193&65535],noise[i+194&65535],ax),ay)
}
const near=(x,y)=>coast[Math.min(h-1,Math.max(0,y|0))*w+Math.min(w-1,Math.max(0,x|0))]
for(let y=0;y<h;y++)for(let x=0;x<w;x++){
 const i=y*w+x,k=(y*4*w+x*2)*4,r=raw[k],g=raw[k+1],b=raw[k+2]
 const delta=b-r
 const wet=sm((delta-4)/16)*sm((g-r-1)/14)*sm((r-45)/48)
 sea[i]=wet
 const paper=x<36||y<36||x>w-36||y>h-36
 const ornament=(x<168&&y>666)||point(x,y,1465,136,86,86)<1
 coast[i]=wet>.62||paper||ornament?500:0
}
for(const step of [1,-1]){
 const stop=step===1?n:-1
 for(let i=step===1?0:n-1;i!==stop;i+=step){
  const x=i%w,y=(i/w)|0,up=i-step*w
  if(coast[i]===0)continue
  if(x>0&&x<w-1&&y>0&&y<h-1)coast[i]=Math.min(coast[i],coast[i-step]+1,coast[up]+1,coast[up-1]+1.414,coast[up+1]+1.414)
 }
}
const ink=cv(W,H),c=ink.getContext('2d')
c.scale(Z,Z)
// 岸外浪丝随洋流转向，收梢有断笔。
function lines(x,y,angle,length,count,phase){
 c.save();c.translate(x,y);c.rotate(angle)
 for(let j=0;j<count;j++){
  const height=j/(count-1),offset=(height-.5)*count
  const wave=u=>3.8*Math.sin(phase+u*.038+height*.62)+1.4*Math.sin(phase*2+u*.085-height)+
    offset*(2.7+1.2*Math.sin(u*.026+phase+1)+.45*Math.cos(u*.044))
  const radius=length*(.24+.2*Math.sin(height*Math.PI)+random()*.11)
  const start=(random()-.5)*.11*length-radius
  c.lineWidth=.5+.36*random()
  c.beginPath()
  for(let u=start;u<=radius;u+=1)c.lineTo(u,wave(u))
  const col=j%3===0?'64,113,115':'255,250,222'
  const grad=c.createLinearGradient(start,0,radius,0)
  for(const [t,v] of [[0,0],[.26,.75],[.53,1],[.9,.3],[1,0]])grad.addColorStop(t,'rgba('+col+','+v*(j%3===0?.23:.47)+')')
  c.strokeStyle=grad;c.stroke()
 }
 c.restore()
}
for(let j=0;j<166;j++){
 const x=random()*w,y=random()*h
 if(near(x,y)<26||!sea[(x|0)+(y|0)*w])continue
 const a=grain(x/350,y/260)*.6
 lines(x,y,a,40+random()*145,3+(random()*7|0),random()*6.28)
}
// 廓外几处水纹多留出纸，近岛处短一些。
for(const a of [[150,98,-.23,288,15,1.8],[630,99,.05,223,11,3.2],[1021,77,-.04,270,12,4.4],[1420,279,.32,265,15,2.2],[1482,786,-.37,250,15,5.5],[1202,848,-.12,315,17,1.4],[574,833,.26,332,18,5.2],[250,862,-.1,280,12,1.8],[175,618,-.32,204,12,1.5],[76,366,.18,151,10,3.2]])lines(...a)

const surface=cv(W,H),sg=surface.getContext('2d')
const clouds=cv(W,H),cg=clouds.getContext('2d')
const field=new Float32Array(n*4)
for(let y=25;y<h-25;y++)for(let x=25;x<w-25;x++){
  const i=y*w+x,k=i*4
  const u=grain(x/113,y/73),v=grain(x/36+u*.38,y/17+.4*u),m=grain(x/11,y/5)
  const d=coast[i],depth=sm((d+v*4+u*9)/52)
  const edge=Math.min(x-26,y-26,w-x-26,h-y-26)
  const range=sm((d+11*u+9*v+3*m-12)/129)
  const border=sm((101-edge+19*u+11*v+3*m)/106)
  const ribbon=sm((grain(x/145+v*.12,(y+14*u+5*v+x*.15)/22)+.19)*1.2)
  const signature=1-sm((point(x,y,114,790,120,160)-.42)/.82)
  const mist=.06+.50*range+.64*border+.18*ribbon*depth+.095*u+.065*v
  field[k]=depth
  field[k+1]=sm(mist+.54*signature)
  field[k+2]=.7*(u*7+v*4.6+m*1.7)
  // 两端奇观与内海留出原墨。岸脚只对蓝灰外海薄染，不替换内陆色与纸边。
  const a=point(x,y,360,665,94,59),b=point(x,y,1447,601,85,51)
  field[k+3]=sm((Math.min(a,b)-.52)/.61)*sm(edge/1.8)
}
const interp=(i,fx,fy)=>mix(mix(field[i],field[i+4],fx),mix(field[i+w*4],field[i+w*4+4],fx),fy)
let wet=0,marks=0
for(let y0=0;y0<H;y0+=128){
  const band=Math.min(128,H-y0),strokes=c.getImageData(0,y0,W,band).data
  const source=ctx.getImageData(0,y0,W,band).data
  const coat=sg.createImageData(W,band),a=coat.data,mist=cg.createImageData(W,band),m=mist.data
  for(let j=0;j<band;j++){
    const y=(j+y0+.5)/Z
    if(y<26||y>h-26)continue
    const row=Math.floor(y),fy=y-row
    for(let i=26*Z;i<W-26*Z;i++){
      const k=4*(j*W+i),src=k,r=source[src],g=source[src+1],b=source[src+2]
      if(b-r<=18||g-r<=2||r<=47)continue
      const x=(i+.5)/Z,col=Math.floor(x),fx=x-col,cell=(row*w+col)*4
      const open=sm((b-r-18)/27)
      const alpha=sm((b-r-6)/20)*sm((g-r-2)/11)*sm((r-47)/48)*open*interp(cell+3,fx,fy)
      if(alpha<.002)continue
      const depth=interp(cell,fx,fy),fog=interp(cell+1,fx,fy)
      const texture=(r+g+b-423)/3-19*(1-open)
      const v=interp(cell+2,fx,fy)+Math.max(-17,Math.min(17,texture))*.94+noise[(i+8191*(j+y0))&65535]*3.6
      const edge=strokes[k+3]/255*sm(coast[cell>>2]/13)
      a[k]=mix(162-30*depth+v,strokes[k],edge)
      a[k+1]=mix(195-23*depth+v,strokes[k+1],edge)
      a[k+2]=mix(194-20*depth+v,strokes[k+2],edge)
      a[k+3]=alpha*255
      m[k]=mix(246+v*.48,strokes[k],edge*.48)
      m[k+1]=mix(239+v*.48,strokes[k+1],edge*.48)
      m[k+2]=mix(223+v*.48,strokes[k+2],edge*.48)
      m[k+3]=alpha*fog*255
      wet++
      if(edge>.1)marks++
    }
  }
  sg.putImageData(coat,0,y0);cg.putImageData(mist,0,y0)
}
console.log('外海覆盖',wet,marks)
function scale(image,z){
  if(z===Z)return image
  const plate=cv(w*z,h*z),g=plate.getContext('2d')
  g.imageSmoothingQuality='high';g.drawImage(image,0,0,plate.width,plate.height)
  return plate
}
const write=async(name,canvas,quality)=>fs.writeFileSync(dest(name+'.webp'),await canvas.encode('webp',quality))
const veil=scale(clouds,2)
const fallback=scale(surface,2)
await write('纸雾',veil,96)
await write('远海',fallback,94)

const size=1024,side=1032,tile=cv(side,side),g=tile.getContext('2d')
let count=0
for(const [name,plate,levels,quality] of [['青潮',surface,[2,4,8],95],['行卷',full,[4,8],96]]){
 const dir=name+'/凡界瓦片/'
 fs.mkdirSync(dest(dir),{recursive:true})
 for(const z of levels){
  const image=z===2?fallback:scale(plate,z)
  let amount=0
  for(let j=0;j*size<image.height;j++)for(let i=0;i*size<image.width;i++){
    const x=i*size-4,y=j*size-4,sx=Math.max(0,x),sy=Math.max(0,y)
    const dx=Math.min(image.width,x+side)-sx,dy=Math.min(image.height,y+side)-sy
    const file=[z,i,j].join('-')
    g.clearRect(0,0,side,side)
    g.drawImage(image,sx,sy,dx,dy,sx-x,sy-y,dx,dy)
    const bytes=await tile.encode('webp',quality)
    fs.writeFileSync(dest(dir+file+'.webp'),bytes)
    count++;amount+=bytes.length
  }

  console.log(name,z,amount)
 }
}
assert.equal(count,272)
console.timeEnd('制版')
