// Isolated Edge fixture only. No TauriTavern process, real chat or external connection.
import {chromium} from '../../map/node_modules/playwright-core/index.mjs'
import {fixture} from '../fixture-tt.mjs'
import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import {readFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import assert from 'node:assert/strict'
const [,,dir,pack,input]=process.argv
const {importResult,f}=await import(pathToFileURL(resolve(dir,'audit/extension/qa-persistence-r1/fixtures.mjs')))
const cases=JSON.parse(readFileSync(input))
assert.equal(createHash('sha256').update(JSON.stringify(cases)).digest('hex'),
  '31a67773f560efe2b9293aafa91567b2d151b541fb92dc34291ae49abcde1d7b')
const browser=await chromium.launch({channel:'msedge',headless:true})
let page
try{
  const {open,errors}=await fixture(browser,resolve(dir,'packs',pack,'cultivation-remake'))
  page=await open(true)
  page.setDefaultTimeout(18000)
  const session=page.locator('.remake-session'),panel=page.locator('#remake-control')
  let downloads=0
  page.on('download',()=>downloads++)
  const click=async (button,accept)=>{
    const prompt=page.waitForEvent('dialog')
    const press=button.press('Enter')
    const dialog=await prompt
    const text=dialog.message()
    if(!accept){await dialog.dismiss();await press;return {text}}
    const event=page.waitForEvent('download')
    await dialog.accept()
    await press
    const download=await event
    return {text,name:download.suggestedFilename(),body:readFileSync(await download.path(),'utf8')}
  }
  let total=0,cancelled=0
  for(const [i,item] of cases.entries()){
    const {name,rows,valid,floor}=item
    await page.evaluate(rows=>{testChat.splice(0,testChat.length,...rows)},rows)
    for(const surface of ['session','control']){
      const width=(i+(surface==='session'?1:0))%2?360:1120
      await page.setViewportSize({width,height:850})
      await page.evaluate(w=>RemakeTheme.set(w===360?'dark':'light'),width)
      let picker,button
      if(surface==='session'){
        await session.locator('summary').first().click()
        picker=session.locator('.remake-points select')
        button=session.locator('.remake-points button')
      }else{
        await page.click('#remake_d_control')
        const link=panel.locator('[data-page=saves]')
        await panel.locator('#fold-menu').waitFor({state:'attached'})
        if(!await link.isVisible())await panel.locator('#fold-menu').click()
        await link.click()
        picker=panel.getByLabel('分支恢复点',{exact:true})
        button=panel.getByRole('button',{name:'导出所选分支',exact:true})
      }
      await picker.waitFor()
      const index=await page.evaluate(n=>testControl.listPoints().findIndex(x=>x.floor===n),floor)
      assert.ok(index>=0)
      await picker.selectOption(String(index))
      await picker.focus()
      await page.keyboard.press('Tab')
      assert.ok(await button.evaluate(el=>el.matches(':focus')))
      if(name==='correct'||name==='cold-state'){
        const before=downloads
        const denied=await click(button,false)
        assert.match(denied.text,valid?/导出所选分支的恢复点/:/只能保全原始资料/)
        await page.waitForFunction(()=>!testControl.isRunning())
        assert.equal(downloads,before)
        cancelled++
      }
      const actual=await click(button,true)
      assert.match(actual.text,valid?/导出所选分支的恢复点/:/只能保全原始资料/)
      assert.match(actual.name,new RegExp('^Remake-'+(valid?'恢复点':'原始资料')+'-'+floor+'-\\d+\\.json$'))
      const file=JSON.parse(actual.body)
      assert.equal(file.kind,valid?'remake-backup':'remake-point')
      if(valid)assert.deepEqual(file.files[0].data.issues,[])
      else{
        assert.equal(file.verified,false)
        assert.equal(file.chat.length,floor+1)
        for(let j=2;j<=floor;j+=2){
          const s=rows[j].swipe_id
          assert.deepEqual(file.chat[j].variables,{[s]:rows[j].variables[s]})
        }
      }
      const {p,d}=await importResult(actual.body)
      assert.equal(p.canImport,valid,name)
      assert.equal(d.writes(),Number(valid))
      if(valid){
        assert.equal(d.st.chat.length,floor+1)
        for(let j=2;j<=floor;j+=2){
          const slot=d.st.chat[j].variables[0],source=rows[j].variables[rows[j].swipe_id]
          assert.equal(slot.remake_meta.candidateId,source.remake_meta.candidateId)
          assert.deepEqual(await f.readStat(slot),await f.readStat(source))
        }
      }
      assert.ok(await page.evaluate(rows=>JSON.stringify(testChat)===JSON.stringify(rows),rows))
      if(surface==='session')await session.locator('summary').first().click()
      else{await page.keyboard.press('Escape');await panel.waitFor({state:'detached'})}
      console.log(JSON.stringify({name,surface,width,valid,kind:file.kind,canImport:p.canImport,writes:d.writes()}))
      total++
    }
  }
  assert.equal(total,24)
  assert.equal(cancelled,4)
  assert.equal(downloads,total)
  assert.deepEqual(errors,[])
  const {saves,calls}=await page.evaluate(()=>report())
  assert.equal(saves+calls.length,0)
  console.log(JSON.stringify({pack,total,cancelled,downloads,saves,calls:calls.length,errors}))
}catch(e){
  if(page)console.error(await page.evaluate(()=>({notice:document.querySelector('#remake-control>div')?.shadowRoot?.querySelector('[data-notice]')?.textContent?.slice(0,140),
    session:document.querySelector('.remake-session dl')?.innerText?.slice(0,130)})))
  throw e
}finally{await browser.close()}
