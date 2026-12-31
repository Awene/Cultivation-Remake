import test from 'node:test'
import assert from 'node:assert/strict'
import { readMemoryBranch } from './cultivation-remake/lib/memory/branch.mjs'
import { chapterRecord } from './cultivation-remake/lib/memory/chapters.mjs'
import { MemoryEngine } from './cultivation-remake/lib/memory/memory.mjs'
import { hashText } from './cultivation-remake/lib/settlement/mvu-commit.mjs'
import { createChronicleWorker } from './cultivation-remake/src/chronicle.mjs'
import { validateProfileRoute } from './cultivation-remake/src/transport.mjs'

const pending=chat=>readMemoryBranch(chat,chat.length,{summarize:true}).pending
const chapter={title:'过雪关',summary:'雪关外重逢。',keywords:['旧友','雪关']}
const volume={title:'风雪故人',summary:'故人携手踏雪出关。'}
const position=(大境界,世界)=>({人物:{沈青舟:{修炼进度:{大境界}}},地点:{世界},时间:{年:7201}})
function add(chat,mes='行过雪关。',era='筑基',world='凡界') {
  const memoryParent=readMemoryBranch(chat,chat.length,{index:false}).key
  chat.push({is_user:true,mes:'我想偷到秘宝，只是打算。'})
  const floor=chat.length
  const remake_meta={floor,swipe:0,memoryParent,textHash:hashText(mes),commitVersion:'v'+floor}
  chat.push({mes,swipe_id:0,variables:[{remake_meta,stat_data:position(era,world)}]})
  return remake_meta
}
function complete(chat,job,answer) {
  const record=chapterRecord(job,answer)
  assert.ok(record)
  chat[job.floor].variables[job.swipe].remake_meta.chronicle=record
}
function full(chat=[]) {
  for (let i=0;i<6;i++) add(chat)
  return chat
}

test('按已提交问答计楼，不计开场、系统消息、草稿及同楼候选。换线与改文均不继承旧章',()=>{
  const chat=[{mes:'开场白'},{mes:'旁白',is_system:true},{mes:'草稿'}]
  for (let i=0;i<5;i++) add(chat)
  assert.equal(pending(chat),null)
  const meta=add(chat)
  const job=pending(chat)
  assert.deepEqual(job.floorRange,[3,14])
  assert.equal(job.material.正文.length,6)
  assert.doesNotMatch(JSON.stringify(job),/开场白|旁白|草稿|打算/)
  const key=readMemoryBranch(chat).key
  complete(chat,job,{chapter})
  assert.equal(readMemoryBranch(chat).key,key)
  assert.equal(pending(chat),null)
  assert.deepEqual(readMemoryBranch(chat),readMemoryBranch(JSON.parse(JSON.stringify(chat))))
  const last=chat.at(-1)
  last.variables[1]={...last.variables[0],remake_meta:{...meta,swipe:1}}
  last.swipe_id=1
  assert.notEqual(pending(chat).source,job.source)
  assert.equal(readMemoryBranch(chat).archive.chapters.length,0)
  last.swipe_id=0
  assert.equal(readMemoryBranch(chat).archive.chapters.length,1)
  last.mes+='改文'
  assert.equal(readMemoryBranch(chat).archive.chapters.length,0)
  assert.equal(pending(chat),null)
})

test('净正文先满一万二千字时完整收尾，不将面板、档案和玩家意图送入摘要',()=>{
  const chat=[]
  add(chat,'雪'.repeat(11999)+' \n<panel id="7"/><character_profile id="npc"><name>隐名</name></character_profile>')
  assert.equal(pending(chat),null)
  add(chat,'落地。')
  const job=pending(chat)
  assert.deepEqual(job.floorRange,[0,3])
  assert.doesNotMatch(JSON.stringify(job.material),/panel|character|隐名|打算/)
  assert.equal(job.material.正文.at(-1).内容,'落地。')
  assert.equal(chapterRecord(job,{chapter:{...chapter,summary:'雪'.repeat(201)}}),null)
  complete(chat,job,{chapter})
  const mem=new MemoryEngine(readMemoryBranch(chat).archive)
  assert.equal(mem.searchChapters({era:'筑基',volumeIndex:1}).totalMatched,1)
  assert.match(mem.buildStablePyramidText().text,/过雪关/)
})

