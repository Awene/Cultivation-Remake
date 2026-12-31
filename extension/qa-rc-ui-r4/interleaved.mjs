// node extension/qa-rc-ui-r4/interleaved.mjs <正式包父目录>
// 沿用 qa-rc-ui-r2/receipts.mjs 的离线宿主。真实打包入口与 PNG，模拟异步角色库。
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
  return {p,submit,check,
    ok:()=>review.getByText(/已导入「/).waitFor(),
    pending:async()=>{
      await p.waitForTimeout(480)
      assert.equal(await review.getByText(/已导入「/).count(),0)
      assert.match(await review.innerText(),/正在等待角色库确认/)
    },
    refused:()=>review.getByText(/未收到所选版本的导入确认/).waitFor()}
}
try{
  for(const [oldApi,mode] of [[false,'different'],[false,'duplicate'],[true,'different'],[true,'duplicate']]){
    const a=await open(320)
    try{
      await a.submit(1)
      // 第一张留在补读中，第二张在前后两次轮询间重排、补全、再精简。
      await a.p.evaluate(({oldApi,mode,key})=>{
        const base=ctx.characters[0],name=cards[0].name
        const thin=avatar=>({avatar,name,shallow:true})
        const main={name,avatar:'本次',data:structuredClone(cards[0])}
        const extra={name,avatar:'同名',data:structuredClone(cards[0])}
        if(mode!=='duplicate')extra.data.extensions[key]='foreign'
        const absent={name:'已更名的其他角色',avatar:'其他',data:{name:'已更名的其他角色'}}
        window.hits=[]
        let round=0
        const load=async id=>{
          hits.push(id)
          if(id==='本次'){
            await new Promise(r=>window.finish=r)
            ctx.characters=ctx.characters.map(c=>c.avatar===id?main:c)
          } else if(id==='同名'){
            const i=++round
            await new Promise(r=>setTimeout(r,12))
            ctx.characters=[base,absent,thin('本次'),extra]
            if(i<3)setTimeout(()=>ctx.characters=[base,thin('同名'),absent,thin('本次')],25)
          } else throw Error('无关角色被读')
        }
        if(oldApi)ctx.unshallowCharacter=i=>load(ctx.characters[i]?.avatar)
        else ctx.getOneCharacter=load
        window.SillyTavern.getContext=()=>({...ctx})
        ctx.characters=[base,thin('本次'),thin('同名')]
      },{oldApi,mode,key})
      await a.p.waitForFunction(()=>hits.length===4)
      // 第二张即使已完整可见，也必须等第一张完成，不能以当前子集判定成功。
      await a.pending()
      await a.p.evaluate(()=>window.finish())
      if(mode==='duplicate')await a.refused()
      else await a.ok()
      await a.check(1)
      assert.deepEqual(await a.p.evaluate(()=>hits),['本次','同名','同名','同名'])
      console.log('PASS 双候选错峰返回',oldApi?'序号':'头像',mode)
    }finally{await a.p.close()}
  }
  assert.deepEqual(errors,[])
}finally{await browser.close()}
