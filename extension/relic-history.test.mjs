import assert from 'node:assert/strict'
import {test} from 'node:test'
import {volumeFixture} from './qa-backup-fixture.mjs'
import {verifyRelicHistory} from './cultivation-remake/src/relic-history.mjs'
import {readStat,clearHistoryCache} from './cultivation-remake/src/history.mjs'
import {bindSnapshot} from './cultivation-remake/src/snapshot.mjs'
import {grantRelic} from './cultivation-remake/lib/character/relics.mjs'

const {sample}=await volumeFixture()
const slot=(chat,n,swipe=1)=>chat[n*2].variables[swipe]
const verify=(chat,guard)=>verifyRelicHistory(chat,chat.length,slot(chat,1).remake_meta.rulesVersion,guard)

test('选中链 300 轮双候选只解压 295 个冷楼，重查不解压，重载后重新核对',async()=>{
  const {chat}=sample(300,2,false)
  let checks=0
  const count=()=>checks++
  const snapshot=JSON.stringify(chat)
  const proof=await verify(chat,count)
  assert.equal(checks,295)
  clearHistoryCache()
  await verify(chat,count)
  assert.equal(checks,295)
  assert.equal(JSON.stringify(chat),snapshot)
  const reload=JSON.parse(snapshot)
  assert.throws(()=>proof.assertCurrent(reload),{code:'TARGET_CHANGED'})
  await verify(reload,count)
  assert.equal(checks,590)
})

test('冷档复用必须绑定压缩内容、数值和回执，不能用旧依据放行',async()=>{
  const {chat}=sample(8,2,false)
  const first=slot(chat,1),source=first.remake_gzip
  const proof=await verify(chat)
  first.remake_gzip='bad'
  assert.throws(()=>proof.assertCurrent(chat),{code:'TARGET_CHANGED'})
  await assert.rejects(verify(chat),/压缩存档/)
  first.remake_gzip=source
  await verify(chat)
  first.remake_meta.panels={changed:true}
  await assert.rejects(verify(chat),/压缩存档|历史候选/)
})

test('预览中已解压的祖先被原地修改，首次及后续校验都不会采信',async()=>{
  for(const warm of [false,true]){
    const {chat}=sample(6,2,false)
    const first=slot(chat,1)
    if(warm)await verify(chat)
    const stat=await readStat(first)
    grantRelic(stat,'沈青舟','field')
    await assert.rejects(verify(chat),{code:'TARGET_CHANGED'})
    clearHistoryCache()
    await verify(chat)
  }
})

test('末楼切到同值兄弟仍失效，重新核验合法兄弟成功，跨接错误父候选被拒绝',async()=>{
  const {chat}=sample(7,2,false)
  const proof=await verify(chat)
  const last=chat.at(-1)
  last.swipe_id=0
  last.mes=last.swipes[0]
  assert.throws(()=>proof.assertCurrent(chat),{code:'TARGET_CHANGED'})
  await verify(chat)
  const m=last.variables[0].remake_meta,other=slot(chat,6,0).remake_meta
  bindSnapshot(m,{parentCandidateId:other.candidateId,parentRevision:other.bindingHash},m.operationId)
  await assert.rejects(verify(chat),{code:'SNAPSHOT_CHANGED'})
})

test('旧热档没有正式身份时按已有值核对，前段过期不推断授权，缺口仍保留此前依据',async()=>{
  const {chat}=sample(4,2,false)
  for(let i=1;i<=4;i++){
    const v=slot(chat,i)
    v.remake_meta={commitVersion:v.remake_meta.commitVersion}
    v.stat_data=structuredClone(v.stat_data)
  }
  const expire=v=>{delete v.stat_data;v.remake_expired=true}
  expire(slot(chat,1))
  expire(slot(chat,3))
  grantRelic(slot(chat,2).stat_data,'沈青舟','ring')
  await assert.rejects(verify(chat),{code:'RELIC_TRANSITION'})
  grantRelic(slot(chat,4).stat_data,'沈青舟','ring')
  await verify(chat)
  slot(chat,3).stat_data=slot(chat,2).stat_data
  await assert.rejects(verify(chat),{code:'TARGET_CHANGED'})
})
