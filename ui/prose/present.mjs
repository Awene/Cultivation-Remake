// 只读所选候选的 panels。这里不引用 stat_data，也不拿后续楼层的持有补历史。
import '../theme.js'
import '../item-icons.mjs'
import {arrivalLayout} from './arrival.mjs'
import * as view from './library.mjs'
import {art} from './media.mjs'
import {endBook} from './volume.mjs'
import {node,pointNotice} from './common.mjs'
import {receiptLayouts,sceneKind} from './receipts.mjs'
import {actionLayouts,actionState,restoreAction,sightingsTogether,intentSelector,refreshIntents} from './actions.mjs'
import {selectionLayouts,selectionState,restoreSelection} from './selection.mjs'
import {refreshOffers as refreshLists,offerSelector as lists} from './selection.mjs'
export const offerSelector=lists+','+intentSelector
export function refreshOffers(root,recent,save,chat=[]){
  refreshLists(root,recent,save)
  refreshIntents(root,chat,save)
}
export {pointNotice}

// 同一 scene 也承载转场、钱物和生产。只匹配明确的分流标题，不按摘要中的关键词过滤。
const quietScenes=new Set(['典籍登记','物品登记','配方典籍','生产工具','出战配置'])
export const silent=p=>p?.type==='attributes'||p?.type==='heart'||
  (p?.type==='scene'&&quietScenes.has(p.data?.标题))

const byType=new Map([
  ['character','character'],
  ['quest','quest'],['items','market'],['cultivation','cultivation'],['dual','dual'],
  ['medicine','medicine'],['breakthrough','breakthrough'],
  ['noncombat','check'],['field_use','field'],['transfer','transfer'],
  ['retraining','retrain'],['physique','physique'],['study','study']
])
export function presentation(p){
  if(p?.type==='battle'&&p.title&&Array.isArray(p.rounds)&&p.rounds.length)return 'battle'
  const d=p?.data
  if(!d)return
  if(p.type==='medicine'&&d.标题==='服用洗髓丹')return 'marrow'
  if(p.type==='scene'){
    if(d.标题==='战后搜刮')return 'loot'
    if(d.标题==='灵兽化形')return 'transform'
    return sceneKind(d)
  }
  if(p.type==='learning'){
    if(['师徒研习','自主研习'].includes(d.标题))return 'training'
    if(/^(抄录|默写|拓印) · .+/.test(d.标题))return 'scribe'
  }
  return byType.get(p.type)
}

