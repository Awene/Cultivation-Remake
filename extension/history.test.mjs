import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {buildOpening,openingMessage,stateHash} from './cultivation-remake/src/opening-state.mjs'
import {presetChoices} from './cultivation-remake/ui/opening/choices.mjs'
import {hashText} from './cultivation-remake/lib/settlement/mvu-commit.mjs'
import {readMemoryBranch} from './cultivation-remake/lib/memory/branch.mjs'
import {chapterPosition} from './cultivation-remake/lib/memory/chapters.mjs'
import {prepareHistory,readStat,peekStat,clearHistoryCache,recentReplies} from './cultivation-remake/src/history.mjs'
import {readFloor,selected} from './cultivation-remake/ui/status/read.mjs'

const read=n=>JSON.parse(readFileSync(new URL('./cultivation-remake/data/'+n+'.json',import.meta.url)))
const data={rawGraph:read('fanjie_graph'),npcCatalog:read('characters')}
const opening=buildOpening(data,{...presetChoices(1),name:'柳听雪'})
const reload=x=>JSON.parse(JSON.stringify(x))
const rawBytes=x=>Buffer.byteLength(JSON.stringify(x))+1
function sample(n){
  const chat=[openingMessage(structuredClone(opening),'修仙')]
  let parent=readMemoryBranch(chat).key
  for(let t=1;t<=n;t++){
    const input='听钟声。'+t
    chat.push({is_user:true,mes:input})
    const floor=chat.length,swipe_id=t%5===0?1:0
    const swipes=[],variables=[]
    for(let swipe=0;swipe<=swipe_id;swipe++){
      const mes='山中传来钟声。'+t+'-'+swipe
      const stat_data=structuredClone(opening.save)
      stat_data.人物.柳听雪.持有.灵石=t*10+swipe
      const meta={floor,swipe,commitVersion:hashText('提交'+mes),memoryParent:parent,
        inputHash:hashText(input),textHash:hashText(mes),chapterPosition:chapterPosition(stat_data),
        panels:{1:{type:'scene',data:{标题:mes}}},memoryDelta:{newEvents:[{id:'e'+t,summary:mes,knownBy:['player']}],updatedEvents:[]}}
      const v={stat_data,remake_meta:meta,thirdParty:{label:'保留'}}
      meta.statHash=stateHash(v)
      variables.push(v)
      swipes.push(mes)
    }
    const meta=variables[swipe_id].remake_meta
    parent=hashText(JSON.stringify([parent,floor,swipe_id,meta.commitVersion,meta.textHash]))
    chat.push({is_user:false,mes:swipes[swipe_id],swipes,swipe_id,variables})
    if(t<=20){
      const {pending}=readMemoryBranch(chat,chat.length,{summarize:true})
      if(pending)chat[pending.floor].variables[pending.swipe].remake_meta.chronicle={
        source:pending.source,chapter:{title:'山路',summary:'听钟',keywords:['钟声']}}
    }
  }
  return chat
}

test('350 条回复保留 300 条的全部候选，加一份已选父档。历史记忆、章节、原文、面板和其他变量不变',async()=>{
  const chat=sample(350),before=reload(chat)
  const original=readMemoryBranch(chat)
  assert.ok(original.archive.chapters.length)
  const plan=await prepareHistory(chat)
  assert.deepEqual(reload(chat),before)
  plan.apply()
  assert.equal(plan.keep,300)
  assert.equal(plan.bytes,rawBytes({})+chat.reduce((n,m)=>n+rawBytes(m),0))
  const saved=reload(chat)
  assert.deepEqual(readMemoryBranch(saved),original)
  assert.equal(readMemoryBranch(saved,saved.length,{canRead:()=>true}).readFloor.get(10).text,before[10].mes)
  assert.equal(saved[0].variables[0].remake_expired,true)
  assert.equal(saved[100].variables[0].remake_expired,true)
  assert.equal(selected(saved,98),undefined)
  await assert.rejects(readStat(saved[98].variables[0]),/回退/)
  assert.deepEqual(await readStat(selected(saved,100)),before[100].variables[1].stat_data)
  for(let i=2;i<saved.length;i+=2){
    for(const [j,v] of saved[i].variables.entries()){
      assert.deepEqual(v.thirdParty,{label:'保留'})
      assert.deepEqual(v.remake_meta,before[i].variables[j].remake_meta)
      assert.equal(Boolean(v.stat_data),i>690)
      if(i>100 && i<=690)assert.ok(v.remake_gzip)
    }
  }
  for(const i of [102,110,662,690,692,700]){
    const slot=selected(saved,i)
    assert.deepEqual(await readFloor(slot),await readFloor(selected(before,i)))
    assert.equal(Boolean(slot.stat_data),i>690)
  }
  assert.equal(peekStat(selected(saved,102)),undefined)
  assert.ok(peekStat(selected(saved,690)))
  clearHistoryCache()
  assert.equal(peekStat(selected(saved,690)),undefined)
  const again=await prepareHistory(saved)
  assert.equal(again.expired+again.compressed,0)
  plan.rollback()
  assert.deepEqual(reload(chat),before)
})

