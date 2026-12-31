// 大境面板只读行动结果。品质、命中和各项奖励都取自本次判定。
;(()=>{
'use strict'
function node(parent,tag,cls,text){
  const item=document.createElement(tag)
  item.className=cls
  if(text!=null)item.textContent=text
  parent.append(item)
  return item
}
function step(parent,index){
  const item=node(parent,'div','mj-step')
  item.style.setProperty('--delay',(0.38+index*.18)+'s')
  return item
}
function heading(parent,title,caption){
  const head=node(parent,'div','mj-trial-head')
  node(head,'h3','',title)
  node(head,'i','mj-rule')
  if(caption)node(head,'span','',caption)
}
const signed=n=>n>0?'+'+n:n===0?'不变':String(n)
const tone=n=>n>0?'mj-good':n<0?'mj-bad':''
const numeral='零一二三四五六七八九'
function grade(box,r,extra){
  heading(box,'道基评定',extra?'五维 '+extra.五维总和+' ＋ 辅助 '+extra.辅助:'')
  const row=node(box,'div','mj-steps mj-rank')
  const score=step(row,0)
  node(score,'span','','五维计分')
  node(score,'b','',r.计分)
  for(const [i,key] of ['灵气','丹毒','天谴'].entries()){
    const amount=r[key+'调档']
    const cell=step(row,i+1)
    node(cell,'span','',key+'调档')
    node(cell,'strong',tone(amount),signed(amount)+(amount?' 档':''))
  }
}
function core(box,r,extra){
  heading(box,'三轮注灵','初始 '+r.初始+'　借灵 '+r.借灵+'　共 '+r.总量)
  const row=node(box,'div','mj-steps mj-rounds')
  r.注灵.forEach((value,i)=>{
    const cell=step(row,i)
    node(cell,'span','mj-index',numeral[i+1])
    const info=node(cell,'div','')
    node(info,'b','',value)
    if(extra?.回灵[i])node(info,'small','mj-good','回灵 +'+extra.回灵[i])
  })
}
function attacks(box,r,extra){
  heading(box,'心魔六击',r.品质+(extra?'　·　攻分 / 守分':''))
  const row=node(box,'div','mj-steps mj-attacks')
  r.心魔.forEach((hit,i)=>{
    const cell=step(row,i)
    const mark=node(cell,'div','mj-mark '+(hit.命中?'mj-bad':'mj-good'),hit.命中?'中':'避')
    mark.setAttribute('aria-label',hit.命中?'命中':'避开')
    const info=node(cell,'div','')
    node(info,'span','',hit.方式)
    if(extra)node(info,'small','',extra.对抗[i].join(' / '))
  })
}
function tests(box,r,extra){
  heading(box,'化神三考',extra?'熟练度 / 难度':'')
  const row=node(box,'div','mj-steps mj-tests')
  r.三考.forEach((trial,i)=>{
    const cell=step(row,i)
    node(cell,'strong','mj-intent',trial.名称)
    const info=node(cell,'div','')
    node(info,'span','',trial.技艺+' ')
    node(info,'span',trial.通过?'mj-good':'mj-bad',trial.通过?'+'+trial.奖励:'未通过')
    if(extra)node(info,'small','',extra.考核[i].join(' / '))
  })
}
function costs(box,r){
  const line=node(box,'div','mj-costs')
  if(r.用药?.length){
    node(line,'span','mj-key','用丹')
    for(const d of r.用药){
      const pill=node(line,'span','mj-pill')
      const purpose=d.类型.startsWith('第')?d.类型.slice(0,3):d.类型
      pill.insertAdjacentHTML('beforeend',RemakeIcons.icon({名称:d.名称,形式:'丹药'},{size:25}))
      node(pill,'span','',purpose+' · '+d.名称+' ×1')
      node(pill,'small','','余 '+d.剩余)
    }
  }
  if(r.阻力)node(line,'span','mj-bad','丹毒与天谴使难度 +'+r.阻力)
  if(!line.childElementCount)line.remove()
}
function outcome(box,r){
  const reward=r.奖励
  const loss=r.凡界反噬
  const line=node(box,'div','mj-benefits')
  if(reward){
    if(reward.自动分配){
      const allocation=node(line,'div','mj-distribution')
      node(allocation,'span','mj-good','五维 +'+reward.五维点数+'（已自动分配）')
      for(const [key,value] of Object.entries(reward.自动分配))node(allocation,'span','',key+' +'+value)
    }else node(line,'span','mj-good','五维 +'+reward.五维点数+(reward.待分配==null?'':'（待分配 '+reward.待分配+'）'))
    node(line,'span','mj-good','寿命 +'+reward.增寿+' 年')
    if(r.重创)node(line,'span','mj-bad','心魔重创')
    node(line,'span','','气血 '+reward.气血+' / '+reward.气血上限)
    node(line,'span','','灵气已满')
    if(r.受伤倍率)node(line,'span','','受伤倍率 '+r.受伤倍率.join(' → '))
  }else if(loss){
    node(line,'span','mj-bad','气血 −'+loss.损血)
    node(line,'span','','剩余 '+loss.剩余气血+' / '+loss.气血上限)
    node(line,'span','mj-bad','寿命 −'+loss.损寿+' 年')
    node(line,'span','','寿命 '+r.寿命+' 年')
    if(loss.寿尽)node(line,'span','mj-bad','寿尽')
  }else line.remove()
}
function draw(host,id,data,raw){
  const r=data.major
  const extra=raw?null:r.补充
  const scroll=node(host,'section','major-scroll')
  const target=r.目标境界.replace(/前期$/,'')
  const win=!!r.奖励||!!r.引气入体
  scroll.dataset.realm=target
  if(!win)scroll.classList.add('mj-fail')
  const banner=node(scroll,'header','mj-hero')
  const landscape=node(banner,'div','mj-image')
  landscape.setAttribute('aria-hidden','true')
  const art=node(landscape,'img','')
  art.alt=''
  art.src=r.引气入体?'../月下问道/画稿/观星台.webp':win?'画稿/'+target+'.webp':'../月下问道/画稿/问道路.webp'
  if(win){
    const motes=node(landscape,'div','mj-motes')
    for(let i=0;i<16;i++){
      const spark=node(motes,'i','')
      spark.style.left=(32+i*37%65)+'%'
      spark.style.top=(30+i*13%65)+'%'
      if(r.引气入体){
        spark.style.setProperty('--qx',(62-parseFloat(spark.style.left))+'cqw')
        spark.style.setProperty('--qy',(51-parseFloat(spark.style.top))+'cqh')
      }
      spark.style.animationDelay=i*.085+'s'
    }
  }
  const ink=node(banner,'div','mj-ink')
  const top=node(ink,'div','mj-overline')
  node(top,'span','',r.引气入体?'仙途初启':win?'大境突破':'冲关未成')
  node(top,'i','mj-rule')
  if(r.人物)node(ink,'div','mj-owner',r.人物)
  const title=node(ink,'h2','mj-title')
  const name=r.引气入体?'引气入体':r.凡界反噬?'凡界反噬':!win?target+'未成':
    r.注灵?r.品质.replace(/^(\d) 转/,(_,n)=>numeral[n]+'转'):
    r.心魔?'凝结元婴':r.三考?'化神'+r.品质:r.品质
  node(title,'span','',name)
  node(title,'span','red-stamp',r.引气入体?'入道':win?'晋升':'受阻')
  scroll.setAttribute('aria-label',name)
  node(ink,'div','progress').dataset.id=id
  const score=node(ink,'div','mj-score')
  if(r.引气入体){
    node(score,'span','',r.灵根)
    if(extra?.五行)node(score,'span','',extra.五行.join(' · '))
    const line=node(node(scroll,'div','mj-ledger'),'div','mj-benefits')
    for(const text of r.结果)node(line,'span','mj-good',text)
    return
  }
  if(r.凡界反噬)node(score,'span','mj-bad','凡界无法承载，强冲炼虚失败')
  else {
    node(score,'span','','强度 '+r.强度)
    node(score,'span','','难度 '+r.难度)
    const difference=r.强度-r.难度
    node(score,'span',win?'mj-good':'mj-bad',(win?'超出 ':'还差 ')+Number(Math.abs(difference).toFixed(6))+' 点')
  }
  const box=node(scroll,'div','mj-ledger')
  if(r.计分!=null)grade(box,r,extra)
  if(r.注灵)core(box,r,extra)
  if(r.心魔)attacks(box,r,extra)
  if(r.三考)tests(box,r,extra)
  costs(box,r)
  outcome(box,r)
}
function animate(scroll,on){
  scroll.classList.remove('mj-live')
  if(on){
    void scroll.offsetWidth
    scroll.classList.add('mj-live')
  }
}
globalThis.MajorScroll=Object.freeze({draw,animate})
})()
