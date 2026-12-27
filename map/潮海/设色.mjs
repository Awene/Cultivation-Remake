// 从无字合卷求海陆场，按世界坐标一次薄染。所有缩放级别共用这一层，不改底稿。
import {createCanvas as cv,loadImage} from '@napi-rs/canvas'
import {createNoise2D} from 'simplex-noise'
import fs from 'node:fs'
import assert from 'node:assert/strict'
import {fileURLToPath} from 'node:url'
const dir=fileURLToPath(new URL('.',import.meta.url))
process.chdir(dir)
const trial=process.argv.includes('--试色')
fs.mkdirSync('核对',{recursive:true})
if(!fs.existsSync('核对/原陆.webp')||process.argv.includes('--取岸')){
 const {compose}=await import('../合卷/拼卷.mjs')
 const {volumes}=await import('../合卷/编籍.mjs')
 const c=await compose(volumes[0],8)
 process.chdir(dir)
 fs.writeFileSync('核对/原陆.webp',await c.encode('webp',99))
}
const l=211,t=39,w=1600,h=944,Z=8,S=4,W=w*Z,H=h*Z,M=w*S,N=h*S,K=M*N
const sm=x=>x<=0?0:x>=1?1:x*x*(3-2*x),lerp=(a,b,r)=>a+(b-a)*r
const json=f=>JSON.parse(fs.readFileSync(f,'utf8').trim())
const water=fs.readFileSync('../G/water.bin')
assert.equal(water.length,2048*1024)
const landImage=await loadImage('核对/原陆.webp')
const source=scale(landImage,W,H)
for(const {id,l:x,t:y,w:dx,h:dy,before} of JSON.parse(fs.readFileSync('海图.js','utf8').split(' = ')[1]).patches){
 if(before)source.getContext('2d').drawImage(await loadImage(id+'.webp'),(x-l)*Z,(y-t)*Z,dx*Z,dy*Z)
}
assert(source.width===W&&source.height===H)
function scale(im,w,h){
 const c=cv(w,h),g=c.getContext('2d')
 g.imageSmoothingQuality='high';g.drawImage(im,0,0,w,h);return c
}
const rgba=c=>c.getContext('2d').getImageData(0,0,c.width,c.height).data
const overview=scale(source,M,N),orig=rgba(overview)
const cfg=['北岸','西巡/校岸','东巡/校岸','中巡/校岸','收笔'].flatMap(key=>{
 const f=key+'.json'
 if(!fs.existsSync(f)&&(trial||key==='收笔'))return []
 const o=json(f)
 console.log(key, ...['sea','land','keep','big'].map(k=>o[k]?.length||0));return [o]
})
const paths=key=>cfg.flatMap(o=>o[key]||[])
function mark(c,polys,style){
 const g=c.getContext('2d');g.save();g.scale(S,S);g.translate(-l,-t);g.fillStyle=style
 for(const ps of polys){
  g.beginPath()
  for(let [x,y] of ps){assert(Number.isFinite(x+y));g.lineTo(x,y)}
  g.closePath();g.fill()
 }
 g.restore()
}
const maskCanvas=cv(M,N)
const mg=maskCanvas.getContext('2d')
function mask(key){
 mg.clearRect(0,0,M,N)
 mark(maskCanvas,paths(key),'white')
 const p=rgba(maskCanvas),f=new Uint8Array(K)
 for(let k=0;k<K;k++)f[k]=p[4*k+3]>127?1:0
 return f
}
// 修补后的原海面是一份先验，岸脚最终由本卷实景色差和连通性修正。
function priors(){
 const m=new Uint8Array(K)
 for(let j=0,k=0;j<N;j++)for(let i=0;i<M;i++,k++)m[k]=water[(t+(j>>2))*2048+l+(i>>2)]===1?1:0
 for(const o of cfg){
  mg.clearRect(0,0,M,N)
  mark(maskCanvas,o.sea||[],'white');mark(maskCanvas,o.land||[],'black')
  let a=rgba(maskCanvas)
  for(let k=0;k<K;k++)if(a[k*4+3]>127)m[k]=a[k*4]>127?1:0
 }
 return m
}
function distance(mask,v){
 const a=new Float32Array(K),d=1/S,b=Math.SQRT2*d
 for(let k=0;k<K;k++)a[k]=mask[k]===v?0:320
 for(let y=1;y<N;y++)for(let i=y*M+1;i<(y+1)*M-1;i++)
  if(a[i])a[i]=Math.min(a[i],a[i-1]+d,a[i-M]+d,a[i-M-1]+b,a[i-M+1]+b)
 for(let y=N-2;y>=0;y--)for(let i=y*M+M-2;i>y*M;i--)
  if(a[i])a[i]=Math.min(a[i],a[i+1]+d,a[i+M]+d,a[i+M-1]+b,a[i+M+1]+b)
 for(let y=0;y<N;y++){a[y*M]=a[y*M+1];a[y*M+M-1]=a[y*M+M-2]}
 return a
}
function smooth(a,r,n=1){
 const b=new Float32Array(K),u=1/(2*r+1)
 for(let pass=0;pass<n;pass++){
  for(let j=0;j<K;j+=M){
   let v=a[j]*(r+1);for(let x=1;x<=r;x++)v+=a[j+x]
   for(let x=0;x<M;x++){
    b[j+x]=v*u
    v+=a[j+Math.min(M-1,x+r+1)]-a[j+Math.max(0,x-r)]
   }
  }
  const row=new Float64Array(M)
  for(let k=0;k<=r;k++)for(let x=0;x<M;x++)row[x]+=b[k*M+x]*(k===0?r+1:1)
  for(let y=0,p=0;y<N;y++){
   const lo=M*Math.max(0,y-r),hi=M*Math.min(N-1,y+r+1)
   for(let x=0;x<M;x++,p++){a[p]=row[x]*u;row[x]+=b[hi+x]-b[lo+x]}
  }
 }
 return a
}
function realSea(){
 const m=priors(),on=distance(m,0),off=distance(m,1),rough=new Float32Array(K)
 for(let k=M+1;k<K-M-1;k++){
  const p=k*4,r=orig[p],g=orig[p+1],b=orig[p+2]
  const diff=Math.abs(orig[p-4]+orig[p+4]-2*r)+Math.abs(orig[p-4*M]+orig[p+4*M]-2*r)
  rough[k]=Math.min(1,diff/38)*(.12+.88*sm((r-b-2)/20))+.8*sm((168-g)/39)
 }
 smooth(rough,1,2)
 const flood=new Uint8Array(K),q=new Int32Array(K)
 let stop=0
 for(let k=0;k<K;k++){
  const p=4*k,r=orig[p],g=orig[p+1],b=orig[p+2],warm=r-b,v=rough[k]
  const wet=warm<18&&r-g<8&&g>143
  const calm=(v<.21&&g>160&&warm<53)||(wet&&g>147)
  if(on[k]>8||(on[k]>1.4&&(calm||r>186&&v<.42||v<.32))||(off[k]<1.2&&calm)) {flood[k]=2;q[stop++]=k}
  else if(off[k]<3.6&&(wet||v<.145&&r>181&&g>165&&warm<47)||off[k]<5.7&&wet&&v<.26)flood[k]=1
 }
 let head=0
 while(head<stop){
  let i=q[head++]
  for(let j=0;j<4;j++){
   const k=i+(j<2?j===0?1:-1:j===2?M:-M)
   if(flood[k]===1){flood[k]=2;q[stop++]=k}
  }
 }
 // 只取与海水连成一片的分量，孤立湖面、雪坡和内陆盐池不随外海变色。
 head=0;stop=1;q[0]=0;flood[0]=3
 // 内湾佛冥对峙航两岸共用的封闭海盆。
 const bay=(686-t)*S*M+(998-l)*S
 console.log('渡佛港水域',flood[bay])
 if(flood[bay]===2){flood[bay]=3;q[stop++]=bay}
 while(head<stop){
  let i=q[head++]
  for(let j=0;j<4;j++){
   const k=i+(j<2?j===0?1:-1:j===2?M:-M)
   if(flood[k]===2){flood[k]=3;q[stop++]=k}
  }
 }
 for(let k=0;k<K;k++)m[k]=flood[k]===3?1:0
 // 避免船帆、波峰或笔线在浅水中留下纸色晕圈。
 const holes=distance(m,1)
 for(let k=0;k<K;k++)flood[k]=holes[k]>1.20?0:1
 const wide=distance(flood,0)
 for(let k=0;k<K;k++)if(wide[k]>=1.18||holes[k]<.50)m[k]=1
 console.log('水面',Math.round(stop/16))
 return m
}
const ocean=realSea()
fs.writeFileSync('核对/巡岸.raw',ocean)
const dist=distance(ocean,0)
const reach=distance(ocean,1)
const depth=smooth(dist.slice(),7,2)
const blend=smooth(new Float32Array(ocean),2,2)
const keep=distance(mask('keep'),1),large=distance(mask('big'),1)
const forced=smooth(new Float32Array(mask('force')),2,2),ink=smooth(new Float32Array(mask('ink')),3,2),ice=smooth(new Float32Array(mask('ice')),2,2)
const inside=[[500,432],[730,318],[942,185],[1058,194],[1147,273],[1204,276],[1336,362],[1360,530],[1181,747],[931,762],[827,744],[744,695],[575,647]]
mg.clearRect(0,0,M,N)
mark(maskCanvas,[inside],'#fff')
const seaClass=rgba(maskCanvas),tilt=new Float32Array(K)
for(let k=0;k<K;k++)tilt[k]=seaClass[4*k+3]/255
smooth(tilt,62,3)
console.log('海区分界完成')
const textile=await loadImage('澄波.png'),tw=textile.width,th=textile.height,grain=rgba(scale(textile,tw,th))
let seed=55419
const noise=createNoise2D(()=>((seed=(Math.imul(1664525,seed)+1013904223)>>>0)/4294967296))
function mirror(p,w){const n=Math.abs(p|0)%(w*2);return n<w?n:2*w-1-n}
const color=cv(W,H),ctx=color.getContext('2d')