test('按整档字节缩窗，不能删除正文、未结算草稿、玩家或第三方变量，缩到极限仍保留本轮和父档',async()=>{
  const chat=sample(40)
  const pending={remake_pending:true,stat_data:{x:1}}
  chat[4].variables.push(pending)
  chat[1].variables=[{stat_data:{x:2}}]
  chat.push({is_system:true,mes:'系统'},{is_user:true,mes:'玩家'})
  assert.deepEqual(recentReplies(chat),[80,78,76])
  const first=await prepareHistory(chat)
  first.apply()
  const budget=first.bytes-12000
  const smaller=await prepareHistory(chat,{budget})
  smaller.apply()
  assert.ok(smaller.keep>5 && smaller.keep<40 && smaller.bytes<=budget)
  assert.equal(smaller.bytes,rawBytes({})+chat.reduce((n,m)=>n+rawBytes(m),0))
  const tiny=await prepareHistory(chat,{metadata:{x:'章'.repeat(30000)},budget})
  tiny.apply()
  assert.equal(tiny.keep,1)
  assert.ok(tiny.bytes>budget)
  assert.ok(selected(chat,80).stat_data && selected(chat,78).stat_data)
  assert.deepEqual(chat[1].variables,[{stat_data:{x:2}}])
  assert.equal(chat[4].variables[1],pending)
  assert.equal(chat[4].mes,'山中传来钟声。2-0')
})

test('损坏快照、压缩期间切换候选与取消操作不覆盖旧数据',async()=>{
  const chat=sample(10)
  const stale=await prepareHistory(chat)
  chat[10].swipe_id=0
  assert.throws(()=>stale.apply(),/改变/)
  assert.ok(chat[2].variables[0].stat_data)
  chat[10].swipe_id=1
  let n=0
  await assert.rejects(prepareHistory(chat,{guard(){if(++n===2)throw Error('中止')}}),/中止/)
  assert.ok(chat[2].variables[0].stat_data)
  const plan=await prepareHistory(chat)
  plan.apply()
  const v=selected(chat,2)
  const good=v.remake_gzip
  v.remake_gzip=selected(chat,4).remake_gzip
  await assert.rejects(readStat(v),/校验/)
  v.remake_gzip='损坏'
  await assert.rejects(readStat(v),/损坏/)
  v.remake_gzip=good
  assert.equal((await readStat(v)).人物.柳听雪.持有.灵石,10)
})

test('正文和候选原地编辑、同楼新增候选和纪要变化均重算实际字节；准备后出现草稿则不执行清理',async()=>{
  const chat=sample(11)
  const a=await prepareHistory(chat)
  const v=chat[2].variables[0]
  v.remake_pending=true
  assert.throws(()=>a.apply(),/改变/)
  assert.ok(v.stat_data)
  delete v.remake_pending
  const b=await prepareHistory(chat)
  b.apply()
  await prepareHistory(chat)
  chat[2].mes+='旧楼引用。'
  chat[4].swipes[0]='新候选文本，包含换行\n和表情⛰️'
  chat[6].swipes.push('另一个候选')
  chat[8].variables[0].remake_meta.chronicle={summary:'重写章节'}
  const plan=await prepareHistory(chat)
  assert.equal(plan.bytes,rawBytes({})+chat.reduce((n,m)=>n+rawBytes(m),0))
})

test('不支持浏览器压缩时继续保留可读的近期快照，不动无关变量',async t=>{
  const chat=sample(11)
  const original=globalThis.CompressionStream
  t.after(()=>{globalThis.CompressionStream=original})
  globalThis.CompressionStream=undefined
  const result=await prepareHistory(chat)
  assert.equal(result.compressed,0)
  result.apply()
  assert.ok(selected(chat,2).stat_data)
  assert.equal(selected(chat,2).thirdParty.label,'保留')
})