// 只拆解回执中明列的读数。无法拆出的旧格式仍用原卡。
const reading=v=>v==='接近 100'?undefined:Number(v)
export function parseTransfer(d){
  if(!['传功结算','夺灵结算'].includes(d.标题)||!Array.isArray(d.变化))return
  const [loss,rate,gain,after,...other]=d.变化
  const a=loss?.match(/^(.+) · (\S+) (接近 100|[\d.]+)% → (接近 100|[\d.]+)%（扣除 ([\d.e+-]+) 点）$/)
  const b=gain?.match(/^(.+) · 修为 \+([\d.e+-]+) 个百分点(.*)$/)
  const c=after?.match(/^(\S+) (接近 100|[\d.]+)% → (\S+) (接近 100|[\d.]+)% · (天谴 .+)$/)
  if(!a||!b||!c||!rate)return
  const at=(realm,n)=>({realm,progress:reading(n)})
  const entries=[
    {role:d.标题==='传功结算'?'转出':'被夺',name:a[1],previous:at(a[2],a[3]),current:at(a[2],a[4]),delta:-Number(a[5])},
    {role:'接收',name:b[1],previous:at(c[1],c[2]),current:at(c[3],c[4]),delta:Number(b[2])}
  ]
  if(entries.some(x=>!Number.isFinite(x.delta)||![x.previous,x.current].every(v=>Number.isFinite(v.progress)&&v.progress>=0&&v.progress<=100)))return
  return {entries,rate,notes:[b[3].replace(/^，/,''),c[5],...other].filter(Boolean)}
}
// HTML 仅由仓库内固定画框和共享图鉴生成。候选文字始终经 textContent 挂入。
function template(parent,source){
  const t=document.createElement('template')
  t.innerHTML=source
  parent.append(t.content)
}
function transfer(d){
  const values=parseTransfer(d)
  if(!values)return
  const page=node('section','result')
  page.setAttribute('aria-label',d.标题)
  const header=node('header','result-top'),logo=node('span','art')
  template(logo,'<svg viewBox="0 0 180 150" aria-hidden="true"><use href="#stream"/></svg>')
  header.append(logo,node('h2','',d.标题.slice(0,2)),node('span','ruling'),node('div','context',values.rate))
  const progress=node('div','progress'),bottom=node('div','notes')
  for(const note of values.notes)bottom.append(node('span',/天谴|死亡|溢出|失败/.test(note)?'cost':'',note))
  page.append(header,progress,bottom)
  view.Progress.draw(progress,values.entries)
  return page
}
function transform(d){
  const [change,...rest]=d.变化
  const pair=change?.match(/^灵兽「(.+?)」已永久化形为(.+?)，此后以独立人物行动。$/)
  if(!pair)return
  const box=node('div')
  template(box,view.transformHTML)
  const scroll=box.querySelector('.scroll')
  const origin=box.querySelector('.origin')
  origin.innerHTML=RemakeIcons.icon({kind:'灵兽',name:pair[1]},{size:108})
  RemakeCompanionArt.mount(origin,{kind:'灵兽',name:pair[1],origin:pair[2]})
  for(const [side,name] of [['.left',pair[1]],['.right',pair[2]]]){
    const part=scroll.querySelector(side)
    part.querySelector('h2').textContent=name
    part.classList.toggle('long',name.length>3)
  }
  if(pair[1]===pair[2])scroll.querySelector('.caption').textContent='沿用原名，永久化形后独立行动'
  if(!matchMedia('(prefers-reduced-motion:reduce)').matches)view.animateScroll(scroll)
  for(const line of rest)box.append(node('p','foot',line))
  return box
}
function loot(d){
  if(!d.变化?.length)return
  const sheet=node('section','receipt')
  const head=node('header')
  head.append(node('h2','',d.标题),node('small','',[d.时间,d.经过时间&&'耗时 '+d.经过时间].filter(Boolean).join(' · ')))
  sheet.append(head)
  for(const line of d.变化){
    const match=line.match(/^(.+?) · (.+) ×\s*(\d+)$/)
    const row=node('div','picked')
    if(match){
      const [,owner,name,count]=match
      const kind=name==='灵石'?'灵石':/的(尸体|遗骸)$/.test(name)?'尸体':'物品'
      row.innerHTML=RemakeIcons.icon({名称:name},{kind,name,size:38})
      row.append(node('small','',owner),node('span','',name),node('b','','× '+count))
    }else row.textContent=line
    sheet.append(row)
  }
  if(d.地点)sheet.append(node('p','foot',d.地点))
  return sheet
}

