const prose=[
 ['乘风立在枝头，颈侧那一圈青羽忽然亮了起来。雪还没落到它身上，就化成了一缕白汽。','它抖了抖翅膀，飞回你肩上。那截细枝在身后晃了许久。'],
 ['厉无常把旧布一层层解开。剑匣深处响了三声，最后一声极轻，像是有什么东西终于扣合了。','他把藏雪往膝上一横，屈指轻叩匣盖。里头也回了他一声。'],
 ['厉无常按住剑匣。匣盖还合得严实，石壁上却已经映出一排雪亮的刃影。','他低头看了许久，才把缠在藏雪外头的那截旧布重新系好。']
]

const $ = id => document.getElementById(id)
const cases = [...document.querySelectorAll('[data-id]')]
const reduced = matchMedia('(prefers-reduced-motion:reduce)')
const fmt = value => typeof value==='number' ? value.toLocaleString('zh-CN') : value
const xmlns = 'http://www.w3.org/2000/svg'
let index, night, motion

function add(parent,tag,cls='',text='') {
  const node = document.createElement(tag)
  if (cls) node.className = cls
  node.textContent = text
  parent.append(node)
  return node
}
function vector(parent,tag,attrs) {
  const node=document.createElementNS(xmlns,tag)
  for (const [key,value] of Object.entries(attrs)) node.setAttribute(key,value)
  parent.append(node)
  return node
}
function art(parent,id,cls) {
  const node=vector(parent,'svg',{class:cls,'aria-hidden':true})
  vector(node,'use',{href:'#'+id})
  return node
}

const limits = {气血上限:'health',灵气上限:'spirit',寿命上限:'life',结构上限:'structure',灵气容量:'spirit'}
function paintLimits(before,after) {
  const root=$('limits')
  root.replaceChildren()
  root.classList.toggle('large-data',Object.keys(limits).some(key=>
    [before[key],after[key]].some(x=>Number.isFinite(x)&&x>=1000000)))
  for (const [key,id] of Object.entries(limits)) {
    if (!Number.isFinite(before[key]) || !Number.isFinite(after[key])) continue
    const row=add(root,'div','limit')
    const label=add(row,'div','limit-label')
    art(label,id,'resource '+id)
    add(label,'span','',key)
    const group=add(row,'div','numbers')
    const suffix=key==='寿命上限'?' 年':''
    add(group,'span','',fmt(before[key])+suffix)
    art(group,'pointer','pointer')
    add(group,'b','',fmt(after[key])+suffix)
    row.setAttribute('aria-label',key+'从'+before[key]+suffix+'到'+after[key]+suffix)
  }
}

function paintSkills(before,after) {
  const root=$('moves')
  root.replaceChildren()
  const name=current().名称
  after.forEach((skill,i)=>RemakeSkillPair.draw(root,{name,slot:i+1,before:before[i],after:skill}))
}

const scaleButtons=[...document.querySelectorAll('[data-scale]')]
let scaleMode='gain'
for (const b of scaleButtons) b.onclick=()=>{
  if (scaleMode===b.dataset.scale) return
  scaleMode=b.dataset.scale
  paintRadars(current().进化前,current().进化后)
  save()
}

