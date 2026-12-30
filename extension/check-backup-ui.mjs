// node extension/check-backup-ui.mjs。只用本地文件和模拟控制器，不联系酒馆。
import {chromium} from '../map/node_modules/playwright-core/index.mjs'
import assert from 'node:assert/strict'
import {fileURLToPath} from 'node:url'

const browser=await chromium.launch({channel:'msedge',headless:true})
try {
  const page=await browser.newPage({viewport:{width:320,height:640}})
  page.setDefaultTimeout(5000)
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  await page.route('**/*',route=>{
    const {origin,pathname}=new URL(route.request().url())
    if (origin!=='http://localhost') return route.abort()
    if (pathname==='/') return route.fulfill({contentType:'text/html',body:`<!doctype html><html lang="zh-CN">
      <meta charset="utf-8"><link href="/style.css" rel="stylesheet"><div class="remake-d-bar">
      <details class="remake-session remake-d-diag" open><summary>当前局与恢复</summary><div id="tools"></div></details></div>
      <dialog id="remake-opening"><details class="remake-opening-resources" open><summary>版本与备份</summary><div id="start"></div></details></dialog>`})
    if (!['/style.css','/ui/theme.js','/src/backup-ui.mjs'].includes(pathname)) return route.abort()
    return route.fulfill({path:fileURLToPath(new URL('./cultivation-remake'+pathname,import.meta.url)),
      ...(pathname.endsWith('mjs')?{contentType:'text/javascript'}:{})})
  })
  await page.goto('http://localhost/')
  await page.evaluate(async()=>{
    await import('/ui/theme.js')
    const {mountBackup}=await import('/src/backup-ui.mjs')
    const cap={canSave:true,canExport:true,canImport:false,canOffline:false,targetKey:'a',scope:'当前聊天',reason:'只能在空聊天中恢复。'}
    const calls=[],downloads=[],discarded=[]
    const issues=['存在酒馆未返回的冷候选','其他插件的资料不全','<i>未知文件</i>']
    const api={
      capabilities:()=>({...cap}),
      async saveCurrent(){calls.push('save');return '仅确认宿主收到请求。'},
      async exportChat({offline}){
        calls.push('export')
        if (window.holdExport) await new Promise(r=>window.finishExport=r)
        return {file:{only:'fixture',offline},issues,candidates:3}
      },
      async inspectFile(file){
        calls.push('check')
        if (file.name==='invalid.json') throw Error('校验值不匹配')
        if (file.name==='wait.json') await new Promise(r=>window.finishRead=r)
        return {kind:file.name==='point.json'?'point':'chat',issues,candidates:3,turns:2,expired:1,snapshots:2,
          upgrades:file.name==='upgrade.json'?[{id:'v2',label:'新版测试',summary:'复制到新版，保留原有资产。'}]:[],
          verified:file.name!=='readonly.json',versions:['开发版','a'.repeat(104)],canImport:file.name!=='readonly.json',token:'private-'+file.name}
      },
      discardPreview(token){discarded.push(token)},
      async importCopy(token,upgrade){
        calls.push('import '+token+' '+upgrade)
        cap.canImport=false
        cap.targetKey='reloaded'
        if(token==='private-switch.json') cap.scope='另一聊天'
        window.repaint()
        return '已写入副本，仍需重新打开核对。'
      }
    }
    const save=(bytes,type,name)=>downloads.push({file:JSON.parse(bytes),type,name})
    window.data={cap,calls,downloads,discarded}
    const mount=id=>mountBackup({root:document.querySelector(id),controller:{backup:api},save,refresh:()=>calls.push('refresh')})
    window.repaint=mount('#tools')
    window.startRepaint=mount('#start')
  })
  const tools=page.locator('#tools')
  const summary=tools.locator('summary')
  const commit=tools.getByRole('button',{name:'保存当前进度'})
  const offline=tools.getByRole('button',{name:'导出离线包'})
  const chat=tools.getByRole('button',{name:'导出对话'})
  const pick=tools.getByRole('button',{name:'选择文件校验'})
  const restore=tools.getByRole('button',{name:'恢复为副本'})
  const status=tools.getByRole('status')
  const fake=name=>({name,mimeType:'application/json',buffer:Buffer.from('{}')})
  async function inspect(name) {
    const chooser=page.waitForEvent('filechooser')
    await pick.focus()
    await page.keyboard.press('Enter')
    await (await chooser).setFiles(fake(name))
  }
  const change=patch=>page.evaluate(values=>{Object.assign(data.cap,values);repaint()},patch)

  assert.equal(await tools.locator('details[open]').count(),0)
  await summary.focus()
  await page.keyboard.press('Enter')
  await commit.focus()
  await page.keyboard.press('Space')
  assert.match(await status.innerText(),/仅确认宿主/)
  assert.ok(await offline.isDisabled())
  let warning=''
  page.once('dialog',d=>{warning=d.message();return d.dismiss()})
  await chat.click()
  assert.match(warning,/冷候选[\s\S]*其他插件[\s\S]*私密资料/)
  assert.equal(await page.evaluate(()=>data.downloads.length),0)
  await change({canOffline:true})
  for(const [button,mode] of [[chat,false],[offline,true]]) {
    page.once('dialog',d=>d.accept())
    await button.click()
    const item=await page.evaluate(()=>data.downloads.at(-1))
    assert.equal(item.type,'application/json')
    assert.deepEqual(item.file,{only:'fixture',offline:mode})
    assert.match(item.name,/\.json$/)
    assert.match(await status.innerText(),/尚未验证/)
  }
  await inspect('chat.json')
  await tools.getByText(/请到新的空聊天/).waitFor()
  assert.ok(await restore.isDisabled())
  assert.match(await tools.innerText(),/快照 2 · 过期 1/)
  assert.equal(await tools.locator('i').count(),0)
  assert.doesNotMatch(await tools.innerText(),/private-/)
  for(const width of [320,1100]) for(const theme of ['light','dark']) {
    await page.setViewportSize({width,height:640})
    await page.evaluate(v=>RemakeTheme.set(v),theme)
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth &&
      [...document.querySelectorAll('.remake-session,.backup-report')].every(el=>el.scrollWidth<=el.clientWidth)),true)
  }
  await change({targetKey:'b',canImport:true,reason:''})
  assert.equal(await restore.count(),0)
  assert.deepEqual(await page.evaluate(()=>data.discarded),['private-chat.json'])
  await inspect('readonly.json')
  await tools.getByText(/仅能查看清单/).waitFor()
  assert.match(await tools.innerText(),/候选和快照未核实/)
  assert.ok(await restore.isDisabled())
  await inspect('invalid.json')
  await tools.getByText(/校验值不匹配/).waitFor()
  assert.equal(await restore.count(),0)

  // 晚到的预检、导出和换聊天之前的恢复许可均不可复用。
  await inspect('wait.json')
  await page.waitForFunction(()=>typeof finishRead==='function')
  await change({targetKey:'c'})
  await page.evaluate(()=>finishRead())
  await page.waitForFunction(()=>data.discarded.includes('private-wait.json'))
  assert.equal(await restore.count(),0)
  await page.evaluate(()=>window.holdExport=true)
  await chat.click()
  await page.waitForFunction(()=>typeof finishExport==='function')
  await change({targetKey:'d'})
  await page.evaluate(()=>finishExport())
  assert.equal(await page.evaluate(()=>data.downloads.length),2)

  await inspect('close.json')
  await restore.waitFor()
  await page.locator('.remake-session > summary').click()
  await page.waitForFunction(()=>data.discarded.includes('private-close.json'))
  await page.locator('.remake-session > summary').click()
  await summary.click()
  assert.equal(await restore.count(),0)
  await inspect('point.json')
  await restore.waitFor()
  assert.match(await tools.innerText(),/恢复点/)
  page.once('dialog',d=>d.dismiss())
  await restore.click()
  assert.match(await status.innerText(),/取消恢复/)
  assert.equal(await page.evaluate(()=>data.calls.filter(x=>x.startsWith('import')).length),0)
  page.once('dialog',d=>d.accept())
  await restore.focus()
  await page.keyboard.press('Enter')
  await tools.getByText(/仍需重新打开核对/).waitFor()
  assert.deepEqual(await page.evaluate(()=>data.calls.filter(x=>x.startsWith('import'))),['import private-point.json undefined'])
  assert.equal(await page.evaluate(()=>data.calls.filter(x=>x==='refresh').length),2)
  assert.ok(await restore.isHidden())
  await change({canSave:false,canExport:false,canImport:true,targetKey:'e'})
  assert.ok(await commit.isDisabled())
  assert.ok(await chat.isDisabled())
  await inspect('upgrade.json')
  const mode=tools.getByRole('combobox',{name:/恢复方式/})
  assert.equal(await mode.inputValue(),'')
  await mode.selectOption('v2')
  assert.match(await tools.innerText(),/复制到新版，保留原有资产/)
  page.once('dialog',d=>{warning=d.message();return d.accept()})
  await restore.click()
  assert.match(warning,/升级副本至新版测试/)
  assert.equal(await page.evaluate(()=>data.calls.includes('import private-upgrade.json v2')),true)
  await change({targetKey:'f',canImport:true})
  await inspect('switch.json')
  await restore.waitFor()
  const refreshed=await page.evaluate(()=>data.calls.filter(x=>x==='refresh').length)
  page.once('dialog',d=>d.accept())
  await restore.click()
  assert.equal(await page.evaluate(()=>data.calls.filter(x=>x==='refresh').length),refreshed)
  assert.doesNotMatch(await status.innerText(),/已写入副本/)
  await change({targetKey:'g',canImport:true})
  await page.evaluate(()=>document.querySelector('dialog').showModal())
  const start=page.locator('#start')
  await start.locator('summary').click()
  await start.locator('input').setInputFiles(fake('start.json'))
  await start.getByRole('button',{name:'恢复为副本'}).waitFor()
  await page.keyboard.press('Escape')
  await page.waitForFunction(()=>data.discarded.includes('private-start.json'))
  await inspect('hide.json')
  await restore.waitFor()
  await page.evaluate(()=>window.dispatchEvent(new Event('pagehide')))
  assert.equal(await page.evaluate(()=>data.discarded.includes('private-hide.json')),true)
  assert.deepEqual(errors,[])
  console.log('通过：保存提示、导出隐私与缺件、文件复检、恢复确认、切换和关闭撤销、日夜窄屏及键盘。')
} finally { await browser.close() }
