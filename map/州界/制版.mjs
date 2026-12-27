// 采用已定稿的十七域范围与落款。分域.gz 依次存放每格的域号与陆地掩码。
// 在地图目录执行 node 州界/制版.mjs。正式页只需要图层.js 和两张透明图。
import {createCanvas as cv, Path2D, GlobalFonts} from '@napi-rs/canvas'
import fs from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {fileURLToPath} from 'node:url'
import assert from 'node:assert/strict'
process.chdir(fileURLToPath(new URL('.',import.meta.url)))
const read=p=>JSON.parse(fs.readFileSync(p,'utf8').trim())
const a=read('../编图/凡界图谱.json'), marks=read('落款.json')
const anchors=a.domains.map(d=>marks[d.code])
const points=a.nodes.map(o=>[+o.domainId.slice(-2),...o.coord])
const W=1600,H=944,K=W*H,L=211,T=39
const grid=gunzipSync(fs.readFileSync('分域.gz'))
assert.equal(grid.length,2*K)
const domain=grid.subarray(0,K),land=grid.subarray(K)
const {WINDIR}=process.env
assert(GlobalFonts.registerFromPath(WINDIR+'/Fonts/FZSTK.TTF','FZSTK'),'重印州名需要方正舒体')
const key=(x,y)=>x+y*W
const tag=(x,y)=>domain[key(Math.floor(x-L),Math.floor(y-T))]
assert(points.every(([n,x,y])=>n===tag(x,y)))
for(const [i,[x,y]]of anchors.entries())assert.equal(tag(x,y),+a.domains[i].code,a.domains[i].name)
const N=3200,M=1888

const ns=['','d4814f','638759','6b9c96','8d99c6','9289a4','6195a4','328b95','cd934c','93b6d1','8b9b54','708ba3','668d57','59a098','d68163','c89241','8b98c3','b77b88']

