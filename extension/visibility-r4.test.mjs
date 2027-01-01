import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {EventEmitter} from 'node:events'
import {createPlanDController} from './cultivation-remake/src/host-tt.mjs'
import {createLocalRecoveryStore} from './cultivation-remake/src/slice-session.mjs'
import {identityScope,publicProjection} from './cultivation-remake/src/identity.mjs'
import {proseVisibility} from './cultivation-remake/src/prose-visibility.mjs'
import {dataFiles} from './cultivation-remake/src/release-context.mjs'
import {publicIntroductions} from './cultivation-remake/lib/npc/evidence.mjs'
import {hand,settle} from './qa-live/fixtures.mjs'

const id='npc_fj_04_004',name='白秋禾',mask='蒙面女医'
const data=Object.fromEntries(Object.entries(dataFiles).map(([key,file])=>[key,
  JSON.parse(readFileSync(new URL('./cultivation-remake/data/'+file+'.json',import.meta.url),'utf8'))]))
const known=(alias=mask)=>({人物:{[name]:{人物ID:id,npc信息:{称呼:alias,姓名已公开:false}}}})
const parent='我在门口向蒙面女医点头。请别在文中写出她的名字。'
const greeting='蒙面女医走来，向你点头。'
const leak=greeting+'她正是白秋禾。'
const marker='<story_end/>'
const events=new Proxy({},{get:(_,k)=>String(k)})

function fake(t,fault,sibling){
  const queue=[['load_tool_groups',{groups:[]}],['prepare_character',{id}],hand([id]),settle({appearanceReviews:[{id,quote:greeting,label:mask}]})]
  let formatted,seq=0,controller
  const bus=new EventEmitter(),saves=[],input={}
  const st={event_types:events,eventSource:bus,chat:[{mes:'门外。'}],
    async saveChatConditional(){saves.push(JSON.parse(JSON.stringify(this.chat)))}}
  const storage=new Map()
  const recoveryStore=createLocalRecoveryStore({getItem:k=>storage.get(k),setItem:(k,v)=>storage.set(k,v),removeItem:k=>storage.delete(k)})
  const profile={id:'test',api:'custom',mode:'cc',model:'deepseek-flash','api-url':'http://localhost/fixture','secret-id':'fixture'}
  const ctx={characterId:0,characters:[{name:'试验'}],getCurrentChatId:()=>'fake',
    mainApi:'openai',chatCompletionSettings:{chat_completion_source:'openai',openai_model:'writer'},
    extensionSettings:{connectionManager:{selectedProfile:'story',profiles:[profile,{id:'story',api:'openai',model:'writer','secret-id':'story-ref'}]},cultivationRemakePlanD:{storyProfileId:'story',profileId:'test',boundCharacters:{试验:true}}},
    messageFormatter:{stage:{AFTER_MARKDOWN:'after'},addHook(fn){formatted=fn}},
    ConnectionManagerRequestService:{async sendRequest(_,messages,maxTokens,options,{tools}){
      const [tool,args]=queue.shift()
      assert.ok(tools.some(x=>x.function.name===tool))
      return {choices:[{finish_reason:'tool_calls',message:{role:'assistant',content:null,tool_calls:[{
        id:'call'+ ++seq,type:'function',function:{name:tool,arguments:JSON.stringify(args)}}]}}]}
    }}}
  const doc=globalThis.document,orig=globalThis.SillyTavern
  globalThis.document={querySelector:key=>key==='#send_textarea'?input:{}}
  globalThis.SillyTavern={getContext:()=>ctx}
  t.after(()=>{globalThis.SillyTavern=orig;globalThis.document=doc})
  controller=createPlanDController({st,recoveryStore,getStaticData:async()=>data})
  const old={mes:'药铺门关着。',swipe_id:0,swipes:['药铺门关着。'],variables:[{foreign:'保留'}]}
  const message=sibling?structuredClone(old):{swipe_id:0,swipes:['']}
  const request={is_user:true,mes:parent}
  if(sibling)st.chat.push(request,message)
  const swipe=Number(sibling)
  const seen=[]
  async function generate(){
    const payload={chat_completion_source:'openai',model:'writer',messages:[{role:'user',content:parent}]}
    bus.emit('CHAT_COMPLETION_SETTINGS_READY',payload)
    assert.ok(!payload.messages[0].content.includes(name))
    if(!sibling)st.chat.push(request,message)
    message.swipe_id=swipe
    const body=fault==='public'?greeting+'<panel id="1"/>':leak
    let raw=''
    for(const part of [body.slice(0,body.length-3),body.slice(-3,-2),body.slice(-2)]){
      raw+=part
      message.mes=message.swipes[swipe]=raw
      bus.emit('STREAM_TOKEN_RECEIVED',part)
      seen.push(formatted('<p>'+message.mes+'</p>',{messageId:2}))
    }
    if(fault==='cancel')controller.cancel()
    if(fault==='stop')bus.emit('GENERATION_STOPPED')
    if(fault==='disconnect'){
      await st.saveChatConditional()
      throw Error('读流中断')
    }
    raw+=['missing','stop','cancel'].includes(fault)?'':fault==='double'?marker+marker:marker
    message.mes=message.swipes[swipe]=raw
    bus.emit('GENERATION_ENDED',3)
    await st.saveChatConditional()
    bus.emit('MESSAGE_RECEIVED',2,sibling?'swipe':'normal')
    // 原生宿主或别的扩展可能在收到事件之后再补一遍候选。
    message.swipes[swipe]=raw
    if(fault==='changed')message.mes=raw.replace('向你','朝你')
    bus.emit('CHARACTER_MESSAGE_RENDERED',2)
    await st.saveChatConditional()
    return fault==='mismatch'?'另一段正文。'+marker:raw
  }
  st.Generate=generate
  const opts=sibling?{native:{type:'swipe',input:request,floor:2,swipe,valid:()=>true,generate}}:{}
  return {st,bus,message,old,saves,seen,swipe,controller,run:async()=>{
    await controller.syncOwner()
    return controller.runFullTurn(parent,opts)
  }}
}

