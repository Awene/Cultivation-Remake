import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {buildOpening, openingMessage} from './cultivation-remake/src/opening-state.mjs'
import {presetChoices} from './cultivation-remake/ui/opening/choices.mjs'
import {hashText} from './cultivation-remake/lib/settlement/mvu-commit.mjs'
import {selected, readFloor} from './cultivation-remake/ui/status/read.mjs'
import {panelHtml} from './cultivation-remake/ui/status/view.mjs'

const read=f=>JSON.parse(readFileSync(new URL('./cultivation-remake/data/'+f+'.json',import.meta.url)))
const data={rawGraph:read('fanjie_graph'),loreDomains:read('lore_domains'),hanPreset:read('preset_han'),hanLore:read('lore_han'),npcCatalog:read('characters')}

test('只读楼层状态栏按首楼存档取值，渲染六页不改正文、变量或公开未识之人的真名',async()=>{
  const c={...presetChoices(0),name:'苏照月',background:'雪谷巡山'}
  const opening=buildOpening(data,c)
  opening.save.人物[c.name].资源池.气血损失=42
  const json=JSON.stringify(openingMessage(opening,'本格修仙'))
  const msg=JSON.parse(json)
  const slot=selected([msg],0)
  const p=await readFloor(slot)
  assert.equal(p.姓名,c.name)
  assert.equal(p.气血,p.气血上限-42)
  assert.equal(JSON.stringify(msg),json)
  for(const page of ['人物','修行','行囊','随行','人物志','行迹']){
    const html=panelHtml({...p,身世:'<img src=x>'},{page},0,0,'side',false)
    assert.match(html,/苏照月/)
    assert.doesNotMatch(html,/undefined|NaN|厉无常|<img src=x>/)
    if(page==='人物')assert.match(html,/&lt;img src=x&gt;/)
    if(page==='人物志')assert.match(html,/绿衫修士/)
  }
  slot.stat_data.人物[c.name].持有.灵石++
  await assert.rejects(readFloor(slot),/存档校验不符/)
})

test('只选本楼当前已提交候选，忽略待结算、用户、系统和被编辑的消息',()=>{
  const input={is_user:true,mes:'巡山'}
  const meta={floor:2,swipe:1,textHash:hashText('落雪'),inputHash:hashText(input.mes),commitVersion:'v1'}
  const slot={remake_meta:meta,stat_data:{}}
  const reply={mes:'落雪',swipe_id:1,variables:[null,slot]}
  const pick=(patch={},question=input)=>selected([{},question,{...reply,...patch}],2)
  assert.equal(pick(),slot)
  assert.equal(pick({},{...input,mes:'回家'}),undefined)
  assert.equal(pick({},{...input,is_system:true}),undefined)
  for(const patch of [{is_user:true},{is_system:true},{mes:'晴天'},{swipe_id:0},
    {variables:[null,{...slot,remake_pending:true}]}]){
    assert.equal(pick(patch),undefined)
  }
  assert.equal(selected([reply],0),undefined)
})

test('两楼状态栏同步日夜，切换过程中不再调度渲染，不替换面板或重读 MVU',async t=>{
  const keys=['document','SillyTavern','requestAnimationFrame','MutationObserver','RemakeTheme']
  const previous=keys.map(k=>Object.getOwnPropertyDescriptor(globalThis,k))
  t.after(()=>keys.forEach((k,i)=>{
    if(previous[i])Object.defineProperty(globalThis,k,previous[i])
    else delete globalThis[k]
  }))
  const nodes=[],frames=[]
  function element(){
    const node={style:{removeProperty(){},setProperty(){}},dataset:{},isConnected:true,
      setAttribute(k,v){this[k]=v},addEventListener(k,f){this[k]=f},append(...items){this.children=items},
      attachShadow(){return this.shadowRoot=element()},
      querySelector(sel){if(sel==='[data-action="theme"]')return this.toggle??=element()}}
    return node
  }
  const chat=[0,1].map(i=>{
    const m=openingMessage(buildOpening(data,presetChoices(1)),'本格修仙')
    m.variables[0].remake_meta.floor=i
    nodes.push({closest:()=>({getAttribute:()=>String(i)}),querySelector:()=>nodes[i].host,append:host=>{nodes[i].host=host}})
    return m
  })
  const area={querySelectorAll:()=>nodes.map(n=>n.host)}
  globalThis.document={documentElement:element(),createElement:element,querySelectorAll:()=>nodes,getElementById:id=>id==='chat'?area:null}
  globalThis.SillyTavern={getContext:()=>({getCurrentChatId:()=>'试阅'})}
  globalThis.MutationObserver=class{observe(){}}
  globalThis.requestAnimationFrame=fn=>frames.push(fn)
  const {mountStatus}=await import('./cultivation-remake/ui/status/index.mjs')
  mountStatus({bound:()=>true,st:{chat,event_types:{}}})
  frames.shift()()
  await new Promise(resolve=>setImmediate(resolve))
  const boxes=nodes.map(n=>n.host.shadowRoot.children[1])
  for(const box of boxes){
    assert.match(box.children[0].innerHTML,/陆长青/)
    box.children[0].innerHTML='已展开的行囊'
  }
  const click=()=>nodes[0].host.shadowRoot.click({target:{closest:()=>({dataset:{action:'theme'}})}})
  const first=RemakeTheme.value
  click()
  assert.notEqual(first,RemakeTheme.value)
  for(const box of boxes)assert.equal(box.dataset.theme,RemakeTheme.value)
  RemakeTheme.set(first)
  for(const box of boxes){
    assert.equal(box.dataset.theme,first)
    assert.equal(box.children[0].innerHTML,'已展开的行囊')
  }
  assert.equal(frames.length,0)
})