const pol=new Map(),P=W+1
function edge(a,b,x,y,dx,dy,wet){
 if(a===b)return
 const n=Math.max(a,b),m=Math.min(a,b)
 const id=m*32+n+(wet?1024:0)
 if(!m&&!wet)return
 if(!pol.has(id))pol.set(id,[])
 const k=x+y*P
 pol.get(id).push([k,k+dx+dy*P])
}
const wet=new Uint8Array(K)
for(let y=4;y<H-4;y++)for(let x=4;x<W-4;x++){
 let k=key(x,y),v=0
 for(let j=-4;j<=4;j+=2)for(let i=-4;i<=4;i+=2)v+=land[k+j*W+i]
 wet[k]=v<12?1:0
}
for(let y=1;y<H;y++)for(let x=1;x<W;x++){
 const k=key(x,y)
 edge(domain[k],domain[k-1],x,y,0,1,wet[k])
 edge(domain[k],domain[k-W],x,y,1,0,wet[k])
}
const xy=v=>[v%P,Math.floor(v/P)]
function reduce(a,i,j,eps,out){
 let r=0,t=0
 const [x,y]=a[i],[X,Y]=a[j],u=X-x,v=Y-y,z=u*u+v*v
 for(let k=i+1;k<j;k++){
  let [p,q]=a[k];p-=x;q-=y
  const w=z?Math.max(0,Math.min(1,(p*u+q*v)/z)):0
  const e=(p-u*w)**2+(q-v*w)**2
  if(e>r){t=k;r=e}
 }
 if(r>eps*eps){reduce(a,i,t,eps,out);reduce(a,t,j,eps,out)}else out.push(a[j])
}
function trace(es){
 const adj=new Map()
 for(const [v,k] of es){
  for(const [n,m] of [[v,k],[k,v]]){
   if(!adj.has(n))adj.set(n,new Set());adj.get(n).add(m)
  }
 }
 const result=[]
 function run(v){
  let arr=[xy(v)]
  while(adj.get(v).size){
   let n=adj.get(v).values().next().value
   adj.get(v).delete(n);adj.get(n).delete(v)
   v=n;arr.push(xy(n));if(adj.get(v).size!==1)break
  }
  if(arr.length<2)return
  let out=[arr[0]];reduce(arr,0,arr.length-1,1.45,out)
  result.push({out,length:arr.length})
 }
 for(let [v,s] of adj)if(s.size===1)run(v)
 for(let [v,s] of adj)while(s.size)run(v)
 return result
}
const curves=[new Path2D(),new Path2D(),new Path2D(),new Path2D()]
for(const [k,es] of pol){
 let sea=k>=1024,main=!!Math.floor(k%1024/32),n=k%32
 for(const {out,length}of trace(es)){
  if(!main&&length<21||sea&&length<4)continue
  const p=curves[main?sea?1:0:[1,6,7,8,9,10,14,17].includes(n)?3:2]
  p.moveTo(...out[0])
  for(let j=1;j<out.length-1;j++){
   let [x,y]=out[j],[x1,y1]=out[j+1];p.quadraticCurveTo(x,y,(x+x1)/2,(y+y1)/2)
  }
  p.lineTo(...out.at(-1))
 }
}
function geometry(){

 const o=new Float32Array(K)
 for(let i=0;i<K;i++)o[i]=domain[i]?999:0
 for(let y=1;y<H;y++)for(let x=1;x<W-1;x++){
  let k=key(x,y),n=domain[k]
  if(!n)continue
  o[k]=n!==domain[k-1]||n!==domain[k-W]?0:Math.min(o[k-1]+1,o[k-W]+1,o[k-W+1]+1.414,o[k-W-1]+1.414)
 }
 for(let y=H-2;y>0;y--)for(let x=W-2;x>0;x--){
  let k=key(x,y),n=domain[k];if(!n)continue
  o[k]=n!==domain[k+1]||n!==domain[k+W]?0:Math.min(o[k],o[k+1]+1,o[k+W]+1,o[k+W+1]+1.414,o[k+W-1]+1.414)
 }
 return o
}
const dist=geometry(),pal=ns.map((h,i)=>i?[0,2,4].map(j=>parseInt(h.slice(j,j+2),16)):[0,0,0])
function tint(g){
 const c=cv(W,H),m=c.getContext('2d'),f=m.createImageData(W,H)
 for(let k=0;k<K;k++){
  let n=domain[k];if(!n)continue
  const [r,gr,b]=pal[n],q=dist[k],al=.015+.69*Math.exp(-q/8)
  const dark=24
  f.data[k*4]=r-dark;f.data[k*4+1]=gr-dark;f.data[k*4+2]=b-dark;f.data[k*4+3]=255*al*(land[k]?1:.72)
 }
 m.putImageData(f,0,0);g.save()
 g.filter='blur(3.4px)'
 g.globalCompositeOperation='source-over';g.drawImage(c,0,0,N,M)

 g.restore()
}
function labels(g){
 const size=37,sp=1.34,ink='#312520'
 for(const [i,d] of a.domains.entries()){
  const x=(i%4+.5)*cellW,y=(Math.floor(i/4)+.5)*cellH
  const z=size*(i===6?.78:[7,8,9,12,14].includes(i)?.89:1)
  const glyphs=Array.from(d.name)
  assert.equal(glyphs.length,2)
  g.save()
  g.translate(x*zScale,y*zScale)
  g.scale(zScale,zScale);g.lineJoin='round';g.lineCap='round'
  const draw=(width,style,mode='strokeText')=>{
   g.lineWidth=width;g.fillStyle=g.strokeStyle=style
   for(const [j,q] of glyphs.entries()){
    const face='FZSTK'
    g.font=z+'px '+face
    g.textAlign='center';g.textBaseline='alphabetic'
    const m=g.measureText(q)
    const dy=(m.actualBoundingBoxAscent-m.actualBoundingBoxDescent)/2
    g[mode](q,(j-.5)*z*sp,dy)
   }
  }
  draw(z*.39,'#ffefcd25')
  draw(z*.23,'#fff4df43')
  draw(z*.12,'#fff1d586')
  draw(z*.022,ink)
  draw(z*.022,ink,'fillText')
  g.restore()
 }
}

const cellW=112,cellH=60,zScale=4
const titles=cv(cellW*4*zScale,cellH*5*zScale),wash=cv(N,M)
labels(titles.getContext('2d'))
tint(wash.getContext('2d'))
fs.writeFileSync('舒体.webp',await titles.encode('webp',99))
fs.writeFileSync('晕染.webp',await wash.encode('webp',98))
const data={l:L,t:T,w:W,h:H,cellW,cellH,zScale,places:a.domains.map((o,i)=>[o.name,...anchors[i]]),lines:curves.slice(0,2).map(p=>p.toSVGString())}
fs.writeFileSync('图层.js','window.ZHOU_ATLAS = '+JSON.stringify(data)+'\n')
console.log('州名',data.places.map(p=>p[0]).join(' '),'核对地点',points.length)