test('仅主角大境界上升和跨界触发提前封卷，包含第一回合，章卷缺一不可',()=>{
  const chat=[]
  add(chat,'走入山中。','金丹')
  add(chat,'散功。','筑基')
  add(chat,'原地坐定。','筑基')
  chat.at(-1).variables[0].stat_data.人物.韩映雪={修炼进度:{大境界:'化神'}}
  assert.equal(pending(chat),null)
  add(chat,'结丹成功。','金丹')
  const first=pending(chat)
  assert.equal(first.seal,'大境界突破')
  assert.equal(chapterRecord(first,{chapter}),null)
  complete(chat,first,{chapter,volume})
  add(chat,'跨界。','金丹','灵界')
  assert.equal(pending(chat).seal,'跨界')
  assert.deepEqual(pending(chat).material.本卷此前章节,[])
  const opening=[]
  add(opening,'结丹。','金丹').chapterOrigin={era:'筑基',world:'凡界'}
  assert.equal(pending(opening).seal,'大境界突破')
})

test('每十五章只封一次卷，旧章离开前缀后仍能按词查回，积压时依次补最早一章',()=>{
  const chat=[]
  for (let i=0;i<16;i++) full(chat)
  for (let n=1;n<=16;n++) {
    const job=pending(chat)
    assert.equal(job.chapterIndex,n)
    assert.equal(job.seal,n===15?'满章':'')
    if (n===15) assert.equal(job.material.本卷此前章节.length,14)
    complete(chat,job,{chapter:{...chapter,title:'旧章'+n},volume})
  }
  const mem=new MemoryEngine(readMemoryBranch(chat).archive)
  const p=mem.buildStablePyramidText()
  assert.equal(p.activeChapterCount,1)
  assert.equal(p.archivedChapterCount,15)
  assert.match(p.text,/风雪故人/)
  assert.match(p.text,/旧章16/)
  assert.doesNotMatch(p.text,/旧章15/)
  assert.equal(mem.searchChapters({query:'旧友',volumeIndex:1}).totalMatched,15)
  assert.equal(pending(chat),null)
})

test('第十六卷起滚动压缩最早卷纲，不丢原章，不把新卷混入前尘总纲',()=>{
  const chat=[]
  for (let n=1;n<=17;n++) {
    const meta=add(chat,'界门开。','金丹',n%2?'灵界':'凡界')
    if (n===1) meta.chapterOrigin={world:'凡界'}
    const job=pending(chat)
    if (n===16) {
      assert.deepEqual(job.material.待并入前尘的旧卷.map(v=>v.title),['卷名1','卷名2'])
      assert.equal(chapterRecord(job,{chapter,volume}),null)
    }
    if (n===17) {
      assert.equal(job.material.既有前尘总纲,'故往16')
      assert.deepEqual(job.material.待并入前尘的旧卷.map(v=>v.title),['卷名3'])
    }
    complete(chat,job,{chapter,volume:{...volume,title:'卷名'+n},past:'故往'+n})
  }
  const mem=new MemoryEngine(readMemoryBranch(chat).archive)
  const p=mem.buildStablePyramidText()
  assert.equal(p.activeChapterCount,0)
  assert.equal(p.text.match(/^- /gm).length,15)
  assert.match(p.text,/前尘总纲.*故往17/)
  assert.doesNotMatch(p.text,/卷名3｜|过雪关/)
  assert.equal(mem.searchChapters({volumeIndex:2}).totalMatched,1)
})

const response=(args={chapter})=>({choices:[{finish_reason:'tool_calls',message:{role:'assistant',
  tool_calls:[{type:'function',function:{name:'submit_chronicle',arguments:JSON.stringify(args)}}]}}]})
function fixture() {
  const profile={id:'ds',api:'custom',mode:'cc',model:'deepseek-test','api-url':'http://localhost/test','secret-id':'fixture'}
  const route=validateProfileRoute(profile)
  const log=[],requests=[]
  const st={chat:full(),saves:0,async saveChatConditional(){this.saves++},enabled:true,reply:()=>response()}
  const worker=createChronicleWorker({st,getLiveProfile:()=>profile,enabled:()=>st.enabled,
    report:(_,entry)=>log.push(entry),hostSendRequest(...args){requests.push(args);return st.reply()}})
  return {worker,st,log,requests,profile,run:()=>worker.schedule('chat',route,true)}
}

test('后台共用规划路由，单次只开放提交工具。暂停、无效返回和写盘失败下轮补，不重复写入',async()=>{
  const {st,log,requests,run}=fixture()
  const before=structuredClone(st.chat)
  st.enabled=false
  await run()
  assert.equal(requests.length,0)
  st.enabled=true
  st.reply=()=>response({})
  await run()
  assert.equal(log.at(-1).status,'INVALID_SUMMARY')
  st.reply=()=>response()
  const save=st.saveChatConditional
  st.saveChatConditional=async()=>{throw Error('保存失败')}
  await run()
  assert.equal(log.at(-1).status,'SAVE_FAILED')
  assert.deepEqual(st.chat,before)
  st.saveChatConditional=save
  await run()
  await run()
  assert.equal(st.saves,1)
  assert.equal(requests.length,3)
  assert.deepEqual(requests[0][4].tools.map(t=>t.function.name),['submit_chronicle'])
  assert.doesNotMatch(JSON.stringify(log),/fixture|雪关/)
  assert.equal(log.at(-1).status,'SAVED')
  assert.equal(readMemoryBranch(st.chat).key,readMemoryBranch(before).key)
})

