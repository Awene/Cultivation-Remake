// node extension/reader-preview.mjs。隔离 TT 消息和输入框，所有请求在本地应答。
import assert from 'node:assert/strict'
import {readFileSync,existsSync,mkdirSync,writeFileSync} from 'node:fs'
import {dirname,join,resolve,sep} from 'node:path'
import {fileURLToPath,pathToFileURL} from 'node:url'
import {prosePaintings,proseFile} from './cultivation-remake/ui/prose/media.mjs'

const {chromium}=await import(process.env.REMAKE_PLAYWRIGHT||'../map/node_modules/playwright-core/index.mjs')
const here=dirname(fileURLToPath(import.meta.url)),root=join(here,'cultivation-remake')
const exporting=process.argv.includes('--html')
const shots=process.env.REMAKE_SHOTS||(exporting?join(here,'../.agents/remake-work/输入与正文'):null)
if(shots)mkdirSync(shots,{recursive:true})
const fixtures=readFileSync(join(here,'../doc/变量/正文面板与MVU取数索引.md'),'utf8')
const section=fixtures.split('<a id="p16">')[1].split('<a id=')[0]
const practice=JSON.parse(section.match(/\x60{3}json\s*([^]*?)\x60{3}/)[1])
const media=new Map(Object.entries(prosePaintings).map(([k,v])=>['ui/prose/media/'+proseFile(k),join(here,'art',v)]))
media.set('ui/opening/media/cloud.webp',join(here,'art/朱砂开局/画稿/云山.webp'))

const host=`<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>本格修仙 · 正文与快速回复试阅</title><link rel="stylesheet" href="/style.css">
<style>
  body{margin:0;background:var(--remake-wash);color:var(--remake-ink);height:100dvh;display:flex;flex-direction:column}
  #chat{overflow:auto;flex:1;min-height:0;padding:12px 0}
  #chat,#form_sheld{box-sizing:border-box;width:min(940px,100%);margin:0 auto}
  #form_sheld{white-space:nowrap}
  .mes{margin:0 auto 10px}
  .mes_block{padding-inline:8px;overflow:hidden}
  .mes_text{font-size:16px;overflow-wrap:anywhere}
  #send_form{margin:0;background:var(--remake-paper);padding:10px}
  #send_textarea{box-sizing:border-box;width:100%;resize:vertical;display:block;padding:10px;border:1px solid var(--remake-edge);background:var(--remake-wash);color:var(--remake-ink);font:16px/1.45 KaiTi,serif}
</style><main id="chat"></main><div id="form_sheld"><div id="send_form"><textarea id="send_textarea" rows="2" aria-label="行动草稿" placeholder="写下你的行动…"></textarea></div></div></html>`

