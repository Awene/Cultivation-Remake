// 离线验收正文第一批。可传入已打包的扩展目录和截图目录，不打开酒馆或读取聊天。
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {fileURLToPath} from 'node:url'
import {resolve,sep,join} from 'node:path'
import {chromium} from '../map/node_modules/playwright-core/index.mjs'
import {session} from './prose-fixture.mjs'
import {painting} from './cultivation-remake/ui/opening/paintings.mjs'
import {prosePaintings} from './cultivation-remake/ui/prose/media.mjs'

const here=fileURLToPath(new URL('.',import.meta.url))
const base=resolve(process.argv[2]||join(here,'cultivation-remake'))
const shots=process.argv[3]
const index=readFileSync(join(here,'../doc/变量/正文面板与MVU取数索引.md'),'utf8')
const sample=(n,i=0)=>{
  const section=index.split('<a id="p'+String(n).padStart(2,'0')+'"></a>')[1].split('<a id=')[0]
  return JSON.parse([...section.matchAll(/\x60{3}json\s*([^]*?)\x60{3}/g)][i][1])
}
const panels={end:sample(3),rumor:sample(4),cutaways:sample(5),reincarnation:sample(47)}
for(const k of [13,14,17,18,21,22,23,24,25,26,27,31,33,36,37,43,45])panels[k]=sample(k)
panels.end.data.变化.push('委托「旧城问剑」逾期，未发奖。','气血 +4')
panels.cutaways.cards.push({...panels.cutaways.cards[0],label:'药铺掌柜',text:'旧炉熄了火。'.repeat(95)})
panels[51]=sample(21,1)
panels[52]=sample(22,1)
panels[53]=sample(24)
panels[53].data.变化=['青山剑诀 · 筑基天品','掌握功法「青山剑诀」','御物 +33（4 → 37）']
panels[54]={type:'scene',data:{标题:'灵兽化形',变化:['灵兽「月照貂」已永久化形为云微，此后以独立人物行动。']}}
const browser=await chromium.launch({channel:'msedge',headless:true})
try{
  const page=await browser.newPage({viewport:{width:960,height:800},reducedMotion:'reduce'})
  const issues=[]
  page.on('pageerror',e=>issues.push(e.message))
  page.on('console',m=>{if(['warning','error'].includes(m.type()))issues.push(m.text().slice(0,170))})
  await page.route('**/*',async route=>{
    const url=new URL(route.request().url())
    if(url.origin!=='http://localhost')return route.abort()
    const path=decodeURIComponent(url.pathname.slice(1))
    if(!path)return route.fulfill({contentType:'text/html',body:'<!doctype html><html lang="zh"><meta charset="utf-8"><link rel="stylesheet" href="style.css"><style>body{margin:0;background:#ebedf1}body.dark{background:#192333}.mes_text{padding:0 12px 1px;white-space:pre-wrap;max-width:960px;margin:auto}</style><div class="mes_text"></div><textarea id="send_textarea">保留草稿</textarea></html>'})
    let file=resolve(base,path)
    if(!file.startsWith(base+sep))return route.abort()
    if(!process.argv[2]){
      const match=path.match(/^ui\/prose\/media\/([a-z0-9-]+)\.(?:png|webp)$/)
      const opening=path.match(/^ui\/opening\/media\/(hero-[a-z-]+|cloud)\.webp$/)
      const asset=match?prosePaintings[match[1]]:opening&&painting[opening[1]]
      if(asset)file=join(here,'./art',asset)
    }
    return route.fulfill({path:file,...(path.endsWith('.mjs')?{contentType:'text/javascript'}:{})})
  })
  await page.goto('http://localhost/')
  await page.evaluate(async({data,slot})=>{
    const {paintGrowthPortraits}=await import('/ui/prose/growth-portraits.mjs')
    const {renderProseWithBattlePanels:render}=await import('/src/host-tt.mjs')
    const {eventState,restoreEvents}=await import('/ui/prose/present.mjs')
    const el=document.querySelector('.mes_text')
    const original=JSON.stringify(data)
    const prose=Object.keys(data).filter(k=>/^\d+$/.test(k)).map(k=>'<panel id="'+k+'"/>').join('')
    const mount=()=>{
      render(el,prose+'<panel id="13"/>','测试',0,data,text=>text.trim().replace(/\n+/g,''))
      paintGrowthPortraits(el,slot)
      if(JSON.stringify(data)!==original)throw Error('修改了候选数据')
    }
    window.fixture={el,mount,eventState,restoreEvents,render}
    RemakeTheme.set('light')
    mount()
  },{data:panels,slot:{stat_data:session().exportRecoveryDraft().stagedSave}})
  const evt=k=>page.locator('.remake-event[data-event="'+k+'"]')
  const book=evt('book')
  const portraits=await evt('transfer').locator('.cv-avatar img').evaluateAll(imgs=>imgs.map(i=>i.src.split('/').pop()))
  assert.deepEqual(portraits,['han.png','hero-human-m.webp','li.png','hero-human-m.webp'])
  const cardKinds=await page.locator('.remake-event').evaluateAll(hosts=>hosts.map(h=>h.dataset.event))
  console.log(cardKinds.join(' '))
  if(issues.length)console.log(issues)
  assert.deepEqual(cardKinds,['check','field','transfer','retrain','physique','study','training','scribe','loot','transform','transfer','retrain','study','transform','book'])
  assert.equal(await page.locator('.remake-time-panel,[data-remake-placement]').count(),0)
  await book.locator('[data-page=expired]').click()
  assert.equal(await book.locator('#expired li').count(),2)
  await book.locator('[data-page=news]').click()
  assert.match(await book.locator('#account').innerText(),/行商/)
  assert.equal(await book.locator('#expired').isVisible(),false)
  await page.keyboard.press('Escape')
  assert.equal(await book.locator('#news').isVisible(),false)
  await book.locator('[data-page=away]').focus()
  await page.keyboard.press('Enter')
  await book.locator('#next').click()
  assert.equal(await book.locator('#privateStory').innerText(),panels.cutaways.cards[1].text)
  await evt('check').locator('summary').focus()
  await page.keyboard.press('Enter')
  await page.evaluate(()=>{
    const {el,mount,eventState,restoreEvents}=fixture
    const state=eventState(el)
    mount()
    restoreEvents(el,state)
  })
  assert.equal(await evt('check').locator('details[open]').count(),1)
  assert.equal(await book.locator('#privateStory').innerText(),panels.cutaways.cards[1].text)
  const before=await evt('transform').last().locator('img').getAttribute('src')
  await page.evaluate(()=>RemakeIcons.register('灵兽','月照貂','tiger'))
  assert.notEqual(await evt('transform').last().locator('img').getAttribute('src'),before)
  for(const [width,dark] of [[960,false],[375,true],[320,false]]){
    await page.setViewportSize({width,height:800})
    await page.evaluate(async night=>{
      document.body.classList.toggle('dark',night)
      RemakeTheme.set(night?'dark':'light')
      await document.fonts.ready
      await Promise.all([...document.querySelectorAll('.remake-event')].flatMap(h=>[...h.shadowRoot.querySelectorAll('img')].map(img=>img.decode())))
    },dark)
    // 日间的判词、短笺和参悟共用淡墨云山，抄录与传闻各保留原纸。
    const paper=await page.locator('.remake-event').evaluateAll(hosts=>hosts.map(h=>{
      const root=h.shadowRoot,face=root.querySelector('.judgment,.slip,.study,.retrain,.physique,.receipt')
      return [h.dataset.event,face&&getComputedStyle(face).backgroundImage.includes('cloud.webp')]
    }))
    for(const [kind,clouds] of paper){
      if(['check','field','retrain','physique','study','loot'].includes(kind))assert.equal(clouds,!dark,kind+' 正文纸面')
    }
    if(!dark){
      const sheet=el=>getComputedStyle(el).getPropertyValue('--sheet').trim()
      assert.equal(await evt('scribe').locator('.scribe').evaluate(sheet),'#fffaf0')
      assert.equal(await book.locator('#rumor').evaluate(sheet),'#fcf9f0')
    }
    await book.locator('[data-page=news]').click()
    if(shots)await page.screenshot({path:join(shots,'正文-'+width+'.png'),fullPage:true})
    if(shots)await book.screenshot({path:join(shots,'传闻-'+width+'.png')})
    const overflow=await page.locator('.remake-event').evaluateAll(hosts=>hosts.flatMap(h=>{
      const p=h.shadowRoot.querySelector('.paper')
      return p.scrollWidth>p.clientWidth+1||p.offsetHeight<20?[[h.dataset.event,p.clientWidth,p.scrollWidth,p.offsetHeight]]:[]
    }))
    console.log(width,JSON.stringify(overflow))
    assert.deepEqual(overflow,[])
    assert.equal(await page.locator('.paper[data-theme='+(dark?'night':'day')+']').count(),cardKinds.length)
    await book.locator('[data-page=away]').click()
    await book.locator('#next').click()
    assert.ok(await book.locator('#privateStory').isVisible())
    if(shots)await book.screenshot({path:join(shots,'近况-'+width+'.png')})
    assert.equal(await book.evaluate(el=>el.scrollWidth>el.clientWidth+1),false)
  }
  await page.emulateMedia({reducedMotion:'no-preference'})
  await page.evaluate(()=>fixture.mount())
  await page.waitForTimeout(400)
  assert.equal(await book.locator('#finish').isVisible(),true)
  assert.equal(await evt('transform').first().locator('.scroll.play').count(),1)
  await page.evaluate(()=>{
    const {el,render}=fixture
    const old={type:'transfer',data:{标题:'传功结算',变化:['气息已止。<img src=x>']}}
    render(el,'行至此处。<panel id="2"/>','',0,{1:old,2:{type:'scene',data:{标题:'生产工具'}}})
  })
  assert.equal(await page.locator('.mes_text img,.mes_text [data-remake-placement]').count(),0)
  assert.match(await page.locator('.mes_text').innerText(),/气息已止。<img src=x>/)
  assert.doesNotMatch(await page.locator('.mes_text').innerText(),/生产工具/)
  assert.equal(await page.locator('textarea').inputValue(),'保留草稿')
  assert.deepEqual(issues,[])
  console.log('PASS 第一批正文绘制、合卷键盘、回看、补图、日夜与窄屏')
}finally{await browser.close()}
