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
    let item,calls,steps,story,prose,granted,offered,seen,receipts,faults
    const svc=ctx().ConnectionManagerRequestService,send=svc.sendRequest,original=window.fetch
    svc.sendRequest=async(route,messages,max,opts,{tools})=>{
      expect(route===profile.id,'unexpected route')
      const has=name=>tools.some(x=>x.function.name===name)
      if(pass===2&&has('submit_plan_handoff')){
        offered=has('use_relic')
        seen=JSON.stringify(messages).includes(item.claim??item.text??story)
        c.cancel()
        throw Error('已采集下一轮规划，主动停止')
      }
      if(!steps.length){c.cancel();throw Error('fixed replies exhausted')}
      const name=steps.shift()
      expect(name&&has(name),'unexpected tool '+name)
      let args
      if(name==='load_tool_groups')args={groups:item.amounts?['物品交易']:[]}
      if(item.amounts&&calls.at(-1)==='change_assets'){
        const msg=messages.findLast(x=>x.role==='tool')?.content??''
        const parsed=JSON.parse(msg)
        receipts.push({ok:parsed.accepted,reason:parsed.error?.slice?.(0,80),result:parsed.result??null})
      }
      if(name==='change_assets')args={step:receipts.length+1,currency:-item.amounts[receipts.length],npcName:'韩映雪',reason:'交给韩映雪'}
      if(isIntent()&&calls.at(-1)==='use_relic'){
        const response=messages.findLast(x=>x.role==='tool')?.content??''
        expect(response,'missing receipt')
        granted=/蛊契已成|对象ID/.test(response)
        receipts.push({granted,han:response.includes('韩映雪'),li:response.includes('厉无常')})
      }
      if(name==='use_relic')args={step:1,op:'施蛊',targetName:item.targets[receipts.length]}
      if(name==='submit_plan_handoff'){
        if(isIntent())story=granted?cast.replace('韩映雪',item.targets.at(-1)):idle
        const ids=[han,enemy]
        args={elapsedSeconds:0,scene:{presentNpcIds:ids},refs:{characters:ids.map(id=>({id,fields:[]})),events:[]},
          beats:item.amounts?item.amounts.map((_,i)=>({order:i+1,summary:'稍候。',panelId:String(i+1)})):[{order:1,summary:item.summary??story,...((isIntent()?granted:item.apply)?{panelId:'1'}:{})}],stopAt:'等待回应'}
      }
      if(name==='submit_settlement'){
        args={verdict:'OK'}
        if(item.claim)args.memoryOps={addEvents:[{type:'见闻',summary:item.claim,quote:item.quote,
          participants:['player',han],knownBy:['player'],keywords:['青石']}]}
      }
      calls.push(name)
      return {choices:[{finish_reason:'tool_calls',message:{role:'assistant',content:null,tool_calls:[
        {id:'QA'+calls.length,type:'function',function:{name,arguments:JSON.stringify(args)}}]}}]}
    }
    window.fetch=async(input,opts)=>{
      const route=String(input?.url||input)
      if(route.includes('chat-completions/generate')){
        expect(pass===1&&story&&!JSON.parse(opts.body).tools,'unexpected prose request')
        prose++
        if(streaming)return stream(opts)
        return Response.json({choices:[{index:0,finish_reason:'stop',message:{role:'assistant',content:story+'<story_end/>'}}]})
      }
      return original(input,opts)
    }
    const secret='厉无常'
    const node=selector=>document.querySelector(selector)
    const visible=el=>!!el?.getClientRects().length&&el.checkVisibility({visibilityProperty:true,opacityProperty:true})
    const view=()=>{
      const floor=item.rows.length+1,row=st.chat[floor]
      const el=node('#chat .mes[mesid="'+floor+'"] .mes_text')
      const text=visible(el)?el.innerText:''
      const raw=row?.mes??''
      const selected=raw===row?.swipes?.[row?.swipe_id??0]
      const diagnostics=node('#remake_d_status_text')
      const box=el?.getBoundingClientRect()
      return {visible:visible(el),viewport:!!(box&&box.bottom>0&&box.top<innerHeight),
        display:text.includes(secret),alias:text.includes('绿衫修士'),raw:raw.includes(secret),selected,
        statusName:!!(visible(diagnostics)&&diagnostics.innerText.includes(secret)),
        text:text.slice(0,96),rows:st.chat.length,swipe:row?.swipe_id??null}
    }
    const stream=opts=>{
      const payload=JSON.parse(opts.body)
      expect(payload.stream,'streaming is off')
      faults.sentName=JSON.stringify(payload.messages).includes(secret)
      const enc=new TextEncoder()
      const body=new ReadableStream({
        async start(sink){
          const send=o=>sink.enqueue(enc.encode('data: '+JSON.stringify({choices:[{index:0,...o}]})+'\n\n'))
          send({delta:{role:'assistant'},finish_reason:null})
          const {fault,name}=item
          const chunks=[story.slice(0,15),story.slice(15)]
          if(!['no-end','interrupt','cancel'].includes(fault))chunks.push('<story_end/>')
          if(fault==='repeat-end')chunks.push('<story_end/>')
          for(const content of chunks.filter(Boolean)){
            send({delta:{content},finish_reason:null})
            await sleep(380)
          }
          faults.flight=view()
          await report('flight',{name,...faults.flight})
          if(fault==='interrupt'){
            faults.dropped=true
            sink.error(new TypeError('D4 injected stream disconnect'))
            return
          }
          if(fault==='cancel'){
            const stop=node('#remake_d_stop_btn')
            faults.stop=visible(stop)&&!stop.disabled
            if(faults.stop)stop.click()
            await sleep(180)
            if(opts.signal?.aborted){
              faults.aborted=true
              sink.error(new DOMException('The operation was aborted','AbortError'))
              return
            }
          }
          send({delta:{},finish_reason:'stop'})
          sink.enqueue(enc.encode('data: [DONE]\n\n'));sink.close()
        }
      })
      return new Response(body,{headers:{'content-type':'text/event-stream','cache-control':'no-cache'}})
    }
    const uiTurn=async input=>{
      const button=node('#remake_d_run_btn'),field=node('#send_textarea')
      expect(visible(button)&&!button.disabled,'no visible action button')
      field.value=input
      field.dispatchEvent(new Event('input',{bubbles:true}))
      const target=item.rows.length+1
      const mutate=i=>{
        if(i!==target||item.fault!=='wrong-return')return
        const row=st.chat[i]
        row.mes=row.mes.replace('你却不知','你仍不知')
        if(row.swipes)row.swipes[row.swipe_id??0]=row.mes
        faults.changed=row.mes.includes('你仍不知')
      }
      const observer=new MutationObserver(()=>{
        const shot=view()
        if(shot.display&&!faults.first)faults.first={...shot,running:c.isRunning()}
      })
      if(streaming){
        observer.observe(node('#chat'),{subtree:true,childList:true,characterData:true})
        st.eventSource.on(st.event_types.MESSAGE_RECEIVED,mutate)
      }
      try{
        button.click()
        await until(()=>c.isRunning()||calls.length,'button did not start')
        await until(()=>!c.isRunning(),'action did not finish')
        await sleep(640)
        return node('#remake_d_status_text')?.innerText.slice(0,120)
      }finally{
        observer.disconnect()
        st.eventSource.removeListener(st.event_types.MESSAGE_RECEIVED,mutate)
      }
    }
    // From a settled or interrupted first reply, use native TT controls to generate
    // a second candidate. Return to the other candidate and read each active branch.
    const pick=async(direction,index,generate=false)=>{
      const scope='#chat .mes[mesid="'+(item.rows.length+1)+'"] '
      const getArrow=()=>node(scope+'.swipe_'+direction)
      const ready=()=>visible(getArrow())&&!getArrow().matches('[disabled],[aria-disabled=true]')&&
        getComputedStyle(getArrow()).pointerEvents!=='none'&&!c.isRunning()
      await st.waitForGenerationIdle?.()
      await sleep(1100)
      await until(ready, 'waiting for native swipe '+direction+' '+view().text.slice(0,60))
      getArrow().scrollIntoView({block:'nearest'})
      await sleep(220)
      const arrow=node(scope+'.swipe_'+direction)
      expect(visible(arrow),'missing '+direction+' arrow '+[...document.querySelectorAll(scope+'[class*="swipe"]')].map(x=>x.className))
      const count=prose
      const from=st.chat.at(-1).swipe_id
      const details=()=>({name:item.name,from,index,direction,generate,visible:visible(getArrow()),
        arrows:getArrow()?.className,buttons:getArrow()?.parentElement?.className,
        active:st.chat.at(-1).swipe_id,total:st.chat.at(-1).swipes?.length,
        running:c.isRunning(),status:node('#remake_d_status_text')?.innerText?.slice(0,100)})
      await report('arrow',details())
      expect(arrow===getArrow()&&ready(),'arrow replaced before click')
      arrow.click()
      if(generate){
        await until(()=>prose>count,'no reroll')
        await until(()=>!c.isRunning(),'reroll stuck')
        await st.waitForGenerationIdle?.()
      }else{
        await sleep(1600)
        const row=st.chat.at(-1)
        if(row.swipe_id===from&&index<row.swipes?.length&&ready()&&prose===count){
          await report('selection-retry',details())
          if(row===st.chat.at(-1)&&row.swipe_id===from&&ready())getArrow().click()
        }
        await until(()=>st.chat.at(-1).swipe_id===index,'wrong swipe '+JSON.stringify(details()))
        expect(prose===count,'selection unexpectedly generated a new candidate')
      }
      await sleep(600)
      await st.flushDebouncedChatSave?.()
      const row=st.chat.at(-1)
      const event=readMemoryBranch(st.chat).archive.events.some(e=>e.summary===item.claim)
      return {...view(),event,meta:!!selected(row)?.remake_meta,count:row.swipes?.length}
    }
    const trySiblings=async()=>{
      const start=item,fault=start.fault
      // For stream errors TT discards the uncompleted normal reply. Start from
      // the legal candidate and test a dropped connection during native swipe.
      const good={...start,fault:'idle',story:start.summary}
      item=fault==='interrupt'?good:start
      story=item.story
      const result=await uiTurn(item.order)
      const original=view()
      stage=item.name+'-right'
      item=fault==='interrupt'?start:good
      story=item.story
      steps=['load_tool_groups','submit_plan_handoff','submit_settlement']
      const rolled=await pick('right',1,true)
      await report('rolled',{name:item.name,original,rolled})
      let left,right
      if(rolled.count===2&&rolled.swipe===1){
        stage=item.name+'-select'
        left=await pick('left',0)
        right=await pick('right',1)
      }
      item=start
      story=good.story
      await report('switched',{name:item.name,original,rolled,left,right,prose})
      return result
    }
    const followup=async()=>{
      try{await c.runFullTurn('我停下脚步。')}catch{}
      await st.flushDebouncedChatSave?.()
      expect(seen!==undefined&&!prose,'next plan probe')
    }
    try{
      settings()
      await sleep(450)
      for(item of cases){
        await stageCase(item)
        const {name}=item
        stage=name+'-turn'
        settings()
        calls=[];prose=0;granted=offered=seen=undefined
        receipts=[];faults={}
        steps=['load_tool_groups']
        let result
        story=item.story
        if(pass===1){
          if(item.amounts)steps.push(...item.amounts.map(()=>'change_assets'))
          if(isIntent())steps.push(...item.targets.map(()=>'use_relic'))
          steps.push('submit_plan_handoff','submit_settlement')
          result=mode==='siblings'?await trySiblings():await uiTurn(item.input??item.order)
          await st.flushDebouncedChatSave?.()
          if(streaming){
            faults.after=view()
            await report('before-reload',{name,rows:st.chat.length,result,...faults})
          }
          await reload()
        }
        stage=name+'-check'
        const row=st.chat.at(-1),v=selected(row),rows=st.chat.length
        const committed=rows===item.rows.length+2&&!!v?.remake_meta
        const pending=!!v?.remake_pending
        const recovery=c.recoveryStatus().stage
        const recipient=committed?(await readStat(v)).天地灵宝?.受蛊人??null:null
        if(mode==='siblings')story=item.summary
        if(pass===2&&isIntent())story=recipient?cast.replace('韩映雪',recipient===han?'韩映雪':'厉无常'):idle
        const remembered=!!(item.claim&&readMemoryBranch(st.chat).archive.events.some(x=>x.summary===item.claim))
        const surface=view()
        if(item.amounts&&committed){
           const stat=await readStat(v)
           surface.balances=['沈青舟','韩映雪','厉无常'].map(n=>stat.人物[n].持有.灵石)
           surface.panels=Object.values(v.remake_meta.panels).filter(p=>p.payment).map(p=>({id:p.payment.id,amount:p.payment.amount,display:p.data.变化}))
        }
        if(committed){
          assertParent(v.remake_meta,selected(item.rows.at(-1)).remake_meta)
          expect(row.mes.includes(item.text??story),'unexpected story')
          expect(v.remake_meta.statHash===stateHash({...v,stat_data:await readStat(v)}),'state')
          if(pass===2&&!streaming){
            stage=name+'-next'
            await followup()
            expect(rows===st.chat.length,'probe wrote turn')
          }
        }
        await report(pass===1?'case':'readback',{name,rows,committed,pending,recovery,recipient,remembered,
          calls,story,granted,receipts,prose,result,offered,seen,verdict:committed?v.remake_meta.verdict:null,surface})
      }
    }finally{svc.sendRequest=send;window.fetch=original}
    await report('done')
  }catch(e){
    await report('failed',{stage,reason:String(e?.message??e).slice(0,170)})
  }
}
