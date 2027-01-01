// node extension/check-recovery-ui.mjs [pack-tt 输出目录]。拦截所有请求，两页同源模拟宿主。
import {chromium} from '../map/node_modules/playwright-core/index.mjs'
import assert from 'node:assert/strict'
import {fixture} from './fixture-tt.mjs'
import {resolve} from 'node:path'
import {readFileSync} from 'node:fs'

const root=resolve(process.argv[2]||'extension','cultivation-remake')
const browser=await chromium.launch({channel:'msedge',headless:true})
try {
  const {open,errors}=await fixture(browser,root)
  const first=await open(), second=await open()
  const run='#remake_d_run_btn'
  assert.equal(await first.locator(run).isEnabled(),true)
  assert.equal(await second.locator(run).isDisabled(),true)
  assert.match(await second.locator('#remake_d_status_text').innerText(),/只读/)
  await first.fill('#send_textarea','停一下。')
  await first.click(run)
  const button=first.locator('#remake_d_export_btn')
  await button.waitFor()
  assert.match(await first.locator('#remake_d_status_text').innerText(),/请勿刷新/)
  async function recovery(){
    await first.click('#remake_d_control')
    const link=first.locator('[data-page=saves]')
    if(!await link.isVisible())await first.locator('#fold-menu').click()
    await link.click()
  }
  await recovery()
  await first.locator('.remake-session dd').first().waitFor()
  assert.match(await first.locator('.remake-session dl').innerText(),/当前规则[\s\S]*随附 [0-9]+ 州[\s\S]*请勿刷新/)
  await first.keyboard.press('Escape')
  await first.locator('#remake-control').waitFor({state:'detached'})
  for(const width of [360,1080])for(const theme of ['dark','light']){
    await first.setViewportSize({width,height:800})
    await first.evaluate(v=>RemakeTheme.set(v),theme)
    assert.equal(await first.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true)
    assert.equal(await button.evaluate(btn=>btn.getBoundingClientRect().right<=innerWidth && !btn.disabled),true)
  }
  await first.locator('#remake_d_retry_settle_btn').focus()
  await first.keyboard.press('Tab')
  assert.ok(await button.evaluate(btn=>btn===document.activeElement))
  first.once('dialog',d=>d.accept())
  const downloaded=first.waitForEvent('download')
  await first.keyboard.press('Enter')
  const body=readFileSync(await (await downloaded).path(),'utf8')
  assert.equal(JSON.parse(body).draft.status,'PENDING_SAVE')
  assert.doesNotMatch(body,/fixture|secret-id/)
  await first.click('#remake_d_retry_settle_btn')
  await button.waitFor({state:'hidden'})
  await first.waitForFunction(()=>report().saves===3)
  await recovery()
  await first.locator('.remake-session dd').first().waitFor()
  assert.match(await first.locator('.remake-session dl').innerText(),/楼 2 · 候选 1 · 修订/)
  assert.match(await first.locator('.remake-session dl').innerText(),/快照 v1/)
  await first.setViewportSize({width:360,height:800})
  assert.ok(await first.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
  await first.locator('.remake-points select').focus()
  await first.keyboard.press('Tab')
  first.once('dialog',d=>d.accept())
  const point=first.waitForEvent('download')
  await first.keyboard.press('Enter')
  const bytes=readFileSync(await (await point).path(),'utf8')
  const saved=process.argv[2]?await (await import('./cultivation-remake/src/backup-file.mjs')).openBackup(bytes):JSON.parse(bytes)
  if (process.argv[2]) {
    assert.equal(saved.kind,'point')
    assert.deepEqual(saved.issues,[])
  } else assert.equal(saved.verified,true)
  assert.equal(saved.chat.length,3)
  if (process.argv[2]) {
    assert.match(saved.chat[2].variables[0].remake_meta.manifestHash,/^[a-f0-9]{64}$/)
    assert.match(await first.locator('.remake-session').innerText(),/版本与新局设置/)
  }
  assert.equal(saved.chat[2].variables[0].remake_meta.saveSchema,1)
  const {calls,saves}=await first.evaluate(()=>report())
  assert.deepEqual(calls,['load_tool_groups','submit_plan_handoff','submit_settlement'])
  assert.equal(saves,3)
  await first.close()
  assert.ok(await second.locator(run).isDisabled())
  assert.deepEqual(errors,[])
  console.log('通过：同源双页互斥、日夜两种宽度、键盘导出、只补存、原页退出后不自动接管。')
} finally { await browser.close() }