async function setup(practice,preview=false){
  const {mountPlanDUI}=await import('/src/ui.mjs')
  const {createPlanDController,escapeHtml,renderProseWithBattlePanels}=await import('/src/host-tt.mjs')
  const {hashText}=await import('/lib/settlement/mvu-commit.mjs')
  const prose='你在阵心盘膝坐定。四面阵旗投下的影子，沿着石纹缓缓移过一圈。\n<panel id="1"/>\n再睁眼时，松枝上的雪已悄悄化作一线冰凌。'
  const chat=[
    {mes:'“山中不知岁月。待这一炉香尽，便可下山了。”'},
    {mes:'在观澜四象阵中打坐一日。',is_user:true},
    {mes:prose,swipes:[prose,'你拂去石上的积雪，沿着山径向下走去。'],swipe_id:0}
  ]
  const reply=chat[2]
  reply.variables=reply.swipes.map((mes,swipe)=>({
    stat_data:{玩家名:'沈青舟',人物:{沈青舟:{性别:'男'},隐名:{人物ID:'npc_a',npc信息:{称呼:swipe?'守山人':'云鹤真人'}}}},
    remake_meta:{floor:2,swipe,commitVersion:'test-'+swipe,textHash:hashText(mes),panels:swipe?{}:{1:practice}}
  }))
  const ctx={characterId:0,characters:[{name:'试阅',data:{extensions:{cultivation_remake_bound:true}}}],getCurrentChatId:()=>'试阅'}
  window.SillyTavern={getContext:()=>ctx}
  const listeners={}
  const bus={on:(k,f)=>(listeners[k]??=[]).push(f),emit:(k,...args)=>listeners[k]?.forEach(f=>f(...args))}
  const format=text=>text.split('\n').filter(Boolean).map(s=>'<p>'+escapeHtml(s).replace(/“(.+?)”/g,'<q>$1</q>')+'</p>').join('')
  const st={eventSource:bus,event_types:new Proxy({},{get:(_,k)=>k}),chat,messageFormatting:format}
  const area=document.getElementById('chat')
  area.innerHTML=chat.map((m,i)=>'<article class="mes" mesid="'+i+'" is_user="'+!!m.is_user+'" is_system="false"><div class="mes_block"><div class="mes_text">'+format(m.mes)+'</div></div></article>').join('')
  const floor=area.lastChild.querySelector('.mes_text')
  const status=document.createElement('button')
  status.className='remake-floor-status'
  status.textContent='山河人物志'
  floor.append(status)
  if(preview)renderProseWithBattlePanels(floor,prose,'试阅',2,{1:practice},format)
  else createPlanDController({st,recoveryStore:{}})
  const state=window.test={chat,bus,ctx,floor,status,tutorial:0,events:0,sent:[],readOnly:false,busy:false,
    swipe(i){
      reply.swipe_id=i
      reply.mes=reply.swipes[i]
      floor.innerHTML=format(reply.mes)
      floor.append(status)
      bus.emit('MESSAGE_SWIPED',2)
    }}
  const controller={isRunning:()=>state.busy,hasPendingDraft:()=>false,getDiagnostics:()=>[],
    runFullTurn:text=>state.sent.push(text),recoveryStatus:()=>({readOnly:state.readOnly})}
  const ui=mountPlanDUI({st,controller})
  state.refresh=()=>ui.refreshUI()
  document.addEventListener('remake:open-tutorial',()=>state.tutorial++)
  document.querySelector('#send_textarea').addEventListener('input',()=>state.events++)
  state.initial=JSON.stringify(chat)
  if(preview){
    const note=stageText=>ui.refreshUI({stageText})
    note('离线试阅 · 草稿仅在本页保留')
    document.addEventListener('remake:open-tutorial',()=>note('已触发教程入口 · 试阅页不含教程正文'))
    controller.runFullTurn=()=>note('试阅页只演示输入，不发送行动。')
    for(const s of ['#remake_d_opening','#remake_d_control','.remake-d-diag > summary','.remake-roster > summary','.remake-floor-status']){
      for(const el of document.querySelectorAll(s))el.addEventListener('click',event=>{
        event.preventDefault()
        event.stopImmediatePropagation()
        note('本页仅试阅正文、阅读设置与快速回复。')
      },true)
    }
  }
}

async function exportPage(){
  const {createRequire}=await import('node:module')
  const {build}=createRequire(import.meta.url)(process.env.REMAKE_ESBUILD||'../map/node_modules/esbuild')
  const cloud='data:image/webp;base64,'+readFileSync(media.get('ui/opening/media/cloud.webp')).toString('base64')
  const contents=`
    import {setProseArt} from './ui/prose/media.mjs'
    setProseArt({url:path=>path.endsWith('/cloud.webp')?${JSON.stringify(cloud)}:'data:,'})
    const store=new Map()
    window.trialStore={getItem:k=>store.get(k),setItem:(k,v)=>store.set(k,v),removeItem:k=>store.delete(k)}
    await (${setup.toString().replaceAll("import('/","import('./")})(${JSON.stringify(practice)},true)`
  const bundle=await build({stdin:{contents,resolveDir:root},format:'esm',bundle:true,minify:true,
    define:{localStorage:'window.trialStore'},write:false})
  const css=readFileSync(join(root,'style.css'),'utf8').replace(/@import url\("(.+?)"\);/g,(_,file)=>readFileSync(join(root,file),'utf8'))
  const html=host.replace('<link rel="stylesheet" href="/style.css">',()=>'<style>'+css+'</style>')
    .replace('</html>',()=>'<script type="module">'+bundle.outputFiles[0].text+'</script></html>')
  const file=join(shots,'正文与快速回复.html')
  writeFileSync(file,html)
  return file
}

