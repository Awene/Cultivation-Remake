// 只消费当楼保存的回执。旧格式无法识别时由 eventSlots 保留原卡。
import {node} from './common.mjs'
import {write,hasDraft} from './selection.mjs'
import {portrait} from '../opening/paintings.mjs'
import {validatePortrait} from '../opening/portrait.mjs'
import {art,openingArt} from './media.mjs'
import {Production,ProductionCSS,CraftReplay,ReplayCSS,RiseCSS,riseArt,riseHTML,riseChanges,drawRise,SightingCSS,sightHTML,drawSighting,FightCSS,fightHTML,drawFight} from './library.mjs'

function production({data,production:snapshot}){
  if(!Array.isArray(data.变化)||!data.变化.length)return
  const host=node('div','production')
  for(const key of ['studio','forge'])host.style.setProperty('--art-'+key,'url("'+art(key)+'")')
  const d={...snapshot,receipt:data}
  let player
  if(snapshot?.trace&&globalThis.ResizeObserver){
    try{
      player=Production.draw(host,d,{replay:CraftReplay,trace:snapshot.trace,atEnd:true,painting:kind=>art('craft-'+kind),
        enabled:!matchMedia('(prefers-reduced-motion: reduce)').matches})
    }catch{
      // 历史记录中可能只有部分炉次，完整成果仍可单独阅读。
      Production.draw(host,d)
    }
  }else Production.draw(host,d)
  if(!player&&!host.querySelector('.pr-brief')){
    const full=node('details','record')
    full.append(node('summary','','当次回执'))
    for(const line of data.变化)full.append(node('p','',line))
    host.append(full)
  }
  return host
}

function evolve({data,evolution}){
  const rows=data.变化
  if(rows?.length!==1)return
  const m=rows[0].match(/^(.+)的(灵兽|傀儡)「([^「」]+)」由([凡黄玄地天])品进化至([凡黄玄地天])品。$/)
  if(!m)return
  const [,owner,kind,name,before,after]=m
  const card=node('section')
  card.id='evolution'
  const full=evolution?.名称===name&&evolution.主人===owner&&evolution.类别===kind&&
    evolution.进化前?.品质===before&&evolution.进化后?.品质===after
  card.innerHTML=riseHTML
  const find=sel=>card.querySelector(sel)
  find('#card').setAttribute('aria-label',rows[0])
  find('#name').textContent=name
  find('#kind').textContent=kind
  find('#owner').textContent='主人　'+owner
  const face=find('.companion-art')
  const ref=RemakeIcons.ref(full?evolution.进化后:null,{kind,name,rank:after})
  face.innerHTML=RemakeIcons.icon(ref,{size:104})
  if(full)RemakeCompanionArt.mount(face,{...ref,owner})
  for(const [key,q] of [['.old',before],['.new',after]]){
    const value=find(key)
    value.dataset.q=q
    value.append(q,node('span','grade','品'))
  }
  if(full){
    card.insertAdjacentHTML('beforeend',riseChanges)
    drawRise(card,evolution)
    card.classList.add('play')
  }
  return card
}

function encounter({data}){
  const rows=data.变化
  if(rows?.length!==1)return
  const m=rows[0].match(/^在此地遇到(.+?)([凡黄玄地天])品「([^「」]+)」，尚未收服。$/)
  if(!m)return
  const [,realm,quality,name]=m
  const card=node('section','sighting'),heading=node('h2')
  heading.append(node('span','seal','初遇'),node('span','',name),node('small','',quality+'品'))
  card.append(heading,node('p','',realm),node('p','status','尚未收服'))
  return card
}

function decorate(card,keys){
  for(const key of keys)card.style.setProperty('--art-'+key,'url("'+art(key)+'")')
}
const controls=new WeakMap()
export const intentSelector='.remake-event[data-event=encounter],.remake-event[data-event=battle]'

