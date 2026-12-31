// R4 导卡回归。通过实际 PNG 和原生文件交付入口，模拟 TT 精简列表在两次轮询之间重建。
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {prepareEntry,deliverEntry,importIssue} from './cultivation-remake/src/entry-import.mjs'
import {entryRevision} from './cultivation-remake/src/entry-template.mjs'

const manifestHash='c'.repeat(64),releaseId='official/'+manifestHash
const releases={describe:()=>({entryRevision,manifestHash,releaseId}),load:async()=>{}}
const png=readFileSync(new URL('./art/雪谷三式/画稿/玉阙.png',import.meta.url))
const key='cultivation_remake_import_id'

async function fixture(t){
  t.mock.method(globalThis,'fetch',async()=>({ok:true,arrayBuffer:async()=>png}))
  const file=await prepareEntry(releases,releaseId)
  const bytes=Buffer.from(await file.arrayBuffer()),pos=bytes.indexOf('tEXtchara\0')
  assert(pos>0)
  const text=bytes.toString('latin1',pos+10,pos+4+bytes.readUInt32BE(pos-4))
  const {data}=JSON.parse(Buffer.from(text,'base64').toString('utf8'))
  assert.match(data.extensions[key],/^[0-9a-f]{32}$/)
  const {name}=data,thin=avatar=>({name,avatar,shallow:true})
  const old=Object.freeze({name,avatar:'原件',chat:'旧档'})
  const state={rows:[old],clock:0,sent:0,reads:[]}
  const input={type:'file',files:[],matches:()=>false,dispatchEvent(event){
    assert.equal(event.type,'change')
    assert.deepEqual(input.files,[file])
    input.files=[]
    state.sent++
    state.rows=[old,...state.added]
  }}
  for(const [prop,value] of Object.entries({
    document:{getElementById:()=>input},
    DataTransfer:class{files=[];items={add:f=>this.files.push(f)}}
  })){
    const previous=Object.getOwnPropertyDescriptor(globalThis,prop)
    t.after(()=>previous?Object.defineProperty(globalThis,prop,previous):delete globalThis[prop])
    globalThis[prop]=value
  }
  // 本轮补读 Promise 全部完成后、下一次轮询前，宿主可以再刷新一次。无真实时间竞争。
  t.mock.method(Date,'now',()=>state.clock)
  t.mock.method(globalThis,'setTimeout',(fn,ms)=>setImmediate(()=>{
    state.clock+=ms
    state.refresh?.()
    fn()
  }))
  async function run(indexOnly,read){
    const load=avatar=>{state.reads.push(avatar);return read(avatar)}
    // 每次返回新的上下文快照，之前持有的数组不能证明当前位置。
    const getCtx=()=>({characters:state.rows,...(indexOnly?
      {unshallowCharacter:i=>load(state.rows[i]?.avatar)}:{getOneCharacter:load})})
    const ok=await deliverEntry(getCtx,file,releaseId)
    assert.equal(state.sent,1)
    assert.equal(state.rows[0],old)
    assert.equal(importIssue(),undefined)
    return ok
  }
  return {state,old,thin,data,run}
}

for(const indexOnly of [false,true]){
  const api=indexOnly?'索引':'头像'
  for(const kind of ['不同号','无编号','同号','仅返回详情']){
    test(api+'补读中移位并连续三次重建精简列表 · '+kind,async t=>{
      const {state,old,thin,data,run}=await fixture(t)
      const first={name:data.name,avatar:'已完成',data}
      const other=structuredClone(data)
      if(kind==='不同号')other.extensions[key]='另一窗口'
      if(kind==='无编号')delete other.extensions[key]
      const complete={name:data.name,avatar:'待核对',data:other}
      state.added=[thin('待核对'),first]
      state.refresh=()=>{
        if(state.reads.length<4)state.rows=state.rows.map(r=>r.avatar==='待核对'?thin(r.avatar):r)
      }
      const ok=await run(indexOnly,async()=>{
        await Promise.resolve()
        if(kind==='仅返回详情')return complete
        state.rows=state.reads.length%2?[old,first,complete]:[old,complete,first]
      })
      assert.equal(ok,kind==='不同号'||kind==='无编号')
      const timeout=kind==='仅返回详情'
      assert.deepEqual(state.reads,new Array(timeout?1:4).fill('待核对'))
      assert(timeout?state.clock>=10000&&state.clock<10150:state.clock<2000)
    })
  }
  test(api+'补读第一张时同步重排，第二张不得按旧位置读取别人的卡',async t=>{
    const {state,old,thin,data,run}=await fixture(t)
    const other=structuredClone(data)
    other.extensions[key]='另一窗口'
    const first={name:data.name,avatar:'外窗',data:other}
    state.added=[thin('外窗'),thin('本次')]
    const ok=await run(indexOnly,avatar=>{
      if(avatar==='外窗')state.rows=[old,thin('本次'),first]
      else if(avatar==='本次')state.rows=[old,{name:data.name,avatar,data},first]
    })
    assert.deepEqual(state.reads,['外窗','本次'])
    assert(ok&&state.clock<2000)
  })
}