const layouts={
  character:arrivalLayout,
  ...receiptLayouts,...selectionLayouts,...actionLayouts,
  check:[[view.CheckCSS],p=>view.CheckUI.render(p.data),view.checkArt],
  field:[[view.CheckCSS,view.FieldCSS],p=>view.FieldUI.render({data:p.data}),view.checkArt],
  transfer:[[view.ProgressCSS,view.ResultCSS],p=>transfer(p.data),view.progressArt],
  retrain:[[view.RetrainCSS],p=>view.RetrainUI.render(p.data)],
  physique:[[view.RetrainCSS,view.PhysiqueCSS],p=>view.PhysiqueUI.render(p.data)],
  study:[[view.RetrainCSS,view.StudyCSS],panel=>view.StudyUI.render({panel})],
  training:[[view.RetrainCSS,view.TrainingCSS],p=>view.TrainingUI.render(p.data)],
  scribe:[[view.RetrainCSS,view.StudyCSS,view.ScribeCSS],panel=>view.ScribeUI.render({panel})],
  transform:[[view.TransformCSS],p=>transform(p.data)],
  loot:[[],p=>loot(p.data)],
  book:[[view.EndingCSS,view.NewsCSS,view.BookCSS],endBook]
}
const baseCSS=`
:host{display:block;min-width:0;max-width:100%;margin:1em 0;white-space:normal;text-align:left;text-indent:0;letter-spacing:normal;text-shadow:none}
.paper{
  --ink:#242d40;--soft:#52607a;--veil:#fafbfcef;--seal:#a9302b;--gold:#886333;--line:#80603552;--edge:#54658232;
  --hover:#a8723111;--jade:#146856;--gain:#12644e;--moonlight:#596496;--wash:#fcf8ee;--sheet:#fffaf1;
  --kai:KaiTi,"楷体","Kaiti SC",STKaiti,FangSong,serif;--flow:STXingkai,"华文行楷",var(--kai);--song:"Songti SC",SimSun,"宋体",serif;
  color-scheme:light;container-type:inline-size;display:flow-root;overflow-wrap:anywhere;min-width:0;
  background:var(--veil);color:var(--ink);font:18px/1.6 var(--kai)
}
.paper[data-theme=night]{
  color-scheme:dark;--ink:#f0ede8;--soft:#bdc9dc;--seal:#ffab92;--gold:#e4c697;--gain:#9ee3cd;--moonlight:#ebdca9;
  --line:#ceae785c;--edge:#a7badc44;--hover:#ead39916;--veil:#1b293ef5;--jade:#9ad5c5;--wash:#1e2e42;--sheet:#202f43
}
*,*::before,*::after{box-sizing:border-box}
[hidden]{display:none!important}
h1,h2,h3,p{margin:0}
button,summary{cursor:pointer;touch-action:manipulation}
button{font:inherit;color:inherit;border:0;background:none;min-height:42px;max-width:100%;padding:.25em .55em}
button:hover{background:var(--hover);color:var(--seal)}
:focus-visible{outline:2px solid var(--seal);outline-offset:-3px}
summary{list-style:none}
summary::-webkit-details-marker{display:none}
#effects .gain{color:var(--gain)}#effects .loss{color:var(--seal)}
.receipt{padding:14px 5%;border-block:1px solid var(--line);background:var(--day-clouds,linear-gradient(110deg,var(--sheet),var(--veil)))}
.receipt header,.picked{display:flex;align-items:center;gap:6px 14px;flex-wrap:wrap}
.receipt h2{font:28px/1.4 var(--flow);letter-spacing:.06em}
.receipt header{justify-content:space-between;margin-bottom:9px}
.receipt small,.foot{color:var(--soft);font-size:16px}
.foot{margin-top:8px}
.picked{padding:8px 0;border-top:1px solid var(--edge)}
.picked span{flex:1 1 30%}.picked b{font-weight:500;color:var(--gold)}
@container(max-width:430px){.picked{gap:4px 8px}.picked small{max-width:24%}}
`
const adjustments=`
.paper>:is(.judgment,.slip,.practice,.retrain,.physique,.study),.paper .scroll{margin-block:0}
.paper .result-top .context{max-width:100%;flex-wrap:wrap}
.paper .notes span{min-width:0}
.paper #privateStory{white-space:pre-line}
.paper #finish #life{text-wrap:balance}
.paper #book [hidden]{display:none!important}
.paper #entries{min-width:0;flex-wrap:wrap;justify-content:center}
@container (min-width:801px) and (max-width:1060px){
  .paper #entries.full{gap:4px}
  .paper #entries.full button{padding-inline:5px;font-size:18px;gap:5px}
  .paper #entries.full :is(.emblem,.bell){width:36px}
}
@container (max-width:555px){
  .paper #entries.full{
    display:grid;grid-template-columns:repeat(2,minmax(0,1fr));width:100%;gap:0
  }
  .paper #book #entries.full::before,
  .paper #book #entries.full::after{display:none}
  .paper #entries button{padding:6px 3px;font-size:16px;letter-spacing:0;gap:3px}
  .paper #entries :is(.emblem,.bell){width:28px}
}
@container (max-width:430px){
  .paper #entries.full button{flex-direction:column;min-height:74px}
  .paper #entries.full small{position:absolute;top:6px;left:calc(50% + 13px)}
  .paper .notes{display:grid}
  .paper .notes span::after{display:none}
}
@media(prefers-reduced-motion:reduce){*,*::after,*::before{animation:none!important;transition:none!important}}
`
const sheets=new Map()
function styles(root,kind,css){
  const text=()=>[baseCSS,view.DayPaperCSS,...css,adjustments].join('\n')
  if('adoptedStyleSheets' in root&&globalThis.CSSStyleSheet?.prototype.replaceSync){
    if(!sheets.has(kind)){
      const sheet=new CSSStyleSheet()
      sheet.replaceSync(text())
      sheets.set(kind,sheet)
    }
    root.adoptedStyleSheets=[sheets.get(kind)]
  }else root.append(node('style','',text()))
}

const selector='.remake-event[data-remake-icons]'
const setTheme=el=>{if(el)el.dataset.theme=RemakeTheme.dark?'night':'day'}
RemakeTheme.onChange(()=>{
  for(const el of document.querySelectorAll(selector))setTheme(el.shadowRoot?.querySelector('.paper'))
})

