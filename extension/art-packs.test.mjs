import test,{after} from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempDisposableSync,mkdirSync,readFileSync,writeFileSync,existsSync} from 'node:fs'
import {join,dirname,resolve} from 'node:path'
import {tmpdir} from 'node:os'
import {createHash} from 'node:crypto'
import {buildArtPacks} from './build-art-packs.mjs'
import {createArtManager,checkArtManifest} from './cultivation-remake/src/art-packs.mjs'
import {painting} from './cultivation-remake/ui/opening/paintings.mjs'
import {prosePaintings,proseFile} from './cultivation-remake/ui/prose/media.mjs'
import {isHome} from './cultivation-remake/ui/opening/choices.mjs'

const temp=mkdtempDisposableSync(join(tmpdir(),'remake-art-test-'))
after(()=>{
  assert.equal(dirname(resolve(temp.path)),resolve(tmpdir()))
  temp.remove()
})

const hash=b=>createHash('sha256').update(b).digest('hex')
const png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=','base64')
const webp=readFileSync(new URL('./art/'+painting.footwear,import.meta.url))
const graph=JSON.parse(readFileSync(new URL('./cultivation-remake/data/fanjie_graph.json',import.meta.url)))
const heroes='ui/opening/media/hero-human-f.webp'

function stage(name) {
  const target=join(temp.path,name,'cultivation-remake')
  const write=(path,data)=>{
    mkdirSync(dirname(join(target,path)),{recursive:true})
    writeFileSync(join(target,path),data)
  }
  // 从真实图谱每州各取一处。复用小图以验证同一包内的去重。
  const nodes=[...new Map(graph.nodes.filter(isHome).map(n=>[n.domain,n])).values()]
  write('data/fanjie_graph.json',JSON.stringify({nodes}))
  write('ui/opening/media/atlas.json','{}')
  for(const id of ['world','states',...nodes.map(n=>n.id)]) write('ui/opening/media/'+id+'.webp',webp)
  for(const [id,path] of Object.entries(painting)) {
    const ext=path.slice(path.lastIndexOf('.'))
    write('ui/opening/media/'+id+ext,ext==='.png'?png:webp)
  }
  for(const id of Object.keys(prosePaintings)) write('ui/prose/media/'+proseFile(id),proseFile(id).endsWith('.png')?png:webp)
  return target
}

const baseUrl='https://localhost/tt/cultivation-remake/'
const full=stage('full'),split=stage('split')
const bundled=await buildArtPacks(full)
const manifest=await buildArtPacks(split,{split:true})
const manifestHash=hash(JSON.stringify(manifest))
const file=id=>new File([readFileSync(join(dirname(split),'art-packs',id+'.rart'))],id+'.rart')

function fixture() {
  const calls=[],db=new Map()
  const options={baseUrl,manifestHash,
    fetchImpl:async(url,opts)=>{
      assert.equal(opts.mode,'same-origin')
      assert.equal(opts.redirect,'error')
      calls.push(url.href)
      if(url.href===baseUrl+'data/art-manifest.json') return new Response(JSON.stringify(manifest))
      if(url.href==='https://localhost/tt/art-packs/prose.rart') return new Response(file('prose'))
      throw Error('断网')
    },
    cache:async(action,key,data)=>action==='put'?db.set(key,data):db[action](key)}
  return {calls,db,options}
}

test('S3 默认保留图片，拆分 17 州及四种用途只替换可选图，重复内容只存一份',async()=>{
  assert.equal(manifest.packs.length,21)
  assert.equal(manifest.packs.filter(p=>p.id.startsWith('home-')).length,17)
  assert.deepEqual(bundled.packs,manifest.packs.map(p=>({...p,bundled:true})))
  assert.ok(!existsSync(join(dirname(full),'art-packs')))
  assert.equal(hash(readFileSync(join(split,'data/art-manifest.json'))),manifestHash)
  for(const id of ['rain','footwear','backdrop','eyelids','world','states','cloud','snow'])
    assert.deepEqual(readFileSync(join(split,'ui/opening/media/'+id+'.webp')),webp)
  assert.deepEqual(readFileSync(join(split,'ui/opening/media/jade.png')),png)
  assert.equal(readFileSync(join(split,'ui/opening/media/atlas.json'),'utf8'),'{}')
  const pack=manifest.packs.find(p=>p.id==='heroes')
  assert.equal(pack.files.length,18)
  assert.equal(pack.bytes,webp.length)
  assert.deepEqual(readFileSync(join(full,heroes)),webp)
  assert.ok(readFileSync(join(split,heroes)).length<100)
  const m=createArtManager({baseUrl,fetchImpl:async()=>new Response(JSON.stringify(bundled)),cache:null})
  assert.ok((await m.list()).every(p=>p.bundled&&p.installed&&!p.canDownload))
  await assert.rejects(m.remove('heroes'),/可选图包/)
  assert.equal(m.url(heroes,'原画'),'原画')
  m.dispose()
})

