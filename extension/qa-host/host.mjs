// 浏览器中的 TT 替身。只有聊天持久化、宿主事件和模型响应由测试提供，
// 所有页面、回合、快照、安装清单核对、IndexedDB 缓存和备份流程均走扩展代码。
import {mountPlanDUI} from '/src/ui.mjs'
import {createLocalRecoveryStore} from '/src/slice-session.mjs'
import {createPlanDController} from '/src/host-tt.mjs'
import {createReleaseShelf} from '/src/release-shelf.mjs'
import {createReleases,describeRelease,planD,readBundle} from '/src/release-context.mjs'

export async function mount({id='旧聊天',empty=false,generation=1,missing,shell='1'}={}){
  const original=await readBundle(location.href)
  const newer={...original,hanLore:{...original.hanLore,标记:'乙版'}}
  const a=await describeRelease(original,{name:'甲版'})
  const b=await describeRelease(newer,{name:'乙版'})
  const shelf=createReleaseShelf(), settings=JSON.parse(localStorage.getItem('settings')||'{}')
  const releases=createReleases({currentGeneration:generation,initial:missing?b.releaseId:a.releaseId,
    shell,shelf,settings,save:()=>localStorage.setItem('settings',JSON.stringify(settings)),
    entries:[
      {manifest:a,engine:missing==='engine'?null:planD,load:async()=>{
        if(missing==='package')throw Error('甲版资料缺失')
        return original
      }},
      {manifest:b,engine:planD,load:async()=>newer}
    ],
    migrations:[{from:a.releaseId,to:b.releaseId,summary:'仅更新资料，保留现有实例。'}]})
  await releases.ready
  const listeners={}
  const bus={
    on:(k,f)=>(listeners[k]??=[]).push(f),
    emit:(k,...args)=>listeners[k]?.forEach(f=>f(...args)),
    removeListener:(k,f)=>{listeners[k]=listeners[k].filter(x=>x!==f)}
  }
  const turn={},calls=[],analyses=[],briefs=[]
  function prepare({story='你在雪谷中停下脚步。',seconds=4,steps=[],groups=[],panelId}={}){
    const plan={elapsedSeconds:seconds,scene:{presentNpcIds:[]},refs:{characters:[],events:[]},
      beats:[{order:1,summary:'停下脚步。',...(panelId?{panelId}:{})}],stopAt:'等待回应'}
    const memoryOps={addEvents:[{type:'见闻',participants:['player'],knownBy:['player'],summary:'你在雪谷中停下脚步。',keywords:['脚步']}]}
    Object.assign(turn,{story,queue:[['load_tool_groups',{groups}],...steps,
      ['submit_plan_handoff',plan],['submit_settlement',{verdict:'OK',memoryOps}]]})
  }
  const connection={id:'test',api:'custom',mode:'cc',model:'deepseek-flash',
    'api-url':'http://localhost/fixture','secret-id':'fixture'}
  const writer={id:'writer',api:'openai',model:'writer','secret-id':'story-ref'}
  const ctx={
    characters:[{name:'雪谷测试',avatar:'fixture.png'},{name:'另一角色'}],characterId:0,getCurrentChatId:()=>id,
    extensionSettings:{connectionManager:{selectedProfile:'writer',profiles:[connection,writer]},
      cultivationRemakePlanD:{profileId:'test',storyProfileId:'writer',autoChapters:false,boundCharacters:{'fixture.png':true}}},
    mainApi:'openai',getPresetManager:()=>({apiId:'openai',getSelectedPresetName:()=>'合成预设',
      readPresetExtensionField:()=>[{id:'untrusted',scriptName:'未授权正则',findRegex:'假正则正文'}]}),
    chatCompletionSettings:{chat_completion_source:'openai',openai_model:'writer',prompts:[{identifier:'x',name:'开头',content:'请用中文'}],
      prompt_order:[{character_id:100000,order:[{identifier:'x',enabled:true}]}]},
    ConnectionManagerRequestService:{async sendRequest(profile,messages,maxTokens,options,{tools}){
      if(profile===connection.id&&!tools){
        analyses.push(structuredClone(messages))
        if(window.qa.holdAnalysis)await window.qa.holdAnalysis.promise
        if(window.qa.failAnalysis)throw Error('api_key=FIXTURE_DO_NOT_SEND')
        return {choices:[{message:{content:JSON.stringify([{id:'prompt/x',建议:'建议保留',理由:'仅语言偏好',影响:'保留行文风格'}])}}]}
      }
      const [name,args]=turn.queue?.shift()??[]
      const schema=tools.find(t=>t.function.name===name)?.function.parameters.properties
      calls.push({profile,name,fields:Object.keys(schema??{}),input:messages.some(m=>String(m.content).includes(turn.input))})
      if(profile!==connection.id||!name||!schema)throw Error('意外请求')
      return {choices:[{finish_reason:'tool_calls',message:{role:'assistant',content:null,tool_calls:[
        {id:'f'+calls.length,type:'function',function:{name,arguments:JSON.stringify(args)}}]}}]}
    }}
  }
  window.SillyTavern={getContext:()=>ctx}
  const disk=()=>JSON.parse(localStorage.getItem('chat:'+id))
  const st={chat:disk()??[{mes:empty?'':'第一幕'}],event_types:new Proxy({},{get:(_,k)=>k}),eventSource:bus,
    saveChatConditional:async()=>{localStorage.setItem('chat:'+id,JSON.stringify(st.chat));return true},
    replaceChatContents:rows=>{st.chat=structuredClone(rows)},
    reloadCurrentChat:async()=>{st.chat=disk()},
    async Generate(){
      const input=document.querySelector('#send_textarea').value
      st.chat.push({is_user:true,mes:input})
      return receive(input,false)
    }}
  function receive(input,swipe){
    const payload={chat_completion_source:'openai',model:'writer',messages:[{role:'user',content:input}]}
    bus.emit('CHAT_COMPLETION_SETTINGS_READY',payload)
    briefs.push(payload.messages[0].content)
    const mes=turn.story+'<story_end/>'
    if(swipe){
      const msg=st.chat.at(-1)
      msg.mes=mes
      msg.swipes.push(mes)
      bus.emit('GENERATION_ENDED',st.chat.length)
    }else st.chat.push({mes,swipe_id:0,swipes:[mes]})
    bus.emit('MESSAGE_RECEIVED',st.chat.length-1,swipe?'swipe':'normal')
    return mes
  }
  let ui
  const controller=createPlanDController({st,releases,getStaticData:releases.load,
    recoveryStore:createLocalRecoveryStore(localStorage),onUiUpdate:u=>ui?.refreshUI(u)})
  ui=mountPlanDUI({st,controller})
  await controller.syncOwner()
  async function swipe(){
    prepare({story:'你重新望向山道。',seconds:9})
    const idle=Promise.withResolvers()
    st.waitForGenerationIdle=()=>idle.promise
    const row=st.chat.at(-1)
    row.swipe_id=row.swipes.length
    bus.emit('MESSAGE_SWIPED',st.chat.length-1)
    try{
      for(const fn of listeners.GENERATION_STARTED)await fn('swipe',{},false)
      let aborted=false
      await controller.interceptGeneration([],1024,()=>{aborted=true},'swipe')
      if(aborted)throw Error('右滑被意外拦截')
      receive(st.chat.at(-2).mes,true)
    }finally{idle.resolve()}
  }
  function paint(){
    const root=document.querySelector('#chat')
    root.replaceChildren()
    st.chat.forEach((msg,i)=>{
      if(msg.is_user)return
      const row=document.createElement('div')
      row.className='mes'
      row.setAttribute('mesid',i)
      const el=document.createElement('div')
      el.className='mes_text'
      el.textContent=msg.mes
      row.append(el)
      root.append(row)
      bus.emit('CHARACTER_MESSAGE_RENDERED',i)
    })
  }
  window.qa={st,ctx,calls,analyses,briefs,analysis:connection,controller,disk,a,b,shelf,prepare,turn,swipe,paint}
}
