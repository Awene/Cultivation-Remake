// node extension/check-onboarding.mjs 仅离线无卡入口，不连接酒馆或模型。
import {chromium} from '../map/node_modules/playwright-core/index.mjs'
import assert from 'node:assert/strict'
import {readFileSync,existsSync} from 'node:fs'
import {resolve,sep} from 'node:path'
import {painting} from './cultivation-remake/ui/opening/paintings.mjs'
import {entryTemplate,encodeEntryPng} from './cultivation-remake/src/entry-template.mjs'

const root=resolve('extension/cultivation-remake'),jade=resolve('extension/art',painting.jade)
const browser=await chromium.launch({channel:'msedge',headless:true})
try{
  const context=await browser.newContext({reducedMotion:'reduce',serviceWorkers:'block'})
  const errors=[],external=[],data=[]
  await context.route('**/*',r=>{
    const u=new URL(r.request().url())
    if(u.origin!=='http://localhost'||r.request().method()!=='GET'){external.push(u.origin);return r.abort()}
    const path=decodeURIComponent(u.pathname)
    if(path==='/')return r.fulfill({contentType:'text/html',body:`<!doctype html><html lang="zh-CN"><meta charset="utf-8">
      <link rel="stylesheet" href="/style.css"><div id="extensions_settings"></div>
      <main id="chat"></main><form id="send_form"><textarea id="send_textarea"></textarea></form>
      <div id="sys-settings-button"><button class="drawer-toggle">API</button>
        <div id="rm_api_block" hidden><select id="main_api"></select><select id="connection_profiles"></select></div>
      </div></html>`})
    if(path==='/script.js')return r.fulfill({contentType:'text/javascript',body:`
      export const chat=[],displayVersion="SillyTavern 1.2.3 'private-branch' (fixture)"
      export const event_types=new Proxy({},{get:(_,k)=>k})
      export const eventSource={once(k,f){if(k==='APP_READY')f()},on(){},removeListener(){}}
      export function Generate(){window.calls++}
      export function saveChatConditional(){window.calls++}
    `})
    if(path.startsWith('/data/'))data.push(path)
    if(path==='/ui/opening/media/jade.png')return r.fulfill({path:jade})
    const file=resolve(root,path.slice(1))
    if(!file.startsWith(root+sep))return r.abort()
    if(!existsSync(file))return r.fulfill({status:204})
    return r.fulfill({path:file,...(/\.m?js$/.test(file)?{contentType:'text/javascript'}:{})})
  })
  const p=await context.newPage()
  p.setDefaultTimeout(6500)
  p.on('pageerror',e=>{errors.push(e.message);console.error(e.message)})
  p.on('console',m=>{if(m.type()==='error'&&m.text().includes('初始化失败'))errors.push('初始化失败')})
  await p.goto('http://localhost')
  await p.evaluate(async()=>{
    const block=document.querySelector('#rm_api_block')
    document.querySelector('.drawer-toggle').onclick=()=>{
      setTimeout(()=>{block.hidden=!block.classList.toggle('openDrawer')},50)
    }
    window.calls=0
    const ctx={characters:[],mainApi:'openai',getCurrentChatId:()=>ctx.characterId==null?undefined:'新局',
      getPresetManager:()=>({apiId:'openai',getSelectedPresetName:()=>'示例预设'}),
      chatCompletionSettings:{prompts:[{identifier:'p',content:'fixture-private-content'}],
        prompt_order:[{character_id:100000,order:[{identifier:'p',enabled:true}]}]},
      extensionSettings:{connectionManager:{profiles:[{api:'custom',name:'https://private.invalid',id:'shared',model:'m',
        'api-url':'https://private.invalid','secret-id':'fixture-private-id'}]}},
      ConnectionManagerRequestService:{sendRequest(){window.calls++}}}
    window.SillyTavern={getContext:()=>ctx}
    await import('/index.js')
  })
  assert.deepEqual(errors,[])
  const panel=p.locator('#remake-control'),content=panel.locator('#content'),cmd=name=>content.getByRole('button',{name,exact:true})
  const open=p.locator('#remake_d_control_settings'),pick=content.getByLabel('规划与结算共用插头')
  const proceed=cmd('已了解，继续导入')
  const back=async()=>{
    await p.locator('#remake-api-return button').click()
    await pick.waitFor()
    await p.locator('#rm_api_block').waitFor({state:'hidden'})
    assert.equal(await p.locator('#remake-api-return').count(),0)
  }
  assert.match(await open.innerText(),/环境检测/)
  await open.click()
  await pick.waitFor()
  const first=await content.innerText()
  for(const s of ['SillyTavern 1.2.3','尚未选择角色卡','示例预设','未验证','DeepSeek','公益站','请选择酒馆','正文来源'])assert.ok(first.includes(s),s)
  assert.doesNotMatch(await content.innerHTML()+await p.locator('#remake_plan_d_settings').innerHTML(),/private/)
  assert.deepEqual(data,[])
  for(const width of [1120,320]){
    await p.setViewportSize({width,height:820})
    await p.evaluate(width=>RemakeTheme.set(width===320?'dark':'light'),width)
    const overflow=await panel.locator('.sheet').evaluate(n=>n.scrollWidth-n.clientWidth)
    assert.ok(overflow<2,width+' 溢出 '+overflow)
    if(process.env.REMAKE_SETUP_SHOTS)await p.screenshot({path:process.env.REMAKE_SETUP_SHOTS+width+'.png'})
  }
  await panel.locator('[data-page=models]').click()
  await content.getByText(/再按需发起预设分析/).waitFor()
  assert.equal(await content.getByText('分析当前预设',{exact:true}).count(),0)
  await p.locator('#connection_profiles').evaluate(el=>el.remove())
  await cmd('选择已存正文连接').click()
  await panel.locator('[data-notice]').filter({hasText:'未找到酒馆对应入口'}).waitFor()
  await p.locator('#rm_api_block').evaluate(block=>{
    const profiles=document.createElement('select')
    profiles.id='connection_profiles'
    block.append(profiles)
  })
  await cmd('手动填写规划 API').click()
  await p.locator('#rm_api_block.openDrawer').waitFor()
  await p.locator('#remake-api-return button:focus').waitFor()
  await p.evaluate(()=>SillyTavern.getContext().extensionSettings.connectionManager.profiles.push({id:'new',api:'deepseek',model:'d',name:'新插头'}))
  await back()
  await pick.selectOption('new')
  const cfg=()=>p.evaluate(()=>__CULTIVATION_REMAKE_PLAN_D__.ensureSettings())
  assert.equal((await cfg()).profileId,'new')
  assert.match(await content.innerText(),/新插头/)
  await cmd('手动填写正文 API').click()
  await p.evaluate(()=>Object.assign(SillyTavern.getContext().chatCompletionSettings,{chat_completion_source:'makersuite',google_model:'正文示例'}))
  await back()
  assert.match(await content.innerText(),/正文示例/)
  await cmd('选择已存正文连接').click()
  await back()
  assert.doesNotMatch(JSON.stringify(await cfg()),/private|正文示例|新插头/)
  const [download]=await Promise.all([p.waitForEvent('download'),cmd('下载官方入口卡').click()])
  assert.equal(download.suggestedFilename(),entryTemplate.name+'.png')
  const buffer=readFileSync(await download.path())
  assert.ok(buffer.equals(encodeEntryPng(readFileSync(jade))))
  await cmd('在酒馆导入角色卡').click()
  if(process.env.REMAKE_SETUP_SHOTS)await p.screenshot({path:process.env.REMAKE_SETUP_SHOTS+'review.png'})
  await proceed.click()
  await content.getByText(/未找到可用的酒馆导入入口/).waitFor()
  await cmd('取消').click()
  await p.evaluate(()=>{
    const b=document.createElement('button'),file=document.createElement('input')
    b.id='character_import_button';file.id='character_import_file';file.type='file'
    b.onclick=()=>file.click()
    document.body.append(b,file)
    file.onchange=async()=>{
      const png=await file.files[0].arrayBuffer(),view=new DataView(png)
      let b64
      for(let pos=8;pos<png.byteLength;){
        const n=view.getUint32(pos)
        if(view.getUint32(pos+4)===0x74455874){
          const text=new TextDecoder().decode(new Uint8Array(png,pos+8,n))
          if(text.startsWith('chara\0'))b64=text.slice(6)
        }
        pos+=n+12
      }
      const {data}=JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(b64),ch=>ch.charCodeAt(0))))
      const ctx=SillyTavern.getContext()
      ctx.characters.push({name:data.name,data})
      ctx.characterId=0
      const {chat}=await import('/script.js')
      chat.push({mes:data.first_mes})
      __CULTIVATION_REMAKE_PLAN_D__.refreshUI()
    }
  })
  await cmd('在酒馆导入角色卡').click()
  await p.evaluate(()=>SillyTavern.getContext().onlineStatus='no_connection')
  await proceed.click()
  const review=content.getByRole('region',{name:'导入前确认'})
  assert.match(await review.innerText(),/配置已变化/)
  assert.match(await review.innerText(),/未连接/)
  assert.match(await review.innerText(),/尚未验证/)
  const [chooser]=await Promise.all([p.waitForEvent('filechooser'),proceed.press('Enter')])
  assert.equal(await p.evaluate(()=>SillyTavern.getContext().characters.length),0)
  await chooser.setFiles({name:download.suggestedFilename(),mimeType:'image/png',buffer})
  await p.waitForFunction(()=>__CULTIVATION_REMAKE_PLAN_D__.isBoundSingleChat())
  await p.setViewportSize({width:1080,height:820})
  await open.click()
  await cmd('环境检测与角色卡导入').click()
  await pick.waitFor()
  assert.match(await content.innerText(),/已有本格修仙入口卡/)
  assert.equal(await pick.inputValue(),'new')
  await panel.getByRole('button',{name:'关闭控制面板'}).click()
  await p.locator('#remake_d_opening').click()
  const frame=p.frameLocator('#remake-opening iframe')
  await frame.locator('.unroll').click()
  const difficulty=frame.locator('#book[data-step="2"] h1')
  await difficulty.waitFor()
  assert.equal(await difficulty.innerText(),'选择难度')
  assert.equal(await frame.locator('.progress b').innerText(),'02')
  await frame.locator('[data-a="contents"]').click()
  assert.equal(await frame.locator('[data-a="jump"][data-v="1"]').count(),0)
  await frame.locator('[data-a="jump"][data-v="0"]').click()
  await frame.locator('.unroll').press('Enter')
  await difficulty.waitFor()
  await frame.locator('[data-a="turn"][data-v="-1"]').click()
  await frame.locator('.unroll').waitFor()
  assert.equal(await p.evaluate(()=>window.calls),0)
  assert.deepEqual(external,[])
  assert.deepEqual(errors,[])
  console.log('无卡启动、双连接、警告确认、官方 PNG、模拟酒馆选档和开局往返通过，模型与存档写入均为 0。')
}finally{await browser.close()}
