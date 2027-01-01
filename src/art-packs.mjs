// 图包没有可执行入口、文件名或解压指令。仅插件清单指定偏移、大小和可显示的图像路径。
const fixed=new Set(['rain','footwear','backdrop','eyelids','world','states','cloud','snow','jade'])
const hashPattern=/^[0-9a-f]{64}$/
const limit=128*1024*1024
const validBytes=n=>Number.isSafeInteger(n)&&n>0&&n<=limit

export function artGroup(path) {
  if(/^ui\/prose\/media\/[a-z0-9-]+\.(?:png|webp)$/.test(path)) return 'prose'
  if(path==='ui/opening/media/jade.png') return null
  const key=/^ui\/opening\/media\/([a-z0-9_-]+)\.webp$/.exec(path)?.[1]
  if(!key) throw Error('不支持的图片路径。')
  if(fixed.has(key)) return null
  if(key.startsWith('loc_')) {
    const region=/^loc_fj_(0[1-9]|1[0-7])_\d+$/.exec(key)?.[1]
    if(!region) throw Error('故乡图片编号不正确。')
    return 'home-'+region
  }
  return key.startsWith('hero-')?'heroes':key.startsWith('chapter-')?'chapters':'opening'
}

export function checkArtImage(path,data) {
  const signature=(offset,text)=>[...text].every((c,i)=>data[offset+i]===c.charCodeAt(0))
  const n=data.length
  if(path.endsWith('.png') && n>=45 && signature(0,'\x89PNG\r\n\x1a\n') && signature(12,'IHDR') && signature(n-8,'IEND')) return
  if(path.endsWith('.webp') && n>=20 && signature(0,'RIFF') && signature(8,'WEBP') &&
     ['VP8 ','VP8L','VP8X'].some(t=>signature(12,t)) &&
     new DataView(data.buffer,data.byteOffset,n).getUint32(4,true)===n-8) return
  throw Error('图包包含无效图片 '+path)
}

export function checkArtManifest(value) {
  if(value?.version!==1 || !Array.isArray(value.packs) || !value.packs.length)
    throw Error('无法识别图包清单版本。')
  const ids=new Set(),paths=new Set()
  for(const pack of value.packs) {
    const {id,label,bundled,file,bytes,sha256,files}=pack??{}
    if(typeof id!=='string'||ids.has(id)||typeof label!=='string'||!label.trim()||typeof bundled!=='boolean'||
       file!==id+'.rart'||!validBytes(bytes)||typeof sha256!=='string'||!hashPattern.test(sha256)||!Array.isArray(files)||!files.length)
      throw Error('图包清单信息不完整或存在重复。')
    ids.add(id)
    let end=0
    const offsets=new Map()
    for(const part of files) {
      const {path,offset,bytes:size}=part??{}
      if(typeof path!=='string'||artGroup(path)!==id||paths.has(path)||!validBytes(size)||
         !Number.isSafeInteger(offset)||offset<0||offset+size>bytes||
         (offset!==end && offsets.get(offset)!==size))
        throw Error('图包路径或图片索引与清单不一致。')
      paths.add(path)
      offsets.set(offset,size)
      if(offset===end) end+=size
    }
    if(end!==bytes) throw Error('图包索引与长度不匹配。')
  }
}

// 每个散列独立保存。一笔事务只切换一份已完整校验的 Blob，失败不删除原件或其他版本。
function database(action,key,value) {
  return new Promise((resolve,reject)=>{
    const req=indexedDB.open('cultivation-remake-art',1)
    req.onupgradeneeded=()=>req.result.createObjectStore('packs')
    req.onerror=()=>reject(req.error)
    req.onsuccess=()=>{
      const db=req.result
      try {
        const tx=db.transaction('packs',action==='get'?'readonly':'readwrite')
        const table=tx.objectStore('packs')
        const op=action==='put'?table.put(value,key):table[action](key)
        tx.onabort=()=>reject(tx.error??Error('图包缓存未写入。'))
        tx.oncomplete=()=>resolve(op.result)
      } catch(e) {reject(e)}
      finally {db.close()}
    }
  })
}

async function readResponse(response,max) {
  if(!response.ok||response.redirected||!response.body) throw Error('未能取得图包或清单，请检查安装位置。')
  const reader=response.body.getReader()
  const chunks=[]
  let total=0
  while(true) {
    const {done,value}=await reader.read()
    if(done) return new Blob(chunks)
    total+=value.length
    if(total>max) {
      await reader.cancel()
      throw Error('下载超过清单允许的大小。')
    }
    chunks.push(value)
  }
}

async function verify(blob,hash) {
  if(!globalThis.crypto?.subtle) throw Error('浏览器当前无法校验图包，请在安全连接下重试。')
  const data=new Uint8Array(await blob.arrayBuffer())
  const digest=new Uint8Array(await crypto.subtle.digest('SHA-256',data))
  if(Array.from(digest,n=>n.toString(16).padStart(2,'0')).join('')!==hash)
    throw Error('图包与当前版本不匹配或文件损坏。')
  return data
}

