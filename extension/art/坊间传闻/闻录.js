// 图册按题材选画。未知题材用末格飞燕，保留候选原有的题材名。
const illustrations=[
  '灵气潮汐','航路异闻','妖兽异动',
  '素材奇遇','民间悬赏','坊市集会',
  '秘境传闻','通缉逃犯','宝物现世',
  '古迹奇谭','市井见闻'
]
function rumorDate(stamp){
  if(!stamp?.年 || !stamp.月 || !stamp.日)return ''
  return '修仙历'+stamp.年+'年'+stamp.月+'月'+stamp.日+'日'
}
function rumorText({text,title,origin}){
  const raw=typeof text==='string'?text.trim():''
  const prefix=origin+'·'+title+'。'
  return origin && title && raw.startsWith(prefix)?raw.slice(prefix.length).trim():raw
}
function firstLine(text){
  // 先在自然停顿处收笔，窄屏再由容器做单行截断。
  const chars=Array.from(text)
  const end=chars.findIndex((ch,i)=>i>=10 && '。，！？；\n'.includes(ch))
  if(chars.length<=24 && (end<0 || end===chars.length-1))return text
  const count=end<0?24:Math.min(end,24)
  return chars.slice(0,count).join('')+'……'
}
// 合卷用上方图签开合。只有独立短笺需要题内的摘句与展读按钮。
function paintRumor(root,card){
  const get=id=>root.querySelector('#'+id)
  const body=card?rumorText(card):''
  root.hidden=!body
  if(!body)return ''
  const {title,origin,kind,scope,published}=card
  const index=illustrations.indexOf(kind)
  const slot=index<0?11:index
  root.style.setProperty('--ink-x',(slot%3)*50+'%')
  root.style.setProperty('--ink-y',Math.floor(slot/3)*100/3+'%')
  get('headline').textContent=title||'坊间传闻'
  get('origin').textContent=origin||''
  get('topic').textContent=[kind,scope].filter(Boolean).join(' · ')
  get('account').textContent=body
  get('published').textContent=rumorDate(published)
  return body
}
function mountRumor(root,onToggle){
  const get=id=>root.querySelector('#'+id)
  const button=get('unroll')
  function unfold(open){
    button.setAttribute('aria-expanded',String(open))
    get('action').textContent=open?'收起':'展读'
    get('letter').hidden=!open
    get('excerpt').hidden=open
  }
  button.addEventListener('click',()=>{
    unfold(get('letter').hidden)
    onToggle(!get('letter').hidden)
  })
  button.addEventListener('keydown',e=>{
    if(e.key==='Escape' && !get('letter').hidden){
      unfold(false)
      onToggle(false)
    }
  })
  return function drawRumor(panels,open=false){
    const body=paintRumor(root,panels?.rumor)
    if(!body)return unfold(false)
    get('excerpt').textContent=firstLine(body)
    unfold(open)
  }
}
