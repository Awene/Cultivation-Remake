// 仅为离线试阅接入人物志。在片段中按出现顺序明确指定样本，不通过称呼或面板号查人物。
const sampleLinks={compare:['han'],first:['zhou','xu','ji'],back:['ji'],master:['lin','lin']}
const $=s=>document.querySelector(s)
const book=$('#scroll')
const historical=()=>true
// 根基.js 离页时询问校录、换画是否有未保存的编辑。试阅只读，不加载编辑器和本地换画数据库。
const editDesk=Object.freeze({dirty:()=>false})
const illustrations=Object.freeze({changed:()=>false,pending:()=>false})
let view={}
function reflect(){
  // 人物志翻面和筛选后的焦点仍停在原控件。本地切页不进入正文的地址栏历史。
  book.dataset.page=view.tab
}
const arrivalShelf=(()=>{
  const journal=$('#journal'), inspect=$('#inspect'), galleryBox=$('#gallery')
  const people=new WeakMap()
  const active=()=>journal.open
  let person
  valley.cast=()=>person?[person]:[]
  const tabIcon=k=>icon(({功法:'修行',行囊:'囊',属性:'详情'})[k]||k)
  const pages={属性:details,装备:outfit.page,行囊:pack.page,功法:study.page,随行:escort.page}
  const layout=(p)=>Object.keys(pages).filter(k=>({
    属性:p.stats||p.meters||p.root||p.body||p.age,
    装备:p.gear,行囊:p.bag,功法:p.moves?.length,随行:p.entourage?.length
  })[k])
  function makePerson(row,{panel,picture}){
    const data=panel.data
    return {...row,name:esc(data.称呼),rawName:data.称呼,titles:data.可见身份?[esc(data.可见身份)]:[],
      appearance:esc(data.外貌),clothes:esc(data.着装),hiddenLook:picture!==row.id,
      publicFacts:{身世片段:esc(data.身世片段)},elements:row.root?.match(/[金木水火土]/g)?.join('')}
  }
  // 所有等级共用这一行。数量与人物志的栏目相同，备用装备计入行囊。
  function summaryRow(p,tabs){
    const counts={
      装备:p.gear?.filter(([,name])=>name).length,
      行囊:(p.bag?.filter(item=>item[2]>0).length??0)+(p.spares?.length??0),
      功法:p.moves?.length,
      随行:p.entourage?.length
    }
    return tabs.map(k=>{
      const n=counts[k]==null?'':num(counts[k])
      const label=esc(`查看${p.rawName}的${k}`+(n?`，共 ${n} 项`:''))
      const title=tabIcon(k)+`<span>${k}</span>`+(n?`<small>${n}</small>`:'')
      return button('browse',title,`data-tab="${k}" title="${label}" aria-label="${label}" aria-haspopup="dialog"`,'collection')
    }).join('')
  }
  function mount(key,root,entries){
    const links=sampleLinks[key]
    if(!links)return
    root.querySelectorAll('.arrival').forEach((card,i)=>{
      const base=belongingsDemo[links[i]],entry=entries[i]
      if(!base||!entry||card.querySelector('.line'))return
      const p=makePerson(base,entry), tabs=layout(p)
      people.set(card,p)
      const header=card.querySelector('.sheetBody header')
      const info=[p.race,p.rank].filter(Boolean).map(esc).join(' · ')
      const bio=info?`<span class="bio">${icon('level')}${info}</span>`:''
      const traits=p.age?.[0]>=18?essenceButton(p):''
      if(header&&(bio||traits)){
        const holder=header.querySelector('.intro')||header
        holder.insertAdjacentHTML('beforeend',`<span class="profileLinks">${bio}${traits}</span>`)
      }
      const contents=summaryRow(p,tabs)
      if(contents)card.querySelector('.sheetBody').parentElement.insertAdjacentHTML('beforeend',
        `<div class="possessions" role="group" aria-label="${p.name}的人物资料">${contents}</div>`)
    })
  }
  function tabLabel(k){
    return button('sheet:'+k,tabIcon(k)+k,isOn(view.tab===k))
  }
  function draw(focusKey){
    const nav=book.querySelector('.sheetNav'),tabs=layout(person)
    nav.style.setProperty('--tabs',tabs.length)
    nav.innerHTML=tabs.map(tabLabel).join('')
    const body=pages[view.tab](person)
    const card=book.querySelector('.stage')
    card.innerHTML=`<section class="leaf" data-tab="${view.tab==='功法'?'修行':view.tab}" aria-label="${person.name} · ${view.tab}">${body}</section>`
    outfit.mount()
    escort.mount(person)
    if(view.tab==='功法')study.mount()
    reflect()
    if(focusKey){
      const target=book.querySelector(`[data-key="${CSS.escape(focusKey)}"]:not(:disabled)`)
      if(target)target.focus({preventScroll:true})
    }
  }
  function switchTo(tab,focus){
    if(!layout(person).includes(tab))return
    view.tab=tab; view.note=''; view.bodyBack=false
    draw(focus)
  }
  function open(p,tab){
    person=p
    view={person:p.id,scene:'walk',local:false,trial:'',note:'',slot:Math.max(0,p.gear?.findIndex(g=>g[1])??0),
      move:0,kind:'',filter:'全部',find:'',order:'默认',goods:0,ally:-1,unitPage:1,portrait:false,secret:false}
    const title=[p.race,p.rank].filter(Boolean).map(esc).join(' · ')
    $('#portraitHead').innerHTML=(publicFace(p)?avatar(p):'')+
      `<div><h2 id="who">${p.name}</h2><span>${title}</span></div>`+
      smallButton('leave','close','返回正文','autofocus')
    journal.showModal()
    switchTo(tab,'leave')
  }
  function close(){
    if(galleryBox.open)galleryBox.close()
    if(inspect.open)inspect.close()
    if(journal.open)journal.close()
  }
  journal.addEventListener('close',()=>{
    if(active())return
    book.querySelector('.stage').replaceChildren()
    outfit.mount()
    escort.mount(person)
    person=null
  })
  // 这里仅接入只读详情，不进入人物志的校录或换画流程。
  for(const type of ['click','cancel'])inspect.addEventListener(type,event=>{
    if(type==='cancel'||event.target===inspect||event.target.closest('[data-key="dismiss"]')){
      event.preventDefault()
      event.stopImmediatePropagation()
      inspect.close()
    }
  },true)
  document.querySelector('#story').addEventListener('click',e=>{
    const target=e.target.closest('[data-key="browse"],[data-key="inspect:性征"]')
    if(!target)return
    const p=people.get(target.closest('.arrival'))
    if(!p)return
    if(target.dataset.key==='inspect:性征'){
      // 与人物志背景页共用性征弹窗，关闭后焦点返回登场卡。
      person=p
      view={person:p.id,tab:'背景',scene:'walk',local:false}
      inspector.open('性征',p.id,target.dataset.key)
      return
    }
    open(p,target.dataset.tab)
  })
  journal.addEventListener('click',e=>{
    if(e.target===journal){close();return}
    book.querySelectorAll('.ring[aria-expanded="true"]').forEach(el=>{
      if(!el.contains(e.target))el.setAttribute('aria-expanded','false')
    })
    const trigger=e.target.closest('[data-key]')
    if(!trigger)return
    e.stopPropagation()
    const key=trigger.dataset.key,[act,arg]=key.split(':')
    let focus=key
    switch(act){
      case 'leave':close();return
      case 'sheet':switchTo(arg,key);return
      case 'equip':view.slot=Number(arg);view.note='';break
      case 'spares':view.filter='装备';view.order='默认';view.goods=0;view.find='';switchTo('行囊','filter:装备');return
      case 'goods':view.goods=Number(arg);break
      case 'filter':view.filter=arg;view.find='';view.goods=0;break
      case 'resetBag':view.filter='全部';view.goods=0;view.find='';focus='filter:全部';break
      case 'packPage':view.goods=Math.max(0,(Math.floor(view.goods/pack.size())+(arg==='prev'?-1:1))*pack.size());focus='goods:'+view.goods;break
      case 'allMoves':view.kind='';view.move=0;break
      case 'kind':view.kind=arg;view.move=person.moves.findIndex(m=>m[0]===arg);break
      case 'move':view.move=Number(arg);inspector.open('功法',person.id,key);return
      case 'measure':trigger.setAttribute('aria-expanded',trigger.getAttribute('aria-expanded')!=='true');return
      case 'inspect':inspector.open(arg,person.id,key);return
      case 'history':case 'front':flipCard(act==='history');return
      case 'bodyBack':case 'bodyFront':flipBody(act==='bodyBack');return
      case 'portrait':gallery.show(person);return
      case 'allyZoom':escort.zoom(person);return
      case 'allyShow':inspector.open('随行',person.id,key,arg);return
      case 'ally':escort.select(Number(arg));break
      default:return
    }
    draw(focus)
  })
  journal.addEventListener('input',e=>{
    if(e.target.id==='packSearch'){view.find=e.target.value;view.goods=0;pack.update()}
  })
  journal.addEventListener('change',e=>{
    if(e.target.id==='packSort'){view.order=e.target.value;view.goods=0;pack.update()}
  })
  const resize=new ResizeObserver(()=>{if(active()&&view.tab==='行囊')pack.update(false)})
  resize.observe(book)
  return {mount,close}
})()