// 原值模式从零起算。增量模式把每一维的旧值平移到同一个基准环。
// 攻防共用步长，五维另算。步长取便于阅读的整数，跨品或数值减少时也能容纳所有顶点。
const attributes=['悟性','根骨','气感','机敏','神魂']
const elements=['金','木','水','火','土']
function radarScale(groups) {
  const gain = scaleMode==='gain'
  const values=groups.flatMap(({keys,prev,next})=>keys.flatMap(key=>
    gain ? [next[key]-prev[key]] : [prev[key],next[key]]
  ))
  const high=Math.max(0,...values)
  const low=Math.min(0,...values)
  const need=Math.max(1,(high-low)/4)
  const order=10**Math.floor(Math.log10(need))
  const step=Math.ceil(order*[1,1.25,1.5,2,2.5,3,4,5,6,8,10].find(m=>m*order>=need))
  const down=Math.ceil(-low/step)
  const up=Math.max(2-down,Math.ceil(high/step))
  const inner=gain?30:0
  const pitch=(96-inner)/(up+down)
  const zero=inner+down*pitch
  const rings=Array.from({length:1+up+down},(_,i)=>inner+i*pitch).filter(r=>r>0).reverse()
  return {gain,step,rings,zero,radius:(value,base)=>zero+(gain?value-base:value)*pitch/step}
}
function radar({title,part,keys,prev,next},scale) {
  const figure=add($('graphs'),'figure','radar')
  const caption=add(figure,'figcaption')
  add(caption,'strong','',title)
  if (part) add(caption,'span','',part)
  const plot=add(figure,'div','plot')
  const svg=vector(plot,'svg',{viewBox:'-100 -100 200 200',class:'web','aria-hidden':'true'})
  const point=(n,r)=>{
    const angle=2*Math.PI*n/5-Math.PI/2
    return [Math.cos(angle)*r,Math.sin(angle)*r].map(x=>Number(x.toFixed(2)))
  }
  const coords=fn=>keys.map((key,i)=>point(i,fn(key)).join(',')).join(' ')
  for (const r of scale.rings) vector(svg,'polygon',{points:coords(()=>r),class:'ring'})
  keys.forEach((_,i)=>{
    const [x2,y2]=point(i,96)
    vector(svg,'line',{x1:0,y1:0,x2,y2,class:'spoke'})
  })
  for (const [record,cls] of [[next,'after'],[prev,'before']]) {
    const layer=vector(svg,'g',{class:cls})
    const radius=key=>scale.radius(record[key],prev[key])
    vector(layer,'polygon',{points:coords(radius)})
    keys.forEach((key,i)=>{
      const [x,y]=point(i,radius(key))
      if (cls==='after') vector(layer,'path',{d:'M'+x+' '+(y-5)+'l5 5-5 5-5-5Z'})
      else vector(layer,'circle',{cx:x,cy:y,r:3.1})
    })
  }
  keys.forEach((key,i)=>{
    const axis=add(plot,'div','axis axis'+i)
    const label=add(axis,'div','axis-title')
    add(label,'span','key',key)
    if (scale.gain) {
      const diff=next[key]-prev[key]
      add(label,'b','delta',(diff>0?'+':'')+fmt(diff))
    }
    const values=add(axis,'div','reading')
    add(values,'span','from',fmt(prev[key]))
    add(values,'span','to',fmt(next[key]))
    axis.setAttribute('aria-label',key+'，进化前'+prev[key]+'，进化后'+next[key])
  })
  const flat=keys.every(k=>prev[k]===next[k])
  add(figure,'p','tick-label','每格 '+fmt(scale.step)+(scale.gain?'':'　·　中心为 0')+(flat?'　·　无变化':''))
}
function paintRadars(before,after) {
  $('graphs').replaceChildren()
  const beast=attributes.every(key=>Number.isFinite(before.数值[key])&&Number.isFinite(after.数值[key]))
  $('graph-title').textContent=beast?'五维与先天装备':'机体五行精华'
  for(const b of scaleButtons) b.setAttribute('aria-pressed',String(b.dataset.scale===scaleMode))
  $('scale-note').textContent=scaleMode==='gain'
    ? '蓝色虚线为各项原值，向外为增加，向内为减少。'
    : '各项从零起算，按实际数值绘制。'
  if (beast) {
    const dims={title:'五维',keys:attributes,prev:before.数值,next:after.数值}
    radar(dims,radarScale([dims]))
  }
  const equipment=[]
  for(const key of beast?['天然攻击','天然防御']:['机体']) {
    const oldName=before.部件?.[key]??key
    const newName=after.部件?.[key]??key
    const prev=before.精华[oldName],next=after.精华[newName]
    if (!prev||!next) continue
    const part=oldName===newName?newName:oldName+' → '+newName
    equipment.push({title:key,part:beast?part:'',keys:elements,prev,next})
  }
  const shared=radarScale(equipment)
  for(const group of equipment) radar(group,shared)
  const numbers=[...$('graphs').querySelectorAll('.reading')]
  const veryLong=numbers.some(x=>[...x.children].some(v=>v.textContent.length>8))
  $('graphs').classList.toggle('large-data',veryLong||numbers.some(x=>x.textContent.length>11))
  $('graphs').classList.toggle('extra-space',veryLong)
}

