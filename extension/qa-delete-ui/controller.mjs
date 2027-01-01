import assert from 'node:assert/strict'

// 真实控制器和真实 UI，模拟聊天总线、宿主保存与合成的双候选。没有模型连接。
export async function controllerSmoke(page,v,data){
  await page.goto('http://test.local/')
  await page.evaluate(async ({v,data})=>{
    const {mountStatus}=await import('/extension/cultivation-remake/ui/status/index.mjs')
    const {createPlanDController}=await import('/extension/cultivation-remake/src/host-tt.mjs')
    const {createLocalRecoveryStore,RULES_VERSION}=await import('/extension/cultivation-remake/src/slice-session.mjs')
    const {stateHash,bindSnapshot,contentReference}=await import('/extension/cultivation-remake/src/snapshot.mjs')
    const {readMemoryBranch}=await import('/extension/cultivation-remake/lib/memory/branch.mjs')
    const {hashText}=await import('/extension/cultivation-remake/lib/settlement/mvu-commit.mjs')
    const ref=contentReference(data,RULES_VERSION)
    v.历练={'送月华':{状态:'进行中',目标:'交付月华',交物:[{类别:'物品',编号:'材/丙',名称:'月华',数量:100000}]}}
    const mes='两位白衣客停在山中。',chat=[{mes:'雪谷'},{is_user:true,mes:'我来整理行囊。'}]
    const memoryParent=readMemoryBranch(chat,chat.length,{index:false}).key
    const variables=['甲','乙'].map((candidateId,swipe)=>{
      const meta={floor:2,swipe,commitVersion:'same-version',panels:{},textHash:hashText(mes),inputHash:hashText(chat[1].mes),
        memoryParent,memoryDelta:{newEvents:[],updatedEvents:[]}}
      const slot={stat_data:structuredClone(v),remake_meta:meta}
      meta.statHash=stateHash(slot)
      bindSnapshot(meta,{...ref,candidateId,source:'turn',parentCandidateId:null,parentRevision:null},'op'+candidateId)
      return slot
    })
    chat.push({mes,variables,swipe_id:0,swipes:[mes,mes]})
    document.querySelector('#chat').innerHTML='<div class="mes" mesid="2"><div class="mes_text"></div></div>'
    const ctx={characterId:0,characters:[{name:'雪谷'}],getCurrentChatId:()=>'合成删除测试',
      extensionSettings:{cultivationRemakePlanD:{boundCharacters:{雪谷:true}}}}
    window.SillyTavern={getContext:()=>ctx}
    const store=new Map()
    const recoveryStore=createLocalRecoveryStore({getItem:k=>store.get(k),setItem:(k,v)=>store.set(k,v),removeItem:k=>store.delete(k)})
    window.calls=[]
    window.saves=[]
    window.failSave=true
    const st=window.st={chat,event_types:{},eventSource:{on(){}},
      async saveChatConditional(){
        saves.push({failed:failSave,swipe:chat[2].swipe_id})
        if(failSave)return false
        window.saved=JSON.stringify(chat)
        return true
      }}
    const controller=createPlanDController({st,getStaticData:async()=>data,recoveryStore,onUiUpdate:()=>window.refresh?.()})
    for(const key of ['previewFolioDelete','deleteFolio']){
      const run=controller[key]
      controller[key]=async args=>{
        calls.push({op:key==='deleteFolio'?'commit':'preview',id:args.slot.remake_meta.candidateId,targets:args.targets})
        return run(args)
      }
    }
    window.refresh=mountStatus({st,controller,bound:()=>true,loadStatic:async()=>data})
  },{v,data})
  const frame=page.frameLocator('[mesid="2"] iframe')
  const dialog=frame.locator('#folioDelete')
  const action=k=>dialog.locator('[data-delete="'+k+'"]')
  const check=async()=>{
    await action('next').click()
    await dialog.locator('.error:not([hidden]),[data-delete=commit]').first().waitFor()
    assert.equal(await dialog.locator('.error').innerText(),'')
    assert.ok(await action('commit').isEnabled(),await dialog.innerText())
  }
  const open=async()=>{
    await frame.locator('[data-key="edit"]').first().click()
    await frame.locator('.trashOpen').click()
    const row=dialog.locator('.deleteRow').filter({hasText:'长生草'})
    await row.locator('[data-pick]').check()
    await row.locator('input[type=number]').fill('3')
    await check()
  }
  await open()
  assert.deepEqual(await page.evaluate(()=>saves),[])
  await page.evaluate(()=>{st.chat[2].swipe_id=1})
  await action('commit').evaluate(el=>el.click())
  await dialog.locator('.error').waitFor()
  assert.equal(await page.evaluate(()=>calls.length),1)
  await page.evaluate(()=>refresh())
  await dialog.waitFor({state:'detached'})
  await open()
  await action('commit').click()
  await dialog.locator('.error').waitFor()
  assert.match(await dialog.locator('.error').innerText(),/保存/)
  assert.ok(await action('commit').isDisabled())
  assert.deepEqual(await page.evaluate(()=>st.chat[2].variables.map(x=>x.stat_data.人物.沈青舟.持有.物品['材/甲'])),[12,12])
  await page.evaluate(()=>{window.failSave=false})
  await action('cancel').click()
  await check()
  await action('commit').click()
  await dialog.waitFor({state:'detached'})
  await frame.locator('#notice.showNotice').waitFor()
  assert.deepEqual(await page.evaluate(()=>saves),[{failed:true,swipe:1},{failed:false,swipe:1}])
  assert.deepEqual(await page.evaluate(()=>calls.map(x=>x.op+x.id)),['preview甲','preview乙','commit乙','preview乙','commit乙'])
  assert.deepEqual(await page.evaluate(()=>JSON.parse(saved)[2].variables.map(x=>[x.remake_meta.revision,x.stat_data.人物.沈青舟.持有.物品['材/甲']])),[[0,12],[1,9]])
  await frame.locator('[data-key="edit"]').first().click()
  await frame.locator('.trashOpen').click()
  const pick=text=>dialog.locator('.deleteRow').filter({hasText:text}).locator('[data-pick]').check()
  const tab=kind=>dialog.locator('[data-type="'+kind+'"]').click()
  await pick('月华')
  await pick('金露护体丹')
  await action('next').click()
  await action('commit').waitFor()
  assert.ok(await action('commit').isDisabled())
  assert.match(await dialog.innerText(),/送月华/)
  assert.equal(await page.evaluate(()=>saves.length),2)
  await action('cancel').click()
  await dialog.locator('.deleteRow').filter({hasText:'月华'}).locator('[data-pick]').uncheck()
  for(const [kind,text] of [['equip','武器一'],['beast','苍 & <雪>'],['puppet','机巧白鹤'],['npc','白衣客（2）']]){
    await tab(kind)
    await pick(text)
  }
  await action('next').click()
  await dialog.locator('.accept input').waitFor()
  assert.ok(await action('commit').isDisabled())
  assert.match(await dialog.innerText(),/解除灵兽出战配置/)
  await dialog.locator('.accept input').check()
  await action('commit').click()
  await dialog.waitFor({state:'detached'})
  await frame.locator('#notice.showNotice').waitFor()
  assert.match(await frame.locator('#notice').innerText(),/已删除 5 项/)
  assert.equal(await page.evaluate(()=>saves.length),3)
  assert.deepEqual(await page.evaluate(()=>JSON.parse(saved)[2].variables.map(({stat_data:s,remake_meta:m})=>{
    const p=s.人物.沈青舟
    return [m.revision,!!s.人物.厉无常,!!s.人物.韩映雪,!!p.持有.灵兽.乘风,!!p.持有.傀儡.乘风,
      !!p.持有.物品['沈青舟/随身1'],!!p.持有.装备['沈青舟/武器一'],!!p.持有.装备.备用扇,
      !!p.战斗配装.装备栏.武器一,!!p.出战配置,p.持有.物品['材/丙'],s.天地灵宝.标识]
  })),[[0,true,true,true,true,true,true,true,true,true,100000,'ring'],
       [2,false,true,false,false,false,false,true,false,false,100000,'ring']])
  // 从宿主保存的 JSON 重新挂载，不能继续读之前的内存投影。
  const old=await page.locator('[mesid="2"] iframe').elementHandle()
  await page.evaluate(()=>{st.chat=JSON.parse(saved);refresh()})
  await old.waitForElementState('hidden')
  await frame.locator('[data-key="edit"]').first().click()
  await frame.locator('.trashOpen').click()
  await tab('npc')
  assert.equal(await dialog.locator('.deleteRow').count(),1)
  assert.equal(await frame.locator('#notice.showNotice').count(),0)
}