// HTML 格式化完成后再挂载。浏览器不支持隔离样式、旧回执缺项或绘制异常时保留原卡。
export function eventSlots(el,portrait){
  const tasks=[]
  return {
    place(kind,panel,fallback){
      if(!kind||!el.ownerDocument?.createElement||!el.querySelectorAll)return fallback
      const i=tasks.push({kind,panel})-1
      return '<div data-remake-placement="'+i+'">'+fallback+'</div>'
    },
    mount(){
      if(!tasks.length)return
      for(const slot of el.querySelectorAll('[data-remake-placement]')){
        const task=tasks[slot.dataset.remakePlacement]
        if(!task||!Object.hasOwn(tasks,slot.dataset.remakePlacement))continue
        if(!slot.parentNode)continue
        const {kind,panel}=task
        try{
          const [css,draw,defs]=layouts[kind]
          const siblings=[]
          if(kind==='encounter'&&panel.sighting){
            for(let n=slot.nextSibling;n;n=n.nextSibling){
              if(n.nodeName==='BR'||n.nodeType===3&&!n.textContent.trim())continue
              const other=tasks[n.dataset?.remakePlacement]
              if(other?.kind!=='encounter'||!sightingsTogether(panel,other.panel))break
              siblings.push({node:n,panel:other.panel})
            }
          }
          const card=kind==='encounter'?draw(panel,[panel,...siblings.map(s=>s.panel)]):kind==='battle'?draw(panel,portrait):draw(panel)
          if(!card)continue
          const host=node('div','remake-event')
          host.dataset.remakeIcons=''
          host.dataset.event=kind
          const root=host.attachShadow({mode:'open'})
          styles(root,kind,css)
          const paper=node('div','paper')
          setTheme(paper)
          for(const key of ['cloud','news','atlas','crane','contract'])paper.style.setProperty('--art-'+key,'url("'+art(key)+'")')
          if(defs)template(paper,defs)
          if(kind==='check')card.dataset.crCheck='judgment'
          if(['physique','study','retrain'].includes(kind))card.classList.add('play')
          paper.append(card)
          root.append(paper)
          slot.replaceWith(host)
          for(const {node} of siblings){
            while(host.nextSibling&&host.nextSibling!==node)host.nextSibling.remove()
            node.remove()
          }
        }catch(error){
          console.warn('[本格修仙] 正文组件回退到原始回执',kind,error)
        }finally{
          // 回退清单只读，禁止重新绑定旧版的即时勾选写入。
          if(slot.parentNode&&(kind==='spoils'||kind==='market')){
            for(const old of slot.querySelectorAll('.remake-items')){
              old.removeAttribute('data-loot-id')
              for(const control of old.querySelectorAll('button,input'))control.disabled=true
              const hint=old.querySelector(':scope > small:last-child')
              if(hint)hint.textContent='历史清单 · 仅供回看'
            }
          }
          if(slot.parentNode)slot.replaceWith(...slot.childNodes)
        }
      }
    }
  }
}

// 虚拟滚动只记开合与当前读页，不持有已移除的宿主、旧分支或回执对象。
export function eventState(el){
  return eventHosts(el).map(host=>{
    const root=host.shadowRoot
    return {
      details:[...root.querySelectorAll('details')].map(d=>d.open),
      action:actionState(root),scale:root.querySelector('[data-scale=raw]')?.getAttribute('aria-pressed')==='true',
      battle:root.querySelector('.fight:not(.live) [aria-pressed=true]')?.dataset.view,
      round:root.querySelector('.fight input')?.value,
      selection:selectionState(root),
      expanded:[...root.querySelectorAll('.marrow button.context,.turn[aria-expanded]')].map(b=>b.getAttribute('aria-expanded')==='true'),
      ledger:root.querySelector('#ledgerRows')?.hidden===false,
      page:root.querySelector('[data-page][aria-expanded=true]')?.dataset.page,
      person:root.querySelector('#people [aria-pressed=true]')?.dataset.person,
      scroll:root.querySelector('#privateStory')?.scrollTop
    }
  })
}
function eventHosts(el){return [...el.querySelectorAll(selector)].filter(host=>host.shadowRoot)}
export function restoreEvents(el,states){
  eventHosts(el).forEach((host,i)=>{
    const state=states?.[i]
    if(!state)return
    const root=host.shadowRoot
    restoreAction(root,state.action)
    if(state.scale)root.querySelector('[data-scale=raw]')?.click()
    if(state.battle){
      const seek=root.querySelector('.fight input')
      if(seek&&state.round){seek.value=state.round;seek.dispatchEvent(new Event('input'))}
      root.querySelectorAll('.fight [data-view]').forEach(b=>{if(b.dataset.view===state.battle)b.click()})
    }
    restoreSelection(root,state.selection)
    root.querySelectorAll('.marrow button.context,.turn[aria-expanded]').forEach((b,j)=>{
      if(state.expanded?.[j]&&b.getAttribute('aria-expanded')==='false')b.click()
    })
    if(state.ledger&&root.querySelector('#ledgerRows')?.hidden)root.querySelector('#turnLedger')?.click()
    root.querySelectorAll('details').forEach((d,j)=>{if(j<state.details.length)d.open=state.details[j]})
    if(state.page)root.querySelector('[data-page="'+state.page+'"]')?.click()
    if(state.person)root.querySelector('[data-person="'+state.person+'"]')?.click()
    if(state.scroll)root.querySelector('#privateStory').scrollTop=state.scroll
  })
}
