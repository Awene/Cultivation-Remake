import test from 'node:test'
import assert from 'node:assert/strict'
import { createReleaseShelf } from './cultivation-remake/src/release-shelf.mjs'
import { createReleases, describeRelease, planD } from './cultivation-remake/src/release-context.mjs'

const data={rawGraph:{nodes:[{id:'n'}]},loreDomains:[{id:'州'}],npcCatalog:[{name:'甲'}],hanPreset:{id:1},hanLore:{id:2}}
const alt={...data,npcCatalog:[{name:'乙'}]}
const a=await describeRelease(data), b=await describeRelease(alt)

// 离线模拟请求在本轮排队、事务提交后才可见。手动注入中途拒写和提交阶段失败。
function fixture() {
  const stores={}
  let initialized=false
  const db={
    close(){},
    createObjectStore(key){stores[key]=new Map()},
    transaction(names,mode) {
      const writing=mode==='readwrite'
      const staged=structuredClone(stores)
      let aborted=false
      const tx={
        abort(){aborted=true},
        objectStore(name){
          assert.ok(names.includes(name))
          const map=staged[name]
          return {
            get:key=>({result:map.get(key)}),
            getAll:()=>({result:[...map.values()]}),
            put(value,key){
              assert.ok(writing)
              if(db.refuse===name)throw Error('写入中断')
              map.set(key,structuredClone(value))
            }
          }
        }
      }
      queueMicrotask(()=>{
        if(aborted || (writing && db.refuse==='commit'))return tx.onabort()
        if(writing)Object.assign(stores,staged)
        tx.oncomplete()
      })
      return tx
    }
  }
  const indexedDB={open(){
    const req={result:db}
    queueMicrotask(()=>{
      if(!initialized){req.onupgradeneeded();initialized=true}
      req.onsuccess()
    })
    return req
  }}
  const open=()=>createReleaseShelf({indexedDB})
  return {stores,db,open,shelf:open()}
}

test('两套官方发行共用相同文件，重启只按原清单读回，异步期间不接收宿主后续修改',async()=>{
  const {shelf,open,stores}=fixture()
  const source=structuredClone({...data,chat:['不保留宿主字段']})
  const writing=shelf.keep(a,source)
  source.npcCatalog[0].name='被改'
  await writing
  await shelf.keep(b,alt)
  await shelf.keep(b,alt)
  assert.equal(stores.files.size,6)
  assert.deepEqual(await open().list(),[a,b])
  const result=await open().load(a)
  assert.deepEqual(result,data)
  result.npcCatalog[0].name='读者本地编辑'
  assert.deepEqual(await open().load(a),data)
  assert.deepEqual(await open().load(b),alt)
  const reg=createReleases({initial:b.releaseId,currentGeneration:1,shelf:open(),
    entries:[{manifest:b,engine:planD,load:async()=>alt}]})
  await reg.ready
  assert.deepEqual(await reg.load(a.releaseId),data)
  assert.deepEqual(await reg.load(),alt)
})

test('错误来源、任意模块、格式和内容混用不得入库，不能只凭同一份文件取出另一个版本',async()=>{
  const {shelf}=fixture()
  for(const patch of [{releaseId:'backup/'+a.manifestHash},{module:'untrusted.mjs'},
    {api:2},{recoveryVersion:9},{saveSchema:99},{generation:0},{implementation:'unknown'}]){
    await assert.rejects(shelf.keep({...a,...patch},data),{code:'CONTENT_CHANGED'})
  }
  await assert.rejects(shelf.keep(a,alt),{code:'CONTENT_CHANGED'})
  await assert.rejects(shelf.keep(a,{...data,hanPreset:null}),{code:'CONTENT_MISSING'})
  assert.deepEqual(await shelf.list(),[])
  await shelf.keep(a,data)
  await assert.rejects(shelf.load({...a,module:'unknown.mjs'}),{code:'CONTENT_CHANGED'})
  const sameFiles=await describeRelease(data,{engineVersion:'other'})
  await assert.rejects(shelf.load(sameFiles),{code:'RELEASE_MISSING'})
  await assert.rejects(createReleaseShelf({indexedDB:null}).list(),{code:'RELEASE_MISSING'})
})

test('同期写入失败整笔撤回，不删原件，恢复存储后可重试',async()=>{
  const {db,stores,shelf}=fixture()
  await shelf.keep(a,data)
  for(db.refuse of ['manifests','commit']){
    await assert.rejects(shelf.keep(b,alt),{code:'RELEASE_MISSING'})
    assert.equal(stores.files.size,5)
    assert.deepEqual(await shelf.list(),[a])
    assert.deepEqual(await shelf.load(a),data)
  }
  db.refuse=null
  await shelf.keep(b,alt)
  assert.deepEqual(await shelf.load(b),alt)
})

test('单版缺件、损坏或无效清单不污染另一版，重装可补齐资料',async()=>{
  const {shelf,stores}=fixture()
  await shelf.keep(a,data)
  await shelf.keep(b,alt)
  const key=a.files.npcCatalog.sha256
  stores.files.delete(key)
  await assert.rejects(shelf.load(a),{code:'CONTENT_MISSING'})
  stores.files.set(key,alt.npcCatalog)
  await assert.rejects(shelf.load(a),{code:'CONTENT_CHANGED'})
  await shelf.keep(a,data)
  assert.deepEqual(await shelf.load(a),data)
  stores.manifests.get(a.releaseId).manifest.name='改名'
  assert.deepEqual(await shelf.list(),[b])
  await assert.rejects(shelf.load(a),{code:'CONTENT_CHANGED'})
  assert.deepEqual(await shelf.load(b),alt)
})
