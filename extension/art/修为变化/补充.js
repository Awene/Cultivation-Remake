'use strict'
const specialCases={
  npc:['韩映雪化神','韩映雪独自踏上高台，服下最后一枚悟道丹。','第三声钟响，云海从她脚下缓缓分开。'],
  detox:['限时排毒','丹毒积得深，沈青舟索性闭关一年，专心将药滓逼出经脉。','约定的出关之日到了，脉中仍有一缕浊气未散。'],
  clean:['丹毒排尽','他收束灵气，只留一线沿经脉缓行。','最后一点涩意褪去，他随即收功。'],
  trainClean:['修炼兼排毒','沈青舟一面运转心法，一面消解余毒。','丹毒散尽，丹田中的灵气也厚了一分。'],
  long:['同修一年','两人隔案而坐，约定以一年为期。','松枝上又覆了一层新雪。'],
  split:['一成一败','两道气息一同攀至关口。沈青舟心头一滞，未能再进一步。','对面的韩映雪已冲开关窍。两人先后收功。'],
  chainDual:['连破两境','石门合拢，洞中只余两盏长明灯。','两人都已修至炼气后期圆满，须另觅筑基之机。'],
  endDual:['寿尽中止','韩映雪静静坐下，与沈青舟一同运转心法。','一年过去，对面那道气息渐渐淡了，再未续上。'],
  init:['四灵根','他在台上坐了半宿，直到一丝凉意穿过掌心，落入丹田。','山风拂过，草木间浮起无数微光。'],
  pair:['双灵根','水木两气交汇，沿经脉缓缓流转。','再睁开眼，远处溪声仿佛近在耳边。'],
  pure:['单灵根','他收敛心神，循着那一点金光引气入体。','清鸣渐息，一缕灵气已稳稳留在丹田。'],
  karma:['服用降谴丹','紫电缠在腕间，沈青舟倒出三枚丹药，仰首服下。','雷声渐远，舌根却泛起一丝苦意。'],
  clear:['天谴清零','他把五枚丹药排在案上，逐枚化开药力。','第二枚入腹，最后一缕紫气消散。他把余下三枚收回瓶中。'],
  room:['丹毒限服','第一枚丹药刚刚化开，他便觉经脉发涩。','他停了下来，将瓷瓶重新封好。']
}
function drawChange(host,id,raw){
  const {receipt,before,item}=specialReceipts[id]
  const lines=receipt.变化
  const panel=el(host,'section',item?'conversion':'result cleansing')
  const head=el(panel,'header','changeHead')
  if(item){
    const [,name,qty,left]=lines[0].match(/^(.+) × (\d+)，剩余 (\d+) 枚$/)
    el(head,'span','').innerHTML=RemakeIcons.icon(raw?{名称:name,类型:'消耗品',形式:'丹药'}:item,{size:43})
    el(head,'h2','',name)
    el(head,'span','used','服用 '+qty+' 枚　余 '+left+' 枚')
  }
  else{
    el(head,'span','art').innerHTML='<svg viewBox="0 0 180 150" aria-hidden="true"><use href="#lotus"/></svg>'
    el(head,'h2','',receipt.标题||'修炼兼排毒')
    el(head,'span','used','历时 '+receipt.经过时间)
  }
  const final=lines.find(x=>x.includes(' · 进度 '))
  const values=el(panel,'div','changeValues')
  if(!cultivationExamples[id].entries){
    values.append(RemakeCultivation.avatar('沈青舟'))
    illustrate(values)
  }
  for(const key of Object.keys(before)){
    const part=el(values,'div',key==='天谴'?'storm':'toxin')
    el(part,'span','',key)
    if(!raw)el(part,'span','initial',before[key]+' → ')
    el(part,'strong','',final.split(' · ').find(x=>x.startsWith(key+' ')).split(' ')[1])
    const delta=lines.find(x=>x.startsWith(key+' ')).split(' ')[1]
    el(part,'span','changeDelta',delta.replace('-','−'))
  }
  if(!item){
    const end=Number(final.split('丹毒 ')[1])
    const bar=el(panel,'div','detoxBar')
    bar.setAttribute('aria-hidden','true')
    const fill=el(bar,'i','')
    fill.style.setProperty('--end',end/100)
    fill.style.setProperty('--from',(raw?end:before.丹毒)/100)
    if(!receipt.标题)el(panel,'div','progress').dataset.id=id
  }
  const notes=el(panel,'div','changeNotes')
  const end=lines.indexOf(final)
  if(receipt.标题)el(notes,'span','',final.split(' · ').slice(0,2).join(' · '))
  if(!item)for(const line of lines.slice(0,end))if(!/^(修为|丹毒) /.test(line))el(notes,'span','',line)
  for(const line of lines.slice(end+1))el(notes,'strong','',line)
}
function addCases(){
  for(const [id,[label,...story]] of Object.entries(specialCases)){
    const {receipt}=specialReceipts[id]
    cultivationReceipts[id]=receipt
    const data=cultivationExamples[id]={label,story}
    if(specialReceipts[id].major){
      const r=data.major=specialReceipts[id].major
      data.entries=[{previous:{realm:r.原境界},current:{realm:r.当前境界,progress:parseFloat(receipt.变化[2].slice(5))}}]
    }else if(specialReceipts[id].elements){
      const [realm,target]=receipt.标题.split(' · ')[1].split(' → ')
      const [root,,progress,...effects]=receipt.变化
      data.major={引气入体:true,目标境界:target,灵根:root.split('，')[0].slice(3),结果:effects,补充:{五行:specialReceipts[id].elements}}
      data.entries=[{previous:{realm},current:{realm:target,progress:parseFloat(progress.slice(5))}}]
    }else if(specialReceipts[id].start){
      const [ratio,...rows]=receipt.变化
      const notes=['分配 '+ratio.split(' 分配 ')[1]]
      const entries=[]
      for(const row of rows){
        const stats=/^(.+) · 修为 \+([\d.]+) 个百分点 · (\S+) ([\d.]+)%$/.exec(row)
        const step=/^(.+) · (.+) → (.+) · (成功|失败)$/.exec(row)
        if(stats){
          const [,name,delta,realm,percent]=stats
          entries.push({name,delta:+delta,current:{realm,progress:+percent},extra:{previous:specialReceipts[id].start[entries.length]}})
        }else if(step){
          const entry=entries.find(x=>x.name===step[1])
          if(step[4]==='成功'){
            entry.previous??={realm:step[2]}
            ;(entry.steps??=[]).push(step[3])
          }else entry.note='冲击'+step[3]+'未成'
        }else notes.push([row,'cost'])
      }
      Object.assign(data,{entries,art:'dual',title:receipt.标题,right:'历时 '+receipt.经过时间,notes})
    }else{
      data.change=true
      if(!receipt.标题){
        const current=receipt.变化.find(x=>x.includes(' · 进度 ')).split(' · ')
        const realm=current[0]
        data.entries=[{current:{realm,progress:parseFloat(current[1].slice(3))},extra:{previous:{realm,progress:specialReceipts[id].initial}},delta:parseFloat(receipt.变化.find(x=>x.startsWith('修为 ')).slice(3))}]
      }
    }
  }
}
addCases()
