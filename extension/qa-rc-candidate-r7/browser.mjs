// Runs inside an isolated TT profile. All model-shaped calls receive fixed local responses.
async function exercise(st,url,mode,pass){
  const report=async(step,data={})=>{
    const res=await fetch(url,{method:'POST',credentials:'omit',body:JSON.stringify({step,...data})})
    if(!res.ok)throw Error('disk check failed')
  }
  const expect=(ok,what)=>{if(!ok)throw Error(what)}
  const sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms))
  const until=async(cond,what)=>{
    for(let i=0;i<240;i++){if(cond())return;await sleep(100)}
    throw Error(what)
  }
  const ctx=()=>SillyTavern.getContext()
  const selected=row=>row?.variables?.[row.swipe_id??0]
  const file=item=>'D7-'+mode+'-'+item.name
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
    const {stateHash}=await import('../cultivation-remake/src/snapshot.mjs')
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
    const {readMemoryBranch}=await import('../cultivation-remake/lib/memory/branch.mjs')
    const profile={id:'D-fixed',name:'D Offline',api:'deepseek',mode:'cc',model:'deepseek-flash'}
    const streaming=false
    const settings=()=>{
      const list=ctx().extensionSettings.connectionManager.profiles
      if(!list.some(x=>x.id===profile.id))list.push(profile)
      Object.assign(api.ensureSettings(),{profileId:profile.id,disableThinking:true,autoChapters:false})
      Object.assign(ctx().chatCompletionSettings,{chat_completion_source:'custom',custom_url:url,custom_model:'qa',stream_openai:streaming})
      st.setOnlineStatus('qa')
      api.refreshUI()
    }
    const svc=ctx().ConnectionManagerRequestService,send=svc.sendRequest,original=window.fetch
    let queue=[],calls=[],denied=[],prose=0,extra
    svc.sendRequest=async(route,messages,max,opts,{tools})=>{
      expect(route===profile.id,'unrecognized profile')
      const batch=queue.shift()
      for(const m of messages.filter(m=>m.role==='tool')){
        try{
          const r=JSON.parse(m.content)
          if(r.accepted===false){
            const why=JSON.stringify(r.error??r.errors??r).slice(0,185)
            if(!denied.includes(why))denied.push(why)
          }
        }catch{}
      }
      if(!batch?.length||batch.some(([n])=>!tools.some(t=>t.function.name===n))){
        extra='unexpected '+batch?.map(x=>x[0])+' after '+calls.join('/')+' '+denied.slice(-1)
        c.cancel()
        throw Error(extra)
      }
      const tool_calls=batch.map(([name,args])=>{
        calls.push(name)
        return {id:'fixed'+calls.length,type:'function',function:{name,arguments:JSON.stringify(args)}}
      })
      return {choices:[{finish_reason:'tool_calls',message:{role:'assistant',content:null,tool_calls}}]}
    }
    window.fetch=async (input,opts)=>{
      const route=String(input?.url||input)
      if(route.includes('chat-completions/generate')){
        const [key,content]=queue.shift()?.[0]??[]
        expect(key==='prose'&&!JSON.parse(opts.body).tools,'unexpected writer')
        prose++
        return Response.json({choices:[{index:0,finish_reason:'stop',message:{role:'assistant',content}}]})
      }
      return original(input,opts)
    }
    const last=()=>st.chat.at(-1),current=()=>selected(last())
    const status=()=>document.querySelector('#remake_d_status_text')?.innerText.slice(0,160)
    const flush=async()=>{await sleep(520);await st.flushDebouncedChatSave?.()}
    async function turn(item){
      const {name,order}=item
      stage=name+'-turn'
      settings()
      await sleep(350)
      calls=[];denied=[];prose=0;extra=null;queue=[...item.queue]
      const before=st.chat.length
      const button=document.querySelector('#remake_d_run_btn'),field=document.querySelector('#send_textarea')
      expect(button?.getClientRects().length&&!button.disabled,'action unavailable '+status())
      field.value=order
      field.dispatchEvent(new Event('input',{bubbles:true}))
      button.click()
      await until(()=>c.isRunning()||calls.length,'no button response')
      await until(()=>!c.isRunning(),'turn timeout')
      await flush()
      await report('trace',{name,calls,denied,prose,remaining:queue.length,status:status()})
      expect(!extra,extra)
      expect(!queue.length&&prose===1&&st.chat.length===before+2&&!current().remake_pending&&current().remake_meta?.verdict==='OK','uncommitted '+status())
      await reload()
    }
    const request=item=>({chatId:ctx().getCurrentChatId(),slot:current(),expectedHash:current().remake_meta.statHash,targets:item.targets})
    async function blocked(item){
      const q=request(item),before=q.slot.remake_meta.bindingHash
      let why='',out
      try{out=await c.previewFolioDelete(q);why=out.blockers.join('，')}catch(e){why=e.message}
      expect(!out?.ok&&!!why,'preview passed '+item.name)
      if(item.name!=='pending')expect(why.includes(item.block),'unrelated block '+why)
      let rejected
      try{await c.deleteFolio({...q,expectedPlanHash:out?.planHash||'invalid'})}catch(e){rejected=e.message}
      expect(rejected&&current().remake_meta.bindingHash===before,'committed block')
      await reload()
      expect(current().remake_meta.bindingHash===before,'reloaded block')
      await report('blocked',{name:item.name,why,rejected})
    }
    async function mixed(item){
      stage='siblings'
      const row=last(),[a,b]=row.variables
      expect(row.swipe_id===0&&a.remake_meta.statHash===b.remake_meta.statHash,'different state')
      const q=request(item),preview=await c.previewFolioDelete(q)
      expect(preview.ok,preview.blockers.join('，'))
      const right=[...document.querySelectorAll('#chat .mes.last_mes .swipe_right, #chat .mes .swipe_right')].at(-1)
      expect(right,'no native swipe')
      right.click()
      await until(()=>last().swipe_id===1,'right swipe')
      await flush()
      await c.syncOwner()
      let stale
      try{await c.deleteFolio({...q,expectedPlanHash:preview.planHash})}catch(e){stale=e.message}
      expect(stale&&current().remake_meta.revision===0,'accepted stale')
      await report('sibling',{stale})
      stage='folio'
      const frame=()=>document.querySelector('#chat [mesid="4"] .remake-floor-status')?.shadowRoot?.querySelector('iframe')
      const dom=()=>frame()?.contentDocument
      const find=k=>dom()?.querySelector(k)
      await until(()=>find('[data-key="edit"]'),'no edit '+status())
      const column=frame().getRootNode().host
      for(const k of ['width','max-width'])column.style.setProperty(k,'334px','important')
      frame().style.setProperty('width','334px','important')
      frame().style.setProperty('max-width','334px','important')
      find('[data-key="edit"]').click()
      await until(()=>find('.trashOpen'),'no trash')
      find('.trashOpen').click()
      await until(()=>find('#folioDelete'),'dialog')
      const dialog=find('#folioDelete'),get=k=>dialog.querySelector(k)
      const tab=k=>get('[data-type="'+k+'"]').click()
      const action=k=>get('[data-delete="'+k+'"]')
      const pick=(kind,label)=>{
        tab(kind)
        const rows=[...dialog.querySelectorAll('.deleteRow')]
        const row=rows.find(x=>x.innerText.includes(label))
        expect(row,'missing '+kind+' '+label+' '+rows.map(x=>x.innerText).join('/').slice(0,190))
        row.querySelector('[data-pick]').click()
        return row
      }
      const amount=pick('item','石髓').querySelector('input[type=number]')
      amount.value='3'
      for(const event of ['input','change'])amount.dispatchEvent(new Event(event,{bubbles:true}))
      pick('equip','武器一')
      pick('beast','玉麒麟')
      pick('puppet','铁甲鹤')
      pick('npc','白衣客（2）')
      action('next').click()
      await until(()=>get('.accept input')||get('.error')?.innerText,'confirmation')
      expect(get('.accept input')&&action('commit').disabled,'missing warning '+dialog.innerText.slice(-160))
      await sleep(240)
      frame().style.setProperty('max-width','334px','important')
      await sleep(250)
      const width=dom().documentElement.clientWidth,rect=dialog.getBoundingClientRect()
      const layout={width,left:rect.left,right:rect.right,height:rect.height,overflow:dialog.scrollWidth-dialog.clientWidth}
      await report('confirm',{layout,notice:dialog.innerText.slice(-235)})
      expect(width<=335&&rect.left>=-1&&rect.right<=width+1&&rect.height>0&&layout.overflow<=2,'dialog overflow')
      get('.accept input').click()
      expect(!action('commit').disabled,'cannot accept')
      action('commit').click()
      await until(()=>!dialog.isConnected||get('.error')?.innerText,'save')
      expect(!dialog.isConnected,'save failed '+get('.error')?.innerText)
      await flush()
      await reload()
      expect(current().remake_meta.revision===1&&last().swipe_id===1,'reloaded deletion')
      await report('deleted',{name:item.name})
    }

    async function individual(item){
      const labels=['石髓','武器一','玉麒麟','铁甲鹤','白衣客（2）']
      const dom=()=>document.querySelector('#chat [mesid="2"] .remake-floor-status')?.shadowRoot?.querySelector('iframe')?.contentDocument
      const find=k=>dom()?.querySelector(k)
      for(const [i,t] of item.steps.entries()){
        stage='single-'+t.kind
        await until(()=>find('[data-key="edit"]'),'no edit')
        find('[data-key="edit"]').click()
        await until(()=>find('.trashOpen'),'no trash')
        find('.trashOpen').click()
        await until(()=>find('#folioDelete'),'no dialog')
        const dlg=find('#folioDelete'),get=k=>dlg.querySelector(k)
        get('[data-type="'+t.kind+'"]').click()
        const row=[...dlg.querySelectorAll('.deleteRow')].find(x=>x.innerText.includes(labels[i]))
        expect(row,'missing '+t.kind+' '+dlg.innerText.slice(-165))
        row.querySelector('[data-pick]').click()
        if(t.all)row.querySelector('[data-all]').click()
        get('[data-delete=next]').click()
        await until(()=>get('[data-delete=commit]')||get('.error')?.innerText,'no confirmation')
        const go=get('[data-delete=commit]')
        if(t.kind==='npc'){
          expect(go.disabled&&get('.accept input'),'no acceptance')
          get('.accept input').click()
        }
        expect(go&&!go.disabled,'refused '+dlg.innerText.slice(-165))
        go.click()
        await until(()=>!dlg.isConnected||get('.error')?.innerText,'waiting for save')
        expect(!dlg.isConnected,'saving '+get('.error')?.innerText)
        await flush()
        await reload()
        expect(current().remake_meta.revision===i+1,'counter '+i)
        await report('one',{name:item.name,kind:t.kind,revision:i+1})
      }
      const exported=await c.backup.exportChat()
      expect(!exported.issues.length,'single backup '+exported.issues)
    }
    const verify=async(name,step)=>{
      const slot=current()
      const snapshot=await readStat(slot)
      expect(slot.remake_meta.statHash===stateHash({...slot,stat_data:snapshot}),'invalid stat')
      const events=readMemoryBranch(st.chat).archive.events.map(({summary,knownBy})=>({summary,knownBy}))
      const text=document.querySelector('#chat [mesid="'+(st.chat.length-1)+'"] .mes_text')?.innerText??''
      await report(step,{name,rows:st.chat.length,swipe:last().swipe_id,revision:slot.remake_meta.revision,
        events,displayed:!!text,shortAnswer:text.includes('白秋禾'),hidden:text.includes('竹匾'),old:st.chat[2]?.mes?.includes('韩映雪')})
    }
    try{
      settings()
      await sleep(400)
      for(const item of cases){
        const {name}=item
        if(name==='restored')continue
        if(pass===1){
          await stageCase(item)
          if(item.block){await blocked(item);continue}
          if(name==='mixed'){
            await mixed(item)
            stage='backup'
            const exported=await c.backup.exportChat()
            expect(!exported.issues.length,'unrestorable '+exported.issues)
            const target=cases.find(x=>x.name==='restored')
            await open(target)
            expect(c.backup.capabilities().canImport,'restore target nonempty')
            const pre=await c.backup.inspectFile(new File([JSON.stringify(exported.file)],'D7.json',{type:'application/json'}))
            expect(pre.canImport,'restore failed '+pre.issues)
            await c.backup.importCopy(pre.token)
            await reload()
            await verify('restored','copy')
            await open(item)
          }else if(name==='single')await individual(item)
          else await turn(item)
          await verify(name,'saved')
        }else{
          stage='restart-'+name
          await open(item)
          await verify(name,'cold')
        }
      }
      if(pass===2&&mode==='single'){
        await turn(cases[0])
        await verify('single','continued')
      }else if(pass===2){
        await open({name:'restored'})
        await verify('restored','cold')
        const item=cases.find(x=>x.name==='mixed')
        await open(item)
        await turn(item)
        await verify('mixed','continued')
      }
    }finally{svc.sendRequest=send;window.fetch=original}
    await report('done')
  }catch(e){
    await report('failed',{stage,reason:String(e?.message??e).slice(0,460),line:String(e.stack??'').split('\n')[1]?.slice(-115)})
  }
}