// 只让当前分支最近的有效目标填入草稿。回看始终使用原楼信息。
export function refreshIntents(root,chat,save){
  const hosts=root.querySelectorAll?.(intentSelector)
  if(!hosts?.length)return
  const active=new Set()
  let latest,remaining=12
  for(let i=chat.length-1;i>=0&&remaining;i--){
    const msg=chat[i],slot=msg?.variables?.[msg.swipe_id??0],meta=slot?.remake_meta
    if(!meta?.commitVersion||slot.remake_pending||msg.is_user||msg.is_system)continue
    remaining--
    for(const panel of Object.values(meta.panels??{})){
      if(panel.replay?.pending||panel.sighting)active.add(panel)
      if(panel.type==='battle')latest??=panel
    }
  }
  for(const host of hosts){
    controls.get(host.shadowRoot?.querySelector('[data-intent]'))?.update?.(panel=>{
      if(!save||!active.has(panel))return false
      if(panel.type==='battle'){
        const pending=save.战况?.待回应,was=panel.replay.pending
        return latest===panel&&pending&&['求饶者','求饶方','求饶范围'].every(k=>pending[k]===was[k])
      }
      const {name,quality,realm}=panel.sighting.basic
      const u=Object.hasOwn(save.野生灵兽??{},name)&&save.野生灵兽[name]
      return !save.战况&&!save.在途&&u&&u.所在地点===save.地点?.节点&&u.品质===quality&&
        u.种族===panel.sighting.profile.种族&&realm===u.修炼进度.大境界+(u.修炼进度.小境界??'')
    })
  }
}

function intent(card,current){
  const note=node('small'),foot=node('div','draft-choice')
  const undo=button('撤回填写',()=>submit(''))
  card.dataset.intent=''
  note.setAttribute('role','status')
  undo.hidden=true
  foot.append(note,undo)
  let eligible=()=>false
  function submit(text){
    const panel=current()
    if(!card.isConnected||!eligible(panel))return
    write(panel,text?[{marker:text,text}]:[],note)
    undo.hidden=!hasDraft(panel)
  }
  function refresh(){
    const panel=current()
    const active=!!eligible(panel)
    card.classList.toggle('readonly',!active)
    undo.hidden=!active||!hasDraft(panel)
    note.textContent=active?'只填入输入栏，由你发送':'仅供回看'
    card.append(foot)
  }
  return {submit,refresh,update(check){eligible=check;refresh()}}
}

