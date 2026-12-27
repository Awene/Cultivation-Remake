import fs from 'node:fs'
import {chromium} from 'playwright-core'
import assert from 'node:assert/strict'
import {items as current,region} from './编籍.mjs'
const flag=n=>process.argv.includes('--'+n)
const url=new URL('../凡界舆图.html',import.meta.url).href
const browser=await chromium.launch({channel:'msedge',headless:true})
try{
 const errors=[]
 for(const [width,height]of [[1450,874],[411,875]]){
 const p=await browser.newPage({viewport:{width,height},reducedMotion:'reduce',deviceScaleFactor:1})
 p.setDefaultTimeout(7500)
 p.on('pageerror',err=>{console.log(err.stack?.slice(0,320));errors.push(String(err))})
 p.on('requestfailed',req=>{if (!req.failure().errorText.includes('ABORTED'))errors.push(decodeURI(req.url()))})
 const go=async k=>{
  await p.goto(url+'#'+encodeURIComponent(k))
  await p.waitForTimeout(260)
  await p.waitForFunction(()=>!raf&&base.naturalWidth&&[...cache.values()].every(im=>im.complete))
  if(flag('截图'))await p.screenshot({path:'核对/'+width+'-'+k+'.jpg',quality:94})
  if(errors.length)console.log(errors.slice(0,2))
  assert.ok(await p.isHidden('#warning'))
 }
 await go('四州')
 console.log(width,await p.evaluate(()=>[active,items.length,interactive.length,renew.items.length,renew.items[0].i,view.x,view.y,view.s]))
 for(let id of ['01','02','03','04']){
  await go(id)
  const b=await p.evaluate(()=>[...districts.querySelectorAll('button')].find(d=>d.getAttribute('aria-pressed')==='true')?.textContent)
  assert.equal(b,region.areas[id].name)
 }
 if(!flag('简')){
  for(let k of ['天玄剑宗','锦绣城','千萼庭','穹庐金帐汗庭','流沙星海沙舟道','塞外茶马出关道','赤练火溪','霜角鹿群','千宫昼阙','石门关'].filter(q=>current.find(o=>o.name===q))){
   await go(k)
   await p.waitForFunction(n=>$('#title').textContent===n&&$('#painting').naturalWidth>0,k)
  }
  await go('荒洲');await go('31')
  const missed=await p.evaluate(()=>{
    view.s=13
    const misses=[]
    for(const o of renew.items.filter(x=>x.kind==='point')){
      view.x=o.x;view.y=o.y
      const j=hitTest(pixel([o.x,o.y]))
      if(j!==o.i)misses.push([o.name,items[j]?.name])
    }
    return misses
  })
  console.log('中心命中偏差',missed)
  assert.equal(missed.length,0)
  const a=await p.evaluate(()=>({
   mismatch:items.filter((x,i)=>x.i!==i).length,
   old:interactive.filter(o=>renew.reset.includes(o.i)).length,
   missing:renew.items.filter(o=>o.art&&!interactive.some(x=>x.i===o.i)).map(o=>o.name),
   broken:[...chapterJourneys,...related].flatMap(j=>j.steps).filter(([i])=>!items[i]||items[i].kind==='retired').length
  }))
  console.log(a);assert.equal(a.mismatch+a.old+a.broken,0)
 }
 await p.close()
 }
 assert.deepEqual(errors.slice(0,6),[])
}finally{await browser.close()}