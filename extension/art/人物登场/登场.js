const withShelf=document.body.hasAttribute('data-shelf')
const groups=[
  ['初见',withShelf?{compare:'同人分级',first:'三人同览',name:'只知称呼',smith:'暂无画像'}:{first:'三人同览',compare:'同人分级',name:'只知称呼',smith:'暂无画像'}],
  ['结识',{meet:'药铺再遇'}],
  ['补录',{master:'同楼拜师',add:'旧档补录'}],
  ['重逢',{back:'问剑崖',old:'故人归来'}]
]
const story=document.querySelector('#story'), light=document.querySelector('#light')
const eventsBar=document.querySelector('#events'), casesBar=document.querySelector('#cases')
const artwork=document.querySelector('#artwork')
const closeArt=artwork.querySelector('button')
closeArt.innerHTML=icon('close')
artwork.addEventListener('click',e=>{if(e.target===artwork)artwork.close()})
light.onclick=()=>RemakeTheme.toggle()
RemakeTheme.subscribe(dark=>{
  document.documentElement.dataset.theme=dark?'night':'day'
  light.innerHTML=icon(dark?'day':'night')
  light.title=dark?'切换为日间':'切换为夜间'
  light.setAttribute('aria-label',light.title)
})
eventsBar.innerHTML=groups.map(([event,choices])=>button('case',event,`data-case="${Object.keys(choices)[0]}"`)).join('')
function updateComparison(){
  const n=Number(story.querySelector('.levels [aria-pressed="true"]').dataset.n)
  const entry=encounters.compare[n+1]
  const picture=story.querySelector('#useArt').checked?entry.picture:null
  const root=document.querySelector('#comparison')
  root.innerHTML=renderArrival({...entry,picture})
  if(withShelf)arrivalShelf.mount('compare',root,[{...entry,picture}])
}
function readScene(){
  const key=new URLSearchParams(location.hash.slice(1)).get('case')
  const id=Object.hasOwn(encounters,key)?key:(withShelf?'compare':'first')
  if(withShelf)arrivalShelf.close()
  const [group,choices]=groups.find(([,cases])=>Object.hasOwn(cases,id))
  const needsFocus=casesBar.contains(document.activeElement)
  if(artwork.open)artwork.close()
  for(const el of eventsBar.children)el.setAttribute('aria-pressed',el.textContent===group)
  casesBar.hidden=Object.keys(choices).length<2
  casesBar.innerHTML=Object.entries(choices).map(([k,v])=>button('case',(k===id?ink:'')+`<span>${v}</span>`,
    `data-case="${k}"${isOn(k===id)}`)).join('')
  if(needsFocus)casesBar.querySelector('[aria-pressed=true]').focus({preventScroll:true})
  const content=encounters[id]
  const prose=t=>`<p class="prose">${esc(t)}</p>`
  if(id==='compare'){
    const levels=content.slice(1)
    story.innerHTML=prose(content[0])+`<div class="compareBar"><div class="levels" role="group" aria-label="试阅韩映雪的不同出场等级">`+
      levels.map(({panel},i)=>button('level',panel.grade,`data-n="${i}"${isOn(i===(withShelf?2:0))}`)).join('')+
      `</div><label><input type="checkbox" id="useArt" checked>配图</label></div><div id="comparison"></div>`
    story.querySelector('#useArt').onchange=updateComparison
    updateComparison()
  }else{
    story.innerHTML=content.map(x=>typeof x==='string'?prose(x):renderArrival(x)).join('')
    if(withShelf)arrivalShelf.mount(id,story,content.filter(x=>x.panel))
  }
  document.querySelector('#status').textContent=`${group} · ${choices[id]}`
  document.title=`${choices[id]} · 人物登场`
}
window.addEventListener('hashchange',()=>{if(location.hash!=='#story')readScene()})
document.addEventListener('click',e=>{
  const btn=e.target.closest('button[data-key]')
  if(!btn)return
  const {key}=btn.dataset
  if(btn.closest('dialog'))return
  if(key==='case'){
    if(btn.getAttribute('aria-pressed')!=='true')location.hash='case='+btn.dataset.case
    return
  }
  if(key==='level'){
    for(const item of btn.parentNode.children)item.setAttribute('aria-pressed',item===btn)
    updateComparison()
    return
  }
  const card=btn.closest('.arrival')
  if(!card)return
  if(key==='zoom'){
    const img=artwork.querySelector('img')
    img.src=valley.portraits[card.dataset.picture].src
    img.alt=btn.getAttribute('aria-label').slice(2)
    artwork.showModal()
  }
})
document.querySelector('.skip').onclick=e=>{e.preventDefault();story.focus()}
readScene()