// 试调只改本页的副本。预设供检查画法，不能用来推断进化公式。
const patterns=[...document.querySelectorAll('[data-test]')]
const trials=new Map()
const original='original'
const testNote={
  original:'进化前后的实测读数。切换样例可试调上限与雷达图，点「实测数据」还原。',
  slight:'各项原值较高，每项只加 1 至 3 点。可切到「看原值」检查两层重叠的情况。',
  focus:'每张图里有一项大幅增加，其余小幅变动或保持原值。',
  rise:'各项同时大幅提高，观察大数值时的刻度与排版。',
  mixed:'同一张图里同时出现增长、减少和持平，观察基准环两侧。',
  flat:'上限与雷达图数值保持不变，前后两层应当重合。',
  start:'上限与雷达图原值全部归零，检查从无到有的增长。',
  manual:'手填数据只保留在本页。切换情境后可继续试调，点「实测数据」还原。'
}
function numberGroups({进化前:before,进化后:after}) {
  const groups=[]
  function group(title,prev,next,keys,kind) {
    groups.push({title,prev,next,keys,kind})
  }
  if (before.部件) group('五维',before.数值,after.数值,attributes,'dims')
  for (const name of before.部件?['天然攻击','天然防御']:['机体']) {
    const a=before.部件?.[name]||name,b=after.部件?.[name]||name
    group(name===b?name:name+' · '+b,before.精华[a],after.精华[b],elements,'gear')
  }
  group('上限',before.数值,after.数值,Object.keys(limits).filter(k=>k in before.数值),'limits')
  after.技能.forEach((move,i)=>{
    const prev=before.技能[i]?.基础数值,next=move.基础数值
    const keys=Object.keys(next).filter(k=>next[k]||prev?.[k])
    group('技能 · '+move.名称,prev,next,keys,'skill')
  })
  return groups
}
function makeTrial(id) {
  const record=structuredClone(samples[index])
  const groups=numberGroups(record)
  if (id!==original) groups.forEach(({prev,next,keys,kind},n)=>{
    if (kind==='skill') return
    keys.forEach((key,i)=>{
      const old=prev[key]
      const pos=(i+2*n)%5
      const tiny=kind==='dims'?1:10
      switch(id) {
        case 'slight':
          prev[key]=old*(kind==='dims'?4:10)
          next[key]=prev[key]+[1,2,1,3,1][pos]
          break
        case 'focus': next[key]=old+(pos===0?Math.ceil(old*1.5):[0,1,0,2,1][pos]*tiny); break
        case 'rise': next[key]=Math.round(old*[3.6,2.3,4,2.6,3.2][pos]); break
        case 'mixed': next[key]=Math.round(old*[1.42,.69,1,1.22,.83][pos]); break
        case 'flat': next[key]=old; break
        case 'start': prev[key]=0; break
      }
    })
  })
  trials.set(index,{id,record,groups,selected:0})
}
function current() {return trials.get(index).record}
function syncNote() {
  const {id}=trials.get(index)
  for (const b of patterns) b.setAttribute('aria-pressed',String(b.dataset.test===id))
  $('lab-note').textContent=testNote[id]
  $('sample-mark').hidden=id===original||$('summary').checked
  $('sample-mark').textContent=id==='manual'?'手填':'模拟'
  $('hint').textContent=$('summary').checked?current().摘要:id===original
    ? '取自进化当时的离线读数。正文为试写。'
    : '当前为试调数据，仅用于检查排版。不会写入存档。'
}
function updateReading(group) {
  const {进化前:prev,进化后:next}=current()
  if (group.kind==='limits') paintLimits(prev.数值,next.数值)
  else if (group.kind==='skill') paintSkills(prev.技能,next.技能)
  else paintRadars(prev,next)
}
function editGroup() {
  const trial=trials.get(index)
  const group=trial.groups[trial.selected]
  const root=$('entry')
  root.replaceChildren()
  root.style.setProperty('--count',group.keys.length)
  for (const key of group.keys) {
    const row=add(root,'div','edit-row')
    add(row,'span','field-name',key)
    for (const [stage,record] of [['进化前',group.prev],['进化后',group.next]]) {
      const label=add(row,'label')
      add(label,'span','',stage)
      if (!record||!(key in record)) {
        add(label,'span','missing','—')
        continue
      }
      const input=add(label,'input')
      input.type='text'
      input.inputMode='numeric'
      input.autocomplete='off'
      input.value=String(record[key])
      input.setAttribute('aria-label',group.title+' '+key+' '+stage)
      input.setAttribute('aria-describedby','edit-tip')
      input.onfocus=()=>input.select()
      input.oninput=()=>{
        const valid=/^\d{1,9}$/.test(input.value.trim())
        input.setAttribute('aria-invalid',String(!valid))
        $('edit-tip').textContent=valid?'输入非负整数，面板实时更新。':'请输入 0 到 999,999,999 的整数。'
        if (!valid) return
        record[key]=Number(input.value)
        trial.id='manual'
        syncNote()
        updateReading(group)
        save()
      }
      input.onblur=()=>{
        input.value=String(record[key])
        input.removeAttribute('aria-invalid')
        $('edit-tip').textContent='输入非负整数，面板实时更新。'
      }
    }
  }
}
function fillLab() {
  const trial=trials.get(index)
  const field=$('edit-group')
  field.replaceChildren()
  trial.groups.forEach(({title},i)=>add(field,'option','',title).value=i)
  field.value=trial.selected
  editGroup()
  syncNote()
}
$('edit-group').onchange=e=>{
  trials.get(index).selected=Number(e.target.value)
  editGroup()
}
$('edit-values').onclick=()=>{
  const button=$('edit-values')
  $('editor').hidden=!$('editor').hidden
  button.setAttribute('aria-expanded',String(!$('editor').hidden))
}
for (const b of patterns) b.onclick=()=>{
  const previous=trials.get(index).selected
  makeTrial(b.dataset.test)
  trials.get(index).selected=previous
  render()
}

