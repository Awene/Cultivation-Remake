// Injected only by the temporary QA extension in a fresh, synthetic portable TT.
export async function exercise(st,url,mode){
  const post=(step,extra={})=>fetch(url,{method:'POST',credentials:'omit',body:JSON.stringify({step,...extra})})
  const sleep=n=>new Promise(r=>setTimeout(r,n))
  const q=s=>document.querySelector(s),panel=()=>q('#remake-control>div')?.shadowRoot
  const check=(b,t)=>{if(!b)throw Error(t)}
  const wait=async(f,key)=>{
    const until=performance.now()+15000
    while(performance.now()<until){let x=f();if(x)return x;await sleep(70)}
    throw Error('timeout '+key)
  }
  try{
    check(/^http:\/\/127\.0\.0\.1:\d+\//.test(url)&&location.host==='tauri.localhost','local only')
    const api=window.__CULTIVATION_REMAKE_PLAN_D__,ctx=SillyTavern.getContext()
    const release='official/3e4ca9193f80378b383434098f81c05f60b7a75d419818c4f3d8a3b251906134'
    const match=c=>c.avatar?.includes('3e4ca919')
    if(mode==='start'){
      check(!st.characters.some(match),'not empty')
      q('#remake_d_control_settings').click()
      const press=async t=>(await wait(()=>[...panel().querySelectorAll('button')].find(b=>!b.disabled&&(b.textContent.trim()===t||b.ariaLabel===t)),t)).click()
      const s=await wait(()=>panel()?.querySelector('[aria-label="选择游玩版本"]'),'versions')
      s.value=release
      s.dispatchEvent(new Event('change',{bubbles:true}))
      await wait(()=>panel().querySelector('[aria-label="规划与结算共用插头"]'),'profiles')
      await sleep(750)
      await press('导入所选版本到酒馆')
      await press('已了解，确认导入')
      await wait(()=>panel().querySelector('#content')?.innerText.includes('已导入「'),'import')
      await post('imported',{outcome:'verified'})
      await press('关闭控制面板')
    }
    check(st.characters.filter(match).length===1,'cards')
    await st.selectCharacterById(st.characters.findIndex(match),{switchMenu:false})
    await api.controller.syncOwner()
    await sleep(700)
    check(api.isBoundSingleChat()&&st.characters.find(match)?.data?.extensions?.cultivation_remake_release===release,'binding')
    if(mode==='start'||mode==='resume'){
      check(st.chat.length===1,'opening guard')
      const open=q('#remake_d_opening')
      await post('preOpen',{disabled:open.disabled,chat:!!SillyTavern.getContext().getCurrentChatId(),bound:!!api.controller.openingSource()?.ref})
      await wait(()=>!open.disabled,'enabled opening')
      open.click()
      await post('dialog',{opened:!!q('#remake-opening iframe')})
      const get=s=>q('#remake-opening iframe')?.contentDocument?.querySelector(s)
      const click=async s=>(await wait(()=>get(s),s)).click()
      const jump=async n=>{await click('[data-a=contents]');await click('[data-a=jump][data-v="'+n+'"]')}
      const begin=performance.now()
      const observe=setTimeout(()=>post('opening-timeout',{ms:Math.round(performance.now()-begin),phase:get('body')?.innerText?.slice(0,100)}),15000)
      // Keep the 15s result. Continue observing this same opening without a second click.
      const frame=q('#remake-opening iframe')
      while(!get('.unroll')&&frame?.isConnected)await sleep(100)
      clearTimeout(observe)
      await post('unroll',{ms:Math.round(performance.now()-begin)})
      await click('.unroll')
      await wait(()=>get('#book[data-step="2"] h1'),'unroll')
      await click('#library')
      await click('[data-a=preset][data-v="0"]')
      await wait(()=>get('#book[data-step="10"]'),'preset')
      await jump(8)
      await click('[data-a=relic][data-v=furnace]')
      await jump(10)
      await click('#book[data-step="10"] [data-a=next]')
      await click('[data-a=embark]')
      await wait(()=>!q('#remake-opening'),'open')
      await sleep(1400)
    }
    check(st.chat[0].variables?.[0]?.stat_data?.天地灵宝?.标识==='furnace','furnace')
    const ref=api.controller.currentRelease()
    check((ref?.releaseId??ref)===release,'release')
    const profile={id:'qa-fixed',name:'QA',api:'deepseek',mode:'cc',model:'deepseek-flash'}
    const list=ctx.extensionSettings.connectionManager.profiles
    if(!list.some(x=>x.id===profile.id))list.push(profile)
    Object.assign(api.ensureSettings(),{profileId:profile.id,disableThinking:true,autoChapters:false})
    const texts=['你在雪谷中停下脚步。','雪落在肩头，你停在原地。','你留在雪谷原地，静静等了二十分钟。','你在风雪里等了二十分钟。']
    const events=[],calls=[]
    const now=()=>Math.round(performance.now())
    const msg=()=>st.chat.at(-1),index=()=>msg()?.swipe_id??0
    const state=()=>[now(),st.chat.length-1,index(),String(st.swipeState),api.controller.isRunning()]
    for(const key of ['MESSAGE_SWIPED','MESSAGE_RECEIVED','GENERATION_STARTED','GENERATION_ENDED','GENERATION_STOPPED']){
      if(st.event_types[key])st.eventSource.on(st.event_types[key],()=>{events.push([key,...state(),msg()?.variables?.[index()]?.remake_meta?.candidateId?.slice(0,10)])})
    }
    for(const kind of ['pointerdown','click']){
      document.addEventListener(kind,e=>{
        const b=e.target.closest('.swipe_left,.swipe_right')
        if(!b)return
        events.push([kind,...state(),b.classList.contains('swipe_left')?'left':'right',e.isTrusted,
          b.contains(document.elementFromPoint(e.clientX,e.clientY)),b.matches('[disabled],[aria-disabled=true]')||getComputedStyle(b).pointerEvents==='none'])
      },true)
    }
    let steps=[],line='',hold,started=0
    function plan(i){
      check(!steps.length&&!line&&i===started&&i<4,'unplanned request')
      started++
      const more=i>=2
      line=texts[i]+(more?'<panel id="1"/>':'')
      const beat=more?{order:1,summary:'静候二十分钟。',panelId:'1'}:{order:1,summary:'驻足，观察雪谷。'}
      steps=[['load_tool_groups',{groups:[]}],['submit_plan_handoff',{elapsedSeconds:0,scene:{presentNpcIds:[]},refs:{characters:[],events:[]},beats:[beat],stopAt:'等待回应'}],['submit_settlement',{verdict:'OK'}]]
      if(more)steps.splice(1,0,['advance_scene',{step:1,mode:'wait',duration:{value:1200,unit:'秒'}}])
      if(i===1||i===3)hold=Promise.withResolvers()
    }
    ctx.ConnectionManagerRequestService.sendRequest=async id=>{
      check(id===profile.id&&steps.length,'unexpected planner')
      const [name,args]=steps.shift()
      calls.push(name)
      return {choices:[{finish_reason:'tool_calls',message:{role:'assistant',content:null,tool_calls:[
        {id:'f'+calls.length,type:'function',function:{name,arguments:JSON.stringify(args)}}]}}]}
    }
    const original=window.fetch
    window.fetch=async(input,options)=>{
      if(String(input?.url||input).includes('chat-completions/generate')){
        check(line&&!JSON.parse(options.body).tools,'unexpected prose')
        calls.push('prose')
        const content=line+'<story_end/>'
        line=''
        if(hold)await Promise.race([hold.promise,sleep(3000)])
        hold=null
        return Response.json({choices:[{index:0,finish_reason:'stop',message:{role:'assistant',content}}]})
      }
      return original(input,options)
    }
    Object.assign(ctx.chatCompletionSettings,{chat_completion_source:'custom',custom_url:url,custom_model:'qa',stream_openai:false})
    st.setOnlineStatus('qa')
    api.refreshUI()
    const inspect=(d='left')=>{
      const m=msg(),row=st.chat.length-1,n=index()
      const box=q('#chat .mes[mesid="'+row+'"]')
      const b=box?.querySelector('.swipe_'+d)
      const rect=b?.getBoundingClientRect(),x=rect?.x+rect?.width/2,y=rect?.y+rect?.height/2
      const ids=(m?.variables??[]).map(v=>v?.remake_meta?.candidateId?.slice(0,10))
      const text=texts[row===2?n:2+n],hit=!!b&&b.contains(document.elementFromPoint(x,y))
      const anim=el=>el?.getAnimations().some(a=>a.playState==='running')
      return {at:now(),row,n,ids,total:m?.swipes?.length,sw:String(st.swipeState),busy:api.controller.isRunning(),
        hit,x,y,enabled:!!b&&!b.matches('[disabled],[aria-disabled=true]')&&getComputedStyle(b).pointerEvents!=='none'&&getComputedStyle(b).visibility==='visible'&&Number(getComputedStyle(b).opacity)>0,
        anim:!!anim(b),pane:!!anim(box),text:!!text&&!!box?.querySelector('.mes_text')?.innerText.includes(text)&&m.mes===m.swipes?.[n],
        verdict:m?.variables?.[n]?.remake_meta?.verdict,calls:calls.length}
    }
    const ready=Promise.withResolvers()
    window.qaR5={inspect,events,calls,plan,release:()=>hold?.resolve(),idle:()=>st.waitForGenerationIdle?.(),finish:()=>ready.resolve(),
      hydrate:async()=>{for(const i of [2,4])if(st.chat[i]?.tt_swipe_cold)check(await st.hydrateChatMessageSwipes(i),'hydrate')}}
    await post('ready',{mode,rows:st.chat.length,sw:String(st.swipeState)})
    await ready.promise
    await post('done',{count:st.chat.length,calls})
  }catch(e){await post('failed',{reason:String(e).slice(0,115),count:st.chat.length,opening:!!q('#remake-opening'),controls:q('#remake-opening iframe')?.contentDocument?.querySelectorAll('button').length})}
}
