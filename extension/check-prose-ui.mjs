// 从仓库根运行 node extension/check-prose-ui.mjs。用本机 Edge 拦截全部请求，无需启动服务。
import assert from 'node:assert/strict'
import {fileURLToPath} from 'node:url'
import {existsSync} from 'node:fs'
import {resolve,join,sep} from 'node:path'
import {samples,session} from './prose-fixture.mjs'
import {projectFolio} from './cultivation-remake/src/folio.mjs'
import {prosePaintings,proseFile} from './cultivation-remake/ui/prose/media.mjs'
const {chromium}=await import(process.env.REMAKE_PLAYWRIGHT || '../map/node_modules/playwright-core/index.mjs')
const browser=await chromium.launch({channel:'msedge',headless:true})
const preview=new URL('./art/index.html',import.meta.url)
const here=fileURLToPath(new URL('./',import.meta.url))
const root=join(here,'cultivation-remake')
const assets=new Map(Object.entries(prosePaintings).map(([k,v])=>['/ui/prose/media/'+proseFile(k),join(here,'art',v)]))
assets.set('/ui/opening/media/cloud.webp',join(here,'art/朱砂开局/画稿/云山.webp'))
for(const [key,v] of Object.entries((await import('./cultivation-remake/ui/opening/paintings.mjs')).painting)){
  if(key.startsWith('hero-'))assets.set('/ui/opening/media/'+key+'.webp',join(here,'art',v))
}
const errors=[]
const watch=page=>{
  page.on('pageerror',e=>errors.push(e.message))
  page.on('console',m=>{if(m.text().includes('正文组件回退'))errors.push(m.text().slice(0,500))})
  page.setDefaultTimeout(15000)
}
const capture=async(page,key)=>{
  if(process.env.REMAKE_SHOTS)await page.screenshot({path:join(process.env.REMAKE_SHOTS,key+'.jpg'),quality:90})
}
try{
  const fixtures=samples()
  const page=await browser.newPage({viewport:{width:760,height:940},reducedMotion:'reduce'})
  watch(page)
  await page.route('**/*',route=>{
    const {origin,pathname}=new URL(route.request().url())
    if(origin!=='http://localhost')return route.abort()
    if(pathname==='/')return route.fulfill({contentType:'text/html',body:'<!doctype html><meta charset=utf-8><style>body{margin:0}</style><main></main><textarea id="send_textarea">原草稿</textarea>'})
    const path=assets.get(pathname)||resolve(root,'.'+decodeURIComponent(pathname))
    if((!assets.has(pathname)&&!path.startsWith(root+sep))||!existsSync(path)){
      errors.push(pathname)
      return route.abort()
    }
    return route.fulfill({path,...(/\.m?js$/.test(path)?{contentType:'text/javascript'}:{})})
  })
  await page.goto('http://localhost/')
  // 临时浏览器上下文中的合成图册。只给指定的伙伴和玩家换图，其他角色保留原画。
  const stat=session().exportRecoveryDraft().stagedSave
  const hero=projectFolio(stat).people[0]
  const proof=await page.evaluate(async({stat,ally,feed,puppet})=>{
    const {renderProseWithBattlePanels:render}=await import('/src/host-tt.mjs')
    const {paintGrowthPortraits:paint}=await import('/ui/prose/growth-portraits.mjs')
    const host=document.querySelector('main')
    const dual={type:'dual',data:{标题:'单次双修',变化:['韩映雪 · 修为 +2 个百分点 · 元婴中期 3%','沈青舟 · 修为 +1 个百分点 · 元婴前期 2%']}}
    const change={type:'scene',data:{标题:'灵兽化形',变化:['灵兽「乘风」已永久化形为云微，此后以独立人物行动。']}}
    const panels={1:dual,2:feed,3:puppet,4:change}
    const slot={stat_data:stat}
    stat.人物.云微={原身:'火鸦',生平:['灵兽化形']}
    const before=JSON.stringify({slot,panels})
    const mount=()=>render(host,'<panel id="1"/><panel id="2"/><panel id="3"/><panel id="4"/>','测试',1,panels)
    const dualImages=()=>[...host.querySelector('[data-event=dual]').shadowRoot.querySelectorAll('.cv-avatar img')]
    mount()
    paint(host,{...slot,remake_expired:true})
    if(dualImages().length)throw Error('过期楼层借用了人物资料')
    const blob=await (await fetch('/ui/prose/media/fox.webp')).blob()
    const scope='offline-illustration-test'
    await new Promise((resolve,reject)=>{
      const open=indexedDB.open('山河人物志·立绘/'+scope,1)
      open.onupgradeneeded=()=>open.result.createObjectStore('portraits')
      open.onerror=()=>reject(open.error)
      open.onsuccess=()=>{
        const db=open.result,tx=db.transaction('portraits','readwrite')
        for(const key of [ally,'su'])tx.objectStore('portraits').put({blob,crop:{avatar:{x:70,y:34,z:2}}},key)
        tx.oncomplete=()=>{db.close();resolve()}
        tx.onabort=()=>reject(tx.error)
      }
    })
    paint(host,slot,null,scope)
    return before===JSON.stringify({slot,panels})
  },{stat,ally:hero.entourage[0].id,feed:fixtures.feed,puppet:fixtures.puppet})
  assert.ok(proof)
  await page.locator('[data-event="dual"] .cv-avatar img[src^="blob:"]').waitFor()
  assert.match(await page.locator('[data-event="dual"] .cv-avatar img').first().getAttribute('src'),/han\.png$/)
  await page.locator('[data-event="feed"] button.face img[src^="blob:"]').waitFor()
  assert.match(await page.locator('[data-event="transform"] button.face img').first().getAttribute('src'),/crow\.webp$/)
  const portrait=page.locator('[data-event="evolution"] button.face')
  await portrait.focus()
  await page.keyboard.press('Enter')
  const full=page.locator('dialog[open] figure.half')
  await full.waitFor()
  assert.ok(await full.evaluate(async f=>{
    const image=f.firstChild
    await image.decode()
    return Math.abs(f.getBoundingClientRect().x-image.getBoundingClientRect().x)<1&&image.width===2*f.clientWidth
  }))
  await page.keyboard.press('Escape')
  await full.waitFor({state:'detached'})

  await page.evaluate(async({panels,encounter,evolution,battle,place,known,parley,herd,wild})=>{
    const {renderProseWithBattlePanels}=await import('/src/host-tt.mjs')
    const {refreshOffers,eventState,restoreEvents}=await import('/ui/prose/present.mjs')
    const main=document.querySelector('main')
    const committed=panels=>({variables:[{remake_meta:{commitVersion:'test',panels}}]})
    window.showAction=(mode)=>{
      const oldBattle={...battle,loot:null,replay:null}
      const group=mode==='pack'?herd:mode==='plea'?[parley]:mode==='old'?[oldBattle,{type:'scene',data:evolution.data},{type:'scene',data:encounter.data}]:[known]
      const cards=Object.fromEntries(group.map((p,i)=>[i+1,p]))
      const chat=[committed(cards)]
      const snapshot=mode==='plea'?{战况:{待回应:parley.replay.pending}}:wild
      const text=group.map((_,i)=>'<panel id="'+(i+1)+'"/>').join('\n')
      function render(){
        renderProseWithBattlePanels(main,text,'沈青舟',1,cards)
        refreshOffers(main,[],snapshot,chat)
      }
      const start=JSON.stringify({cards,snapshot})
      render()
      window.redraw=()=>{
        const state=eventState(main)
        render()
        restoreEvents(main,state)
        return start===JSON.stringify({cards,snapshot})
      }
      window.switchBranch=()=>{
        chat[0].swipe_id=1
        chat[0].variables.push({remake_meta:{commitVersion:'other',panels:{}}})
        refreshOffers(main,[],snapshot,chat)
      }
    }
    const first=panels[1],legacy={type:'scene',data:first.data}
    const entries=[first,evolution,encounter,battle,panels[2],panels[3],legacy]
    const all=Object.fromEntries(entries.map((p,i)=>[i+1,p]))
    const before=JSON.stringify(all)
    function mount(){
      renderProseWithBattlePanels(main,entries.map((_,i)=>'<panel id="'+(i+1)+'"/>').join(''),'沈青舟',1,all)
      refreshOffers(main,[battle.loot],{地点:place})
    }
    mount()
    window.remount=()=>{
      const state=eventState(main)
      mount()
      restoreEvents(main,state)
      return before===JSON.stringify(all)
    }
  },fixtures)
  assert.deepEqual(await page.locator('.remake-event').evaluateAll(ns=>ns.map(n=>n.dataset.event)),
    ['production','evolution','encounter','battle','spoils','production','production','production'])
  assert.equal(await page.locator('.pr-brief').count(),1)
  assert.match(await page.locator('.wild').innerText(),/青丘狐/)
  await capture(page,'events')
  assert.equal(await page.locator('.cr-screen').count(),3)
  const sample=page.locator('.production').first()
  await sample.getByRole('button',{name:'演算',exact:true}).click()
  assert.match(await sample.locator('.cr-ledger').innerText(),/试制[\s\S]*复刻/)
  await sample.getByRole('button',{name:'回放',exact:true}).click()
  await sample.locator('.cr-item').first().click()
  await page.locator('.pr-dialog').waitFor()
  await page.keyboard.press('Escape')
  await page.locator('.pr-dialog').waitFor({state:'detached'})
  const choice=page.locator('.selection input[type=checkbox]').first()
  await choice.check({force:true})
  await page.locator('.fight').getByRole('button',{name:'回放',exact:true}).click()
  assert.match(await page.locator('.fight #result').innerText(),/第 2 秒/)
  assert.ok(await choice.isChecked())
  assert.ok(await page.evaluate(()=>remount()))
  assert.ok(await page.locator('.fight #moves').isVisible())
  assert.ok(await choice.isChecked())
  await page.getByRole('button',{name:'原文',exact:true}).click()
  await page.locator('.fight #which').selectOption('all')
  assert.match(await page.locator('.fight #raw').innerText(),/真实战斗结算/)
  assert.equal(await page.locator('#send_textarea').inputValue(),'原草稿')
  await page.evaluate(()=>{RemakeTheme.set('dark');window.scrollTo(0,0)})
  for(const width of [682,390,320]){
    await page.setViewportSize({width,height:900})
    const over=await page.locator('.remake-event').evaluateAll(nodes=>nodes.flatMap(n=>{
      const box=n.shadowRoot.querySelector('.paper')
      return box.scrollWidth>box.clientWidth+1||box.dataset.theme!=='night'?[n.dataset.event]:[]
    }))
    assert.deepEqual(over,[],width+'px 溢出或主题不符 '+over)
  }
  await capture(page,'narrow')
  // 只在临时浏览器中试补图，确认列表与详情共用一份引用且不丢五行或品质。
  assert.ok(await page.evaluate(()=>{
    const root=document.querySelector('[data-event=evolution]').shadowRoot
    const box=document.createElement('div')
    const ref=RemakeIcons.ref({种族:'月照貂',成长:{原型:'月照貂',五行:'水'},品质:'地'},{kind:'灵兽'})
    box.innerHTML=RemakeIcons.icon(ref,{size:24})+RemakeIcons.icon(ref,{size:64})
    root.append(box)
    const before=box.firstElementChild.dataset.form
    RemakeIcons.register('灵兽','月照貂','tiger')
    return before!=='tiger'&&[...box.children].every(el=>
      el.dataset.form==='tiger'&&el.dataset.grade==='地'&&el.dataset.element==='水')
  }))
  await page.setViewportSize({width:760,height:920})
  const box=page.locator('#send_textarea')
  await page.evaluate(()=>showAction('pack'))
  assert.equal(await page.locator('.wild').count(),1)
  assert.equal(await page.locator('.herd button').count(),10)
  await page.getByRole('button',{name:'妖狼癸',exact:true}).click()
  assert.ok(await page.evaluate(()=>redraw()))
  assert.match(await page.locator('#scene #name').innerText(),/妖狼癸/)
  await page.locator('[data-act=辨识]').click()
  assert.match(await box.inputValue(),/^原草稿\n.*辨识「妖狼癸」/)
  await page.locator('[data-act=驯服]').click()
  assert.equal(await box.inputValue(),'原草稿\n我想尝试驯服「妖狼癸」。')
  await page.getByRole('button',{name:'撤回填写'}).click()
  assert.equal(await box.inputValue(),'原草稿')
  await page.evaluate(()=>switchBranch())
  assert.ok(await page.locator('[data-act=驯服]').isHidden())
  await page.evaluate(()=>showAction('known'))
  await page.locator('#compare').click()
  assert.match(await page.locator('#details').innerText(),/驯服对照[\s\S]+意志抵抗/)
  await page.keyboard.press('Escape')
  for(const selector of ['#zoom','[data-chart="1"]','[data-skill="0"]']){
    await page.locator(selector).first().click()
    assert.ok(await page.locator('#details').isVisible())
    await page.keyboard.press('Escape')
  }
  await page.locator('#fold').click()
  assert.ok(await page.evaluate(()=>redraw()))
  assert.ok(await page.locator('#book').isHidden())
  await page.evaluate(()=>showAction('plea'))
  await page.getByRole('button',{name:'接受求饶'}).click()
  await page.getByRole('button',{name:'拒绝求饶'}).click()
  assert.match(await box.inputValue(),/^原草稿\n我拒绝韩映雪/)
  assert.doesNotMatch(await box.inputValue(),/接受/)
  await box.fill('原草稿\n我改了主意。')
  await page.getByRole('button',{name:'撤回填写'}).click()
  assert.equal(await box.inputValue(),'原草稿\n我改了主意。')
  assert.ok(await page.evaluate(()=>redraw()))
  await page.evaluate(()=>showAction('old'))
  assert.equal(await page.locator('.sighting').count(),1)
  assert.equal(await page.locator('#changes').count(),0)
  await page.locator('.fight').getByRole('button',{name:'回放'}).click()
  assert.match(await page.locator('.reports').innerText(),/第 2 秒/)
  // 让插件的 TT 事件处理和历史压缩实际走一次，写入、序列化重开和切候选都只用临时页面中的样例。
  await page.evaluate(async({practice,evolution,wild})=>{
    const {createPlanDController}=await import('/src/host-tt.mjs')
    const {prepareHistory,readStat}=await import('/src/history.mjs')
    const {stateHash}=await import('/src/snapshot.mjs')
    const {hashText}=await import('/lib/settlement/mvu-commit.mjs')
    const area=document.querySelector('main')
    area.id='chat'
    area.replaceChildren()
    const mes='回看。<panel id="1"/>'
    const rows=Array.from({length:7},(_,floor)=>{
      const variables=[practice,evolution].map((panel,swipe)=>{
        const meta={floor,swipe,textHash:hashText(mes),commitVersion:'test-'+floor+'-'+swipe,chapterPosition:{},
          memoryDelta:{newEvents:[],updatedEvents:[]},panels:{1:panel}}
        const v={remake_meta:meta,stat_data:wild}
        meta.statHash=stateHash(v)
        return v
      })
      return {mes,name:'测试角色',swipe_id:0,swipes:[mes,mes],variables}
    })
    const plan=await prepareHistory(rows)
    plan.apply()
    const chat=JSON.parse(JSON.stringify(rows))
    const ctx={chat,characterId:0,characters:[{name:'测试',data:{extensions:{cultivation_remake_bound:true}}}],getCurrentChatId:()=>'离线'}
    window.SillyTavern={getContext:()=>ctx}
    const listeners={}
    const bus={on:(k,f)=>(listeners[k]??=[]).push(f),emit:(k,...args)=>listeners[k]?.forEach(f=>f(...args))}
    const st={chat,event_types:new Proxy({},{get:(_,k)=>k}),eventSource:bus}
    createPlanDController({st,recoveryStore:{}})
    const row=chat[0]
    for(const slot of row.variables){
      if(!slot.remake_gzip||slot.stat_data||!(await readStat(slot)).野生灵兽.雪团)throw Error('压缩楼层读回不符')
    }
    area.innerHTML='<article class="mes" mesid="0"><div class="mes_text">回看。</div></article>'
    window.choose=swipe=>{
      row.swipe_id=swipe
      bus.emit('MESSAGE_SWIPED',0)
    }
    bus.emit('MORE_MESSAGES_LOADED')
  },fixtures)
  await page.locator('.fight.live').waitFor()
  await page.evaluate(()=>choose(1))
  await page.locator('#evolution').waitFor()
  assert.equal(await page.locator('.fight').count(),0)
  await page.evaluate(()=>choose(0))
  await page.locator('.fight.live').waitFor()
  assert.equal(await page.locator('#evolution').count(),0)
  console.log('模拟 TT 七楼压缩、序列化重开、战报与进化候选双向切换通过')
  await page.close()
  console.log('候选快照、旧回执、战报、勾选、重挂、日夜与 320px 窄屏通过')

  const gallery=await browser.newPage({viewport:{width:1300,height:800},reducedMotion:'reduce'})
  watch(gallery)
  await gallery.goto(preview.href+'#组=百工')
  await gallery.getByRole('link',{name:/自由炼制/}).first().click()
  assert.equal(await gallery.locator('#desks iframe').count(),1)
  await gallery.locator('#official').click()
  const actual=gallery.frameLocator('#desks iframe').last()
  await actual.locator('.pr-panel[data-mode=replay]').waitFor()
  await actual.getByRole('button',{name:'演算',exact:true}).click()
  await gallery.locator('#swap').click()
  assert.ok(await actual.locator('.cr-ledger').isVisible())
  await gallery.locator('#back').click()
  await gallery.getByRole('link',{name:/自由炼制/}).first().click()
  await gallery.keyboard.press('Escape')
  await gallery.locator('button[data-name="自由炼制"]').click()
  await gallery.locator('button[data-name="素材加工"]').click()
  await gallery.waitForFunction(()=>document.querySelectorAll('#desks iframe').length===2)
  await gallery.locator('#theme').click()
  for (const frame of gallery.frames().slice(1))await frame.waitForFunction(()=>window.RemakeTheme?.dark===true)
  await gallery.locator('#size').selectOption('320')
  assert.equal(await gallery.locator('#desks iframe').first().evaluate(e=>e.clientWidth),320)
  await gallery.locator('#back').click()
  await gallery.setViewportSize({width:320,height:640})
  await gallery.keyboard.press('/')
  await gallery.keyboard.type('44')
  assert.equal(await gallery.locator('#pages article').count(),0)
  await gallery.getByRole('button',{name:'全部',exact:true}).click()
  assert.equal(await gallery.locator('#pages article').count(),1)
  assert.ok(await gallery.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
  await gallery.close()
  const built=await browser.newPage({viewport:{width:685,height:720},reducedMotion:'no-preference'})
  watch(built)
  await built.goto(new URL('总览/插件实样.html',preview).href)
  await built.locator('.pr-panel').first().waitFor()
  assert.equal(await built.locator('.pr-panel[data-mode=replay]').count(),4)
  assert.equal(await built.locator('.remake-event').count(),19)
  await built.locator('nav select').selectOption('装备改铸')
  await built.getByRole('button',{name:'重新播放',exact:true}).click()
  await built.getByRole('button',{name:'暂停',exact:true}).click()
  await built.locator('.cr-seek').press('End')
  await built.getByRole('button',{name:'演算',exact:true}).click()
  assert.match(await built.locator('.cr-ledger').innerText(),/凝霜剑/)
  await built.locator('nav select').selectOption('交锋战报')
  await built.getByRole('button',{name:'回放',exact:true}).click()
  await built.locator('.fight input').press('End')
  assert.match(await built.locator('.fight #result').innerText(),/第 3 秒/)
  await built.getByRole('button',{name:'上一轮'}).click()
  assert.match(await built.locator('.fight #result').innerText(),/第 2 秒/)
  await built.locator('.fight #speed [data-rate="2"]').click()
  await built.locator('.fight #judge').click()
  assert.ok(await built.locator('#evidence').isVisible())
  await built.keyboard.press('Escape')
  assert.ok(await built.locator('.fight #detail').isHidden())
  await built.locator('#cursor').press('Home')
  await built.locator('#moves button[title*="d20"]').first().click()
  await built.waitForFunction(()=>{
    const root=document.querySelector('[data-event=battle]').shadowRoot
    return root.querySelector('#player').dataset.state==='paused'&&root.querySelector('#fx').width>0
  })
  await built.locator('#judge').click()
  assert.equal(await built.locator('.die').count(),2)
  for(const [name,graphs] of [['伙伴进化',3],['傀儡进化',1],['传授灵兽',0]]){
    await built.locator('nav select').selectOption(name)
    await built.locator('.skill-open').first().waitFor()
    assert.equal(await built.locator('figure.radar').count(),graphs)
    const face=built.getByRole('button',{name:name==='傀儡进化'?'查看藏雪立绘':'查看乘风立绘'})
    await face.click()
    await built.locator('.companion-portrait dialog[open] img').evaluate(img=>img.decode())
    await built.keyboard.press('Escape')
    await built.locator('.companion-portrait dialog[open]').waitFor({state:'detached'})
    if(graphs){
      await built.locator('[data-scale=raw]').click()
      assert.equal(await built.locator('#graphs .delta').count(),0)
      await built.locator('[data-scale=gain]').click()
      assert.equal(await built.locator('#graphs .delta').count(),graphs*5)
    }
    await built.locator('.former .skill-open').first().click()
    assert.match(await built.locator('#skill-stage').innerText(),/前/)
    await built.locator('[data-version=after]').click()
    assert.match(await built.locator('#skill-stage').innerText(),/后/)
    await built.keyboard.press('Escape')
    assert.ok(await built.locator('#skill-detail').isHidden())
  }
  await built.locator('nav select').selectOption('群狼初遇')
  await built.getByRole('button',{name:'妖狼甲',exact:true}).click()
  await built.locator('[data-act=辨识]').click()
  assert.match(await built.locator('#send_textarea').inputValue(),/妖狼甲/)
  await built.getByRole('button',{name:'撤回填写'}).click()
  assert.ok(await built.locator('#composer').isHidden())
  await built.locator('nav select').selectOption('群狼交锋')
  await built.locator('.fight.live').waitFor()
  assert.equal(await built.locator('.fight .fighter').count(),11)
  await built.setViewportSize({width:320,height:780})
  await built.locator('#views [data-view=replay]').click()
  assert.ok(await built.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
  // 旧格式缺少增强快照时按回执阅读。原始清单仍可查阅，不能提交购买或搜刮。
  await built.goto(new URL('总览/插件实样.html#history=',preview).href)
  await built.locator('.fight.legacy').first().waitFor()
  assert.equal(await built.locator('section[aria-label="已接入正文"] > article').count(),8)
  assert.equal(await built.locator('.fight.live,.pr-panel[data-mode=replay],.skill-open,figure.radar').count(),0)
  for(const kind of ['market','spoils']){
    const list=built.locator('[data-event='+kind+']')
    assert.match(await list.locator('.paper').innerText(),/仅供回看/)
    assert.equal(await list.locator('[data-choice]:enabled').count(),0)
  }
  for(const kind of ['production','encounter','feed','teach','evolution']){
    assert.ok((await built.locator('[data-event='+kind+'] .paper').first().innerText()).trim())
  }
  await built.locator('nav select').selectOption('进化品阶')
  await built.locator('.fight.legacy').first().waitFor({state:'detached'})
  assert.equal(await built.locator('[data-event=evolution]').count(),2)
  assert.deepEqual(errors,[])
  console.log('本机双击总览、筛选、单页、并排、日夜同步、键盘返回与历史回看通过')
}finally{
  if(errors.length)console.error(errors)
  await browser.close()
}