test('换线、改文、断开绑定、切换模型和手动关闭时丢弃迟到的后台回包',async()=>{
  for (const change of [
    x=>x.worker.cancel(),x=>x.st.chat.at(-1).mes='本楼改写',x=>x.st.chat.at(-1).swipe_id=1,
    x=>x.st.enabled=false,x=>x.profile.model='other'
  ]) {
    const x=fixture()
    const gate=Promise.withResolvers()
    x.st.reply=()=>gate.promise
    const result=x.run()
    change(x)
    gate.resolve(response())
    await result
    assert.equal(x.st.saves,0)
    assert.equal(x.st.chat.at(-1).variables[0].remake_meta.chronicle,undefined)
  }
})

test('主角突破时同一次请求写入章和卷，旧楼只保留编年依据也能重建封卷',async()=>{
  const {st,requests,run}=fixture()
  st.chat=[]
  const first=add(st.chat,'闭关。')
  first.chapterPosition={era:'筑基',world:'凡界',year:7201}
  const end=add(st.chat,'结丹出关。','金丹')
  end.chapterPosition={era:'金丹',world:'凡界',year:7202}
  st.reply=()=>response({chapter,volume})
  await run()
  assert.equal(requests.length,1)
  assert.deepEqual(requests[0][4].tools[0].function.parameters.required,['chapter','volume'])
  assert.equal(st.saves,1)
  for (const msg of st.chat) if (!msg.is_user) delete msg.variables[0].stat_data
  const {archive}=readMemoryBranch(st.chat)
  assert.equal(archive.volumes[0].reason,'大境界突破')
  assert.equal(archive.volumes[0].timeSpan,'7201~7202年')
  assert.equal(archive.volumes[0].summary,volume.summary)
  assert.equal(archive.chapters[0].summary,chapter.summary)
  assert.equal(pending(st.chat),null)
})

test('网络故障不在本轮反复调用，不暴露异常正文，下一轮仍可为原楼补章',async()=>{
  const {st,requests,run,log}=fixture()
  st.reply=()=>{throw Error('模拟故障和隐私文字')}
  await run()
  assert.equal(requests.length,1)
  assert.equal(st.saves,0)
  assert.doesNotMatch(JSON.stringify(log),/隐私文字/)
  st.reply=()=>response()
  add(st.chat,'继续上路。')
  await run()
  assert.equal(requests.length,2)
  assert.equal(st.saves,1)
  assert.doesNotMatch(requests.at(-1)[1][1].content,/继续上路/)
  assert.deepEqual(readMemoryBranch(st.chat).archive.chapters[0].floorRange,[0,11])
})

test('后台返回时遇到前台回合，允许继续生成，等前台释放后写回原章末候选',async()=>{
  const {worker,st,run,requests}=fixture()
  const result=run()
  await worker.beginTurn()
  add(st.chat,'另起一章。')
  await run()
  await new Promise(resolve=>setImmediate(resolve))
  assert.equal(requests.length,1)
  assert.equal(st.saves,0)
  worker.endTurn()
  await result
  assert.equal(st.saves,1)
  assert.equal(st.chat.at(-1).variables[0].remake_meta.chronicle,undefined)
  assert.equal(st.chat.at(-3).variables[0].remake_meta.chronicle.chapter.title,chapter.title)
})

test('跨 64 卷重载后仍可检索卷外原章，压缩结果只属于原分支',()=>{
  const chat=[]
  for(let n=1;n<=64;n++){
    const meta=add(chat,'过界'+n,'金丹',n%2?'灵界':'凡界')
    if(n===1)meta.chapterOrigin={world:'凡界'}
    complete(chat,pending(chat),{chapter:{...chapter,title:'记'+n},volume:{...volume,title:'卷'+n},past:'旧卷累计'+n})
  }
  const load=rows=>new MemoryEngine(readMemoryBranch(JSON.parse(JSON.stringify(rows))).archive)
  const mem=load(chat)
  assert.match(mem.buildStablePyramidText().text,/旧卷累计64/)
  assert.equal(mem.searchChapters({volumeIndex:1}).totalMatched,1)
  assert.doesNotMatch(load(chat.slice(0,-2)).buildStablePyramidText().text,/旧卷累计64/)
})
