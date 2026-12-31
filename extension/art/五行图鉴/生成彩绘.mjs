// 用离线图鉴的成品包重建浏览器用 WebP。游戏运行与日常打包不需要原 PNG 或制图依赖。
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs'
import {createRequire} from 'node:module'
import {resolve} from 'node:path'
import assert from 'node:assert/strict'

if(!process.argv[2])throw Error('请指定包含配色目录.json 的解压目录')
const base=resolve(process.argv[2])
const {createCanvas,loadImage}=createRequire(process.argv[3]?resolve(process.argv[3],'package.json'):new URL('../../../map/package.json',import.meta.url))('@napi-rs/canvas')
const dir=new URL('../../cultivation-remake/ui/icons/',import.meta.url)
const {format,records,palette}=JSON.parse(readFileSync(resolve(base,'配色目录.json')))
assert.equal(format,'remake-icon-palette-1')
assert.deepEqual(palette,['金','木','水','火','土','混沌'])
const rows=[],frames={},ids=new Set()
async function compress(path,frame=false){
  const image=await loadImage(readFileSync(resolve(base,path)))
  assert.equal(image.width,image.height)
  const size=frame?160:144
  const canvas=createCanvas(size,size),ctx=canvas.getContext('2d')
  ctx.imageSmoothingQuality='high'
  ctx.drawImage(image,0,0,size,size)
  return canvas.encodeSync('webp',frame?93:83).toString('base64')
}
for(const grade of '凡黄玄地天')frames[grade]=await compress('试阅/'+grade+'.png',true)
for(const {no,group,family,rule,files,source} of records){
  const names=source.entries.map(e=>e.name)
  assert.deepEqual(source.entries.map(e=>e.no).join('-'),no)
  for(const e of source.entries){assert(!ids.has(e.no));ids.add(e.no)}
  const keys=rule==='固定'?['原色']:[...palette,'无']
  assert.deepEqual(Object.keys(files),keys)
  const art={}
  for(const k of keys)art[k]=await compress(files[k])
  rows.push({no,group,family,names,art})
}
assert.equal(ids.size,146)
assert.equal(rows.length,145)
// 仓库的两个单文件资产样例只需要这几种器形与边框，避免各自内嵌整本图鉴。
const sample=({no})=>['063','110','117','118','119','136'].includes(no)
function pack(name,key,data){
  const text='// 由 extension/art/五行图鉴/生成彩绘.mjs 生成。\n;globalThis.'+key+'=Object.freeze('+JSON.stringify(data,null,1)+')\n'
  assert(!text.includes('<'))
  writeFileSync(new URL(name,dir),text)
  console.log(name,Buffer.byteLength(text),'bytes')
}
mkdirSync(dir,{recursive:true})
pack('base.js','RemakePaintBase',{frames,rows:rows.filter(sample)})
pack('collection.js','RemakePaintCollection',rows.filter(x=>!sample(x)))
