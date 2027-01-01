// 离线模拟楼层事件。复用 check-folio 的 Playwright 环境，所有请求均从工作树读取。
import assert from 'node:assert/strict'
import {existsSync} from 'node:fs'
import {fileURLToPath} from 'node:url'
import {join,resolve} from 'node:path'
import {data,relicFloors} from './folio-relic-cases.mjs'

const {chromium}=await import(process.env.REMAKE_PLAYWRIGHT||'../map/node_modules/playwright-core/index.mjs')
const root=fileURLToPath(new URL('../',import.meta.url))
const screenshots=process.env.REMAKE_RELIC_SHOTS
const chat=relicFloors(),errors=[]
const cases=[
  ['问心蛊','未结契','本世尚可施蛊一次'],['问心蛊','已结契','不能再次施蛊'],
  ['两仪合道炉','常驻','词条预算增加五成'],['魔戒','常驻','隐匿判定必定成功'],
  ['平然立场','战外生效','仅影响战外剧情'],['平然立场','战时暂停','战后自动恢复'],
  ['无灵宝','未携带','本世未选择天地灵宝']
]
const browser=await chromium.launch({channel:'msedge',headless:true})
try{
  const page=await browser.newPage({viewport:{width:912,height:950},reducedMotion:'reduce',hasTouch:true})
  page.setDefaultTimeout(6000)
  page.on('pageerror',e=>errors.push(e.message))
  page.on('console',msg=>{if(['warning','error'].includes(msg.type()))errors.push(msg.text().slice(0,180))})
  await page.route('**/*',async route=>{
    const url=new URL(route.request().url())
    if(url.origin!=='http://test.local'){errors.push(url.origin);return route.abort()}
    if(url.pathname==='/')return route.fulfill({contentType:'text/html',body:'<!doctype html><meta charset=utf-8><div id=chat></div><textarea id=send_textarea>草稿保留</textarea>'})
    const file=resolve(root,decodeURIComponent(url.pathname.slice(1)))
    if(!file.startsWith(root)||!existsSync(file)){errors.push(file);return route.abort()}
    return route.fulfill({path:file,...(/\.m?js$/.test(file)&&{contentType:'text/javascript'})})
  })
  await page.goto('http://test.local/')
  await page.evaluate(async({chat,data})=>{
    const {mountStatus}=await import('/extension/cultivation-remake/ui/status/index.mjs')
    const events={},handlers={}
    for(const name of ['MESSAGE_SWIPED','CHAT_CHANGED'])events[name]=name
    const st={chat,event_types:events,eventSource:{on:(name,fn)=>{handlers[name]=fn}}}
    const writes=[],initial=JSON.stringify(chat)
    let bound=true
    window.SillyTavern={getContext:()=>({getCurrentChatId:()=>'test'})}
    const forbid=()=>{writes.push(1);throw Error('试阅触发写入')}
    const controller={isRunning:()=>false,hasPendingDraft:()=>false,setFolio:forbid,setNpcFollow:forbid,
      previewFolioDelete:forbid,deleteFolio:forbid}
    document.getElementById('chat').innerHTML=[0,2].map(i=>'<div class="mes" mesid="'+i+'"><div class="mes_text"></div></div>').join('')
    mountStatus({st,controller,loadStatic:async()=>data,bound:()=>bound})
    window.choose=i=>{chat[2].swipe_id=i;handlers.MESSAGE_SWIPED()}
    window.exitChat=()=>{bound=false;handlers.CHAT_CHANGED()}
    window.result=()=>({writes,unchanged:JSON.stringify(chat)===initial,input:document.getElementById('send_textarea').value})
  },{chat,data})
  const panel=(i=2)=>page.locator('[mesid="'+i+'"] iframe')
  const frame=(i=2)=>panel(i).contentFrame()
  const key=(k,i)=>frame(i).locator('[data-key="'+k+'"]').first()
  const entry=(i=2)=>key('inspect:天地灵宝',i)
  const active=(i=2)=>frame(i).locator('#inspect[open][data-mode="天地灵宝"]')
  const capture=async name=>{
    if(screenshots)await panel().screenshot({path:join(screenshots,name+'.png')})
  }
  async function show(swipe){
    await page.evaluate(i=>window.choose(i),swipe)
    const [name,status]=cases[swipe]
    const title=swipe===6?status:name+' · '+status
    await frame().locator('.relicEntry[title="'+title+'"]').waitFor()
    assert.equal(await active().count(),0)
    assert.equal(await frame().locator('.conditionBar [data-kind="天地灵宝"]').count(),0)
  }
  async function inspect(swipe,how='click',i=2){
    const [name,status,effect]=cases[swipe],button=entry(i),dialog=active(i)
    if(how==='keyboard')await button.press('Enter')
    else if(how==='tap')await button.tap()
    else await button.click()
    await dialog.waitFor()
    assert.equal(await dialog.locator('h3').innerText(),name)
    assert.equal(await dialog.locator('.relicStatus').innerText(),status)
    assert.ok((await dialog.locator('.relicText').innerText()).includes(effect))
    assert.equal(await dialog.locator('button,input,select,textarea,a').count(),1)
    assert.equal(await dialog.locator('button').getAttribute('data-key'),'dismiss')
    const result=await dialog.evaluate(async d=>{
      const $=s=>d.querySelector(s),img=$('.relicPlate img'),icon=document.querySelector('.relicEntry img')
      await Promise.all([img.decode(),icon.decode()])
      const rect=d.getBoundingClientRect(),content=$('.relicContents')
      const close=$('button').getBoundingClientRect()
      content.scrollTop=content.scrollHeight
      const visible=$('.relicNote').getBoundingClientRect().bottom<=rect.bottom+1
      content.scrollTop=0
      return {width:innerWidth,picture:img.naturalWidth,custom:icon.dataset.form.startsWith('custom-'),
        fits:visible&&rect.x>=0&&rect.y>=0&&rect.right<=innerWidth+1&&rect.bottom<=innerHeight+1&&
          close.right<=rect.right+1&&content.scrollWidth<=content.clientWidth+1&&d.scrollWidth<=d.clientWidth+1}
    })
    assert.equal(result.picture,result.width<=640&&swipe!==3?1672:1122)
    assert.ok(result.fits&&result.custom,JSON.stringify({name,...result}))
  }
  async function close(how='click',i=2){
    if(how==='escape')await page.keyboard.press('Escape')
    else if(how==='outside')await frame(i).locator('body').evaluate(el=>{
      const d=el.querySelector('#inspect')
      d.dispatchEvent(new MouseEvent('click',{bubbles:true,clientX:1,clientY:1}))
    })
    else await key('dismiss',i).click()
    await active(i).waitFor({state:'hidden'})
    assert.ok(await entry(i).evaluate(el=>document.activeElement===el))
  }
  await show(0)
  await capture('桌面入口')
  await inspect(0,'keyboard')
  await capture('未结契')
  await close('escape')
  await inspect(0)
  // 在详情仍打开时切同一楼的另一个候选，旧 iframe 与旧弹窗一同退出。
  await show(1)
  await inspect(1)
  await close('outside')
  await inspect(1)
  await capture('已结契')
  await show(0)
  await inspect(0)
  await close()
  await key('local',0).click()
  await frame(0).locator('.relicEntry[title="未携带"]').waitFor()
  await inspect(6,'click',0)
  await close('click',0)
  await key('live',0).click()
  await frame(0).locator('.relicEntry[title="问心蛊 · 未结契"]').waitFor()
  await inspect(0,'click',0)
  await close('click',0)
  await key('fold',0).click()
  await panel(0).waitFor({state:'detached'})
  // 切换主题时保留正在读的详情，其余原生按钮仍可用。
  await inspect(0)
  await page.evaluate(()=>RemakeTheme.set('dark'))
  assert.equal(await frame().locator('html').getAttribute('data-theme'),'night')
  await close()
  await key('night').click()
  await key('inspect:五维').click()
  await key('dismiss').click()
  await key('sheet:行囊').click()
  assert.equal(await entry().count(),0)
  await key('sheet:详情').click()
  await key('group:在场').click()
  await frame().locator('.personEntry').first().click()
  assert.equal(await entry().count(),0)
  await key('group:主角').click()
  await key('edit').click()
  const trash=frame().locator('.trashOpen')
  if(await trash.count()){
    await trash.click()
    const deletion=frame().locator('#folioDelete')
    for(const kind of ['npc','item','equip','beast','puppet']){
      await deletion.locator('[data-type="'+kind+'"]').click()
      assert.doesNotMatch(await deletion.locator('.deleteBody').innerText(),/问心蛊|天地灵宝/)
    }
    await deletion.locator('[data-delete=close]').click()
    console.log('已检查批量删除五类实际列表')
  }
  await key('dismiss').click()
  for(const width of [912,685,390,320,248]){
    await page.setViewportSize({width,height:950})
    for(const theme of ['light','dark']){
      await page.evaluate(value=>RemakeTheme.set(value),theme)
      for(const i of cases.keys()){
        await show(i)
        assert.ok(await entry().evaluate(el=>{
          const rect=el.getBoundingClientRect(),bar=el.previousElementSibling?.getBoundingClientRect()
          return (!bar||bar.right<=rect.x)&&rect.right<=innerWidth&&rect.left>=0&&
            document.elementFromPoint(rect.x+rect.width/2,rect.y+rect.height/2)?.closest('button')===el
        }),'入口与状态重叠 '+width)
        if(i===2&&theme==='light'){
          await key('condition:0').click()
          await frame().locator('#effectReading:not([hidden])').waitFor()
          await key('hideEffect').click()
          await key('slide:next').click()
          if(width===390)await capture('手机近况翻页')
        }
        if(width===390&&theme==='dark'&&i===6)await capture('手机白羽入口')
        await inspect(i,width===390?'tap':'click')
        if(width===390&&theme==='dark'&&[2,3,5,6].includes(i))await capture('手机'+cases[i][0])
        if(width===320&&theme==='light'&&i===2)await capture('小屏合道炉')
        await close()
      }
    }
  }
  await show(0)
  await key('fold').click()
  await page.locator('[mesid="2"] button.remake-floor-status').click()
  await inspect(0)
  await page.evaluate(()=>window.exitChat())
  await page.waitForFunction(()=>!document.querySelector('.remake-floor-status'))
  assert.equal(await page.locator('iframe,[popover]').count(),0)
  assert.deepEqual(await page.evaluate(()=>window.result()),{unchanged:true,writes:[],input:'草稿保留'})
  assert.deepEqual(errors,[])
  console.log('楼层实装通过，同楼候选往返、旧档、七状态 × 五种列宽 × 日夜、关闭与退出，无变量或草稿写入')
}finally{
  if(errors.length)console.error(errors.slice(0,5))
  await browser.close()
}
