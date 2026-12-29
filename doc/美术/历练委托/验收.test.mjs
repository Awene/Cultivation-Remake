import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {runInNewContext,Script} from 'node:vm'
import {bundle} from './导出.mjs'

const read=file=>readFileSync(new URL(file,import.meta.url),'utf8')
const samples=runInNewContext(read('样例.js')+'\nwindow.QuestSamples',{window:{}})
const events=id=>samples.find(s=>s.id===id).events
// 仅读取契书实际使用的交割解析函数。弹窗在这里不会打开。
const {payment}=runInNewContext(read('契书.js')+'\nwindow.QuestUI',{
  window:{},document:{getElementById:()=>({addEventListener(){}})}
})

test('雪谷断桥四次回执共用原约，目标达成不等于交割',()=>{
  const story=events('bridge')
  assert.equal(story.map(e=>e.op).join(),'接取,推进,达成,交付')
  assert.equal(story.map(e=>e.terms.status).join(),'进行中,进行中,待结算,已结清')
  for(const e of story){
    assert.equal(e.terms.title,story[0].terms.title)
    assert.deepEqual(e.art,story[0].art)
    assert.equal(e.panel.data.标题,'历练 · '+e.terms.title+' · '+e.terms.status)
    if(e.terms.progress)assert.ok(e.panel.data.变化.includes('进展 · '+e.terms.progress))
  }
  const paid=payment(story.at(-1))
  assert.equal(Number(paid.money.value),100)
  assert.equal(paid.items.map(x=>x.kind+'×'+x.qty).join(),'物品×1,装备×1,物品×2')
})

test('交割只从实际收付行取数。公私委托的名称、方向、数量与图样一一对应',()=>{
  assert.ok(events('private').every(e=>e.avatar&&e.terms.issuer==='韩映雪'))
  for(const {events} of samples)for(const e of events){
    const {money,items}=payment(e)
    if(e.op!=='交付'){
      assert.equal(money,undefined)
      assert.equal(items.length,0)
      continue
    }
    assert.equal(Number(money?.value??0),e.terms.currency)
    assert.equal(items.length,e.art.length)
    for(const [i,item] of items.entries()){
      const source=e.art[i]
      assert.equal(item.role,source.role)
      assert.equal(item.name,source.name)
      assert.equal(item.qty,source.qty)
      assert.deepEqual(item.def,source.def)
    }
  }
  const e=structuredClone(events('bridge').at(-1))
  e.panel.data.变化=['约定报酬 · 100 灵石、归雪剑×1','灵石 +30，余额 630']
  assert.equal(payment(e).items.length,0)
  assert.equal(Number(payment(e).money.value),30)
})

test('双十二项实物、长篇委托和纯剧情回报',()=>{
  for(const e of events('many')){
    for(const role of ['submit','reward'])assert.equal(e.art.filter(a=>a.role===role).length,12)
  }
  const long=events('long').at(-1).terms
  assert.ok(long.title.length>15&&long.goal.length>60&&long.delivery.length>60&&long.favor.length>60)
  const favor=events('favor').at(-1)
  assert.ok(favor.terms.favor&&favor.op==='交付'&&!favor.terms.currency&&!favor.art.length)
})

test('同楼五事依次编号，两笔交付只列在楼末。失败、放弃、逾期各自独立',()=>{
  const rows=events('together')
  assert.equal(new Set(rows.map(e=>e.panel.id)).size,5)
  assert.equal(rows.filter(e=>e.placement==='body').length,3)
  const end=rows.filter(e=>e.placement==='end')
  assert.equal(end.map(e=>e.op).join(),'交付,交付')
  assert.equal(end.reduce((sum,e)=>sum+Number(payment(e).money.value),0),120)
  const [failed]=events('fail'),[abandoned]=events('abandon'),[expired]=events('expired')
  assert.equal(failed.terms.status,'失败')
  assert.ok(failed.panel.data.变化.some(line=>/^进展 · .+/.test(line)))
  assert.equal(abandoned.terms.status,'放弃')
  assert.equal(expired.placement,'end')
  assert.equal(expired.panel.id,'end')
  assert.ok(expired.panel.data.变化.includes('委托「'+expired.terms.title+'」逾期，未发奖。'))
})

test('单页内嵌全部脚本、画稿和头像，先同步主题再按源顺序加载正文脚本',()=>{
  const html=bundle()
  const markup=html.replace(/(<script\b[^>]*>)[\s\S]*?<\/script>/g,'$1</script>')
  assert.ok(!/<(?:script|img)\b[^>]*\bsrc="(?!data:)|<link rel="stylesheet"/.test(markup))
  assert.ok(markup.includes('src="data:image/png;base64,'))
  assert.ok(markup.includes('#bill .emblem{background-image:url("data:image/png;base64,'))
  assert.ok(!markup.includes('--atlas:url("data:'))
  for(const [,src] of markup.matchAll(/url\(\s*["']?([^\s"')]+)/g)){
    assert.ok(/^(data:|#|%23)/.test(src),src.slice(0,60))
  }
  const scripts=[...html.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/g)]
  const files=[...read('index.html').matchAll(/<script\b[^>]*src="([^"]+)"/g)]
  assert.equal(scripts.length,files.length)
  assert.ok(html.indexOf('<script data-remake-preview>')<html.indexOf('<body>'))
  for(const [i,[,file]] of files.entries()){
    const code=scripts[i][1]
    if(i)assert.ok(scripts[i].index>html.indexOf('</dialog>'))
    assert.ok(code.trim()===read(file).trim(),file)
    new Script(code,{filename:file})
  }
})
