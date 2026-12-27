// 从 file:// 入口验证地志、州域导航和图片，输出只写入已忽略的核对目录。
import assert from 'node:assert/strict'
import fs from 'node:fs'
import {fileURLToPath} from 'node:url'
import {chromium} from 'playwright-core'

process.chdir(fileURLToPath(new URL('.',import.meta.url)))
fs.mkdirSync('核对',{recursive:true})
const graph=JSON.parse(fs.readFileSync('../编图/凡界图谱.json','utf8'))
const url=new URL('../凡界舆图.html',import.meta.url).href
const browser=await chromium.launch({channel:'msedge',headless:true})
const fail=[]
try {
  for(const [width,height] of [[1480,920],[390,844]]) {
    const p=await browser.newPage({viewport:{width,height},reducedMotion:'reduce'})
    p.on('pageerror',e=>fail.push(e.message))
    p.on('requestfailed',r=>{if(!r.failure().errorText.includes('ABORTED'))fail.push(decodeURI(r.url()))})
    await p.goto(url)
    const ready=()=>p.waitForFunction(()=>!raf && base.naturalWidth && [...cache.values()].every(i=>i.complete),null,{timeout:20000})
    await ready()
    const buttons=p.locator('#domainNav [data-code]')
    assert.deepEqual(await buttons.allTextContents(),graph.domains.map(d=>d.name))
    const notes=await p.evaluate(()=>interactive.map(o=>[o.i,o.id,o.worldId,o.domainName,o.text,plateFor(o)]))
    for(const n of graph.nodes){
      const o=notes.find(r=>r[1]===n.legacyId)
      assert.ok(o && o[2]===n.id && o[3]===n.domain && o[4].length>0,n.id)
    }
    const draw=async name=>p.screenshot({path:'核对/'+name+'-'+width+'.jpg',quality:95})
    const outside=[]
    for(const [i,d] of graph.domains.entries()){
      await buttons.nth(i).click()
      await p.waitForFunction(()=>!fit && !activePart && view.s>homeScale())
      await p.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve(true)))))
      const r=await p.evaluate(({code,name})=>{
        const invalid=interactive.filter(o=>o.kind==='point' && o.domainCode===code && !groups[name](o))
        const points=interactive.filter(o=>o.kind==='point' && groups[name](o))
        const missed=points.filter(o=>{
          const [x,y]=pixel([o.x,o.y])
          return x<0 || x>view.width || y<0 || y>view.height
        })
        return [invalid.length,points.length,missed.map(o=>o.name)]
      },d)
      assert.ok(!r[0] && r[1]>=graph.nodes.filter(n=>n.domain===d.name).length,d.name)
      if(r[2].length) outside.push([d.name,r[2]])
    }
    console.log(width,'州域外漏点',JSON.stringify(outside))
    if(outside.length)fail.push(outside)
    await p.click('#home')
    await ready()
    for(const name of ['静思壁','伏鼓虫驿','星纱东泊坞','浮秧里','悬海宫','东渊观潮阶','搁星船坞']){
      await p.evaluate(n=>{location.hash=encodeURIComponent(n)},name)
      await p.waitForFunction(n=>$('#title').textContent===n && $('#painting').naturalWidth>0,name)
      await ready()
      assert(await p.isHidden('#visit'))
      const note=await p.evaluate(()=>FANJIE_LORE.nodes[places[active].id])
      assert.equal(await p.textContent('#desc'),note.text)
      if(name==='搁星船坞'){
        assert.equal(note.art,'01_赤州/风物/loc_fj_01_042.webp')
        assert.equal(await p.getAttribute('#painting','src'),note.art)
      }
      await draw(name)
      if(name==='静思壁'||name==='搁星船坞'){
        await p.click('#scene')
        await p.waitForFunction(()=>$('#unroll img').naturalWidth>0)
        assert.ok(await p.evaluate(()=>$('#unroll img').currentSrc===$('#painting').currentSrc),name+'展卷图源')
        await draw(name+'展卷')
        await p.click('#shut')
      }
      await p.click('#close')
    }
    for (const n of graph.nodes.filter(n=>n.alias)) {
      await p.evaluate(a=>{location.hash=encodeURIComponent(a)},n.alias)
      await p.waitForFunction(id=>places[active]?.worldId===id,n.id,{timeout:5000})
      assert.equal(await p.textContent('#title'),n.name)
      await p.click('#close')
    }
    await p.click('#toggle')
    await p.click('#back')
    for(const [oldName,name] of [['寒玉绝壁','静思壁'],['黑市','舷下夜市'],['瀑布','锦源瀑']]){
      await p.locator('#query').fill(oldName)
      assert.ok(await p.locator('#list strong').filter({hasText:name}).count(),oldName)
    }
    await p.locator('#query').fill('')
    await p.locator('#genres button').filter({hasText:'琼州'}).click()
    assert((await p.locator('#list strong').count())>=59)
    await draw('目录')
    if(width>1000){
      const result=await p.evaluate(async()=>{
        const bad=[]
        for(const o of interactive){
          openPlace(o.i,false)
          const n=FANJIE_LORE.nodes[o.id]
          if($('#desc').textContent!==(n?.text || o.text) || !$('#visit').hidden ||
            $('#title').textContent!==o.name || !$('#rubric').textContent.startsWith(o.domainName)
            || $('#painting').getAttribute('src')!==plateFor(o))bad.push(o.name)
        }
        let next=0
        async function decode(){
          while(next<interactive.length){
            const o=interactive[next++]
            const im=new Image()
            im.src=plateFor(o)
            try {await im.decode()}catch{bad.push(o.name+' 无法解码')}
          }
        }
        await Promise.all(Array.from({length:6},decode))
        return {total:interactive.length,pictures:interactive.filter(o=>o.kind==='point' && o.art?.includes('/风物/loc_fj_')).length,bad}
      })
      console.log('展卷与图文核验',result)
      assert.deepEqual(result.bad,[])
    }
    await p.close()
  }
  assert.deepEqual(fail,[])
} finally {
  await browser.close()
}