// 连续的同地、同时、同种初遇共用一张画幅。每个名字仍指向各自候选中的回执。
export function sightingsTogether(a,b){
  return a?.type==='scene'&&b?.type==='scene'&&a.sighting?.profile&&b.sighting?.profile&&
    a.sighting.profile.种族===b.sighting.profile.种族&&a.data.地点===b.data.地点&&a.data.时间===b.data.时间
}
function sighting(first,members=[first]){
  if(!first.sighting?.profile)return encounter(first)
  const card=node('section','wild'),tabs=node('div','herd'),body=node('div')
  decorate(card,['fox','crow','tiger','companion','battle'])
  let index=0
  const draft=intent(card,()=>members[index])
  if(members.length>1){
    tabs.append(node('strong','',first.sighting.profile.种族+' · '+members.length+' 只'))
    members.forEach(({sighting:{basic}},i)=>{
      const tab=button(basic.name,()=>select(i))
      tabs.append(tab)
    })
    card.append(tabs)
  }
  card.append(body)
  function select(i){
    if(!members[i])return
    index=i
    tabs.querySelectorAll('button').forEach((b,j)=>b.setAttribute('aria-pressed',String(i===j)))
    const {basic,profile,record,player}=members[i].sighting
    const ref=RemakeIcons.ref({名称:basic.name,品质:basic.quality,种族:profile.种族,原型:record?.原型,五行:record?.五行},{kind:'灵兽'})
    const key=new Map([['青丘狐','fox'],['火鸦','crow'],['白额虎','tiger']]).get(profile.种族)??'marten'
    body.innerHTML=sightHTML
    drawSighting(body,{basic,profile,record,player,ref},key,act=>{
      draft.submit(act==='辨识'?'我想仔细辨识「'+basic.name+'」，看看它擅长什么招式。':'我想尝试驯服「'+basic.name+'」。')
    })
    draft.refresh()
  }
  select(0)
  controls.set(card,{update:draft.update,state:()=>({index,folded:body.querySelector('#book')?.hidden}),
    restore(s){select(s.index);if(s.folded)body.querySelector('#fold')?.click()}})
  return card
}
function fight(panel,custom){
  if(!panel.replay?.teams?.length||!globalThis.ResizeObserver)return battle(panel)
  const card=node('section','fight live')
  card.innerHTML=fightHTML
  decorate(card,['battle','woman','silhouette','crossing'])
  const draft=intent(card,()=>panel)
  const goToLoot=()=>{
    const next=card.getRootNode().host?.nextElementSibling
    if(next?.dataset.event==='spoils'){
      next.scrollIntoView({block:'nearest'})
      next.shadowRoot?.querySelector('button:not(:disabled),select')?.focus({preventScroll:true})
    }else card.querySelector('[data-view=result]').click()
  }
  const previews=new Map()
  const teams=panel.replay.teams.map(member=>{
    const {avatar,portrait:saved,...p}=member
    if(p.hero&&custom){
      try{validatePortrait(custom);return {...p,portrait:custom}}catch{ /* 旧档附件无效时用开局画稿。 */ }
    }
    if(!p.kind&&p.race){
      try{
        const {id,x,y,zoom}=portrait(p.race,Number(p.sex==='女'))
        const img=node('img')
        img.src=openingArt(id)
        img.dataset.eye=[x,y,zoom].join(' ')
        previews.set(p.name,img)
      }catch{ /* 没有内置取景的种族用剪影。 */ }
    }
    if(p.enemy)return {...p,avatar:art('li')}
    return p
  })
  const player=drawFight(card,{...panel.replay,teams,panel,id:panel.id},draft.submit,goToLoot,previews)
  if(panel.replay.pending)draft.refresh()
  controls.set(card,{...player,update:panel.replay.pending?draft.update:undefined})
  return card
}
export const actionState=root=>controls.get(root.querySelector('[data-intent]'))?.state()
export function restoreAction(root,state){
  if(state)controls.get(root.querySelector('[data-intent]'))?.restore(state)
}

const receiptCSS=`
.record{border-top:1px solid var(--edge);padding:5px 4% 10px;font-size:16px}
.record summary{color:var(--gold);padding-block:6px}
.record summary::after{content:' ﹢'}
.record[open] summary::after{content:' ﹣'}
.sighting{border-block:1px solid var(--line);padding:15px 6%;position:relative;isolation:isolate;background:var(--sheet)}
.sighting:before{content:"";inset:0;position:absolute;z-index:-1;background:var(--art-cloud) right 69% / cover;mask-image:linear-gradient(90deg,transparent 20%,#0009)}
[data-theme=night] .sighting:before{opacity:.4}
.sighting h2{display:flex;align-items:center;gap:12px;flex-wrap:wrap;font:clamp(34px,5.8cqi,54px)/1.25 var(--flow)}
.sighting .seal{font:16px var(--kai);background:#a33428;color:#fff6df;outline:1px solid #e7c889;outline-offset:-3px;padding:6px}
.sighting small{font:17px var(--kai);border:1px solid var(--line);padding:0 7px;color:var(--gold)}
.sighting .status{color:var(--soft);font-size:16px}
@container(max-width:560px){
 #card{display:grid;grid-template-columns:auto minmax(0,1fr);gap:12px;padding:10px 5%}
 .companion-art{width:72px}
 .compare{grid-column:1/-1;width:100%;gap:16px;padding-top:7px}
 .arrow{width:75px}
}
`

