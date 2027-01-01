// 共用同一套离线 TT、消息事件和三步响应。所有请求均拦截在隔离浏览器中。
import {resolve,sep} from 'node:path'
import {existsSync} from 'node:fs'
export async function fixture(browser,root){
  const errors=[]
  const context=await browser.newContext()
  context.setDefaultTimeout(6000)
  await context.route('**/*',route=>{
    const url=new URL(route.request().url())
    if(url.origin!=='http://localhost') return route.abort()
    if(url.pathname==='/')return route.fulfill({contentType:'text/html',body:`<!doctype html><html lang="zh-CN">
      <meta charset="utf-8"><link rel="stylesheet" href="/style.css"><div id="extensions_settings"></div><main id="chat"></main>
      <form id="send_form"><textarea id="send_textarea"></textarea></form></html>`})
    const file=resolve(root,decodeURIComponent(url.pathname.slice(1)))
    if(!file.startsWith(root+sep))return route.abort()
    if(!existsSync(file)&&/\.(webp|png)$/.test(file))return route.fulfill({status:204})
    return route.fulfill({path:file,...(file.endsWith('.mjs')?{contentType:'text/javascript'}:{})})
  })
  async function open(normal=false){
    const page=await context.newPage()
    page.on('pageerror',e=>errors.push(e.message))
    await page.goto('http://localhost')
    await page.evaluate(async normal=>{
      const {mountPlanDUI,checkConnections}=await import('/src/ui.mjs')
      const {loadStaticSliceData,createLocalRecoveryStore}=await import('/src/slice-session.mjs')
      const {createPlanDController}=await import('/src/host-tt.mjs')
      const listeners={}
      const bus={on:(k,f)=>(listeners[k]??=[]).push(f),emit:(k,...args)=>listeners[k]?.forEach(f=>f(...args)),
        removeListener:(k,f)=>{listeners[k]=listeners[k].filter(x=>x!==f)}}
      const chat=[{mes:'第一幕'}], calls=[]
      let saves=0,ui
      const st={chat,event_types:new Proxy({},{get:(_,k)=>k}),eventSource:bus,
        saveChatConditional:async()=>++saves!==2||normal,
        async Generate(){
          const input=document.querySelector('#send_textarea').value,mes='你在雪谷中停下脚步。<story_end/>'
          bus.emit('CHAT_COMPLETION_SETTINGS_READY',{chat_completion_source:'openai',model:'writer',messages:[{role:'user',content:input}]})
          chat.push({is_user:true,mes:input},{mes,swipe_id:0,swipes:[mes]})
          bus.emit('MESSAGE_RECEIVED',2,'normal')
          return mes
        }}
      const profile={id:'test',api:'custom',mode:'cc',model:'deepseek-flash','api-url':'http://localhost/fixture','secret-id':'fixture'}
      const steps=[['load_tool_groups',{groups:[]}],['submit_plan_handoff',{elapsedSeconds:0,scene:{presentNpcIds:[]},
        refs:{characters:[],events:[]},beats:[{order:1,summary:'停下脚步。'}],stopAt:'等待回应'}],['submit_settlement',{verdict:'OK'}]]
      if(normal)steps[2][1].memoryOps={addEvents:[{type:'见闻',participants:['player'],knownBy:['player'],summary:'你在雪谷中停下脚步。',keywords:['脚步']}]}
      const ctx={characters:[{name:'测试'}],characterId:0,getCurrentChatId:()=>'同一聊天',
        mainApi:'openai',chatCompletionSettings:{chat_completion_source:'openai',openai_model:'writer'},
        extensionSettings:{connectionManager:{selectedProfile:'story',profiles:[profile,{id:'story',api:'openai',model:'writer','secret-id':'story-ref'}]},cultivationRemakePlanD:{storyProfileId:'story',profileId:'test',allowNsfw:false,boundCharacters:{测试:true}}},
        ConnectionManagerRequestService:{async sendRequest(id,messages){
          if(normal&&id==='test'&&messages[0].content.includes('待检查的数据')){
            window.testRequests.push(messages)
            return {choices:[{message:{content:JSON.stringify([{id:'prompt/x',建议:'建议保留',理由:'仅语言偏好',影响:'保留行文风格'}])}}]}
          }
          if(!steps.length)window.missing=messages.at(-1).content
          const [name,args]=steps.shift()
          calls.push(name)
          return {choices:[{finish_reason:'tool_calls',message:{role:'assistant',content:null,tool_calls:[
            {id:'f'+calls.length,type:'function',function:{name,arguments:JSON.stringify(args)}}]}}]}
        }}}
      if(normal)Object.assign(ctx,{mainApi:'openai',getPresetManager:()=>({apiId:'openai',getSelectedPresetName:()=>'本机预设'}),
        chatCompletionSettings:{...ctx.chatCompletionSettings,prompts:[{identifier:'x',name:'开头',content:'请用中文'}],prompt_order:[{character_id:100000,order:[{identifier:'x',enabled:true}]}]}})
      window.SillyTavern={getContext:()=>ctx}
      const store=createLocalRecoveryStore({getItem:k=>localStorage.getItem(k),removeItem:k=>localStorage.removeItem(k),
        setItem(k,v){if(k.includes(':draft:')&&v.includes('PENDING_SAVE')) throw Error('满');localStorage.setItem(k,v)}})
      const {bundled}=await import('/src/bundled.mjs')
      const {createReleases,planD,readBundle}=await import('/src/release-context.mjs')
      const {createArtManager}=await import('/src/art-packs.mjs')
      const m=bundled?.manifest
      const releases=m?createReleases({initial:m.releaseId,currentGeneration:m.generation,
        entries:[{manifest:m,engine:planD,load:()=>readBundle(location.href)}]}):null
      const art=bundled?createArtManager({manifestHash:bundled.artHash}):null
      const controller=createPlanDController({st,art,releases,checkConnections,getStaticData:releases?.load??(()=>loadStaticSliceData(location.href)),recoveryStore:store,
        onUiUpdate:u=>ui?.refreshUI(u)})
      ui=mountPlanDUI({st,controller})
      await controller.syncOwner()
      window.testHost={st,ctx,controller,ui,bus,steps}
      window.report=()=>({saves,calls,info:controller.recoveryStatus()})
      if(normal){
        window.testRequests=[]
        window.testControl=controller
        window.testChat=chat
      }
    },normal)
    return page
  }
  return {open,errors}
}
