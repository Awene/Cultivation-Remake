// 离线样例分别取自 transform_companion 和初次登场核验。
const samples = {
  near: {
    change:'灵兽「乘风」已永久化形为云微，此后以独立人物行动。',
    entrance:{grade:'普通人物',data:{称呼:'云微'}}
  },
  same: {
    change:'灵兽「乘风」已永久化形为乘风，此后以独立人物行动。',
    entrance:{grade:'普通人物',data:{称呼:'乘风'}}
  },
  long: {
    change:'灵兽「乘风」已永久化形为公孙长风，此后以独立人物行动。',
    entrance:{grade:'普通人物',data:{称呼:'公孙长风'}}
  }
}
const $ = id => document.getElementById(id)
const buttons = [...document.querySelectorAll('[data-sample]')]
const params = new URLSearchParams(location.hash.slice(1))
const reduced = matchMedia('(prefers-reduced-motion:reduce)')
let sample = buttons.find(b=>b.dataset.sample===params.get('sample'))?.dataset.sample || 'near'
let night = RemakeTheme.dark
let motion = !params.has('still')

function remember() {
  const hash = new URLSearchParams({sample})
  if (night) hash.set('night','1')
  if (!motion) hash.set('still','1')
  history.replaceState(null,'','#'+hash)
}

function animateScroll(panel) {
  const lace = panel.querySelector('.lace')
  for (let i=0; i<17; i++) {
    const dot = document.createElement('span')
    dot.className = 'spark'
    dot.setAttribute('aria-hidden','true')
    dot.style.setProperty('--high',(20+i*17%64)+'%')
    dot.style.setProperty('--low',(10+i*37%83)+'%')
    dot.style.setProperty('--bend',(i*17%54-28)+'px')
    dot.style.setProperty('--t',(i*.052+.09)+'s')
    dot.style.width = (2+i%3)+'px'
    lace.append(dot)
  }
  panel.classList.add('play')
}

// 只读取化形回执。即使初见另有称呼，化形也不从初见或当前人物档案取名。
function transformation(change) {
  const match = /^灵兽「(.+?)」已永久化形为(.+?)，此后以独立人物行动。$/.exec(change)
  if (!match) {
    const original = document.createElement('p')
    original.className = 'story'
    original.textContent = change
    return original
  }
  const [,before,after] = match
  const panel = $('scroll').content.firstElementChild.cloneNode(true)
  const origin=panel.querySelector('.origin')
  const ref={kind:'灵兽',name:before,prototypeName:'火鸦'}
  origin.innerHTML=RemakeIcons.icon(ref,{size:108})
  RemakeCompanionArt.mount(origin,ref)
  for (const [side,name] of [['.left',before],['.right',after]]) {
    const label = panel.querySelector(side)
    label.querySelector('h2').textContent = name
    label.classList.toggle('long',name.length>3)
  }
  if (before===after) panel.querySelector('.caption').textContent = '沿用原名，永久化形后独立行动'
  if (motion && !reduced.matches) animateScroll(panel)
  return panel
}

function entrance({data,grade}) {
  const panel = $('entrance').content.firstElementChild.cloneNode(true)
  panel.querySelector('strong').textContent = data.称呼
  panel.querySelector('small').textContent = grade
  return panel
}

function prose(text) {
  const line = document.createElement('p')
  line.className = 'story'
  line.textContent = text
  return line
}

function render() {
  const {change,entrance:first} = samples[sample==='gap'?'near':sample]
  const target = $('reading')
  const name = first.data.称呼
  target.replaceChildren(
    prose('乘风在松下停住了脚步。夜风拂过，枝头扑簌簌落了一阵雪。'),
    transformation(change)
  )
  if (sample==='gap') {
    target.append(prose('你拨开垂到眼前的松枝。树下站着一个人，正低头端详自己的双手。'))
  }
  target.append(entrance(first))
  target.append(prose(sample==='same'
    ? '“还叫我乘风吧。”那人抬起头，“听惯了，舍不得改。”'
    : '“往后，唤我'+name+'就好。”说罢，那人试探着往前迈了一步，在雪地里留下了第一枚脚印。'))
  $('sourceA').textContent = '化形　'+change
  $('sourceB').textContent = '初见　'+name+' · '+first.grade
  for (const b of buttons) b.setAttribute('aria-pressed',String(sample===b.dataset.sample))
  $('motion').disabled = reduced.matches
  $('motion').textContent = reduced.matches?'已减少动效':motion?'关闭动效':'开启动效'
  $('replay').disabled = reduced.matches || !motion
  remember()
}

function theme() {
  document.documentElement.dataset.theme = night?'night':'day'
  document.querySelector('meta[name=theme-color]').content = night?'#151f32':'#f4f5f8'
  $('night').setAttribute('aria-pressed',String(night))
}

for (const b of buttons) b.onclick = ()=>{sample=b.dataset.sample; render()}
$('night').onclick=RemakeTheme.toggle
RemakeTheme.onChange(value=>{night=value;theme(); remember()})
$('motion').onclick = ()=>{motion=!motion; render()}
$('replay').onclick = render
reduced.addEventListener('change',render)
theme()
render()