function button(text,fn){
  const b=node('button','',text)
  b.type='button'
  b.onclick=fn
  return b
}
function outcome(summary){
  const section=node('div','outcome')
  for(const text of summary.split('｜')){
    const parts=text.match(/^(.+?)·(.+) (\d+)\/(\d+)（([\d.]+)%·(.+)）$/)
    if(!parts){section.append(node('p','',text));continue}
    const [,team,name,now,max,percent,state]=parts
    const row=node('div','combatant'),meter=node('span','meter'),bar=node('i')
    bar.style.width=Math.min(100,Number(percent))+'%'
    meter.append(bar)
    row.append(node('small','',team),node('b','',name),node('span','',now+' / '+max+'（'+percent+'%）'),node('em','',state),meter)
    section.append(row)
  }
  return section
}
function battle({title,summary,rounds,rawText}){
  if(!summary||!rounds.every(r=>typeof r==='string'))return
  const card=node('section','fight legacy'),head=node('header'),tabs=node('div','views')
  const result=outcome(summary),replay=node('section','reports'),original=node('pre','source',rawText||rounds.join('\n\n'))
  const controls=node('div','controls'),text=node('div','moves'),seek=node('input'),label=node('span')
  card.style.setProperty('--battle-art','url("'+art('battle')+'")')
  const views=[['战果',result],['回放',replay],['原文',original]]
  function show(index){
    views.forEach(([,view],i)=>{
      tabs.children[i].setAttribute('aria-pressed',String(i===index))
      view.hidden=i!==index
    })
  }
  for(const [i,[name]] of views.entries()){
    const b=button(name,()=>show(i))
    b.dataset.view=i
    tabs.append(b)
  }
  const prev=button('上一轮',()=>move(-1)),next=button('下一轮',()=>move(1))
  seek.type='range'
  seek.min=1
  seek.max=rounds.length
  seek.value=1
  seek.setAttribute('aria-label','选择轮报')
  label.setAttribute('aria-live','polite')
  function move(delta){
    seek.value=Number(seek.value)+delta
    const i=Number(seek.value)-1
    const lines=rounds[i].split('\n')
    const mark=lines[0].match(/^--- (.+) ---$/)
    if(mark)lines.shift()
    label.textContent=mark?.[1]||'轮报 '+(i+1)
    seek.setAttribute('aria-valuetext',label.textContent)
    prev.disabled=i===0
    next.disabled=i===rounds.length-1
    text.replaceChildren()
    for(const line of lines){
      const parts=line.match(/^\[(.+?)\] (.*)$/)
      const row=node('p')
      if(parts)row.append(node('small','',parts[1]),parts[2])
      else row.textContent=line
      text.append(row)
    }
    text.scrollTop=0
  }
  seek.oninput=()=>move(0)
  if(rounds.length>1)controls.append(prev,seek,next)
  controls.append(label)
  replay.append(controls,text)
  head.append(node('h2','',title),tabs)
  card.append(head,result,replay,original)
  move(0)
  show(0)
  return card
}
const fightCSS=`
.legacy{background:var(--day-sheet,var(--sheet));border-block:1px solid var(--line)}
.legacy header,.controls,.views,.combatant{display:flex;align-items:center;gap:6px 14px;flex-wrap:wrap}
.legacy header,.controls{padding:5px 4%;justify-content:space-between;border-bottom:1px solid var(--line)}
.legacy h2{font:clamp(22px,3.5cqi,30px)/1.3 var(--flow);flex:1 1 250px}
.views{gap:6px}
.views [aria-pressed=true]{box-shadow:inset 0 -2px currentColor;color:var(--seal);background:var(--hover)}
.outcome{padding:25px 4%;background:linear-gradient(100deg,#101e30ed,#132436ac),var(--battle-art) center 34%/cover;color:#fff9eb}
.combatant{padding:10px 0;font-variant-numeric:tabular-nums}
.combatant b{flex:1 1 130px;font-weight:normal;font-size:22px}
.combatant small,.combatant em{color:#ffdfa0;font-style:normal}
.meter{width:100%;height:4px;background:#fff4}
.meter i{display:block;background:#bbdecf;height:100%}
.controls input{flex:1;min-width:80px;accent-color:var(--seal)}
.controls button:disabled{opacity:.5;cursor:default}
.controls span{color:var(--gold)}
.moves,.source{font:17px/1.7 var(--kai);white-space:pre-wrap;overflow-wrap:anywhere;max-height:55dvh;overflow:auto;margin:0;padding:14px 4%}
.moves p+p{margin-top:7px}
.moves small{margin-right:10px;color:var(--gold)}
`
const interactionCSS=`.draft-choice,.herd{display:flex;align-items:center;gap:4px 12px;flex-wrap:wrap;padding:4px 4%;color:var(--soft)}
.draft-choice{justify-content:end}
.draft-choice:only-child,.readonly .draft-choice,.readonly [data-act],.readonly .branches{display:none}
.herd{border-bottom:1px solid var(--thin)}
.herd [aria-pressed=true]{color:var(--red);box-shadow:inset 0 -2px}
.herd strong{color:var(--gold)}
.wild{--pad:clamp(12px,4cqi,32px);--snow:var(--art-battle)}
.wild #zoom{padding:0}
.wild .close{padding:0;min-height:0}
.wild .close svg{width:18px;height:18px}
.wild #scene footer{flex-wrap:wrap}
.wild button{padding:0}
.wild .graph,.wild #compare,.wild .moves button{display:flex}
.live button{padding:0;line-height:1.25}
.live #raw{white-space:pre-wrap;overflow-wrap:anywhere}
.live #scroll{container-type:inline-size}
.live #views button{gap:3px}
/* 一行遇上一大群时，长队分双列，避免让仅有一人的队伍撑满整卷。 */
.live [data-layout=group] .squad:has(>.camp:nth-child(8)){
  grid-template-columns:repeat(2,minmax(0,1fr));grid-template-rows:max-content;align-content:start
}
.live [data-layout=group] .squad:has(>.camp:nth-child(8))>:is(h3,.shared){grid-column:1/-1}
.live [data-layout=group] .squad:has(>.camp:nth-child(8))>.camp:nth-child(odd){border-left:1px solid var(--line)}
.live [data-layout=group] #teams:has(.camp:nth-child(8)) .squad{align-self:start}
.live [data-layout=group] .squad .companion .team{color:var(--metal)}
@container(min-width:610px){
  .live #stage[data-layout=group] #teams:has(>.squad:nth-child(2):last-child>.camp:nth-child(8)):not(:has(>.squad:first-child>.camp:nth-child(5))){grid-template-columns:minmax(0,1fr) minmax(0,2fr)}
}
@container(max-width:609px){
  .live #stage[data-layout=group] #teams:has(.camp:nth-child(8)){grid-template-columns:minmax(0,1fr)}
}

.live #detail,.live #transcript{min-width:0}
.live :is(h3,h4,figure),#evolution :is(h3,h4,figure,dl,dd){margin:0}
#evolution button{padding:0}
#evolution .companion-art{flex-shrink:0}
#evolution .companion-art img{max-width:100%}
#evolution .scale-tools button{padding-inline:8px}
#evolution #dismiss{min-height:0}
`
export const actionLayouts={
  production:[[ProductionCSS,ReplayCSS,receiptCSS],production],
  encounter:[[SightingCSS,receiptCSS,interactionCSS],sighting],
  evolution:[[RiseCSS,receiptCSS,interactionCSS],evolve,riseArt],
  battle:[[fightCSS,FightCSS,interactionCSS],fight]
}
