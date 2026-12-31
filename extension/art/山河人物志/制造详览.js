// 试算只读本次生成的定义。沿用行囊、衣装、随行、研习中的展示组件，不接入使用、出战或维修操作。
const craftInspect=(()=>{
  const sign=n=>(n>0?'+':'')+num(n)+'%'
  const notes=parts=>parts.filter(Boolean).map(esc).join(' · ')
  const title=(label,value='')=>'<h3 class="studyRule">'+esc(label)+'<i></i><small>'+esc(value)+'</small></h3>'
  const row=(label,value)=>'<span>'+esc(label)+' <b>'+esc(value)+'</b></span>'
  const lore=text=>pack.loreText(esc(text))
  const metrics=items=>'<div class="forgeMetrics">'+items.filter(Boolean).join('')+'</div>'
  const five=x=>x.五行精华?outfit.essence({...x,完整度:100}):''
  function cover(x,label,quantity){
    const type=x.类别|| (x.位置?'装备':x.形式||x.子类||x.类型)
    const form=x.类别?[x.原型||x.种族,x.体型]:x.位置?[x.位置,x.器型名,x.子类]:[x.生产特长]
    const level=x.修炼进度
    const realm=level?level.大境界+level.小境界:x.大境界
    const badge=x.五行||(x.五行精华&&RemakeIcons.ref(x).element)
    const picture=RemakeIcons.icon(x,{size:82})
    const price=x.参考价?'<div class="forgePrice"><span>参考单价</span><span><b>'+num(x.参考价)+'</b> 灵石</span></div>':''
    return '<header class="pr-sheet-head">'+picture+'<div class="pr-sheet-title">'+
      '<div class="pr-kind">'+notes([label,type,realm,x.品质&&x.品质+'品'])+'</div>'+
      '<h2>'+esc(x.名称)+(quantity!=null?'<small> × '+num(quantity)+'</small>':'')+'</h2>'+
      (form.some(Boolean)||badge?'<div class="forgeIdentity">'+notes(form)+(badge?elementBadge(badge):'')+'</div>':'')+
      '</div>'+price+'</header>'
  }
  function skill(a){
    const badge=RemakeIcons.icon(a,{kind:'功法'})
    const side=notes([a.类型,a.大境界,a.品质&&a.品质+'品'])
    return '<section class="forgeSkill"><div class="forgeSkillHead">'+badge+'<h4>'+esc(a.名称)+'</h4>'+
      (a.五行?elementBadge(a.五行):'')+'<small>'+side+'</small></div>'+
      study.skillFacts(a)+lore(a.描述)+'</section>'
  }
  function companion(x){
    const u=escort.group({entourage:[x]})[0]
    const beast=u.类别==='灵兽'
    const unit=beast?'每只':'每具'
    const readings=[row(unit+(beast?'气血':'结构'),num(u.hp)),row(unit+'灵气',num(u.mp))]
    if(u.数量>1)readings.push(row('合计'+(beast?'气血':'结构'),num(u.health)),row('合计灵气',num(u.mana)))
    if(beast)readings.push(row('修为',num(u.修炼进度.修炼进度)+'%'),row('寿元',u.寿元.年龄+' / '+u.寿元.寿命+' 岁'))
    const total=beast?'':num(Object.values(u.五行精华).reduce((n,m)=>n+m,0))
    return '<div class="forgeAlly'+(beast?' forgeBeast':'')+'"><div>'+escort.battleCharts(u)+
      (total?'<div class="forgeTotal">精华合计 '+total+'</div>':'')+'</div>'+
      '<div class="forgeReadings">'+metrics(readings)+escort.traits(u)+'</div></div>'+
      u.技能.map(skill).join('')+lore(u.描述)
  }
  function equipment(x){
    const g={...x,词条:(x.效果说明||[]).map(描述=>({描述}))}
    const scope=x.攻击动作&&x.位置!=='武器'?'穿戴后点名出招 · 攻击收益仅限本件':''
    return (x.完整度!=null?outfit.integrity(x):'')+
      (x.五行精华&&x.完整度!=null?outfit.profile(g):outfit.traits(g))+
      (scope?'<p class="craftScope">'+scope+'</p>':'')+
      (x.制造加成!=null?metrics([row('制造加成',sign(x.制造加成))]):'')
  }
  function goods(x){
    const cost=x.消耗&&row('施用消耗',x.消耗.replace(/[:：]\s*/, ' '))
    const bonus=x.制造加成!=null&&row('制造加成',sign(x.制造加成))
    const lines=(x.效果说明||[]).map(pack.effectLine).join('')
    if(x.生产说明){
      return title('生产特长',x.生产特长+' · 同境辅助 +'+num(x.同境辅助)+' 分')+
        x.生产说明.map(t=>'<div class="forgeTrait"><strong>'+esc(t.name)+'</strong><span>'+esc(t.text)+'</span><b>'+esc(t.value)+'</b></div>').join('')+
        (x.喂养效率?pack.effectLine('喂养效率 '+sign(x.喂养效率)):'')
    }
    return (cost||bonus?metrics([cost,bonus]):'')+lines+five(x)
  }
  function show(content,{item:x,label,quantity},report){
    content.closest('dialog').classList.add('craftInspect')
    content.tabIndex=0
    content.setAttribute('aria-label',x.名称+'详情')
    const unit=x.类别==='傀儡'||x.类别==='灵兽'
    const result=x===report.result
    let facts=unit?companion(x):x.位置?equipment(x):goods(x)
    if(!unit)facts+=lore(x.描述)
    if(result&&report.recipe)facts+='<div class="forgeSource">'+title(report.newRecipe?'本次拟方':'所用配方',report.recipe)+
      '<p>主材　'+esc(report.mats[0].名称)+(report.mats.length>1?'　　辅材　'+report.mats.slice(1).map(m=>esc(m.名称)).join('、'):'')+'</p></div>'
    content.innerHTML=cover(x,label,quantity)+'<div class="forgeFacts">'+facts+'</div>'
  }
  return {show}
})()