const browser=await chromium.launch({channel:'msedge',headless:true})
try{
  const page=await browser.newPage({viewport:{width:980,height:920},reducedMotion:'reduce',colorScheme:'light'})
  page.setDefaultTimeout(5500)
  const errors=[]
  page.on('pageerror',e=>{errors.push(e.message);console.warn(e.stack?.slice(0,300))})
  await page.route('**/*',r=>{
    const url=new URL(r.request().url())
    if(url.origin!=='http://localhost')return r.abort()
    const name=decodeURIComponent(url.pathname.slice(1))
    if(!name)return r.fulfill({contentType:'text/html',body:host})
    const file=media.get(name)||resolve(root,name)
    if((!media.has(name)&&!file.startsWith(root+sep))||!existsSync(file)){errors.push(name);return r.abort()}
    return r.fulfill({path:file,...(name.endsWith('.mjs')?{contentType:'text/javascript'}:{})})
  })
  await page.goto('http://localhost/')
  await page.evaluate(setup,practice)
  const $=s=>page.locator(s),click=s=>$(s).click()
  const shot=async name=>{
    if(!shots)return
    await page.mouse.move(0,0)
    await page.evaluate(()=>document.fonts.ready)
    await page.screenshot({path:join(shots,name+'.png')})
  }
  const card=$('#chat .remake-event[data-event="cultivation"]')
  await card.waitFor()
  await page.evaluate(()=>test.card=test.floor.querySelector('.remake-event'))
  await shot('正文日间')
  await click('#remake_d_tutorial')
  assert.equal(await page.evaluate(()=>test.tutorial),1)
  await $('#remake_d_reading').press('Enter')
  await $('#cr-font').selectOption('kai')
  await click('#cr-larger')
  await click('#remake_d_theme')
  assert.equal(await page.evaluate(()=>RemakeTheme.dark),true)
  assert.deepEqual(await page.evaluate(()=>[...document.querySelectorAll('.mes_text')].map(n=>getComputedStyle(n).fontSize)),['18px','18px','18px'])
  assert.equal(await page.evaluate(()=>test.card===test.floor.querySelector('.remake-event')&&test.status.parentNode===test.floor),true)
  await shot('正文夜间')
  await page.keyboard.press('Escape')
  assert.equal(await page.evaluate(()=>document.activeElement.id),'remake_d_reading')
  await click('#remake_d_theme')
  const input=$('#send_textarea')
  await input.fill('先向师尊行礼。')
  await click('#remake_d_quick')
  const button=name=>$('#cr-quick').getByRole('button',{name,exact:true})
  const tabs=$('.cr-groups [role=tab]')
  await tabs.first().waitFor()
  assert.equal(await tabs.count(),11)
  assert.equal(await $('.cr-groups svg[aria-hidden=true]').count(),11)
  assert.equal(await $('.cr-list .cr-fill').count(),20)
  const selected=()=>$('.cr-groups [aria-selected=true]').innerText()
  await shot('分组日间')
  await button('秘境').click()
  assert.equal(await tabs.count(),9)
  await tabs.first().press('ArrowRight')
  assert.equal(await selected(),'草木灵植')
  assert.equal(await $('.cr-list .cr-fill').count(),10)
  await click('#remake_d_theme')
  await shot('分组夜间')
  await button('日常').click()
  await click('#remake_d_theme')
  assert.equal(await selected(),'修行')
  assert.equal(await input.inputValue(),'先向师尊行礼。')
  await button('指定人物').click()
  assert.doesNotMatch(await $('#cr-quick').textContent(),/隐名/)
  assert.equal(await $('.cr-player strong').innerText(),'沈青舟')
  await page.getByLabel('人物二',{exact:true}).selectOption('云鹤真人')
  await button('清空').click()
  assert.equal(await page.getByLabel('人物二',{exact:true}).inputValue(),'')
  await page.getByLabel('人物一',{exact:true}).selectOption('云鹤真人')
  assert.match(await button('师尊亲自传功').getAttribute('title'),/云鹤真人/)
  await button('师尊亲自传功').click()
  const draft=await input.inputValue()
  assert.match(draft,/^先向师尊行礼。\n让云鹤真人/)
  assert.deepEqual(await page.evaluate(()=>[test.events,test.sent.length,JSON.stringify(test.chat)===test.initial]),[2,0,true])
  await shot('快速回复')
  for(const width of [960,780,610,480,360,320]){
    await page.setViewportSize({width,height:800})
    const overflow=await page.evaluate(()=>['#remake_plan_d_bar','.cr-toolbar','.cr-replies','.cr-list','#chat'].map(s=>{
      const n=document.querySelector(s)
      return n.scrollWidth-n.clientWidth
    }))
    assert.ok(overflow.every(n=>n<=1),width+' px 溢出 '+overflow)
    if(width===360)await shot('窄屏')
  }
  await tabs.first().press('End')
  assert.equal(await selected(),'修罗场')
  assert.ok(await $('.cr-groups').evaluate(n=>n.scrollLeft>0&&n.lastChild.getBoundingClientRect().right<=n.getBoundingClientRect().right+1))
  await tabs.last().press('Home')
  assert.equal(await selected(),'修行')
  assert.equal(await input.inputValue(),draft)
  await page.evaluate(()=>test.swipe(1))
  await card.waitFor({state:'detached'})
  assert.doesNotMatch(await $('#cr-quick').textContent(),/云鹤真人/)
  assert.match(await $('#cr-quick').textContent(),/守山人/)
  await page.evaluate(()=>test.swipe(0))
  await card.waitFor()
  assert.equal(await card.count(),1)
  await button('自定').click()
  await page.getByLabel('回复内容').fill('我先休息。\n再去寻师尊。')
  await page.getByLabel('回复内容').press('Enter')
  assert.equal(await page.evaluate(()=>test.sent.length),0)
  await button('填入').click()
  const next=draft+'\n我先休息。\n再去寻师尊。'
  assert.equal(await input.inputValue(),next)
  await page.evaluate(()=>{test.readOnly=true;test.refresh()})
  assert.match(await $('#cr-quick').innerText(),/只读/)
  await page.evaluate(()=>{test.readOnly=false;test.refresh()})
  await page.evaluate(()=>{test.chat[2].mes+='已编辑';test.bus.emit('MESSAGE_EDITED',2)})
  assert.match(await $('#cr-quick').innerText(),/正文不符/)
  await page.evaluate(()=>{test.chat[2].mes=test.chat[2].swipes[0];test.bus.emit('MESSAGE_EDITED',2)})
  assert.equal(await input.inputValue(),next)
  await click('#remake_d_quick')
  await click('#remake_d_run_btn')
  assert.deepEqual(await page.evaluate(()=>test.sent),[next])
  await page.evaluate(()=>{
    const stream=document.createElement('article')
    stream.className='mes'
    stream.setAttribute('mesid','3')
    document.querySelector('#chat').append(stream)
    stream.innerHTML='<div class="mes_text"><p>山</p></div>'
    stream.firstChild.innerHTML='<p>山中雾散。</p>'
    test.stream=stream
    test.bus.emit('MORE_MESSAGES_LOADED')
  })
  assert.equal(await $('.mes[mesid="3"] .mes_text').innerText(),'山中雾散。')
  const size=()=>page.evaluate(()=>getComputedStyle(test.stream.firstChild).fontSize)
  assert.equal(await size(),'18px')
  await page.evaluate(()=>test.stream.setAttribute('is_system','true'))
  assert.notEqual(await size(),'18px')
  await page.evaluate(()=>{test.stream.removeAttribute('is_system');test.stream.firstChild.innerHTML='<textarea class="edit_textarea"></textarea>'})
  assert.notEqual(await size(),'18px')
  await page.evaluate(()=>{test.ctx.groupId='other';test.bus.emit('CHAT_CHANGED')})
  assert.equal(await $('#remake_plan_d_bar').isVisible(),false)
  assert.equal(await $('#chat').getAttribute('data-remake-reader'),null)
  assert.equal(await page.evaluate(()=>JSON.stringify(test.chat)===test.initial),true)
  if(exporting){
    const file=await exportPage()
    const trial=await browser.newPage()
    trial.setDefaultTimeout(6000)
    trial.on('pageerror',e=>errors.push(e.message))
    await trial.route(/^https?:/,r=>{errors.push('试阅请求外部资源');return r.abort()})
    await trial.goto(pathToFileURL(file).href)
    await trial.locator('.remake-event[data-event="cultivation"]').waitFor()
    await trial.click('#remake_d_quick')
    await trial.getByRole('button',{name:'师尊亲自传功'}).click()
    assert.match(await trial.inputValue('#send_textarea'),/让师尊/)
    await trial.click('#remake_d_tutorial')
    assert.match(await trial.innerText('#remake_d_status_text'),/已触发教程入口/)
    console.log(file)
  }
  assert.deepEqual(errors,[])
  console.log('输入草稿、教程事件、人物称呼与候选、日夜字号、旧楼与流式替换、系统楼和编辑态隔离、六档宽度通过')
}finally{await browser.close()}
