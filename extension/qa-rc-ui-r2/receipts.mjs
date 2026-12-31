// node extension/qa-rc-ui-r2/receipts.mjs <正式包父目录>
// 两个独立浏览器页面真实生成并交付 PNG。只模拟宿主文件读取、角色库及返回顺序。
import assert from 'node:assert/strict'
import {existsSync} from 'node:fs'
import {resolve,sep} from 'node:path'
import {pathToFileURL} from 'node:url'
import {chromium} from '../../map/node_modules/playwright-core/index.mjs'

assert(process.argv[2])
const root=resolve(process.argv[2],'cultivation-remake')
const {bundled:{manifest}}=await import(pathToFileURL(resolve(root,'src/bundled.mjs')).href)
const {versionedEntry}=await import(pathToFileURL(resolve(root,'src/entry-template.mjs')).href)
const card=versionedEntry(manifest),key='cultivation_remake_import_id'
assert.equal(card.extensions[key],undefined)
const host=`<!doctype html><meta charset=utf-8><link rel="stylesheet" href="/style.css">
  <div id="extensions_settings"></div><main id="chat"></main>
  <form id="send_form"><textarea id="send_textarea">原草稿</textarea></form>
  <input type="file" id="character_import_file" hidden>`
const script=`
  export const chat=[],displayVersion='TauriTavern 2.5.1'
  export const event_types=new Proxy({},{get:(_,k)=>k})
  export const eventSource={once(k,f){if(k==='APP_READY')f()},on(){},removeListener(){}}
  export const isGenerating=()=>false
  export const Generate=()=>window.writes++
  export const replaceChatContents=Generate,saveChatConditional=Generate,reloadCurrentChat=Generate
`
const browser=await chromium.launch({channel:'msedge',headless:true})
const errors=[]
async function open(width){
  const p=await browser.newPage({viewport:{width,height:800},reducedMotion:'reduce',serviceWorkers:'block'})
  p.setDefaultTimeout(15000)
  p.on('pageerror',e=>errors.push(e.message))
  p.on('download',()=>errors.push('不应下载'))
  p.on('filechooser',()=>errors.push('不应弹出文件选择器'))
  await p.route('**/*',r=>{
    const u=new URL(r.request().url())
    if(u.origin!=='http://localhost'||r.request().method()!=='GET'){
      errors.push('外部或写入请求')
      return r.abort()
    }
    const path=decodeURIComponent(u.pathname)
    if(path==='/')return r.fulfill({contentType:'text/html',body:host})
    if(path==='/script.js')return r.fulfill({contentType:'text/javascript',body:script})
    const file=resolve(root,path.slice(1))
    if(!file.startsWith(root+sep)||!existsSync(file))return r.abort()
    return r.fulfill({path:file,...(/\.m?js$/.test(file)?{contentType:'text/javascript'}:{})})
  })
  await p.goto('http://localhost')
  await p.evaluate(async data=>{
    window.cards=[]
    window.writes=window.sent=0
    const old={name:data.name,data,avatar:'原件.png',chat:'原档'}
    window.original=JSON.stringify(old)
    window.ctx={characters:[old],mainApi:'openai',getCurrentChatId:()=>undefined,
      chatCompletionSettings:{chat_completion_source:'makersuite',google_model:'正文甲',
        prompts:[{identifier:'p',content:'fixture-original'},{identifier:'chatHistory',marker:true}],
        prompt_order:[{character_id:100000,order:[{identifier:'p',enabled:true},{identifier:'chatHistory',enabled:true}]}]},
      extensionSettings:{connectionManager:{profiles:[{id:'A',name:'规划',api:'deepseek',model:'模型甲'}]}},
      ConnectionManagerRequestService:{sendRequest(){window.writes++}}}
    window.SillyTavern={getContext:()=>ctx}
    window.receive=(data,avatar)=>ctx.characters.push({name:data.name,data,avatar})
    const input=document.getElementById('character_import_file')
    input.onchange=async()=>{
      window.sent++
      const file=input.files[0]
      input.value=''
      const png=await file.arrayBuffer(),view=new DataView(png)
      for(let pos=8;pos<png.byteLength;){
        const n=view.getUint32(pos)
        if(view.getUint32(pos+4)===0x74455874){
          const text=new TextDecoder().decode(new Uint8Array(png,pos+8,n))
          if(text.startsWith('chara\0')){
            const decoded=new TextDecoder().decode(Uint8Array.from(atob(text.slice(6)),c=>c.charCodeAt(0)))
            cards.push(JSON.parse(decoded).data)
          }
        }
        pos+=n+12
      }
    }
    await import('/index.js')
  },card)
  const content=p.locator('#remake-control #content')
  const cmd=name=>content.getByRole('button',{name,exact:true})
  const review=content.getByRole('region',{name:'导入前确认'})
  const confirm=cmd('已了解，确认导入')
  const choice=content.getByLabel('选择游玩版本')
  const begin=async()=>{
    await cmd('导入所选版本到酒馆').click()
    await review.getByText(/已存在所选版本的入口卡/).waitFor()
  }
  const retry=async()=>{
    await choice.selectOption('')
    await choice.selectOption(manifest.releaseId)
    await begin()
  }
  const submit=async n=>{
    await confirm.evaluate(b=>{b.click();b.click()})
    await p.waitForFunction(n=>cards.length===n,n)
    const data=await p.evaluate(()=>cards.at(-1))
    assert.equal(data.name,card.name)
    assert.match(data.extensions[key],/^[a-f0-9]{32}$/)
    const plain=structuredClone(data)
    delete plain.extensions[key]
    assert.deepEqual(plain,card)
    return data
  }
  const check=async n=>{
    assert.deepEqual(await p.evaluate(()=>[sent,cards.length,writes,JSON.stringify(ctx.characters[0])===original,
      document.querySelector('#send_textarea').value]),[n,n,0,true,'原草稿'])
    assert.doesNotMatch(await content.innerHTML(),/fixture-|cultivation_remake_import_id/)
  }
  await p.locator('#remake_d_control_settings').click()
  await choice.selectOption(manifest.releaseId)
  await content.getByLabel('规划与结算共用插头').selectOption('A')
  await begin()
  return {p,review,cmd,confirm,begin,retry,submit,check,
    add:(data,avatar)=>p.evaluate(([data,avatar])=>receive(data,avatar),[data,avatar]),
    ok:()=>review.getByText(/已导入「/).waitFor(),
    pending:async()=>{
      await p.waitForTimeout(480)
      assert.equal(await review.getByText(/已导入「/).count(),0)
      assert.match(await review.innerText(),/正在等待角色库确认/)
    },
    refused:()=>review.getByText(/未收到所选版本的导入确认/).waitFor()}
}
try{
  const [a,b]=await Promise.all([open(320),open(1100)])
  // 旧按钮在取消后、弹出新确认后、成功后都不应再次交卡。
  const cancelled=await a.confirm.elementHandle()
  await a.cmd('取消').click()
  await a.begin()
  await cancelled.evaluate(el=>el.click())
  await a.p.waitForTimeout(380)
  await a.check(0)
  const old=await b.confirm.elementHandle()
  await b.p.evaluate(()=>ctx.chatCompletionSettings.prompts[0].content='fixture-replacement')
  await b.confirm.click()
  await b.review.getByText(/配置已变化/).waitFor()
  await old.evaluate(el=>el.click())
  await b.p.waitForTimeout(380)
  await b.check(0)
  // 定义表重新排序不改变真正的注入顺序。两页均无管理器，仍允许继续。
  await b.p.evaluate(()=>ctx.chatCompletionSettings.prompts.reverse())
  const finished=await b.confirm.elementHandle()
  const [x,y]=await Promise.all([a.submit(1),b.submit(1)])
  assert.notEqual(x.extensions[key],y.extensions[key])
  console.log('PASS 取消、过期、管理器缺失换正文、稳定重排与双击')
  await a.add(y,'乙.png')
  await b.add(x,'甲.png')
  await Promise.all([a.pending(),b.pending()])
  await b.add(y,'乙.png')
  await b.ok()
  await finished.evaluate(el=>el.click())
  await b.check(1)
  console.log('PASS 双窗口同名同版交叉回执不误认，乙获本次证据后成功')
  const stripped=structuredClone(x)
  delete stripped.extensions[key]
  await a.add(stripped,'缺证据.png')
  await a.refused()
  await a.check(1)
  console.log('PASS 甲缺证据超时不自动重交')
  await a.retry()
  const next=await a.submit(2)
  assert(![x.extensions[key],y.extensions[key]].includes(next.extensions[key]))
  await a.add(x,'甲迟到.png')
  await a.pending()
  await a.add(next,'甲重试.png')
  await a.ok()
  await a.check(2)
  console.log('PASS 甲重试不受上次迟到回执影响')
  await b.retry()
  const twin=await b.submit(2)
  await b.p.evaluate(data=>{receive(data,'重复一.png');receive(data,'重复二.png')},twin)
  await b.refused()
  await b.check(2)
  assert.deepEqual(errors,[])
  console.log('PASS 同一交付出现两个匹配项时未确认，原档和草稿未写')
}finally{await browser.close()}