async function checkedPack(pack,blob) {
  if(blob?.size!==pack.bytes) throw Error('图包长度与清单不匹配。')
  const data=await verify(blob,pack.sha256)
  for(const {path,offset,bytes} of pack.files)
    checkArtImage(path,data.subarray(offset,offset+bytes))
  return data
}

function localCache() {
  try {return globalThis.indexedDB?database:null}
  catch {return null}
}

export function createArtManager({
  baseUrl=new URL('../',import.meta.url),manifestHash,
  fetchImpl=globalThis.fetch,cache=localCache()
}={}) {
  const base=new URL(baseUrl,import.meta.url)
  if(!base.pathname.endsWith('/')) base.pathname+='/'
  if(globalThis.location && base.origin!==location.origin) throw Error('图包只能从插件同源位置取得。')
  const abort=new AbortController()
  const request=url=>fetchImpl(url,{mode:'same-origin',redirect:'error',cache:'no-store',signal:abort.signal})
  const installed=new Map(),urls=new Map()
  const key=p=>'pack:'+p.id+':'+p.sha256
  let ready,manifest,queue=Promise.resolve()
  const active=()=>{if(abort.signal.aborted) throw Error('图包管理器已关闭。')}

  async function readManifest() {
    if(manifestHash!==undefined && !hashPattern.test(manifestHash)) throw Error('图包清单摘要不正确。')
    const manifestKey='manifest:'+base.href+':'+manifestHash
    const max=2*1024*1024
    let blob,response
    try {response=await request(new URL('data/art-manifest.json',base))}
    catch(error) {
      if(cache&&manifestHash&&!abort.signal.aborted) blob=await cache('get',manifestKey)
      if(!blob||blob.size>max) throw error
    }
    if(response) blob=await readResponse(response,max)
    if(manifestHash!==undefined) await verify(blob,manifestHash)
    const value=JSON.parse(await blob.text())
    checkArtManifest(value)
    if(response&&manifestHash&&cache&&value.packs.some(p=>!p.bundled))
      await cache('put',manifestKey,blob).catch(()=>{}) // 私密窗口禁用缓存时仍能显示清单和基础界面
    return value
  }

  async function load() {
    const value=await readManifest()
    const saved=[]
    // 按包依次校验，避免同时展开所有州的图。缺件、损坏或禁用本地缓存均可跳过。
    if(cache) for(const pack of value.packs) {
      if(pack.bundled) continue
      active()
      try {
        const blob=await cache('get',key(pack))
        if(blob) {
          await checkedPack(pack,blob)
          saved.push([pack.id,blob])
        }
      } catch {}
    }
    active()
    manifest=value
    for(const [id,blob] of saved) installed.set(id,blob)
  }

  async function prepare() {
    active()
    ready??=load().catch(error=>{ready=undefined;throw error})
    await ready
  }

  const canDownload=pack=>!pack.bundled&&!!cache&&!!globalThis.crypto?.subtle&&/^https?:$/.test(base.protocol)
  async function list() {
    await prepare()
    return manifest.packs.map(p=>({
      id:p.id,label:p.label,bytes:p.bytes,bundled:p.bundled,
      installed:p.bundled||installed.has(p.id),canDownload:canDownload(p)
    }))
  }

  function change(id,operation) {
    const next=queue.then(async()=>{
      await prepare()
      const pack=manifest.packs.find(p=>p.id===id)
      if(!pack||pack.bundled) throw Error('仅能管理本版的可选图包。')
      if(!cache) throw Error('浏览器未启用本地缓存。')
      await operation(pack)
    })
    queue=next.catch(()=>{})
    return next
  }

  function install(id,file) {
    return change(id,async pack=>{
      if(file==null) {
        if(!canDownload(pack)) throw Error('当前无法下载，请从本机导入图包。')
        const url=new URL('../art-packs/'+pack.file,base)
        file=await readResponse(await request(url),pack.bytes)
      }
      // 本地 File 可能在校验后被移动或修改，只保存本次已校验的暂存字节。
      const verified=new Blob([await checkedPack(pack,file)])
      active()
      await cache('put',key(pack),verified)
      active()
      installed.set(id,verified)
    })
  }

  function remove(id) {
    return change(id,async pack=>{
      await cache('delete',key(pack))
      installed.delete(id)
      for(const {path} of pack.files) {
        if(urls.has(path)) URL.revokeObjectURL(urls.get(path))
        urls.delete(path)
      }
    })
  }

  function url(path,fallback) {
    if(!manifest||abort.signal.aborted) return fallback
    if(!urls.has(path)) {
      const pack=manifest.packs.find(p=>installed.has(p.id)&&p.files.some(f=>f.path===path))
      if(!pack) return fallback
      const {offset,bytes}=pack.files.find(f=>f.path===path)
      const mime=path.endsWith('.png')?'image/png':'image/webp'
      const image=installed.get(pack.id).slice(offset,offset+bytes,mime)
      urls.set(path,URL.createObjectURL(image))
    }
    return urls.get(path)
  }

  function dispose() {
    abort.abort()
    for(const url of urls.values()) URL.revokeObjectURL(url)
    urls.clear()
    installed.clear()
  }

  return {prepare,list,install,remove,url,dispose}
}
