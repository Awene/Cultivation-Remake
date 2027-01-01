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
  const file=item=>'Relic-'+item.name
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
    const {clearHistoryCache}=await import('../cultivation-remake/src/history.mjs')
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
    expect(location.host==='tauri.localhost'&&/^http:\/\/127\.0\.0\.1:\d+\//.test(url),'local only')
    const original=window.fetch,svc=ctx().ConnectionManagerRequestService
    let calls=0
    svc.sendRequest=async()=>{calls++;throw Error('unexpected planning')}
    window.fetch=async(input,...rest)=>{
      const u=new URL(input?.url??input,location.href)
      if(u.href!==url&&(/\/generate(?:$|\/)/.test(u.pathname)||
          (u.origin!==location.origin&&u.hostname!=='ipc.localhost'&&/^https?:$/.test(u.protocol)))){
        calls++;throw Error('unexpected request')
      }
      return original.call(window,input,...rest)
    }
    const expected={
      gu:['问心蛊','未结契','本世尚可施蛊一次'],bound:['问心蛊','已结契','不能再次施蛊'],
      furnace:['两仪合道炉','常驻','词条预算增加五成'],ring:['魔戒','常驻','隐匿判定必定成功'],
      field:['平然立场','战外生效','仅影响战外剧情'],old:['平然立场','战时暂停','战后自动恢复'],
      none:['无灵宝','未携带','本世未选择天地灵宝']}
    const row=i=>document.querySelector('#chat .mes[mesid="'+i+'"]')
    const doc=i=>row(i)?.querySelector('.remake-floor-status')?.shadowRoot?.querySelector('iframe')?.contentDocument
    const el=(i,q)=>doc(i)?.querySelector(q)
    const key=async(i,k)=>{
      const q='[data-key="'+k+'"]'
      await until(()=>el(i,q)&&!el(i,q).disabled,'missing '+k)
      el(i,q).click()
    }
    const active=i=>el(i,'#inspect[open][data-mode="天地灵宝"]')
    async function inspect(i,k,keep=false){
      stage='detail-'+k
      const [name,status,effect]=expected[k]
      const title=k==='none'?status:name+' · '+status
      await until(()=>el(i,'.relicEntry')?.title===title,'wrong entry '+title)
      expect(!active(i)&&!el(i,'.conditionBar [data-kind="天地灵宝"]'),'stale overlay')
      await key(i,'inspect:天地灵宝')
      await until(()=>active(i),'no overlay')
      const dialog=active(i),find=q=>dialog.querySelector(q)
      expect(find('h3').innerText===name&&find('.relicStatus').innerText===status,'wrong detail')
      expect(find('.relicText').innerText.includes(effect),'wrong effect')
      expect(dialog.querySelectorAll('button,input,select,textarea,a').length===1&&find('button').dataset.key==='dismiss','unexpected action')
      const img=find('.relicPlate img'),icon=el(i,'.relicEntry img')
      await Promise.all([img.decode(),icon.decode()])
      expect([1122,1672].includes(img.naturalWidth)&&icon.naturalWidth>0&&icon.dataset.form.startsWith('custom-'),'missing art')
      await report('read',{k,i,status,art:img.naturalWidth})
      if(!keep){
        await key(i,'dismiss')
        await until(()=>!active(i),'close')
      }
    }
    async function swipe(i,target){
      stage='arrow-'+target
      const arrow=()=>row(i)?.querySelector(target?'.swipe_right':'.swipe_left')
      row(i).scrollIntoView({block:'end'})
      await until(()=>!c.isRunning()&&arrow()&&arrow().getClientRects().length&&!arrow().disabled&&
        !arrow().classList.contains('disabled')&&!arrow().classList.contains('stus--disabled')&&
        (!st.swipeState||st.swipeState==='none'),'arrow disabled')
      expect(st.chat[i].swipes.length===2&&st.chat[i].swipe_id!==target,'not a sibling')
      arrow().click()
      await until(()=>st.chat[i].swipe_id===target&&(!st.swipeState||st.swipeState==='none')&&!c.isRunning(),'arrow incomplete')
      await st.flushDebouncedChatSave?.()
      await c.syncOwner()
      expect(st.chat[i].swipes.length===2&&st.chat[i].mes===st.chat[i].swipes[target],'unwanted generation')
      await report('swipe',{i,target})
    }
    for(const item of cases){
      await stageCase(item)
      const k=item.name,i=item.rows.length-1
      row(i)?.scrollIntoView({block:'start'})
      await inspect(i,k)
      if(k==='gu'){
        await inspect(i,k,true)
        await swipe(i,1)
        await inspect(i,'bound')
        await swipe(i,0)
        await inspect(i,k)
      }
      if(k==='field'){
        row(2)?.scrollIntoView({block:'start'})
        await key(2,'local')
        await inspect(2,'old')
        await key(2,'live')
        await inspect(2,'field')
      }
      stage='panels-'+k
      await key(i,'sheet:行囊')
      await until(()=>!el(i,'.relicEntry'),'inventory')
      await key(i,'sheet:详情')
      await until(()=>el(i,'.relicEntry'),'detail tab')
      await key(i,'edit')
      await until(()=>el(i,'.trashOpen'),'no trash')
      el(i,'.trashOpen').click()
      await until(()=>el(i,'#folioDelete .deleteBody'),'no delete list')
      for(const kind of ['npc','item','equip','beast','puppet']){
        el(i,'#folioDelete [data-type="'+kind+'"]').click()
        const body=el(i,'#folioDelete .deleteBody').innerText
        if(k==='none'&&kind==='item')expect(body.includes('魔戒'),'ordinary item hidden')
        else expect(!/天地灵宝|问心蛊|两仪合道炉|平然立场|魔戒/.test(body),'relic in delete list')
      }
      el(i,'#folioDelete [data-delete="close"]').click()
      await key(i,'dismiss')
      await st.flushDebouncedChatSave?.()
      await report('disk',{name:k})
    }
    expect(!calls,'unexpected provider or remote request '+calls)
    await report('done',{calls})
  }catch(e){
    await report('failed',{stage,reason:String(e?.message??e).slice(0,220),line:String(e.stack??'').split('\n')[1]?.slice(-115)})
  }
}
