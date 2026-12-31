const $=id=>document.getElementById(id)
const examples=[...document.querySelectorAll('[data-example]')]
const reduced=matchMedia('(prefers-reduced-motion: reduce)')
let current,motion

const prose={
  fox:['你把一片折伤的竹叶放在雪团面前，沿着叶脉，将回春的行气法门慢慢演了一遍。','雪团试探着把鼻尖凑过去。断口冒出一点新绿，它吓了一跳，连忙用两只前爪将叶子捂住。'],
  book:['你将《霁月御灵法》摊在石上。乘风偏着头，目光随着你指下那道弯曲的墨线，一直追到书页尽头。','一枚落羽擦过石棱，忽然在半空折返，稳稳落在了书脊上。'],
  stop:['你把最后一句口诀拆开来，念到一半，忽然想不起下一字。','乘风依旧守在你膝边。案上的灯芯结了一朵灯花，久久无人去剪。'],
  end:['乘风已经很老了。你仍像往日教它那样，把手掌摊开，等它跳上来。','天色暗下来时，你把那卷心经合好。掌心还留着一根微微弯曲的翎毛。']
}
function append(root,tag,cls,text) {
  const el=document.createElement(tag)
  el.className=cls
  el.textContent=text
  root.append(el)
  return el
}
function save() {
  const params=new URLSearchParams({case:current})
  if($('summary').checked)params.set('source','receipt')
  if(!motion)params.set('still','1')
  history.replaceState(null,'','#'+params)
}
function animate() {
  const root=$('lesson')
  const run=motion&&!reduced.matches
  root.classList.remove('play')
  $('motion').disabled=reduced.matches
  $('motion').textContent=reduced.matches?'已减少动效':motion?'关闭动效':'开启动效'
  $('replay').disabled=!run
  if(run) {
    void root.offsetWidth
    root.classList.add('play')
  }
}

// 只从明确的替换摘要拆出前后关系。实际耗时以回执为准，中断时不能套用成功时的计划时长。
function parseReceipt(receipt) {
  for(const line of receipt.变化) {
    const found=/^(.+?)第([12])槽以「([^「」]+)」替换「([^「」]+)」，用时([0-9]+)时辰$/u.exec(line)
    if(found)return {name:found[1],slot:Number(found[2]),after:found[3],before:found[4],hours:found[5]}
  }
}
function simplePair(pair) {
  const row=append($('moves'),'div','names-only','')
  const badge=(tag,cls,name)=>{
    const title=append(row,tag,cls,name)
    title.insertAdjacentHTML('afterbegin',RemakeIcons.icon({kind:'功法',name},{size:28}))
  }
  badge('span','old-name',pair.before)
  append(row,'span','link','→')
  badge('strong','new-name',pair.after)
  row.setAttribute('aria-label',pair.before+'替换为'+pair.after)
}
function brief(receipt) {
  const root=$('brief')
  root.replaceChildren()
  const end=receipt.变化.includes('传授期间灵兽寿尽')
  const stopped=receipt.变化.includes('传授中断，原技能保留')
  if(!end&&!stopped){
    append(root,'span','plain',receipt.变化.join(' · '))
    return
  }
  root.classList.toggle('loss',end)
  const line=append(root,'div','notice','')
  const ns='http://www.w3.org/2000/svg'
  const icon=document.createElementNS(ns,'svg')
  const use=document.createElementNS(ns,'use')
  icon.setAttribute('aria-hidden','true')
  use.setAttribute('href',end?'#fallen':'#broken')
  icon.append(use)
  line.append(icon)
  append(line,'strong','outcome',end?'传授期间灵兽寿尽':'传授中断')
  if(stopped)append(line,'span','kept','原技能保留')
  if(receipt.经过时间)append(line,'span','spent','经过 '+receipt.经过时间)
}
function render() {
  RemakeSkillPair.close()
  const {回执:receipt,原技能:before,新技能:after}=lessons[current]
  const pair=parseReceipt(receipt)
  $('first').textContent=prose[current][0]
  $('last').textContent=prose[current][1]
  $('success').hidden=!pair
  $('old-label').hidden=!pair
  $('brief').hidden=!!pair
  $('moves').replaceChildren()
  for(const b of examples)b.setAttribute('aria-pressed',String(b.dataset.example===current))
  if(pair){
    const host=$('lesson').querySelector('.companion-art')
    const ref={kind:'灵兽',name:pair.name,prototypeName:$('summary').checked?'':({fox:'青丘狐',book:'火鸦'})[current]}
    host.innerHTML=RemakeIcons.icon(ref,{size:64})
    RemakeCompanionArt.mount(host,ref)
    $('beast').textContent=pair.name
    $('slot').textContent='第'+(pair.slot===1?'一':'二')+'槽'
    $('duration').textContent=pair.hours+' 时辰'
    const full=!$('summary').checked&&before?.名称===pair.before&&after?.名称===pair.after
    if(full){
      RemakeSkillPair.draw($('moves'),{name:pair.name,slot:pair.slot,before,after,teaching:true})
    }else simplePair(pair)
    $('hint').textContent=full?'点招式卡可查看传授前后的技能详情。':'回执只记载技能名称，省略品阶、数值和详情。'
  }else{
    brief(receipt)
    $('hint').textContent=current==='stop'?'传授未完成，原有技能保留。':'灵兽寿尽，传授终止。'
  }
  $('time').textContent=receipt.标题+'　·　经过 '+receipt.经过时间
  $('lines').replaceChildren()
  for(const line of receipt.变化)append($('lines'),'li','',line)
  animate()
  save()
}
function load(){
  const params=new URLSearchParams(location.hash.slice(1))
  const id=params.get('case')
  current=Object.hasOwn(lessons,id)?id:'fox'
  motion=!params.has('still')
  $('summary').checked=params.get('source')==='receipt'
  render()
}
for(const b of examples)b.onclick=()=>{current=b.dataset.example;render()}
$('summary').onchange=render
$('motion').onclick=()=>{motion=!motion;animate();save()}
$('replay').onclick=animate
$('theme').onclick=RemakeTheme.toggle
RemakeTheme.subscribe(dark=>{
  document.documentElement.dataset.theme=dark?'night':'day'
  $('theme').setAttribute('aria-pressed',String(dark))
  $('theme').textContent=dark?'日读':'夜读'
  document.querySelector('meta[name=theme-color]').content=dark?'#151f32':'#f4f5f8'
})
reduced.addEventListener('change',animate)
window.addEventListener('hashchange',load)
load()
