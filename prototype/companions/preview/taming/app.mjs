import { 参照,阶段,加难方案,样本,修士,对照,试收服 } from './model.mjs'
import { 试养 } from './raise.mjs'
import { 大境界 } from '../../../balance/prices.mjs'
import { 品质表 } from '../../skills.mjs'
const $=id=>document.getElementById(id)
const labels=Object.keys(参照)
const node=(type,text)=>{const el=document.createElement(type);el.textContent=text;return el}
const signed=n=>n<0?'− '+(-n):'+ '+n
for(const id of ['actor','beast']) 阶段.forEach(x=>$(id).add(new Option(x.标签)))
for(const name of Object.keys(加难方案)) $('mode').add(new Option(name))
let data,兽阶,hosts,bonus,q=4,k=3,trial,version=0
for(const [id,选项] of Object.entries({material:大境界,quality:品质表,smith:labels,element:[...'金木水火土']}))
  for(const s of 选项) $(id).add(new Option(s))
function raise(){
  if($('raise').hidden) return
  const numbers=['years','passes','food'].map($)
  if(numbers.some(x=>!x.value||!x.checkValidity())){
    $('comparison').textContent='请在标明范围内填写整数。'
    return
  }
  const [年,次数,数量]=numbers.map(x=>x.valueAsNumber)
  const 名称=data[q].个体[Number($('pick').value)-1].名称
  const r=试养(trial,名称,{人物L:阶段[$('actor').selectedIndex].L,炼器:$('smith').value,L:$('material').selectedIndex,
    Q:$('quality').selectedIndex,行:$('element').value,次数,年,数量,驯兽铃:$('bell').checked})
  $('pet').textContent=名称+' · '+r.初始.成长.五行+'行 · 驯兽'+labels[k]+(r.喂养倍率>1?' · 喂养效率 ×'+Number(r.喂养倍率.toFixed(4)):'')
  const x=r.素材,总=Object.values(x.五行精华).reduce((a,b)=>a+b)
  $('essence').replaceChildren(...[...'金木水火土'].map(行=>{
    const el=node('span',行+' '+x.五行精华[行].toLocaleString('zh-CN'))
    el.style.setProperty('--ratio',x.五行精华[行]*100/总+'%')
    return el
  }))
  $('work').textContent='加工 '+r.次数实+' 次，失败 '+r.失败+' 次。成品为'+x.大境界+x.品质+'品，精华总量 '+r.原量+' → '+总+'。'
  const cell=(标题,u)=>{
    const box=node('div','')
    box.append(node('span',标题))
    if(!u) box.append(node('b','寿尽'),node('span','留下尸体素材'))
    else{
      const s=u.修炼进度
      box.append(node('b',s.大境界+s.小境界+' · '+Number(s.修炼进度.toFixed(3))+'%'),
        node('span','年龄 '+u.寿元.年龄+' / '+u.寿元.寿命+' 岁'))
    }
    return box
  }
  $('comparison').replaceChildren(cell('当前',r.初始),cell(年+' 年后',r.自然),cell('再喂 '+r.消耗+' 份',r.喂后))
}
$('raise').oninput=raise
function detail(){
  const i=Number($('pick').value)-1, pack=data[q],x=pack.个体[i],u=x.单位
  trial=试收服(hosts[k],x,bonus[q])
  const {主动方:a,目标:d,差值,结果}=trial.判定
  $('title').textContent=x.名称+' · '+u.种族
  $('result').textContent=结果+'　差值 '+signed(差值)
  $('about').textContent=兽阶.标签+' · '+pack.品质+'品 · 神魂 '+u.属性.神魂+' · '+u.技能.length+' 个技能槽。'+u.描述
  $('index').textContent=(i+1)+' / 200'
  const cell=(name,formula)=>{
    const box=node('div','')
    box.append(node('b',name),node('span',formula))
    return box
  }
  $('sums').replaceChildren(cell(labels[k]+' · 驯服 '+a.合计,'驯兽 '+a.基础+'　神魂 '+signed(a.修正)),
    cell('灵兽 · 抵抗 '+d.合计,'境界 '+d.基础+'　神魂 '+signed(d.修正)+'　血脉 + '+bonus[q]))
  $('tip').textContent=差值<0?'还差 '+(-差值)+' 分。可以调整神魂、驯兽水平或境界。':'达到门槛，平分也能收服。收服后沿用原有技能和修炼进度。'
  $('verdict').textContent=''
  $('try').disabled=false
  $('raise').hidden=trial.归属!=='随行'
  $('element').value=u.成长.五行==='混沌'?'金':u.成长.五行
  raise()
  for(const b of $('grid').querySelectorAll('button')) b.setAttribute('aria-pressed',b.dataset.id===q+'-'+k)
}
async function draw(){
  const id=++version
  const soul=$('soul')
  if(!soul.checkValidity()||!soul.value){soul.value=10}
  const target=阶段[$('beast').selectedIndex]
  if(兽阶!==target){
    $('raise').hidden=true
    $('case').hidden=$('grid').closest('table').hidden=true
    const rows=await 样本(target.L,async n=>{
      $('state').textContent=target.标签+' · 已生成 '+n+' / 1,000'
      await new Promise(resolve=>setTimeout(resolve,0))
      return id===version
    })
    if(!rows||id!==version) return
    data=rows
    兽阶=target
  }
  $('case').hidden=$('grid').closest('table').hidden=false
  bonus=加难方案[$('mode').value]
  hosts=labels.map(level=>修士(阶段[$('actor').selectedIndex],Number(soul.value),level))
  const columns=hosts.map(p=>对照(data,p,bonus))
  const head=node('tr','')
  head.append(node('th','血脉'))
  labels.forEach((l,j)=>{
    const th=node('th',l)
    th.append(node('small',hosts[j].技艺.生产类.驯兽.toLocaleString('zh-CN')))
    head.append(th)
  })
  $('head').replaceChildren(head)
  $('grid').replaceChildren(...data.map(({品质},i)=>{
    const row=node('tr',''),title=node('th',品质+'品')
    title.append(node('small','+'+bonus[i]+' 分'))
    row.append(title)
    columns.forEach((col,j)=>{
      const td=node('td',''),b=node('button',col[i])
      b.style.setProperty('--width',(col[i]/2)+'%')
      b.setAttribute('aria-label',品质+'品，'+labels[j]+'可收服 '+col[i]+' 只')
      b.dataset.id=i+'-'+j
      b.onclick=()=>{q=i;k=j;$('pick').value=col[i]||1;detail()}
      td.append(b);row.append(td)
    })
    return row
  }))
  $('state').textContent=兽阶.标签+' · 共 1,000 只'
  detail()
}
$('try').onclick=()=>{
  $('verdict').textContent=trial.归属==='随行'?'已转入持有，驯兽实践 +'+trial.判定.成长.实得+'，出战配置不变。':'未收服，仍在野外。'
  $('try').disabled=true
}
$('pick').oninput=detail
for(const id of ['soul','actor','beast','mode']) $(id).onchange=draw
$('reset').onclick=()=>{
  $('actor').selectedIndex=$('beast').selectedIndex=3
  $('mode').selectedIndex=0
  $('soul').value=10
  $('material').selectedIndex=$('quality').selectedIndex=2
  $('smith').selectedIndex=3
  $('bell').checked=false;$('years').value=10;$('food').value=25;$('passes').value=1
  q=4;k=3;$('pick').value=42
  draw()
}
$('reset').click()
