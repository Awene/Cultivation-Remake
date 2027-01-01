// Run only against this test's dedicated portable TT, after the QA runner reports ready.
import {readFileSync,readdirSync,realpathSync,existsSync} from 'node:fs'
import {join,dirname,resolve,basename} from 'node:path'
import {pathToFileURL} from 'node:url'
import assert from 'node:assert/strict'
const [folder,mode]=process.argv.slice(2)
assert(['start','restart','continue2','continue4','finish','fromScroll','quick','edge'].includes(mode))
const dir=realpathSync(resolve(folder))
assert.match(dir,/^F:\\Cultivation-Remake-ReleaseQA\\rc-c-r5-1e4dd6f(?:-replay-\d+)?\\native$/i)
const active=JSON.parse(readFileSync(join(dir,'active.json'),'utf8'))
const root=realpathSync(active.root)
assert.equal(dirname(root),dir)
assert.match(basename(root),/^remake-c-\w{6}$/)
assert(existsSync(join(root,'portable.flag'))&&existsSync(join(root,'.qa-c')))
assert.equal(realpathSync(active.user),join(root,'webview-r5'))
const {p,pause,execute}=await import(pathToFileURL(join(dir,'local.mjs')))
const log=(kind,data)=>console.log(JSON.stringify({kind,...data}))
const get=d=>p.evaluate(d=>qaR5.inspect(d),d)
const wait=(f,arg,timeout=6500)=>p.waitForFunction(f,arg,{timeout,polling:45})
const record=async()=>p.evaluate(()=>qaR5.events.length)
const since=n=>p.evaluate(n=>qaR5.events.slice(n),n)
const disk=()=>{
  const base=join(root,'data/default-user/chats')
  const lists=readdirSync(base,{recursive:true}).filter(f=>f.endsWith('.jsonl')).map(f=>{
    const file=join(base,f)
    assert.equal(realpathSync(file),file)
    return readFileSync(file,'utf8').trim().split(/\r?\n/).map(x=>JSON.parse(x)).filter(x=>'mes' in x)
  }).filter(a=>a[0]?.variables?.[0]?.stat_data?.天地灵宝?.标识==='furnace')
  assert.equal(lists.length,1)
  return lists[0].flatMap((m,i)=>{
    if(![2,4].includes(i))return []
    const ids=m.variables.map(v=>v.remake_meta.candidateId.slice(0,10))
    return [{i,n:m.swipe_id,ids,text:m.mes===m.swipes[m.swipe_id],ok:m.variables.every(v=>v.remake_meta.verdict==='OK'&&!v.remake_pending)}]
  })
}
let parent
async function checkpoint(label){
  const ui=await get()
  const until=Date.now()+6500
  let read,ok=false
  do{
    try{
      read=disk()
      const m=read.at(-1)
      ok=m?.i===ui.row&&m.n===ui.n&&m.ok&&m.text&&JSON.stringify(m.ids)===JSON.stringify(ui.ids)
      if(ok)break
    }catch(e){if(!['EBUSY','EPERM'].includes(e.code)&&!(e instanceof SyntaxError))throw e}
    await pause(100)
  }while(Date.now()<until)
  log('disk',{label,ok,read})
  assert(ok&&ui.text&&ui.verdict==='OK')
  if(parent)assert.deepEqual(read[0],parent)
  return read
}
async function locate(d,pace){
  if(pace!=='fast'&&pace!=='edge')await p.evaluate(()=>qaR5.idle())
  await p.evaluate(d=>{
    const b=document.querySelector('#chat .mes[mesid="'+qaR5.inspect().row+'"] .swipe_'+d)
    if(b&&!qaR5.inspect(d).hit)b.scrollIntoView({block:'nearest',behavior:'instant'})
  },d)
  const start=Date.now()
  let last,stable=0,transitionSeen=false
  while(Date.now()-start<6500){
    const s=await get(d)
    if(pace==='edge'&&s.sw==='swiping'&&!transitionSeen){
      log('transition',{d,s})
      transitionSeen=true
    }
    if(!s.hit&&last&&s.y!==last.y){
      log('scroll',{d,y:s.y,sw:s.sw})
      await p.evaluate(d=>{
        const now=qaR5.inspect(d)
        if(!now.hit&&(now.y>innerHeight||now.y<0))
          document.querySelector('#chat .mes[mesid="'+now.row+'"] .swipe_'+d)?.scrollIntoView({block:'center',behavior:'instant'})
      },d)
    }
    const valid=s.hit&&s.enabled&&!s.anim&&!s.busy&&s.text&&(pace!=='edge'||s.sw==='none')
    if(valid){
      if(pace==='fast'||pace==='edge')return s
      if(last&&s.x===last.x&&s.y===last.y)stable++
      else stable=0
      if(stable>=2)return s
    }else stable=0
    last=s
    await pause(pace==='fast'||pace==='edge'?12:100)
  }
  log('unavailable',{pace,d,last})
  throw Error('button not hit-testable')
}
async function switchOne(label,pace,dom=false){
  const from=await record(),initial=await get()
  assert.equal(initial.total,2)
  const target=1-initial.n,d=target?'right':'left'
  const before=await locate(d,pace)
  assert(before.n===initial.n&&before.total===2)
  if(dom){
    await p.evaluate(d=>document.querySelector('#chat .mes[mesid="'+qaR5.inspect().row+'"] .swipe_'+d).click(),d)
  }else await p.mouse.click(before.x,before.y)
  let ok=true
  try{await wait(target=>{
    const s=qaR5.inspect()
    return !s.busy&&s.n===target&&s.text&&s.total===2
  },target)}catch(e){if(e.name!=='TimeoutError')throw e;ok=false}
  const after=await get(d)
  log('selection',{label,pace,dom,d,ok,initial,before,after,events:await since(from)})
  if(!ok)process.exitCode=1
  assert.deepEqual(after.ids,before.ids)
  assert.equal(after.calls,before.calls)
  assert.equal(after.total,2)
  assert(after.text&&after.verdict==='OK')
  if(!ok){
    await checkpoint('timeout-'+label)
    assert.equal(after.n,before.n)
    await pause(950)
  }
  return ok
}
async function pair(label,pace,dom=false){
  const n=await record()
  if(pace==='normal')await pause(950)
  const first=await switchOne(label+'a',pace,dom)
  let second=false
  if(first){
    if(pace==='normal')await pause(900)
    second=await switchOne(label+'b',pace,dom)
  }
  await checkpoint(label)
  log('pair',{label,first,second,events:await since(n)})
}
async function generate(i){
  const start=await record(),swipe=i%2===1
  await p.evaluate(i=>qaR5.plan(i),i)
  if(swipe){
    const btn=await locate('right','old')
    assert(btn.n===0&&btn.verdict==='OK')
    await p.mouse.click(btn.x,btn.y)
    await wait(()=>qaR5.inspect().busy||qaR5.inspect().total===2,null,15000)
    log('during',{i,left:await get('left'),right:await get('right')})
    await p.evaluate(()=>qaR5.release())
  }else{
    if(i===2)await p.locator('#send_textarea').fill('天快黑了，我先不赶路，就在这儿歇二十分钟。')
    await p.locator('#remake_d_run_btn').click({timeout:6500})
  }
  await wait(i=>{
    const s=qaR5.inspect()
    return s.row===(i<2?2:4)&&s.n===i%2&&!s.busy&&s.ids[s.n]&&s.verdict==='OK'&&s.text
  },i,20000)
  log('generated',{i,settled:await get(),events:await since(start)})
}
async function quick(restart){
  const q=p.locator('#cr-quick'),input=p.locator('#send_textarea')
  const before=await get(),draft=await input.inputValue()
  const label='听雪',reply='我就站在原地，听一听风里的动静。',prefix='我抬起头。'
  await input.fill(prefix)
  await p.locator('#remake_d_quick').click()
  await q.locator('[data-category="custom"]').click()
  if(!restart){
    await q.getByLabel('按钮名称').fill(label)
    await q.getByLabel('回复内容').fill(reply)
    await q.getByRole('button',{name:'添加',exact:true}).click()
    await p.keyboard.press('Escape')
    await p.locator('#remake_d_quick').click()
    await q.locator('[data-category="custom"]').click()
  }
  const pick=q.locator('button.cr-fill').filter({hasText:label})
  await pick.click()
  assert.equal(await input.inputValue(),prefix+'\n'+reply)
  await p.keyboard.press('Escape')
  await input.fill(draft)
  const after=await get()
  assert.deepEqual(after.ids,before.ids)
  assert(after.row===before.row&&after.n===before.n&&after.calls===before.calls)
  log('quick',{restart,inserted:true,sends:0})
}
await execute(async()=>{
  await wait(()=>!!window.qaR5)
  log('begin',{mode,first:await get(),cold:await p.evaluate(()=>!!SillyTavern.getContext().chat.at(-1)?.tt_swipe_cold)})
  if(mode==='finish'){
    await p.evaluate(()=>qaR5.finish())
    return
  }
  if(mode==='edge'){
    await p.evaluate(()=>qaR5.hydrate())
    ;[parent]=await checkpoint('edge-open')
    await pair('edge','edge')
    await pause(650)
    await checkpoint('edge-close')
    log('summary',{history:await since(0),calls:await p.evaluate(()=>qaR5.calls)})
    await p.evaluate(()=>qaR5.finish())
    return
  }
  if(mode==='quick'){
    ;[parent]=await checkpoint('quick')
  }else if(mode!=='restart'){
    if(mode==='start'){
      await generate(0)
      await generate(1)
    }
    if(mode!=='continue4'){
      await checkpoint('pair2')
      if(mode==='fromScroll')await switchOne('2-scroll','normal')
      else{
        await pair('2-fast','fast')
        await pair('2-normal','normal')
      }
      await pair('2-dom','old',true)
      ;[parent]=await checkpoint('next')
      await generate(2)
      await generate(3)
    }
    await pair('4-fast','fast')
    await pair('4-normal','normal')
    await pair('4-dom','old',true)
    await switchOne('4-persist','normal')
  }else{
    await p.evaluate(()=>qaR5.hydrate())
    ;[parent]=await checkpoint('restart')
    await pair('restart-fast','fast')
    await pair('restart-normal','normal')
    await switchOne('restart-persist','normal')
    await checkpoint('beforeBurst')
    // Start at candidate 2. Only reverse as soon as the first is selected and
    // the opposite button really lies under the mouse. Never click to retry.
    if((await get()).n===1)await pair('restart-burst','fast')
  }
  await quick(mode==='restart')
  await pause(650)
  await checkpoint('final')
  log('summary',{history:await since(0),calls:await p.evaluate(()=>qaR5.calls)})
  await p.evaluate(()=>qaR5.finish())
})
