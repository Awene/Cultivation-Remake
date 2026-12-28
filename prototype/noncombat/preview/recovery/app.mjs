import { 生成消耗品 } from '../../../consumables/generate.mjs'
import { 生成功法 } from '../../../arts/generate.mjs'
import { 计算时长, 推进时间, 时长文本, 时刻文本, 战外读数 } from '../../../growth/clock.mjs'
import { 战外使用结算 } from '../../use.mjs'

const $=id=>document.getElementById(id), who='沈青舟', 固定={随机:()=>.2}
const 丹=(名称,词)=>生成消耗品({名称,L:2,Q:0,形式:'丹药',关键词:[词]},固定).物品
const 物品库={血:丹('回春丹','回血'),灵:丹('归元丹','回灵'),解:丹('清毒丹','解毒')}
const 功法库={术:生成功法({名称:'春雨诀',L:2,Q:0,类型:'辅助',关键词:['治疗']},固定).功法}
const 提示={
  受伤:'先等一个时辰，再试试丹药和春雨诀，比较恢复量、耗时和消耗。',
  中毒:'气血只剩 18 点，下一秒毒伤可致命。试试先用清毒丹，再等待一秒。',
  禁疗:'禁疗还剩一刻。试试先服回春丹，再等待一刻，比较库存和气血。'
}
const 记录=[]
let 当前,save
function reset(k){
  当前=k
  const 常规状态=k==='中毒'?[{名称:'中毒',层数:20,效果:{},来源:'毒物'}]:
    k==='禁疗'?[{名称:'禁疗',层数:900,效果:{},来源:'旧伤'}]:[]
  const p={寿元:{年龄:20,寿命:220},属性:{根骨:10,气感:10,悟性:10,机敏:10,神魂:10},
    修炼进度:{大境界:'筑基',小境界:'前期',修炼进度:0,丹毒:25,天谴:0},
    资源池:{气血损失:k==='中毒'?182:150,灵气损失:150,战斗状态:[],常规状态},
    持有:{装备:{},物品:{血:3,灵:3,解:1},功法:['术']},技艺:{战斗类:{}},战斗配装:{装备栏:{}}}
  save={人物:{[who]:p},物品库,功法库,时间:{年:7217,月:12,日:6,时辰:'辰时',秒:0}}
  记录.length=0
  for(const b of document.querySelectorAll('[data-case]')) b.setAttribute('aria-pressed',b.dataset.case===k)
  $('hint').textContent=提示[k]
  render()
}
function render(){
  const v=战外读数(save,who)(),p=save.人物[who]
  $('clock').textContent=时刻文本(save.时间)+' · '+时长文本(save.时间.秒)
  for(const [id,k] of [['hp','气血'],['mp','灵气']]){
    $(id).max=v[k+'上限']
    $(id).value=v[k]
    $(id+'Val').textContent=v[k]+' / '+v[k+'上限']
  }
  $('statuses').textContent=(v.气血? p.资源池.常规状态.map(x=>x.名称+' '+x.层数+(x.名称==='中毒'?' 层':' 秒')).join('、')||'无异常状态':'气血耗尽')+'　·　丹毒 '+p.修炼进度.丹毒+'%'
  $('spent').textContent='累计经过 '+时长文本(记录.reduce((n,x)=>n+x.seconds,0))
  $('actions').replaceChildren()
  for(const [key,x] of Object.entries({...物品库,...功法库})){
    const art=key==='术', n=p.持有.物品[key]??0
    const e=art?x.特殊效果[0]:x.效果
    const desc=e.恢复气血?'气血 +'+e.恢复气血:e.恢复灵气?'灵气 +'+e.恢复灵气:'解毒至多 '+e.驱散.层数+' 层'
    const b=document.createElement('button'),note=document.createElement('small')
    b.textContent=x.名称+(art?'':' ×'+n)
    note.textContent=desc+(art?' · 耗灵气 '+x.消耗.split(' ')[1]:'')
    b.append(note)
    b.disabled=!art&&!n
    b.onclick=()=>run(()=>战外使用结算(save,who,{step:记录.length+1,...(art?{artId:key}:{itemId:key})}))
    $('actions').append(b)
  }
  for(const b of document.querySelectorAll('form button,.quick button,#actions button')) b.disabled=!v.气血||p.寿元.年龄>=p.寿元.寿命||(b.closest('#actions')&&b.disabled)
  $('message').textContent=''
  $('history').replaceChildren(...(记录.length?记录.slice(-20).reverse().map(x=>x.text):['样例已就绪，可选择等待、用药或施术。']).map(text=>{
    const li=document.createElement('li');li.textContent=text;return li
  }))
  $('undo').disabled=!记录.length
}
function run(fn){
  try{
    const r=fn()
    const delta=Object.entries(r.变化).map(([k,v])=>k==='状态结束'?v.join('、')+'结束':k+' '+(v>0?'+':'')+v)
    const text=r.战外使用?[r.战外使用.摘要,...r.战外使用.明细].join('　'):
      ['等待 '+时长文本(r.elapsedSeconds),...delta,r.reason].filter(Boolean).join('　')
    记录.push({save,text,seconds:r.elapsedSeconds})
    save=r.save
    render()
  }catch(e){$('message').textContent=e.message}
}
for(const b of document.querySelectorAll('[data-case]')) b.onclick=()=>reset(b.dataset.case)
for(const b of document.querySelectorAll('[data-time]')) b.onclick=()=>run(()=>推进时间(save,who,Number(b.dataset.time)))
$('advance').onsubmit=e=>{
  e.preventDefault()
  run(()=>推进时间(save,who,计算时长(save.时间,{duration:{unit:$('unit').value,value:$('duration').valueAsNumber}})))
}
$('reset').onclick=()=>reset(当前)
$('undo').onclick=()=>{save=记录.pop().save;render()}
reset('受伤')
