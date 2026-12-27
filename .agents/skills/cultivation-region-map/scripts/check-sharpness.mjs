// 在无字母图或 inspect-view 的实景中找相邻笔触的清晰度落差。只给复查坐标，不自动判废。
import { createRequire } from 'node:module'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'

const { createCanvas, loadImage } = createRequire(
  new URL('../../../../map/package.json', import.meta.url)
)('@napi-rs/canvas')
const [file, frame, ...extra] = process.argv.slice(2)
const round = n => +n.toFixed(3)
if (!file || extra.length || (!frame && !file.endsWith('.json')))
  throw Error('用法  node check-sharpness.mjs 无字图 左,上,宽,高  或  node check-sharpness.mjs views.json')

async function scan(path, rect, view) {
  const img = await loadImage(readFileSync(path))
  const {width:W, height:H} = img
  const [l,t,w,h] = rect ?? [view.center[0]-W/2/view.scale, view.center[1]-H/2/view.scale,
    W/view.scale, H/view.scale]
  const sx = W/w, sy = H/h
  if ((rect && rect.length !== 4) || ![l,t,w,h,sx,sy].every(Number.isFinite) ||
      !(sx>0 && sy>0) || Math.abs(sx/sy-1)>.01) throw Error('无效 G 框或宽高比不符 ' + path)
  const G = (x,y) => [round(l+x/sx), round(t+y/sy)]
  // 按条带取原像素。低透明外沿要在合卷后的阅图页看，透明底色不能当墨线。
  const g = createCanvas(W,256).getContext('2d')
  const gray = new Int16Array(W*H)
  for (let y=0;y<H;y+=256) {
    const rows = Math.min(256,H-y)
    g.clearRect(0,0,W,rows)
    g.drawImage(img,0,y,W,rows,0,0,W,rows)
    const a = g.getImageData(0,0,W,rows).data
    for (let j=0;j<a.length;j+=4) gray[y*W+j/4] = a[j+3]<245 ? -1 :
      (77*a[j]+150*a[j+1]+29*a[j+2])>>8
  }
  // 对有足够反差的笔画，比较 8 像素跨度内最陡的 2 像素变化与总反差。
  // 同样的墨色过渡，线边越钝，分数越小。跳过纸纹、缺乏可比细节的小格。
  function sample(x,y) {
    let sum=0, n=0
    for (let v=y+4;v<y+60;v++) for (let p=v*W+x+4;p<v*W+x+60;p++) {
      if (gray[p]<0 || gray[p-4]<0 || gray[p+4]<0 || gray[p-4*W]<0 || gray[p+4*W]<0) continue
      const dx=Math.abs(gray[p-4]-gray[p+4]), dy=Math.abs(gray[p-4*W]-gray[p+4*W])
      const span=Math.max(dx,dy)
      if (span<18) continue
      const d=dx>dy ? 1 : W
      let steep=0
      for (let k=-4;k<=2;k++) {
        const a=gray[p+k*d], b=gray[p+(k+2)*d]
        if (a<0 || b<0) {steep=-1;break}
        steep=Math.max(steep,Math.abs(a-b))
      }
      if (steep<0) continue
      sum+=Math.min(1,steep/span)
      n++
    }
    return n>=96 ? {x:x+32,y:y+32,score:sum/n} : null
  }
  const jumps=[]
  let tested=0, skipped=0
  function compare(a,b) {
    if (!a || !b) return
    if (a.score>b.score) [a,b]=[b,a]
    if (b.score-a.score<.14 || b.score<1.35*a.score) return
    jumps.push({x:(a.x+b.x)/2,y:(a.y+b.y)/2,gap:b.score-a.score,soft:a,sharp:b})
  }
  for (let offset of [0,32]) {
    const above=[]
    for (let y=offset;y+64<=H;y+=64) {
      let left=null
      for (let x=offset;x+64<=W;x+=64) {
        const s=sample(x,y)
        if (s) tested++
        else skipped++
        compare(s,left)
        compare(s,above[x])
        above[x]=left=s
      }
    }
  }
  // 同一小片只列一次，优先给出差别最大的相邻格。
  const picks=[]
  for (const p of jumps.sort((a,b)=>b.gap-a.gap)) {
    if (picks.every(q=>Math.hypot(p.x-q.x,p.y-q.y)>160)) picks.push(p)
    if (picks.length===12) break
  }
  const describe=p=>({G:G(p.x,p.y),score:round(p.score)})
  return {path,pxPerG:[round(sx),round(sy)], tested,skipped, pairs:jumps.length,
    review:picks.map(p=>({center:G(p.x,p.y),soft:describe(p.soft),sharp:describe(p.sharp)}))}
}

const results=[]
if (frame) results.push(await scan(file,frame.split(',').map(v=>v.trim()?Number(v):NaN)))
else {
  const views=JSON.parse(readFileSync(file,'utf8'))
  if (!Array.isArray(views) || !views.length) throw Error('未找到无字截图')
  for (const view of views) results.push(await scan(join(dirname(file),view.clean),null,view))
}
console.log(JSON.stringify(results,null,2))