const top=1/S
// 用真实海岸修正距离场，控制岸脚色、退浪线和留白。水域边缘精度以每格 8 像素判读。
function sample(a,k,dx,dy){return lerp(lerp(a[k],a[k+1],dx),lerp(a[k+M],a[k+M+1],dx),dy)}
const n1=new Float32Array(K),n2=new Float32Array(K),n3=new Float32Array(K)
for(let j=0,k=0;j<N;j++)for(let i=0;i<M;i++,k++){
 if(reach[k]>3)continue
 const x=l+i*top,y=t+j*top
 n1[k]=noise(x*.019-8,y*.031)
 n2[k]=noise(x*.048+52,y*.085-65)
 n3[k]=noise(x*.139+11,y*.37-38)
}
const strip=cv(W,256),sg=strip.getContext('2d')
for(let band=0;band<H;band+=256){
 sg.clearRect(0,0,W,256);sg.drawImage(source,0,-band)
 const src=sg.getImageData(0,0,W,256).data
 const pic=ctx.createImageData(W,256),out=pic.data
 for(let j=band;j<Math.min(H,band+256);j++){
  const y=t+(j+.5)/Z,gj=(j-.5)*.5,bj=Math.floor(gj),dy=gj-bj,idx=bj*M
  if(y<65.8||y>956.2)continue
  for(let i=212,o=4*((j-band)*W+i);i<W-212;i++,o+=4){
   const gi=(i-.5)*.5,bi=Math.floor(gi),dx=gi-bi,k=idx+bi,x=l+(i+.5)/Z
   if(reach[k]>2.5&&!forced[k])continue
   const near=sample(dist,k,dx,dy),dry=sample(reach,k,dx,dy)
   const r=src[o],g=src[o+1],b=src[o+2],v=r-b
   const dim=sm((g-121)/52)*sm((r-124)/45),warm=sm((v-14)/23)
   let mask=sample(blend,k,dx,dy)
   const outer=1-sample(tilt,k,dx,dy)
   const town=(x<397&&y>687),compass=(x>1580&&y<268)
   // 海港木料、礁石、细船及盐花边线保留原墨，海浪尽量只染其下的水。
   const stone=sm((215-r)/39)*warm
   const cool=sm((g-r+9)/11)*sm((g-150)/30)
   mask=Math.max(mask,sm(1-dry/2.1)*cool*.80)
   mask*=dim*(1-.93*stone)*(1-.73*sm((v-50)/19))
   if(forced[k])mask=Math.max(mask,.96*forced[k])
   if(mask<=.002)continue
   const q=sample(n1,k,dx,dy),n=sample(n2,k,dx,dy),u=sample(n3,k,dx,dy)
   const preserve=sm(sample(keep,k,dx,dy)/(x>967&&x<1006&&y>679&&y<705?.72:6))*sm(sample(large,k,dx,dy)/(19+3*n+1.5*q))
   const wet=sm((b-r-6)/19)*sm((g-r-4)/14)
   mask*=(1-(1-preserve)*(x>666&&x<854&&y>431&&y<646? .32+.68*sm((210-g)/36):1))*(1-.92*wet)
   const frame=Math.min(x-237.7,1784.3-x,y-65.9,956.1-y)
   mask*=sm(frame/(4.2+.7*q+.6*n))
   if(compass)mask*=sm((Math.hypot(x-1678,y-170.9)-56.6)/12)
   if(town)mask*=.62+.38*sm((Math.hypot((x-330)*1.8,(y-828)*.59)-49)/66)
   // 浅帆、雪礁、海灯和暘谷光丝需区别于平静水上的大片纸白。
   if(ink[k])mask*=1-ink[k]*sm((213-g)/26)*(.3+.7*sm((v-8)/16))
   if(ice[k])mask*=1-ice[k]
   if(x>1500&&x<1780&&y>551&&y<720) mask*=1-sm((g-222)/17)
   if(x>1210&&x<1298&&y>301&&y<361){
    const breaker=sm(1.35-Math.hypot((x-1253)/22,(y-333)/10))
    mask*=1-breaker*(.40+.60*sm((g-211)/15))
   }
   if(mask<.001)continue
   const d=sample(depth,k,dx,dy)
   const open=sm((d+.4)/(19+2*q+1.7*n+.5*u)),sky=outer*(.38+.62*open)
   const sand=sm((near-.02)/(2.6+u*.4+n*.4))
   const p=mirror(i*1.38+32*q+8*n,tw),a=mirror(j*1.48+18*q+5*n+1.5*u,th)
   const f=4*(p+a*tw)
   const silk=grain[f]-127
   const pigment=3.8*q+2.6*n+1.22*u+silk*(.45+.14*sky)
   // 浪白只靠岸出现，避免等高线式整圈描边。
   const rim=near+.12*u+.19*n
   const glint=(1-sm(Math.abs(rim-.57)/.22))*(.4+.60*sm(n+u))+(1-sm(Math.abs(rim-1.34)/.18))*.70*sm(1.35*u+.65*q)
   const sheen=(1-sand)*8+glint*14
   const alpha=(.76+.073*sky-.25*(1-sand)-.20*sm((212-r)/38))*mask
   if(alpha<.002)continue
   const pr=184-72*sky+pigment+sheen,pg=203-59*sky+.89*pigment+sheen,pb=204-38*sky+.77*pigment+sheen
   
   out[o]=pr+(pr-(231*.4+.6*r))*(1-alpha)/Math.max(.54,alpha)
   out[o+1]=pg+(pg-(215*.4+.6*g))*(1-alpha)/Math.max(.54,alpha)
   out[o+2]=pb+(pb-(191*.4+.6*b))*(1-alpha)/Math.max(.54,alpha)
   out[o+3]=alpha*255

  }
 }
 ctx.putImageData(pic,0,band)
}
console.log('水色刻好')
const full=scale(source,W,H),g=full.getContext('2d');g.drawImage(color,0,0)
fs.writeFileSync('核对/试览.jpg',await scale(full,1920,1133).encode('jpeg',95))
if(process.argv.includes('--草稿')){
 fs.writeFileSync('核对/样海.jpg',await full.encode('jpeg',96))
}else{
 fs.writeFileSync('核对/染后.webp',await full.encode('webp',95))
 fs.writeFileSync('薄染.webp',await color.encode('webp',97))
}

