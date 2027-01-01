// Runs inside an isolated TT profile. All model-shaped calls receive fixed local responses.
export async function exercise(st,url,mode,pass){
  const report=async(step,data={})=>{
    const res=await fetch(url,{method:'POST',credentials:'omit',body:JSON.stringify({step,...data})})
    if(!res.ok)throw Error('disk check failed')
  }
  const expect=(ok,what)=>{if(!ok)throw Error(what)}
  const sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms))
  const until=async(cond,what)=>{
    for(let i=0;i<390;i++){if(cond())return;await sleep(100)}
    throw Error(what)
  }
  const ctx=()=>SillyTavern.getContext()
  const selected=row=>row?.variables?.[row.swipe_id??0]
  const file=item=>'D4-'+mode+'-'+item.name
  let stage='start'
  try{
    await report('start',{hook:!!ctx().messageFormatter?.addHook})
    const api=window.__CULTIVATION_REMAKE_PLAN_D__
    const id=st.characters.findIndex(x=>x.avatar==='default_Seraphina.png')
    expect(api&&id>=0,'no test character')
    await st.selectCharacterById(id,{switchMenu:false})
    expect(api.bindCurrentCharacter(true),'cannot bind')
    const c=api.controller
    await c.syncOwner()
    const {readStat,clearHistoryCache}=await import('../cultivation-remake/src/history.mjs')
    const {assertParent,stateHash}=await import('../cultivation-remake/src/snapshot.mjs')
    const cases=await (await fetch(new URL('./cases.json',import.meta.url))).json()
    const open=async item=>{
      await st.flushDebouncedChatSave?.()
      const name=file(item)
      if(ctx().getCurrentChatId()!==name)await st.openCharacterChat(name)
      await until(()=>ctx().getCurrentChatId()===name,'open '+name)
      await c.syncOwner()
      clearHistoryCache()
      await sleep(180)
      for(let i=0;i<st.chat.length;i++)if(st.chat[i].tt_swipe_cold)
        expect(await st.hydrateChatMessageSwipes(i),'cold slots')
    }
    if(pass===1){
      expect(c.backup.capabilities().canImport,'not a fresh target')
      expect(await st.saveChatConditional()!==false,'template failed')
      await st.flushDebouncedChatSave?.()
      await report('welcome',{open:typeof st.openCharacterChat,other:typeof ctx().openCharacterChat})
    }
    const reload=async()=>{
      await st.reloadCurrentChat()
      await c.syncOwner()
      clearHistoryCache()
      await sleep(260)
      for(let i=0;i<st.chat.length;i++)if(st.chat[i].tt_swipe_cold)
        expect(await st.hydrateChatMessageSwipes(i),'reload cold slots')
    }
    const stageCase=async item=>{
      stage=item.name+'-open'
      await open(item)
      if(pass===1){
        stage=item.name+'-seed'
        const next=item.rows.map(row=>({...row,name:row.is_user?st.name1:st.name2,send_date:Date.now(),extra:row.extra??{},
          ...(row.swipes&&{swipe_info:row.swipes.map(()=>({send_date:Date.now(),extra:{}}))})}))
        await st.flushDebouncedChatSave?.()
        st.replaceChatContents(next)
        expect(await st.saveChatConditional()!==false,'staging')
        await reload()
        expect(st.chat.length===item.rows.length,'staged rows')
      }
      for(let i=2;i<item.rows.length;i+=2){
        const v=selected(st.chat[i])
        expect(v.remake_meta.bindingHash===selected(item.rows[i]).remake_meta.bindingHash,'prior revision '+i)
        expect(st.chat[i].mes===item.rows[i].mes,'prior text '+i)
      }
      if(pass===1)await report('staged',{name:item.name,rows:st.chat.length})
    }
    const han='npc_fj_04_002',enemy='npc_enemy_li',isIntent=()=>!!item.targets
    const cast='你向韩映雪施用问心蛊，蛊契已成。',idle='你收手不动，韩映雪站在松树旁。'
    const {readMemoryBranch}=await import('../cultivation-remake/lib/memory/branch.mjs')
    const profile={id:'D-fixed',name:'D Offline',api:'deepseek',mode:'cc',model:'deepseek-flash'}
    const streaming=mode==='stream'||mode==='siblings'
    const settings=()=>{
      const list=ctx().extensionSettings.connectionManager.profiles
      if(!list.some(x=>x.id===profile.id))list.push(profile)
      Object.assign(api.ensureSettings(),{profileId:profile.id,disableThinking:true,autoChapters:false})
      Object.assign(ctx().chatCompletionSettings,{chat_completion_source:'custom',custom_url:url,custom_model:'qa',stream_openai:streaming})
      st.setOnlineStatus('qa')
      api.refreshUI()
    }
    const svc=ctx().ConnectionManagerRequestService,send=svc.sendRequest,original=window.fetch
    let item,queue,calls,receipts,prose,recall,firstError
    const sendFixed=async(route,messages,max,opts,{tools})=>{
      expect(route===profile.id,'unrecognized profile')
      const has=name=>tools.some(x=>x.function.name===name)
      if(pass===2&&has('submit_plan_handoff')){
        recall=messages.flatMap(m=>(m.content??'').split('\n').filter(s=>s.includes('knownBy:'))).join('\n').slice(-3000)
        c.cancel()
        throw Error('已采集重启后下一轮的规划输入，停止验证探针')
      }
      const last=calls.at(-1)
      if(['advance_battle','use_relic','submit_plan_handoff','advance_scene','submit_settlement'].includes(last)&&
         !(last==='submit_plan_handoff'&&has('submit_settlement'))){
        const message=messages.findLast(m=>m.role==='tool')
        if(message){
          const {accepted,error,errors,panelIds,advance_scene,roundsSettled}=JSON.parse(message.content)
          receipts.push({tool:last,accepted,error,errors,panelIds,advance_scene,roundsSettled})
        }
      }
      const [name,args]=queue.shift()??[]
      if(!name||!has(name)){
        firstError='unexpected '+name+' at '+calls.length+' '+JSON.stringify(receipts).slice(-380)
        c.cancel()
        throw Error(firstError)
      }
      calls.push(name)
      return {choices:[{finish_reason:'tool_calls',message:{role:'assistant',content:null,tool_calls:[
        {id:'fixed'+calls.length,type:'function',function:{name,arguments:JSON.stringify(args)}}]}}]}
    }
    svc.sendRequest=sendFixed
    window.fetch=async (input,opts)=>{
      const route=String(input?.url||input)
      if(route.includes('chat-completions/generate')){
        const [name,content]=queue.shift()??[]
        expect(pass===1&&name==='prose'&&!JSON.parse(opts.body).tools,'unexpected prose request')
        prose++
        return Response.json({choices:[{index:0,finish_reason:'stop',message:{role:'assistant',content}}]})
      }
      return original(input,opts)
    }
    async function click(){
      const button=document.querySelector('#remake_d_run_btn'),field=document.querySelector('#send_textarea')
      expect(button?.getClientRects().length&&!button.disabled,'action unavailable')
      field.value=item.order
      field.dispatchEvent(new Event('input',{bubbles:true}))
      button.click()
      await until(()=>c.isRunning()||calls.length,'no button response')
      await until(()=>!c.isRunning(),'turn timeout')
      await sleep(650)
      await st.flushDebouncedChatSave?.()
      const status=document.querySelector('#remake_d_status_text')?.innerText.slice(0,170)
      expect(!firstError,firstError)
      return status
    }
    try{
      settings()
      await sleep(450)
      for(item of cases){
        await stageCase(item)
        const {name}=item
        stage=name+'-turn'
        settings()
        calls=[];receipts=[];prose=0;recall=undefined;firstError=null
        queue=pass===1?[...item.queue]:[['load_tool_groups',{groups:[]}]]
        let status
        if(pass===1){
          status=await click()
          await report('trace',{name,status,calls,receipts,prose})
          await reload()
        }
        stage=name+'-check'
        const row=st.chat.at(-1),v=selected(row),rows=st.chat.length
        const committed=rows===item.rows.length+2&&!!v?.remake_meta
        const pending=!!v?.remake_pending
        const recovery=c.recoveryStatus().stage
        const knowledge=readMemoryBranch(st.chat).archive.events.map(e=>e.knownBy)
        if(committed){
          const stat=await readStat(v)
          expect(v.remake_meta.statHash===stateHash({...v,stat_data:stat}),'state hash')
          if(pass===2&&['joint','mix-retry'].includes(name)){
            stage=name+'-next'
            try{await c.runFullTurn('我等上一轮，看韩映雪和那位绿衫修士各自还记得哪些事。')}catch{}
            await st.flushDebouncedChatSave?.()
            expect(rows===st.chat.length&&recall&&!prose,'next planner')
          }
        }
        const history=document.querySelector('#chat .mes[mesid="'+(rows-1)+'"] .mes_text')
        const display=history?.innerText??''
        const surface={shown:!!display,name:display.includes('白秋禾'),masked:display.includes('蒙面女医')}
        await report(pass===1?'case':'readback',{name,rows,committed,pending,recovery,knowledge,recall,surface})
      }
    }finally{svc.sendRequest=send;window.fetch=original}
    await report('done')
  }catch(e){
    await report('failed',{stage,reason:String(e?.message??e).slice(0,520)})
  }
}
