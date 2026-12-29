// 四件装备与雪谷离线初始样本对应，品质和五行精华取自同一物品定义。正式 scene 目前只保留变化摘要。
const items = {
  sword: {名称:'飞雪重剑', 类型:'武器', 子类:'刀剑', 品质:'玄', 五行精华:{金:4827,木:1224,水:5476,火:2703,土:770}, 持有者:'韩映雪'},
  fan: {名称:'赤霞玉折扇', 类型:'武器', 子类:'扇类', 品质:'凡', 五行精华:{金:871,木:3389,水:3786,火:742,土:1212}, 持有者:'沈青舟'},
  shield: {名称:'丹曦塔盾', 类型:'武器', 子类:'盾牌', 品质:'黄', 五行精华:{金:642,木:3565,水:984,火:4817,土:2492}, 持有者:'厉无常'},
  robe: {名称:'金缕锦劲装', 类型:'上装', 子类:'常服', 品质:'凡', 五行精华:{金:1469,木:3937,水:1836,火:1379,土:1379}, 持有者:'沈青舟'},
  raw: {持有者:'沈青舟'}
}
const actions = ['绑定','离体','归器']
const tracery = {
  sword: 'M50 50L77 18',
  fan: 'M50 50Q63 44 78 43',
  shield: 'M50 50L55 22',
  robe: 'M50 50L63 26',
  sigil: 'M50 50V16'
}

// 刀和剑共用「刀剑」子类，只有明确是剑时才画剑。编号不参与匹配。
function shapeOf({名称='',类型,子类}) {
  if (类型==='武器') {
    if (子类==='刀剑' && 名称.endsWith('剑')) return 'sword'
    if (子类==='扇类') return 'fan'
    if (子类==='盾牌') return 'shield'
  }
  if (类型==='上装' && ['法衣','常服'].includes(子类)) return 'robe'
  return 'sigil'
}

const $ = id => document.getElementById(id)
const scenes = [...document.querySelectorAll('[data-scene]')]
const params = new URLSearchParams(location.hash.slice(1))
const reduced = matchMedia('(prefers-reduced-motion: reduce)')
let motion = !params.has('still')
let night = RemakeTheme.dark
let scene = scenes.some(b=>b.dataset.scene===params.get('scene')) ? params.get('scene') : 'both'

function add(parent,tag,cls,value) {
  const el = document.createElement(tag)
  el.className = cls
  if (value) el.textContent = value
  parent.append(el)
  return el
}

function draw(op,item,delay=false) {
  const wide = op==='绑定'
  const shape = shapeOf(item)
  const row = add($('prose'),'section',wide?'wide':'fine')
  row.dataset.op = op
  row.setAttribute('aria-label','器灵'+op)
  row.append($('emblem').content.cloneNode(true))
  // 编号不提供本体造型，沿用模板的灵纹。已公开器型共用行囊画稿，保留灵光动效。
  if (shape!=='sigil') {
    const art = document.createElementNS('http://www.w3.org/2000/svg','image')
    const size = wide?68:80
    art.setAttribute('class','body-art')
    for (const key of ['width','height']) art.setAttribute(key,size)
    for (const key of ['x','y']) art.setAttribute(key,(100-size)/2)
    RemakeIcons.bindImage(art,item,{kind:'装备'})
    row.querySelector('.body-art').replaceWith(art)
  }
  row.querySelector('.sweep').setAttribute('d',tracery[shape])
  if (wide) {
    const box = add(row,'div','details')
    const title = add(box,'div','headline')
    add(title,'span','tag','器灵')
    add(title,'h2','who','凝霜')
    add(title,'span','state','已'+op)
    const line = add(box,'div','bodyline')
    for (const [label,value] of [['本体',item.名称],['持有者',item.持有者]]) {
      if (!value) continue
      const cell = add(line,'span','pair')
      add(cell,'em','',label)
      cell.append(value)
    }
  } else {
    const text = add(row,'div','words')
    add(text,'span','who','凝霜')
    add(text,'span','state','已'+op)
    add(text,'span','item',item.名称||'持有者 '+item.持有者)
  }
  if (motion && !reduced.matches) {
    row.classList.add('play')
    if (delay) row.style.setProperty('--wait','2.6s')
  }
}

function remember() {
  const hash = new URLSearchParams({scene,item:$('item').value})
  if (night) hash.set('night','1')
  if (!motion) hash.set('still','1')
  history.replaceState(null,'','#'+hash)
}

function lighting() {
  document.documentElement.dataset.theme = night?'night':'day'
  $('theme').setAttribute('aria-pressed',String(night))
  document.querySelector('meta[name=theme-color]').content = night?'#151f32':'#f4f5f8'
}

function render() {
  const item = items[$('item').value]
  const noun = item.名称||'那件法器'
  const line = text=>add($('prose'),'p','line',text)
  const first = {
    sword:'韩映雪横剑在膝。剑脊上那道银线从剑格一直亮到剑尖，随即传来一声极轻的剑鸣。',
    fan:'最后一道刻痕亮了起来。隔着薄薄的扇面，传来一个清亮的声音。',
    shield:'厉无常抬手拭去盾上的霜。盾心那枚金钉轻轻一震，手心里传来两下叩响。',
    robe:'一缕青光钻入衣襟，顺着金线游走，最后停在了腰间的玉扣上。',
    sigil:'青光在掌心盘桓片刻，终于没入那件法器。一道细纹随之亮了起来。'
  }
  const shape = shapeOf(item)
  $('prose').replaceChildren()
  if (scene==='both'||scene==='0') {
    line(first[shape])
    draw(actions[0],item)
    if (scene==='0') line('“我叫凝霜。”那声音说。')
  }
  if (scene==='both'||scene==='1') {
    line('你试着唤了一声“凝霜”。'+noun+'忽然化作几点青光。')
    draw(actions[1],item,scene==='both')
    line('雪地上多了一行脚印，一直延伸到石桥那头。')
  }
  if (scene==='2') {
    line('凝霜转身朝你点了点头。风一过，她的身影便散作一缕青光。')
    draw(actions[2],item)
    line('青光散尽，'+noun+'又回到了'+item.持有者+'手中。')
  }
  for (const b of scenes) b.setAttribute('aria-pressed',String(scene===b.dataset.scene))
  $('note').textContent = (item.名称?'器名和器型取自事件当时的离线样例。':'旧回执只有实例编号，省略器名，改用灵纹。') +
    '正文为试写。' + (reduced.matches?'已跟随系统减少动态效果。':'')
  $('motion').textContent = motion&&!reduced.matches?'关闭动效':'开启动效'
  $('motion').disabled = reduced.matches
  $('replay').disabled = !motion||reduced.matches
  remember()
}

for (const [id,item] of Object.entries(items)) $('item').add(new Option(item.名称||'仅有编号',id))
const preset = params.get('item') || (params.get('source')==='raw'?'raw':'sword')
$('item').value = Object.hasOwn(items,preset) ? preset : 'sword'
for (const b of scenes) b.onclick = ()=>{scene=b.dataset.scene;render()}
$('item').onchange = $('replay').onclick = render
$('theme').onclick=RemakeTheme.toggle
RemakeTheme.onChange(value=>{night=value;lighting();remember()})
$('motion').onclick = ()=>{motion=!motion;render()}
reduced.addEventListener('change',render)
lighting()
render()