test('S3 本机导入、按需同源下载、断网重启和按包清除只影响图像缓存',async()=>{
  const {options,calls}=fixture()
  const m=createArtManager(options)
  assert.equal(m.url(heroes,'占位'),'占位')
  await Promise.all([m.prepare(),m.prepare()])
  assert.ok((await m.list()).every(p=>!p.bundled&&!p.installed&&p.canDownload))
  await m.install('heroes',file('heroes'))
  assert.deepEqual(calls,[baseUrl+'data/art-manifest.json'])
  const src=m.url(heroes,'占位')
  assert.match(src,/^blob:/)
  assert.equal(m.url(heroes),src)
  const response=await fetch(src)
  assert.equal(response.headers.get('Content-Type'),'image/webp')
  assert.deepEqual(Buffer.from(await response.arrayBuffer()),webp)
  await m.install('prose')
  assert.equal(calls.at(-1),'https://localhost/tt/art-packs/prose.rart')
  m.dispose()
  await assert.rejects(fetch(src))
  const offline=createArtManager({...options,fetchImpl:async()=>{throw Error('断网')}})
  assert.deepEqual((await offline.list()).filter(p=>p.installed).map(p=>p.id),['heroes','prose'])
  const restored=offline.url(heroes)
  await offline.remove('heroes')
  assert.equal(offline.url(heroes,'占位'),'占位')
  await assert.rejects(fetch(restored))
  assert.deepEqual((await offline.list()).filter(p=>p.installed).map(p=>p.id),['prose'])
  assert.equal((await fetch(offline.url('ui/prose/media/seasons.png'))).headers.get('Content-Type'),'image/png')
  offline.dispose()
})

test('S3 错包、下载中断或磁盘写入失败保留已安装版本，损坏的缓存不显示',async()=>{
  const {options,db}=fixture()
  let writable=true
  const m=createArtManager({...options,cache:async(action,...args)=>{
    if(action==='put'&&!writable) throw Error('空间不足')
    return options.cache(action,...args)
  }})
  await m.install('heroes',file('heroes'))
  const src=m.url(heroes),before=new Map(db)
  const broken=Buffer.from(webp)
  broken[12]^=1
  await assert.rejects(m.install('heroes',new File([broken],'heroes.rart')),/损坏/)
  await assert.rejects(m.install('heroes',file('prose')),/长度/)
  await assert.rejects(m.install('heroes'),/断网/)
  await assert.rejects(m.install('../heroes',file('heroes')),/可选图包/)
  writable=false
  await assert.rejects(m.install('heroes',file('heroes')),/空间不足/)
  assert.equal(m.url(heroes),src)
  assert.deepEqual(db,before)
  m.dispose()
  for(const key of db.keys()) if(key.startsWith('pack:')) db.set(key,new Blob([broken]))
  const next=createArtManager(options)
  assert.ok((await next.list()).every(p=>!p.installed))
  assert.equal(next.url(heroes,'占位'),'占位')
  next.dispose()
})

test('S3 不信任错版清单、越界索引、路径穿越和伪装脚本，首次准备失败可重试',async()=>{
  for(const change of [
    p=>p.file='../heroes.rart',p=>p.files[0].offset=-1,p=>p.files[0].path='ui/prose/media/../x.js',
    p=>p.files[0].path='ui/opening/media/rain.webp',p=>p.files[0].bytes++
  ]) {
    const bad=structuredClone(manifest)
    change(bad.packs[0])
    assert.throws(()=>checkArtManifest(bad))
  }
  const {options}=fixture()
  let valid=false
  const m=createArtManager({...options,fetchImpl:async()=>new Response(JSON.stringify(valid?manifest:bundled))})
  await assert.rejects(m.prepare(),/不匹配/)
  valid=true
  await m.prepare()
  m.dispose()
  const target=stage('bad')
  writeFileSync(join(target,heroes),'<svg onload="void 0"></svg>')
  await assert.rejects(buildArtPacks(target,{split:true}),/无效图片/)
  assert.deepEqual(readFileSync(join(target,'ui/opening/media/hero-human-m.webp')),webp)
  const bad=structuredClone(manifest)
  const pack=bad.packs.find(p=>p.id==='heroes')
  const script=Buffer.alloc(pack.bytes,'<script>')
  pack.sha256=hash(script)
  const manager=createArtManager({...options,manifestHash:hash(JSON.stringify(bad)),fetchImpl:async()=>new Response(JSON.stringify(bad))})
  await assert.rejects(manager.install('heroes',new File([script],'heroes.rart')),/无效图片/)
  assert.equal(manager.url(heroes,'占位'),'占位')
  manager.dispose()
})