for(const sibling of [false,true])for(const mode of ['missing','double','cancel','stop','disconnect','changed',...(sibling?[]:['mismatch']),'public','leak']){
  test((sibling?'同楼':'发送')+' '+mode+'，显示、宿主先存、重载与候选',async t=>{
    const f=fake(t,mode,sibling)
    let outcome,error
    try{outcome=await f.run()}catch(e){error=e}
    assert.ok(f.seen.length&&f.saves.length,error?.stack)
    for(const text of f.seen)assert.ok(!text.includes(name))
    for(const chat of f.saves){
      const m=chat.at(-1)
      assert.ok(!m.mes.includes(name)&&m.swipes.every(s=>!s.includes(name)))
      if(sibling){
        assert.equal(m.swipes[0],f.old.mes)
        assert.deepEqual(m.variables[0],f.old.variables[0])
      }
    }
    const m=f.saves.at(-1).at(-1),slot=m.variables?.[f.swipe]
    if(mode==='public'){
      assert.ok(outcome?.ok,error?.stack??JSON.stringify(outcome?.status))
      assert.equal(slot.stat_data.人物[name].npc信息.姓名已公开,false)
      assert.ok(slot.remake_meta)
    }else{
      assert.ok(!outcome?.ok&&!slot?.remake_meta)
      if(mode==='leak'){
        assert.ok(slot.remake_pending)
        assert.equal(outcome.status,'PAUSED_HARD_CONFLICT')
      }else assert.ok(!slot?.remake_pending)
    }
    assert.ok(!f.controller.isRunning())
  })
}

test('候选切换与宿主延迟回填只作用于当次的那一条，换聊天后不保存',async()=>{
  const bus=new EventEmitter(),m={mes:leak,swipes:['另一候选已通名：白秋禾。',leak],swipe_id:1,variables:[{remake_meta:{}}]}
  let wrote=0,chatId='a'
  const st={eventSource:bus,chat:[m],saveChatConditional(){wrote++}}
  const v=proseVisibility({st,bus,events,current:r=>r.chatId===chatId,canWrite:()=>true,saveFailed:assert.fail})
  const lock=new AbortController()
  v.begin({lock,chat:st.chat,chatId,floor:0,swipe:1,preview:identityScope(known(),[],parent,[id]).preview,valid:()=>true})
  assert.ok(!v.display(m.mes,0).includes(name))
  m.swipe_id=0;m.mes=m.swipes[0]
  bus.emit('MESSAGE_SWIPED',0)
  assert.ok(!m.swipes[1].includes(name))
  assert.equal(v.display(m.mes,0),m.swipes[0])
  await v.close(lock)
  m.swipe_id=1;m.mes=m.swipes[1]=leak
  assert.ok(!v.display('<p>'+m.mes+'</p>',0).includes(name))
  bus.emit('CHARACTER_MESSAGE_RENDERED',0)
  assert.ok(!m.mes.includes(name)&&!m.swipes[1].includes(name))
  assert.equal(wrote,1)
  chatId='b'
  st.chat=[{mes:leak,swipes:[leak]}]
  bus.emit('CHARACTER_MESSAGE_RENDERED',0)
  assert.equal(st.chat[0].mes,leak)
  assert.equal(wrote,1)
})

test('仅按选中候选投影视图，控制页键值、摘要和对象原稿分离',()=>{
  const save=known(),internal={['人物.'+name+'.旧事']:name,内容:[name,'白&#x79CB;禾','白\u200b秋禾']}
  const visible=JSON.stringify(publicProjection(save)(internal))
  assert.ok(!visible.includes(name)&&!visible.includes('&#')&&!visible.includes('\u200b'))
  assert.equal(internal.内容[0],name)
  save.人物[name].npc信息.姓名已公开=true
  assert.deepEqual(publicProjection(save)(internal),internal)
})
test('完整自报、前句略称与唯一指代，不能凭多人对话或嵌套转述认领姓名',()=>{
  for(const text of ['女医停下脚步。她向你说：“我叫白秋禾。”','蒙面女医答道：“我姓白，名秋禾。”','蒙面女医亲口告诉你，她的本名是白秋禾。']){
    const save=known()
    publicIntroductions(save,text,[id],{})
    assert.equal(save.人物[name].npc信息.姓名已公开,true,text)
  }
  for(const text of ['女医停下脚步。她向你说：“我叫白秋禾。”','蒙面女医的妹妹停下脚步。她向你说：“我叫白秋禾。”','蒙面女医转述：“她说『我叫白秋禾』。”']){
    const save=known()
    save.人物.甲={人物ID:'b',npc信息:{称呼:'红衣女医'}}
    publicIntroductions(save,text,[id,'b'],{})
    assert.equal(save.人物[name].npc信息.姓名已公开,false,text)
  }
  const scope=identityScope(known(),[],parent,[id])
  for(const raw of ['白\u200b秋禾','白&#31179;禾','白<em>秋</em>禾','白**秋**禾','蒙面女医说：“我姓白，名秋禾。”']){
    assert.throws(()=>scope.check(raw,[]),/未公开姓名/)
    assert.notEqual(scope.preview(raw),raw)
  }
})
