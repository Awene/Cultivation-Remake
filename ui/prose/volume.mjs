import {bookHTML,drawEnding,paintRumor,rumorDate,renderLedger} from './library.mjs'
import {art} from './media.mjs'

function span(text){
  const el=document.createElement('span')
  el.textContent=text
  return el
}

// 近况没有人物编号或性别。沿用人物志的缺图剪影，不按称呼关联其他楼层。
function roster(get,cards){
  const list=get('people'),story=get('privateStory')
  const stamp=t=>[rumorDate(t).replace('修仙历',''),t?.时辰].filter(Boolean).join('')
  let who=0
  function select(i){
    who=(i+cards.length)%cards.length
    const card=cards[who]
    get('passage').toggleAttribute('data-long',card.text.length>180)
    story.setAttribute('aria-label',(card.label||'未具名')+'的近况')
    story.textContent=card.text
    story.scrollTop=0
    if(story.clientHeight&&story.scrollHeight>story.clientHeight)story.tabIndex=0
    else story.removeAttribute('tabindex')
    get('position').textContent=(who+1)+' / '+cards.length
    get('span').replaceChildren(span(stamp(card.from)),span('至'),span(stamp(card.until)))
    if(cards.length>1)Array.from(list.children).forEach((person,j)=>person.setAttribute('aria-pressed',String(j===who)))
    // 在卷内滚动，不带走整条消息。
    if(list.clientWidth){
      const person=list.children[who]
      list.scrollTop=person.offsetTop-(list.clientHeight-person.offsetHeight)/2
      list.scrollLeft=person.offsetLeft-(list.clientWidth-person.offsetWidth)/2
    }
  }
  get('countAway').textContent=cards.length
  get('turn').hidden=cards.length<=2
  get('passage').classList.toggle('many',cards.length>2)
  get('passage').dataset.view='plain'
  get('prev').onclick=()=>select(who-1)
  get('next').onclick=()=>select(who+1)
  cards.forEach((card,i)=>{
    const person=document.createElement(cards.length>1?'button':'div')
    person.className='person'
    const face=span(''),name=document.createElement('strong'),image=new Image()
    face.className='face silhouette'
    image.alt=''
    image.src=art('silhouette')
    face.append(image)
    name.textContent=card.label||'未具名'
    const label=span('')
    label.append(name)
    person.append(face,label)
    if(cards.length>1){
      person.type='button'
      person.dataset.person=i
      person.setAttribute('aria-controls','privateStory')
      person.onclick=()=>select(i)
    }
    list.append(person)
  })
  select(0)
}

// 只收录正文最末、连续且仅标注一次的明确交割。缺标、穿插正文或有其他行动时原位绘制。
export function closingBills(text,panels){
  const marks=[...text.matchAll(/<panel\s+id=["'](\d+)["']\s*\/?>/gi)]
  const result=new Set()
  let end=text.length
  for(const mark of marks.reverse()){
    const id=mark[1],p=panels[id],d=p?.data
    if(text.slice(mark.index+mark[0].length,end).trim()||marks.some(m=>m!==mark&&m[1]===id))break
    if(!d?.变化?.length)break
    const paid=p.type==='quest'&&d.标题?.endsWith(' · 已结清')&&
      d.变化.some(s=>/^(?:委托奖励获得|获得|从.+收取|上交|交给.+)「|^(?:与.+结算，)?灵石 [+-]\d+，余额 \d+$/.test(s))
    if(!(p.type==='scene'&&d.标题==='资产变动'||paid))break
    result.add(id)
    end=mark.index
  }
  return [...result].reverse()
}

export function endBook(panels){
  const template=document.createElement('template')
  template.innerHTML=bookHTML
  const root=template.content
  const book=root.getElementById('book')
  const get=id=>book.querySelector('#'+id)
  const buttons=[...get('entries').children]
  const tab=key=>buttons.find(b=>b.dataset.page===key)
  drawEnding(panels,root)
  const count=get('notices').childElementCount
  tab('expired').hidden=count<2
  if(count>1){
    get('countExpired').textContent=count
    get('expired').append(get('notices'))
    get('ending').hidden=get('effects').hidden&&get('closingTime').hidden
  }
  if(panels.end?.data.经过时间){
    const label=span('历时 ')
    label.className='durationLabel'
    get('elapsed').replaceChildren(label,panels.end.data.经过时间)
    if(!get('closingHour').textContent)get('closingHour').textContent=panels.end.data.时间||''
  }
  const cards=panels.cutaways?.cards||[]
  tab('away').hidden=!cards.length
  if(cards.length)roster(get,cards)
  tab('news').hidden=!paintRumor(get('rumor'),panels.rumor)
  const receipts=panels.receipts||[]
  tab('report').hidden=!receipts.length
  if(receipts.length){
    get('countReport').textContent=receipts.length
    renderLedger(get('report'),receipts)
  }
  get('entries').hidden=buttons.every(b=>b.hidden)
  get('entries').classList.toggle('full',buttons.filter(b=>!b.hidden).length>=3)
  get('rail').hidden=get('entries').hidden&&get('ending').hidden
  const last=panels.reincarnation?.data
  if(last){
    get('finish').hidden=false
    get('name').textContent=last.姓名
    get('life').textContent=[last.境界,last.年龄!=null&&last.年龄+' 岁',last.死因].filter(Boolean).join(' · ')
    get('place').textContent=last.地点
    get('dateOfDeath').textContent=last.时间
  }
  if(get('rail').hidden&&!last)return
  book.hidden=false
  const pages=buttons.map(b=>get(b.dataset.page))
  const scrollRegions=['privateStory','expired','receipts'].map(get)
  let current
  function open(active){
    current=active
    buttons.forEach((button,i)=>{
      button.setAttribute('aria-expanded',String(active===button))
      pages[i].hidden=button!==active
    })
    for(const region of scrollRegions){
      if(region.clientHeight&&region.scrollHeight>region.clientHeight)region.tabIndex=0
      else region.removeAttribute('tabindex')
    }
  }
  for(const button of buttons)button.onclick=()=>open(current===button?null:button)
  book.onkeydown=e=>{
    if(e.key==='Escape'&&current){
      current.focus({preventScroll:true})
      open(null)
      e.stopPropagation()
    }
  }
  open(null)
  return book
}
