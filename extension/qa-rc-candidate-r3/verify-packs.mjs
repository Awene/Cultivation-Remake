// 只读核对 R3 候选母版。参数是包含 tt、regular、full 三个目录的路径。
// 保持相对路径和字节不变，不能只核对发行标识（外层 UI 与可选美术不计入内核版本）。
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {readFileSync,readdirSync} from 'node:fs'
import {resolve,join} from 'node:path'

const [, , folder]=process.argv
assert(folder,'请提供三包的公共父目录')
const {deliveries,packs}=JSON.parse(readFileSync(new URL('./verification.json',import.meta.url)))
const digest=data=>createHash('sha256').update(data).digest('hex')
const readJson=path=>JSON.parse(readFileSync(path,'utf8'))
const list=(folder,prefix='')=>readdirSync(folder,{withFileTypes:true}).flatMap(d=>{
  assert(d.isFile()||d.isDirectory(),'拒绝非常规条目 '+prefix+d.name)
  return d.isFile()?[prefix+d.name]:list(join(folder,d.name),prefix+d.name+'/')
})
const root=resolve(folder)
const plugin='cultivation-remake/'
const manifest=readJson(join(root,'tt',plugin,'data/art-manifest.json'))
for(const name of ['tt','regular','full']){
  const dir=join(root,name)
  const expected=deliveries[name]
  const files=list(dir).sort()
  assert.equal(files.length,expected.files,name)
  const hashes=new Map(files.map(path=>[path,digest(readFileSync(join(dir,path)))]))
  const sum=digest(files.map(f=>hashes.get(f)+'  '+f+'\n').join(''))
  assert.equal(sum,expected.sha256,name+' 文件清单或字节不一致')
  const bundled=readFileSync(join(dir,plugin,'src/bundled.mjs'),'utf8').trim()
  assert(bundled.startsWith('export const bundled='))
  assert.equal(JSON.parse(bundled.slice('export const bundled='.length)).manifest.releaseId,packs[name].release)
  const art=readJson(join(dir,plugin,'data/art-manifest.json'))
  assert.equal(art.packs.length,21)
  assert.equal(files.filter(f=>f.startsWith('art-packs/')).length,expected.art)
  const paths=new Set()
  for(const [i,group] of art.packs.entries()){
    assert.equal(group.bundled,name!=='tt')
    assert.deepEqual({...group,bundled:false},manifest.packs[i])
    const data=readFileSync(join(root,'tt/art-packs',group.file))
    assert.equal(digest(data),group.sha256)
    for(const {path,offset,bytes} of group.files){
      paths.add(path)
      if(group.bundled)assert.equal(digest(data.subarray(offset,offset+bytes)),hashes.get(plugin+path),path)
    }
  }
  assert.equal(paths.size,expected.artFiles)
  assert.equal(files.filter(f=>/\/(?:凡界瓦片|风物|潮海)\/[^/]+\.webp$/.test(f)).length,expected.tiles)
  console.log(name,files.length,sum)
}
