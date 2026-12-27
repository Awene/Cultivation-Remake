// 按本卷实际元数据枚举显示瓦片。对比左右、上下共享的 8 像素，只输出复查位置。
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { fileURLToPath } from 'node:url'
import { join } from 'node:path'

const map = new URL('../../../../map/', import.meta.url)
const { createCanvas, loadImage } = createRequire(new URL('package.json',map))('@napi-rs/canvas')
const dir = fileURLToPath(map)
const [name, level, ...extra] = process.argv.slice(2)
if (!name || extra.length || !/^[\p{L}\p{N}_-]+$/u.test(name))
  throw Error('用法  node check-tiles.mjs 州名或卷名 [单一档位]')
// 地点按现行州名归档。跨州画卷保持完整，一州可以用到多卷。
const volumes = new Map([
  ['01_赤州', ['合卷/01-04_西陆']],
  ['02_槎州', ['合卷/01-04_西陆']],
  ['03_锦州', ['合卷/01-04_西陆']],
  ['04_辰州', ['合卷/01-04_西陆', '合卷/04+11_辰州与青州']],
  ['05_梁州', ['05_梁州']],
  ['06_星州', ['06_星州']],
  ['07_沧洲', ['合卷/07-08_沧洲与临洲']],
  ['08_临洲', ['合卷/07-08_沧洲与临洲', '合卷/08-09_临洲与霜洲']],
  ['09_霜洲', ['合卷/08-09_临洲与霜洲']],
  ['10_荒洲', ['合卷/10+17_荒洲与梵洲']],
  ['11_青州', ['合卷/04+11_辰州与青州']],
  ['12_苍州', ['合卷/12-13_苍州与泽州']],
  ['13_泽州', ['合卷/12-13_苍州与泽州']],
  ['14_旸洲', ['14_旸洲']],
  ['15_丹州', ['合卷/15-17_丹琼梵']],
  ['16_琼州', ['合卷/15-17_丹琼梵']],
  ['17_梵洲', ['合卷/10+17_荒洲与梵洲', '合卷/15-17_丹琼梵', '17_梵洲']],
])
const former = new Map([
  ['北辰', '全图'],
  ['锦川', '合卷/01-04_西陆'],
  ['倒木岭', '合卷/01-04_西陆'],
  ['十日遗墟', '合卷/01-04_西陆'],
  ['云梁', '05_梁州'],
  ['星渊', '06_星州'],
  ['东曦', '14_旸洲'],
  ['冥莲', '17_梵洲'],
  ['关海', '合卷/04+11_辰州与青州'],
  ['沧海', '合卷/07-08_沧洲与临洲'],
  ['璧海', '合卷/08-09_临洲与霜洲'],
  ['荒洲', '合卷/10+17_荒洲与梵洲'],
  ['泽岭', '合卷/12-13_苍州与泽州'],
  ['南境', '合卷/15-17_丹琼梵'],
  ['四州', '合卷/01-04_西陆'],
])
const zone = Array.from(volumes.keys()).find(k => k === name || k.slice(3) === name)
const requested = zone ? volumes.get(zone) : [former.get(name) ?? name]
function read(book) {
  const s = readFileSync(join(dir,book,'图籍.js'),'utf8')
  return JSON.parse(s.slice(s.indexOf('=')+1).trim().replace(/;$/, ''))
}
const {tile,scales} = read('全图')
for (const volume of requested) await check(volume)

async function check(volume) {
  const book = read(volume)
  const detail = book.detail || book, levels = volume === '全图' ? scales : [...scales,detail.mid,detail.z]
  if (level && !levels.includes(+level)) throw Error('可用档位 ' + levels.join(', '))
  const bleed = 4, stripe = 2*bleed, edge = tile + stripe
  const ctx = createCanvas(edge,edge).getContext('2d')
  const paper = [234,215,192], problems = [], results = []
  const round = n => +n.toFixed(3)
  for (const z of level ? [+level] : levels) {
    const {l,t,w,h} = scales.includes(z) ? book : detail
    const width = w*z, height = h*z
    if (![l,t,width,height,tile].every(Number.isFinite) || width<=0 || height<=0) throw Error('图籍范围无效')
    const top = [], samples = []
    let decoded = 0, expected = 0
    // 评估落在同一纸色上的差异，忽略透明像素的隐藏 RGB。分段找局部突变，防止整条平均掩盖断点。
    function compare(a,b,x,y,vertical) {
      const length = Math.min(tile,vertical ? height-y : width-x)
      let sum=0,peak=-1,pos=0
      for (let start=0;start<length;start+=64) {
        const end=Math.min(start+64,length)
        let diff=0
        for (let k=start;k<end;k++) for (let j=0;j<stripe;j++) {
          const p = 4*(vertical ? k*stripe+j : j*tile+k)
          for (let c=0;c<3;c++)
            diff+=Math.abs((a[p+c]-paper[c])*a[p+3]-(b[p+c]-paper[c])*b[p+3])/255
        }
        sum+=diff
        const value=diff/((end-start)*stripe*3)
        if (value>peak) {peak=value;pos=(start+end)/2}
      }
      samples.push({edge:vertical?'竖':'横',G:[round(l+(vertical?x:x+pos)/z),round(t+(vertical?y+pos:y)/z)],
        peak:round(peak),mean:round(sum/(length*stripe*3))})
    }
    for (let y=0;y<height;y+=tile) {
      let left
      for (let x=0;x<width;x+=tile) {
        const i=x/tile, file=[z,i,y/tile].join('-')+'.webp'
        expected++
        try {
          const im=await loadImage(join(dir,volume,'凡界瓦片',file))
          if (im.width!==edge || im.height!==edge) throw Error('尺寸异常 '+im.width+'×'+im.height)
          ctx.clearRect(0,0,edge,edge)
          ctx.drawImage(im,0,0)
          const col=u=>ctx.getImageData(u,bleed,stripe,tile).data
          const row=v=>ctx.getImageData(bleed,v,tile,stripe).data
          if (left) compare(left,col(0),x,y,true)
          if (top[i]) compare(top[i],row(0),x,y,false)
          left=col(tile)
          top[i]=row(tile)
          decoded++
        } catch (e) {
          problems.push([file,e.message])
          left=top[i]=null
        }
      }
    }
    samples.sort((a,b)=>b.peak-a.peak)
    results.push({z,expected,decoded,seams:samples.length,review:samples.slice(0,3)})
  }
  console.log(JSON.stringify({volume,results,problems},null,2))
  if (problems.length) process.exitCode=1
}
