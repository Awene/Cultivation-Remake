export async function exercise(st,url,mode){
// Only embedded in the isolated synthetic test runner.
const receipt=c=>c?.data?.extensions?.cultivation_remake_import_id
const expectedName='本格修仙-Remake · 3e4ca919'
const hash=async x=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(x))),b=>b.toString(16).padStart(2,'0')).join('').slice(0,16)
const sent=[]
const fileInput=()=>document.getElementById('character_import_file')
const capture={mode:'observe',held:null}
const observe=e=>{
  if(e.target!==fileInput())return
  const f=e.target.files[0]
  if(!f)return
  if(capture.mode==='hold'){
    e.stopImmediatePropagation()
    e.target.value=''
    capture.held=f
    capture.mode='observe'
    return
  }
  if(capture.mode==='twins'){
    if(!e.target.multiple)throw Error('native multi unavailable')
    const pair=new DataTransfer()
    pair.items.add(f)
    pair.items.add(new File([f],'same-file-copy.png',{type:'image/png'}))
    e.target.files=pair.files
    capture.mode='observe'
  }
  sent.push(f)
}
window.addEventListener('change',observe,true)
async function readPng(file){
  const png=await file.arrayBuffer(),view=new DataView(png)
  for(let pos=8;pos<png.byteLength;){
    const n=view.getUint32(pos)
    if(view.getUint32(pos+4)===0x74455874){
      const text=new TextDecoder().decode(new Uint8Array(png,pos+8,n))
      if(text.startsWith('chara\0')){
        const card=JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(text.slice(6)),c=>c.charCodeAt(0))))
        const token=receipt(card)
        if(!/^[0-9a-f]{32}$/.test(token))throw Error('missing PNG receipt')
        return token
      }
    }
    pos+=n+12
  }
  throw Error('missing PNG')
}
const native=file=>{
  const dt=new DataTransfer(),input=fileInput()
  if(input.files.length)throw Error('busy')
  dt.items.add(file)
  input.files=dt.files
  input.dispatchEvent(new Event('change',{bubbles:true}))
}
const reloadCards=async(ctx,id,report,assert)=>{
  const entries=ctx().characters.filter(c=>c.avatar?.includes('3e4ca919'))
  assert(entries.length===4,'four avatars')
  const result=[]
  for(const {avatar} of entries){
    await ctx().getOneCharacter(avatar)
    const c=ctx().characters.find(c=>c.avatar===avatar),e=c?.data?.extensions
    assert(!c?.shallow&&c?.name===expectedName&&c?.data?.name===expectedName&&e?.cultivation_remake_release===id&&e.cultivation_remake_opening&&e.cultivation_remake_bound,'full card')
    assert(/^[a-f0-9]{32}$/.test(receipt(c)),'reload receipt')
    result.push([avatar,await hash(receipt(c))])
  }
  result.sort()
  assert(new Set(result.map(r=>r[1])).size===3,'three distinct operations')
  assert(new Set(result.map(r=>r[0])).size===4,'four distinct avatars')
  await report('receipts',{mode,items:result})
}
// Installed only inside the fresh portable profile, alongside the unmodified extension.
async function stepOnce(st,url,mode,last){
  const report=(step,info={})=>fetch(url,{method:'POST',credentials:'omit',body:JSON.stringify({step,...info})})
  const sleep=n=>new Promise(r=>setTimeout(r,n))
  const api=window.__CULTIVATION_REMAKE_PLAN_D__,ctx=()=>SillyTavern.getContext()
  const q=s=>document.querySelector(s)
  const root=()=>q('#remake-control>div')?.shadowRoot
  const find=t=>[...(root()?.querySelectorAll('button')||[])].find(b=>!b.disabled&&(b.textContent.trim()===t||b.ariaLabel===t))
  const wait=async(f,key,n=15000)=>{
    for(let i=0;i<n/100;i++){const value=f();if(value)return value;await sleep(100)}
    throw Error('timeout '+key)
  }
  const assert=(b,key)=>{if(!b)throw Error('assert '+key)}
  const press=async t=>(await wait(()=>find(t),t)).click()
  const release=c=>c?.data?.extensions?.cultivation_remake_release
  const cards=()=>st.characters.filter(c=>release(c)||c.avatar?.includes('3e4ca919'))
  const install=async()=>{
    q('#remake_d_control_settings').click();if(['duplicate','race','twins'].includes(mode)){await wait(()=>find('环境检测与角色卡导入')||root()?.querySelector('[aria-label="选择游玩版本"]'),'game settings');if(find('环境检测与角色卡导入'))await press('环境检测与角色卡导入')}
    const select=await wait(()=>root()?.querySelector('[aria-label="选择游玩版本"]'),'version')
    const id=[...select.options].find(o=>o.value.startsWith('official/')).value
    select.value=id
    select.dispatchEvent(new Event('change',{bubbles:true}))
    await wait(()=>root().querySelector('[aria-label="规划与结算共用插头"]'),'checks')
    await report('checked',{native:q('#character_import_file')?.type,id})
    const count=st.characters.length
await sleep(750)
    const startSent=sent.length
    const avatars=new Set(st.characters.map(c=>c.avatar))
    const reviewLabel=()=>root()?.querySelector('[aria-label="导入前确认"]')?.innerText||''
    const submit=async()=>{const button=await wait(()=>find('已了解，确认导入'),'button');button.click();button.click()}
    await press('导入所选版本到酒馆')
    await press('取消')
    await sleep(220)
    assert(st.characters.length===count&&sent.length===startSent,'cancel')
    await report('cancel',{mode})
    await press('导入所选版本到酒馆')
    if(mode==='start'){
      const settings=ctx().chatCompletionSettings
      const rows=settings?.prompt_order?.find(g=>Number(g.character_id)===100000)?.order
      const idx=rows?.findIndex(x=>x.identifier==='chatHistory')??-1
      await report('prompt-shape',{main:ctx().mainApi,rows:rows?.length,history:idx})
      if(idx>=0&&rows.length>1){
        const original=rows.slice(),marker=rows[idx],enabled=marker.enabled
        try{
          for(const kind of ['switch','position','restore']){
            const prev=find('已了解，确认导入')
            if(kind==='switch')marker.enabled=!enabled
            if(kind==='position'){
              rows.splice(idx,1)
              rows.splice(idx?0:1,0,marker)
            }
            if(kind==='restore'){
              rows.splice(0,rows.length,...original)
              marker.enabled=enabled
            }
            await submit()
            await wait(()=>reviewLabel().includes('配置已变化')&&find('已了解，确认导入')!==prev,'review '+kind,4000)
            await sleep(180)
            assert(st.characters.length===count&&sent.length===startSent,'stale file sent')
            await report('recheck',{kind,deliveries:sent.length-startSent})
          }
        }finally{rows.splice(0,rows.length,...original);marker.enabled=enabled}
      }
    }

    if(mode==='race'||mode==='twins'){
      const time=performance.now(),pre=new Set(avatars)
      let prev=''
      const watch=setInterval(()=>{
        const rows=ctx().characters.filter(c=>!pre.has(c.avatar)).map(c=>[c.avatar,!!c.shallow,!!receipt(c),!!c.data])
        if(prev!==JSON.stringify(rows)){prev=JSON.stringify(rows);void report('list-change',{ms:Math.round(performance.now()-time),rows})}
        if(performance.now()-time>11000)clearInterval(watch)
      },30)
    }
    if(mode==='twins')capture.mode='twins'
    if(mode==='race')capture.mode='hold'
    await submit()
    if(mode==='twins'){
      const label=await wait(()=>reviewLabel().includes('已导入「')?'verified':reviewLabel().includes('未收到所选版本')?'unconfirmed':null,'twins')
      const atDecision=ctx().characters.filter(c=>!avatars.has(c.avatar))
      await report('twins-verdict',{label,count:atDecision.length,shallow:atDecision.map(c=>!!c.shallow),sent:sent.length-startSent})
      await sleep(1600)
      const expected=await readPng(sent.at(-1))
      const added=ctx().characters.filter(c=>!avatars.has(c.avatar))
      for(const row of added)if(row.shallow)await ctx().getOneCharacter(row.avatar)
      const both=ctx().characters.filter(c=>!avatars.has(c.avatar)&&receipt(c)===expected)
      await report('twins-library',{added:added.length,same:both.length,ref:await hash(expected),avatars:both.map(c=>c.avatar)})
      assert(atDecision.length===2&&label==='unconfirmed'&&both.length===2&&sent.length===startSent+1,'early confirmation')
      await press('关闭控制面板')
      return id
    }
    let expectedDelivery=startSent+1
    if(mode==='race'){
      // Interleave a real old PNG and the held new submission. Both go through unmodified TT imports.
      const held=await wait(()=>capture.held,'hold')
      const current=await readPng(held),older=await readPng(sent[0])
      assert(current!==older,'same token')
      native(sent[0])
      const outsider=await wait(()=>ctx().characters.find(c=>!avatars.has(c.avatar)&&!c.shallow&&receipt(c)===older),'foreign card',5500)
      avatars.add(outsider.avatar)
      const list=async()=>{
        const rows=ctx().characters,idx=rows.findIndex(c=>c.avatar===outsider.avatar)
        return {idx,shallow:!!rows[idx]?.shallow,same:receipt(rows[idx])===older,count:rows.length}
      }
      const update=typeof st.getCharacters==='function'?()=>st.getCharacters():typeof ctx().getCharacters==='function'?()=>ctx().getCharacters():null
      await report('refresh-api',{script:typeof st.getCharacters,context:typeof ctx().getCharacters,detail:typeof ctx().getOneCharacter})
      if(update)for(let i=1;i<=3;i++){
        const before=await list()
        await update()
        const fresh=await list()
        await wait(()=>ctx().characters.some(c=>c.avatar===outsider.avatar&&!c.shallow&&receipt(c)===older),'native reread',1400)
        const after=await list()
        await report('refresh',{i,before,fresh,after,pending:reviewLabel().includes('正在等待角色库确认')})
        assert(after.same&&after.count===before.count&&reviewLabel().includes('正在等待角色库确认'),'refresh wrong id')
      }
      await sleep(450)
      assert(reviewLabel().includes('正在等待角色库确认')&&!reviewLabel().includes('已导入「'),'foreign confirmed')
      await report('foreign',{state:'pending',avatar:outsider.avatar,ref:await hash(older)})
      await wait(()=>!fileInput().files?.length,'ready',800)
      native(held)
      expectedDelivery++
    }
    await wait(()=>st.characters.length===count+expectedDelivery-startSent,'import')
    const outcome=await wait(()=>{
      const label=root()?.querySelector('#content')?.innerText||''
      return label.includes('已导入「')?'verified':label.includes('未收到所选版本')?'missing':null
    },'outcome')
    assert(sent.length===expectedDelivery,'deliveries')
    const expected=await readPng(sent.at(-1))
    const added=ctx().characters.filter(c=>!avatars.has(c.avatar))
    const c=added[0]
    await report('imported',{mode,count:st.characters.length,outcome,avatar:c?.avatar,added:added.length,
      shallow:!!c?.shallow,release:release(c)===id,name:c?.name===expectedName,dataName:c?.data?.name===expectedName,
      same:receipt(c)===expected,ref:await hash(expected)})
    assert(outcome==='verified'&&added.length===1&&!c.shallow&&receipt(c)===expected&&release(c)===id,'verified native')
    await press('关闭控制面板')
    if(mode==='race')await reloadCards(ctx,id,report,assert)
    return id
  }
  try{
    await report('start',{api:!!api,cards:cards().length,native:!!q('#character_import_file'),ctl:!!q('#remake_d_control_settings')})
    if(mode==='start')assert(!cards().length,'clean')
    await report('before',{list:st.characters.map(c=>[c.avatar,c.shallow,!!c.data?.extensions]),ctx:ctx().characters.length})
    const id=['start','duplicate','race','twins'].includes(mode)?await install():release(cards()[0])??'official/3e4ca9193f80378b383434098f81c05f60b7a75d419818c4f3d8a3b251906134'
    if(mode==='verify'){
      const control=q('#character_sort_order')
      const positions=()=>Array.from(q('#rm_print_characters_block')?.children??[]).map(el=>{
        const row=el.closest('[chid]')??el.querySelector('[chid]')??el
        return row.getAttribute('chid')??row.getAttribute('data-chid')??row.className.slice(0,30)
      })
      const known=ctx().characters.map(c=>c.avatar)
      const source=()=>ctx().characters.map(c=>known.indexOf(c.avatar))
      const original=control?.selectedIndex
      await report('sort-before',{positions:positions(),source:source(),index:original})
      if(control){
        for(const option of ['A-Z','Z-A','最新','最旧','restore']){
          const index=option==='restore'?original:[...control.options].findIndex(o=>o.text.trim()===option)
          if(index<0)continue
          control.selectedIndex=index
          control.dispatchEvent(new Event('change',{bubbles:true}))
          await sleep(260)
          const displayed=positions()
          const snapshot=source()
          await st.getCharacters()
          const shallow=ctx().characters.filter(c=>c.shallow).length
          await sleep(160)
          await report('sorting',{option,displayed,source:snapshot,after:source(),refreshed:positions(),shallow})
        }
      }
      await reloadCards(ctx,id,report,assert)
    }
    const idx=st.characters.findIndex(c=>release(c)===id||c.avatar?.includes('3e4ca919'))
    assert(idx>=0,'card')
    await st.selectCharacterById(idx,{switchMenu:false})
    await api.controller.syncOwner()
    await sleep(700)
    assert(release(st.characters[idx])===id&&api.isBoundSingleChat(),'binding')
    await report('selected',{chat:st.chat.length,full:release(st.characters[idx])===id,bound:api.isBoundSingleChat?.(),opening:!!q('#remake_d_opening')})
    if(mode==='start'||mode==='open'){
      q('#remake_d_opening').click()
      const f=s=>q('#remake-opening iframe')?.contentDocument?.querySelector(s)
      const click=async s=>(await wait(()=>f(s),s)).click()
      const jump=async n=>{await click('[data-a=contents]');await click('[data-a=jump][data-v="'+n+'"]')}
      await click('.unroll')
      await wait(()=>f('#book[data-step="2"] h1'),'unroll')
      await click('#library')
      await click('[data-a=preset][data-v="0"]')
      await wait(()=>f('#book[data-step="10"]'),'preset')
      await jump(8)
      await click('[data-a=relic][data-v=furnace]')
      await jump(10)
      await click('#book[data-step="10"] [data-a=next]')
      await click('[data-a=embark]')
      await wait(()=>!q('#remake-opening'),'embark')
      await sleep(1400)
    }
    const first=st.chat[0].variables?.[0]
    assert(first?.stat_data?.天地灵宝?.标识==='furnace','relic')
    assert(st.chat[1].is_user,'user')
    assert(api.controller.currentRelease().releaseId===id,'release')
    await report('opening',{count:st.chat.length,cm:!!ctx().ConnectionManagerRequestService})
    if(mode==='manual'||mode==='verify'){
      const selected=st.chat.at(-1),prior=selected.variables[selected.swipe_id||0].remake_meta.candidateId
      const plain=c=>c?.name==='本格修仙-Remake'&&!c?.avatar?.includes('3e4ca919')
      if(mode==='manual'){
        const count=st.characters.length
        const response=await fetch(url+'/manual',{credentials:'omit'})
        assert(response.ok,'manual local PNG')
        native(new File([await response.arrayBuffer()],'本格修仙-Remake.png',{type:'image/png'}))
        await wait(()=>st.characters.length===count+1,'manual native')
      }
      const simple=await wait(()=>ctx().characters.find(plain),'manual name')
      await ctx().getOneCharacter(simple.avatar)
      const plainIdx=st.characters.findIndex(plain)
      const current=st.characters[plainIdx]
      await report('manual-order',{mode,index:plainIdx,original:st.characters.findIndex(c=>c.avatar?.endsWith('3e4ca919.png')),size:st.characters.length})
      assert(!receipt(current)&&!release(current)&&current.data.extensions.cultivation_remake_bound===true,'unversioned')
      const originalAvatar=st.characters.find(c=>c.avatar?.endsWith('3e4ca919.png')).avatar
      await st.selectCharacterById(plainIdx,{switchMenu:false})
      await api.controller.syncOwner()
      await sleep(650)
      assert(st.chat.length===1&&api.isBoundSingleChat(),'manual empty')
      await st.selectCharacterById(st.characters.findIndex(c=>c.avatar===originalAvatar),{switchMenu:false})
      await api.controller.syncOwner()
      await sleep(650)
      const resumed=st.chat.at(-1)
      assert(st.chat.length===(mode==='manual'?3:5)&&resumed.variables[resumed.swipe_id||0].remake_meta.candidateId===prior,'resume')
      await report('manual',{mode,rows:st.chat.length,unversioned:true,empty:true,original:true})
    }
    if(mode==='verify'){
      const last=st.chat.at(-1),s=last.variables?.[last.swipe_id||0],t=s?.stat_data?.时间
      assert(st.chat.length===5&&s?.remake_meta?.candidateId&&t?.时辰==='酉时'&&t.秒===300,'reload timed')
      await report('reloaded',{time:t,panels:Object.keys(s.remake_meta.panels||{}),verdict:s.remake_meta.verdict})
    }
    if(mode==='atlas'){
      const before=JSON.stringify(st.chat)
      const ready=Promise.withResolvers()
      const handle=e=>ready.resolve(e.detail)
      window.addEventListener('qa-r3-map-end',handle,{once:true})
      await report('atlas',{rows:st.chat.length,width:innerWidth,height:innerHeight})
      const result=await Promise.race([ready.promise,sleep(295000).then(()=> 'timeout')])
      await report('atlas-result',{result,chatUnchanged:before===JSON.stringify(st.chat)})
      assert(result==='ok'&&before===JSON.stringify(st.chat),'map')
    }
    if(['fixed','swipe','timed','twice','minute'].includes(mode)){
      const scenario={
        timed:[3,6600,900,300,15,'山口先不去了，我背风站着，在原地等一刻钟。','一刻钟'],
        twice:[5,300,1800,2100,30,'再缓两刻钟吧，刚才那一刻已经过去了，别把它算两遍。','两刻钟'],
        minute:[7,2100,60,2160,1,'没有别的打算，就在原地再听六十秒落雪。','六十秒']
      }[mode]
      const timed=!!scenario
      const [parent,initial,seconds,after,minutes,action,span]=scenario||[]
      if(timed){
        const t=st.chat.at(-1).variables?.[st.chat.at(-1).swipe_id??0]?.stat_data?.时间
        assert(st.chat.length===parent&&t?.时辰===(parent===3?'申时':'酉时')&&t.秒===initial,'parent')
      }
      const svc=ctx().ConnectionManagerRequestService
      const profile={id:'qa-fixed',name:'QA',api:'deepseek',mode:'cc',model:'deepseek-flash'}
      const list=ctx().extensionSettings.connectionManager.profiles
      if(!list.some(x=>x.id===profile.id))list.push(profile)
      Object.assign(api.ensureSettings(),{profileId:profile.id,disableThinking:true,autoChapters:false})
      let count=0,prose=0
      const steps=[['load_tool_groups',{groups:[]}],['submit_plan_handoff',{elapsedSeconds:0,scene:{presentNpcIds:[]},
        refs:{characters:[],events:[]},beats:[{order:1,summary:'驻足，观察雪谷。'}],stopAt:'等待回应'}],['submit_settlement',{verdict:'OK'}]]
      if(timed){
        steps.splice(1,0,['advance_scene',{step:1,mode:'wait',duration:{value:seconds,unit:'秒'}}])
        steps[2][1].beats[0]={order:1,summary:'静候'+span+'。',panelId:'1'}
      }
      svc.sendRequest=async(id,messages,maxTokens,options,overrides)=>{
        assert(id===profile.id,'connection')
        const [name,args]=steps[count++]
        await report('tool',{name,duration:args.duration,maxTokens,bytes:new Blob([JSON.stringify({messages,tools:overrides.tools})]).size})
        return {choices:[{finish_reason:'tool_calls',message:{role:'assistant',content:null,tool_calls:[
          {id:'f'+count,type:'function',function:{name,arguments:JSON.stringify(args)}}]}}]}
      }
      const story=timed?'你留在雪谷原地，静静等了'+span+'。<panel id="1"/>':mode==='swipe'?'雪落在肩头，你停在原地。':'你在雪谷中停下脚步。'
      const fetch0=window.fetch
      window.fetch=async(input,options)=>{
        const route=String(input?.url||input)
        if(route.includes('chat-completions/generate')){
          prose++
          const {messages,tools}=JSON.parse(options.body)
          assert(!tools&&(!timed||messages.findLast(m=>m.role==='user')?.content.includes(action)),'request')
          await report('prose',{size:options?.body?.length})
          return Response.json({choices:[{index:0,finish_reason:'stop',message:{role:'assistant',content:story+'<story_end/>'}}]})
        }
        return fetch0(input,options)
      }
      const settings=ctx().chatCompletionSettings
      Object.assign(settings,{chat_completion_source:'custom',custom_url:url,custom_model:'qa',stream_openai:false})
      st.setOnlineStatus('qa')
      api.refreshUI()
      await sleep(200)
      if(timed){
        q('#send_textarea').value=action
        q('#send_textarea').dispatchEvent(new Event('input',{bubbles:true}))
      }
      const button=q('#remake_d_run_btn')
      await report('trigger',{disabled:button?.disabled,online:st.online_status,main:st.main_api})
      if(mode==='swipe'){
        const right=[...document.querySelectorAll('#chat .mes.last_mes .swipe_right, #chat .mes .swipe_right')].at(-1)
        assert(right,'swipe button')
        await report('swipe',{visible:right.getClientRects().length>0})
        right.click()
      }else button.click()
      await sleep(5800)
      const msg=st.chat.at(-1),slot=msg.variables?.[msg.swipe_id||0]
      await report('result',{calls:count,prose,rows:st.chat.length,story:msg.mes.includes(story),slot:Object.keys(slot||{}),time:slot?.stat_data?.时间,verdict:slot?.remake_meta?.verdict,panels:Object.keys(slot?.remake_meta?.panels||{}),status:q('#remake_d_status_text')?.innerText})
      assert(count===(timed?4:3)&&prose===1&&msg.mes.includes(story),'script')
      assert(slot?.remake_meta?.candidateId&&!slot.remake_pending,'commit')
      if(timed){
        const t=slot.stat_data.时间
        assert(st.chat.length===parent+2&&st.chat[parent].mes===action&&t.时辰==='酉时'&&t.秒===after,'elapsed')
        assert(slot.remake_meta.panels?.['1']?.data?.经过时间===minutes+'分'&&msg.mes.includes('<panel id="1"/>'),'timeline')
      }
      if(mode==='swipe'){
        assert(msg.swipe_id===1&&msg.swipes.length===2,'slots')
        assert(msg.variables[0].remake_meta.candidateId!==msg.variables[1].remake_meta.candidateId,'ids')
      }
    }
    await report(last?'done':'phase',{mode,count:st.chat.length});return true
  }catch(e){
    await report('failed',{reason:String(e).slice(0,145),control:root()?.querySelector('#content')?.innerText.slice(-270),cards:cards().length,dialogs:[...document.querySelectorAll('dialog[open],.toast-message')].map(x=>x.innerText?.slice(0,100)).slice(-3),buttons:[...(root()?.querySelectorAll('button')||[])].slice(-8).map(b=>b.textContent.trim().slice(0,18)),rows:st.chat.length})
  }
}

const phases=mode==='post'?['atlas','twins']:mode==='verify'?['verify','twins']:mode==='resume'?['atlas','timed']:mode==='start'?['start','fixed','duplicate','race','manual','timed']:[mode]
for(const [index,phase] of phases.entries()){
  if(!await stepOnce(st,url,phase,index===phases.length-1))return
  await new Promise(resolve=>setTimeout(resolve,1600))
}
}
