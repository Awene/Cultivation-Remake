// 离线验收正文第二批。可传入已打包的扩展目录和截图目录，不打开酒馆或读取聊天。
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {runInNewContext} from 'node:vm'
import {fileURLToPath} from 'node:url'
import {resolve,sep,join} from 'node:path'
import {chromium} from '../map/node_modules/playwright-core/index.mjs'
import {session,samples} from './prose-fixture.mjs'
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
const panels={start:sample(1),end:sample(3),rumor:sample(4),cutaways:sample(5)}
for(const k of [2,12,15,16,19,20,28,29,30,32,46])panels[k]=sample(k)
const {feed,teaching}=samples()
panels[41]=feed
panels[42]=teaching
panels[11]={type:'battle',title:'雪谷交锋',summary:'已结束',rounds:['一回合'],loot:sample(11)}
panels[50]=sample(28)
panels[50].data.条目=[1,2].map(i=>({...panels[28].data.条目[0],ref:'展同名-'+i,报价:i*15,意图:'购买'}))
panels[51]=sample(12)
panels[51].data.标题='历练 · 雪谷断桥 · 已结清'
panels[51].data.变化.push('委托奖励获得「归雪剑」','灵石 +25，余额 9832')
panels[52]=sample(29)
panels[52].data.变化=['灵石 -3，余额 9829']
panels[49]={type:'medicine',data:{标题:'服用修为丹',变化:['聚灵丹 × 2，剩余 3 枚','修为 +4 个百分点','筑基中期 · 进度 30% · 丹毒 100 · 天谴 0']}}
panels.end.data.变化.push('委托「旧城问剑」逾期，未发奖。')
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
    const {eventState,restoreEvents,refreshOffers}=await import('/ui/prose/present.mjs')
    const el=document.querySelector('.mes_text'),loot=data[11].loot
    const original=JSON.stringify(data)
    const [世界,节点,具体地点]=JSON.parse(loot.地点)
    const save={地点:{世界,节点,具体地点},展示已取:{[loot.条目[6].ref]:1}}
    const recent=[loot,data[28],data[50]]
    const update=(refs=recent,state=save)=>refreshOffers(el,refs,state)
    const prose='雪中。'+Object.keys(data).filter(k=>/^\d+$/.test(k)).map(k=>'<panel id="'+k+'"/>').join('')
    const mount=()=>{render(el,prose,'测试',0,data);paintGrowthPortraits(el,slot);update()}
    window.fixture={el,mount,update,save,recent,original,data,eventState,restoreEvents,render}
    RemakeTheme.set('light')
    mount()
  },{data:panels,slot:{stat_data:session().exportRecoveryDraft().stagedSave}})
  page.setDefaultTimeout(4000)
  const evt=k=>page.locator('.remake-event[data-event="'+k+'"]')
  const kinds=await page.locator('.remake-event').evaluateAll(all=>all.map(h=>h.dataset.event))
  console.log(kinds.join(' '),issues)
  assert.deepEqual(kinds,['start','scene','battle','spoils','quest','breakthrough','cultivation','marrow','dual','market',
    'bill','changes','repair','feed','teach','spirit','medicine','market','book'])
  assert.match(await evt('medicine').locator('.paper').innerText(),/丹毒已满/)
  await evt('marrow').getByText('服后状态').click()
  assert.match(await evt('marrow').locator('.state').innerText(),/丹毒 0/)
  assert.equal(await evt('battle').locator('.fight.legacy').count(),1)
  assert.equal(await evt('battle').locator('pre.source').textContent(),'一回合')
  assert.equal(await page.locator('.remake-battle-panel').count(),0)
  assert.equal(await page.locator('.remake-time-panel,[data-remake-placement]').count(),0)
  assert.equal(await evt('dual').locator('.cv-row').count(),2)
  for(const kind of ['breakthrough','cultivation','medicine'])assert.match(await evt(kind).locator('.cv-avatar img').getAttribute('src'),/hero-human-m.webp$/)
  assert.deepEqual(await evt('dual').locator('.cv-avatar img').evaluateAll(imgs=>imgs.map(i=>i.src.split('/').pop())),['hero-human-m.webp','han.png'])
  assert.equal(await evt('feed').locator('.cv-avatar').count(),0)
  for(const kind of ['feed','teach']){
    const face=evt(kind).getByRole('button',{name:'查看乘风立绘'})
    assert.match(await face.locator('img').first().getAttribute('src'),/crow\.webp$/)
  }
  assert.equal(await evt('repair').locator('.repairRow').count(),3)
  assert.match(await evt('breakthrough').locator('.paper').innerText(),/五维点数待分配/)
  assert.doesNotMatch(await evt('spirit').locator('.paper').innerText(),/武器一/)
  const book=evt('book'),loot=evt('spoils'),market=evt('market').last(),solo=evt('market').first()
  const input=page.locator('#send_textarea')
  await book.locator('[data-page=report]').click()
  assert.match(await book.locator('#ledgerTotals').innerText(),/\+22/)
  await book.locator('#turnLedger').click()
  assert.equal(await book.locator('#ledgerRows tbody tr').count(),2)
  await loot.locator('[data-slot="7"]').click()
  const qty=loot.locator('[type=number]')
  assert.equal(await qty.getAttribute('max'),'3')
  await qty.fill('2')
  await loot.getByRole('button',{name:'选入清单'}).click()
  await loot.locator('[data-choice="2"]').check()
  assert.equal(await input.inputValue(),'保留草稿')
  await loot.locator('.actions .confirm').click()
  const sentence=await input.inputValue()
  assert.match(sentence,/^保留草稿\n我要搜刮战场，.*【搜刮 [0-9a-f]{16} 2x15590,7x2】$/)
  await loot.locator('[data-choice="2"]').uncheck()
  assert.equal(await input.inputValue(),sentence)
  await loot.locator('.actions .confirm').click()
  assert.match(await input.inputValue(),/^保留草稿\n我要搜刮战场，.*【搜刮 [0-9a-f]{16} 7x2】$/)
  await loot.getByText('撤回意向').click()
  assert.equal(await input.inputValue(),'保留草稿')
  await solo.getByText('填写询问意向').click()
  assert.match(await input.inputValue(),/询问「青芝叶」的详情【展示 /)
  await solo.getByText('撤回意向').click()
  await market.locator('[data-choice="2"]').check()
  await market.locator('[data-slot="1"]').click()
  await market.locator('input[type=number]').fill('2')
  await market.getByText('选入清单').click()
  assert.match(await market.locator('summary').innerText(),/150 灵石/)
  assert.equal(await input.inputValue(),'保留草稿')
  await market.locator('.actions .confirm').click()
  const edited=(await input.inputValue()).replace('我想','我还想')
  await input.fill(edited)
  await market.getByText('撤回意向').click()
  assert.equal(await input.inputValue(),edited.split('\n').slice(0,2).join('\n'))
  await page.evaluate(()=>{
    const {el,eventState,restoreEvents,mount}=fixture
    const saved=eventState(el)
    mount()
    restoreEvents(el,saved)
  })
  assert.equal(await loot.locator('input[type=number]').inputValue(),'2')
  assert.ok(await book.locator('#ledgerRows').isVisible())
  assert.ok(await evt('marrow').locator('.state').isVisible())
  for(const [width,dark] of [[960,false],[375,true],[320,false]]){
    await page.setViewportSize({width,height:800})
    await page.evaluate(async night=>{
      document.body.classList.toggle('dark',night)
      RemakeTheme.set(night?'dark':'light')
      await document.fonts.ready
      await Promise.all([...document.querySelectorAll('.remake-event')].flatMap(h=>[...h.shadowRoot.querySelectorAll('img')].map(img=>img.decode())))
    },dark)
    if(!dark){
      const surfaces=await page.locator('.selection').evaluateAll(cards=>cards.map(card=>{
        const style=getComputedStyle(card)
        return style.getPropertyValue('--sheet').trim()
      }))
      assert.deepEqual(surfaces,['#fbfbfc','#fbfbfc','#fbfbfc'])
      assert.equal(await evt('quest').locator('.scrollPaper').evaluate(el=>getComputedStyle(el).getPropertyValue('--silk').trim()),'#fcf7eb')
    }
    if(shots)await page.screenshot({path:join(shots,'第二批-'+width+'.png'),fullPage:true})
    const overflow=await page.locator('.remake-event').evaluateAll(hosts=>hosts.flatMap(h=>{
      const p=h.shadowRoot.querySelector('.paper')
      return p.scrollWidth>p.clientWidth+1||p.offsetHeight<20?[[h.dataset.event,p.clientWidth,p.scrollWidth,p.offsetHeight]]:[]
    }))
    console.log(width,JSON.stringify(overflow))
    assert.deepEqual(overflow,[])
    assert.equal(await page.locator('.paper[data-theme='+(dark?'night':'day')+']').count(),kinds.length)
  }
  await page.evaluate(()=>fixture.update([],{}))
  assert.equal(await loot.locator('[type=checkbox]').count(),0)
  assert.equal(await market.locator('[type=checkbox]').count(),0)
  assert.match(await solo.locator('.paper').innerText(),/仅供回看/)
  await page.evaluate(()=>fixture.update([],{保留展示:{x:fixture.data[28].data.条目[0]}}))
  assert.ok(await solo.getByText('填写询问意向').isVisible())
  await page.evaluate(()=>{
    const {el,update,save,original,data,render}=fixture
    if(original!==JSON.stringify(data))throw Error('候选被改动')
    const battle=structuredClone(data[11])
    const rows=battle.loot.条目
    battle.loot.条目=Array.from({length:65},(_,i)=>({...rows[i%7],ref:'loot-'+i,称呼:i>=30?'山匪':'厉无常'}))
    render(el,'<panel id="1"/><panel id="2"/>','测试',0,{start:data.start,1:data[2],2:battle})
    update([battle.loot],save)
  })
  assert.equal(await evt('start').count(),0)
  assert.equal(await loot.locator('[data-slot]').count(),30)
  await loot.locator('[data-choice="1"]').check()
  await loot.getByText('下一页').click()
  await loot.locator('[data-choice="31"]').check()
  await loot.getByLabel('全部原主').selectOption('山匪')
  await loot.locator('input[type=search]').fill('沧浪')
  await loot.getByText('全选匹配').click()
  await loot.locator('.actions .confirm').click()
  assert.match(await input.inputValue(),/ 1x1,31x1,35x4,42x4,49x4,56x4,63x4】$/)
  // 与独立试阅共用五份回执，在正文的 ShadowRoot 内检查图案、动效和旧楼降级。
  const samplesWindow={}
  runInNewContext(readFileSync(join(here,'art/洗髓丹/样例.js'),'utf8'),{window:samplesWindow})
  const effects={bone:'marrowRise',mind:'marrowPages',breath:'marrowGather',speed:'marrowWing',soul:'marrowFlower'}
  const receipts=[...Object.keys(effects),'old'].map(k=>samplesWindow.MarrowSamples[k].panel)
  await page.evaluate(rows=>{
    const {el,render}=fixture
    const text=rows.map((_,i)=>'<panel id="'+(i+1)+'"/>').join('')
    render(el,text,'测试',0,Object.fromEntries(rows.map((row,i)=>[i+1,{...row,id:String(i+1)}])))
  },receipts)
  const cards=evt('marrow').locator('.marrow')
  assert.equal(await cards.count(),6)
  assert.equal(await cards.evaluateAll(all=>all.flatMap(c=>c.getAnimations({subtree:true})).length),0)
  assert.equal(await cards.last().locator('.medallion').count(),0)
  assert.ok((await cards.last().innerText()).includes(receipts.at(-1).data.变化[0]))
  await page.emulateMedia({reducedMotion:'no-preference'})
  await cards.evaluateAll(all=>all.forEach(c=>c.getAnimations({subtree:true}).forEach(a=>a.pause())))
  for(const [i,[aspect,effect]] of Object.entries(effects).entries()){
    const card=cards.nth(i)
    const [,dim,after,gain]=/^(\S+) \d+ → (\d+)（\+(\d+)）/.exec(receipts[i].data.变化[1])
    assert.equal(await card.getAttribute('data-aspect'),aspect)
    assert.equal(await card.locator('.medallion').getAttribute('aria-label'),dim)
    assert.equal(await card.locator('.current').textContent(),after)
    assert.equal(await card.locator('.beads i.lit').count(),Number(gain))
    assert.ok(await card.locator('.marrow-scene').evaluate((svg,name)=>
      svg.getAnimations({subtree:true}).some(a=>a.animationName===name),effect),dim+'正文缺少动效')
  }
  assert.deepEqual(issues,[])
  console.log('PASS 第二批 15 项、输入草稿、分支时效、回收还原、跨页筛选、日夜窄屏及洗髓五维动效')
}finally{await browser.close()}