function save() {
  const hash=new URLSearchParams({case:index})
  const {id}=trials.get(index)
  if (id!==original&&id!=='manual') hash.set('test',id)
  if (scaleMode==='raw') hash.set('scale','raw')
  if (night) hash.set('night','1')
  if (!motion) hash.set('still','1')
  if ($('summary').checked) hash.set('behavior','summary')
  history.replaceState(null,'','#'+hash)
}
function theme() {
  document.documentElement.dataset.theme=night?'night':'day'
  document.querySelector('meta[name=theme-color]').content=night?'#151f32':'#f4f5f8'
  $('theme').setAttribute('aria-pressed',String(night))
}
function render() {
  RemakeSkillPair.close()
  if (!trials.has(index)) makeTrial(original)
  const {摘要,名称,类别,主人,进化前,进化后}=current()
  const root=$('evolution')
  const brief=$('summary').checked
  $('card').setAttribute('aria-label',摘要)
  $('kind').textContent=类别
  $('name').textContent=名称
  $('owner').textContent='主人　'+主人
  // 摘要只含名字和品阶。完整试阅可用本次进化后的原型，不从最新楼补值。
  const unit=brief?null:进化后
  const prototypeName=unit?.原型||(类别==='灵兽'?unit?.概况?.[0]:unit&&名称==='藏雪'?'藏锋匣':'')
  const ref=RemakeIcons.ref(unit,{kind:类别,name:名称,prototypeName,rank:进化后.品质})
  const holder=root.querySelector('.companion-art')
  holder.innerHTML=RemakeIcons.icon(ref,{size:104})
  RemakeCompanionArt.mount(holder,{...ref,owner:主人})
  $('first').textContent=prose[index][0]
  $('last').textContent=prose[index][1]
  for (const [sel,grade] of [['.old',进化前.品质],['.new',进化后.品质]]) {
    const el=root.querySelector(sel)
    el.dataset.q=grade
    el.textContent=grade
    add(el,'span','grade','品')
  }
  for (const name of ['limits','moves','graphs']) $(name).replaceChildren()
  $('changes').hidden=brief
  if (!brief) {
    paintLimits(进化前.数值,进化后.数值)
    paintSkills(进化前.技能,进化后.技能)
    paintRadars(进化前,进化后)
  }
  $('value-lab').hidden=brief
  fillLab()
  for (const b of cases) b.setAttribute('aria-pressed',String(Number(b.dataset.id)===index))
  playMotion()
  save()
}
function playMotion() {
  const root=$('evolution')
  const run=motion&&!reduced.matches
  root.classList.remove('play')
  $('motion').textContent=reduced.matches?'已减少动效':motion?'关闭动效':'开启动效'
  $('motion').disabled=reduced.matches
  $('replay').disabled=!run
  if (run) {
    void root.offsetWidth
    root.classList.add('play')
  }
}
function loadExample() {
  const params=new URLSearchParams(location.hash.slice(1))
  index=['0','1','2'].includes(params.get('case')) ? Number(params.get('case')) : 0
  const preset=params.get('test')
  makeTrial(patterns.some(b=>b.dataset.test===preset)?preset:original)
  scaleMode=params.get('scale')==='raw'?'raw':'gain'
  night=RemakeTheme.dark
  motion=!params.has('still')
  $('summary').checked=params.get('behavior')==='summary'
  theme()
  render()
}
for (const b of cases) b.onclick=()=>{index=Number(b.dataset.id);render()}
$('summary').onchange=render
$('replay').onclick=playMotion
$('motion').onclick=()=>{motion=!motion;playMotion();save()}
$('theme').onclick=RemakeTheme.toggle
RemakeTheme.onChange(value=>{night=value;theme();save()})
reduced.addEventListener('change',playMotion)
window.addEventListener('hashchange',loadExample)
loadExample()
