// 按持有表分列，出战标记只读当前配置。选择、预览与待发送意图都不改动持有数据。
const escort=(()=>{
  const beast=u=>u.类别==='灵兽'
  const portraitIndex=['霜隼','赤火灵狐','白泽鹿','机关鸟']
  const section=(name,aside='')=>'<h3 class="studyRule">'+name+'<i></i><small>'+aside+'</small></h3>'
  const badge=u=>RemakeIcons.icon(u,{kind:u.类别,name:u.name,prototypeName:u.原型,element:u.五行,rank:u.品质})
  const art=a=>RemakeIcons.icon(a,{kind:'功法'})
  const rank=u=>'<em data-quality="'+u.品质+'">'+u.品质+'品</em>'
  const status=u=>!u.health?(beast(u)?'力竭':'停机'):u.出战?'出战':''
  const label=u=>u.name+(u.数量>1?' × '+u.数量:'')
  const rawName=u=>u.index===0?register.current('su').data.companion.name:u.名称
  const numbers=u=>u.成员.reduce((sum,m)=>[sum[0]+m[0],sum[1]+m[1]],[0,0])
  function group(p){
    if(p.id!=='su')return []
    const cfg=valley.start.出战配置
    return escortCatalog.flatMap((x,index)=>{
      const first=index===0
      if(first&&!p.companion||!view.demo&&beast(x)&&!first)return []
      const u={...x,index,name:esc(x.名称),text:esc(x.描述),rank:x.大境界||x.修炼进度.大境界+x.修炼进度.小境界,
        出战:cfg?.类别===x.类别&&cfg.名称===x.名称}
      if(first)Object.assign(u,{name:p.companion.name,text:p.companion.text,rank:p.companion.rank})
      // 仅在压力样例中模拟巡山损耗和同型傀儡的成员差异。
      const loss=view.demo?[[[162,340]],[[3500,6700]],[[0,2500]],[[0,0],[456,330],[1020,759]]][index]:null
      u.成员=(loss||[[0,0]]).map(([h,m])=>[u.hp-h,u.mp-m])
      u.数量=u.成员.length
      ;[u.health,u.mana]=numbers(u)
      return [u]
    })
  }
  function current(p,list=group(p)){
    return list.find(x=>x.index===view.ally)||list.find(x=>x.出战)||list[0]
  }
  function lock(p){
    if(historical())return '本楼为历史快照，只可查阅。'
    if(view.scene==='fight')return '交锋中，实际出战情况见战况。'
    if(!p.meters[0]||p.age[0]>=p.age[1])return '当前无法安排随行。'
    return ''
  }
  function entries(list,u){
    return '<nav class="entourage" aria-label="随行名册">'+['灵兽','傀儡'].map(k=>{
      const rows=list.filter(t=>t.类别===k)
      if(!rows.length)return ''
      return '<section>'+section(k,rows.reduce((n,t)=>n+t.数量,0)+(k==='灵兽'?' 只':' 具'))+
        rows.map(t=>button('ally:'+t.index,badge(t)+'<span><b>'+t.name+(t.数量>1?'<span> × '+t.数量+'</span>':'')+'</b><small>'+t.原型+'</small></span>'+
          (status(t)?'<i>'+status(t)+'</i>':''),
          isOn(t.index===u.index)+' aria-label="'+[t.类别,label(t),t.原型,t.rank,status(t)].filter(Boolean).join('，')+'"','allyEntry')).join('')+'</section>'
    }).join('')+'</nav>'
  }
  function picture(u){
    const index=portraitIndex.indexOf(u.原型)
    return '<span class="allyArt" data-print="'+index+'" role="img" aria-label="'+u.原型+' · '+u.name+'">'+(index<0?badge(u):'')+'</span>'
  }
  function title(u){
    return '<div class="allyTitle"><h3>'+u.name+'</h3>'+elementBadge(u.五行)+rank(u)+'</div>'+
      '<p class="allyRealm">'+u.原型+'<i></i>'+u.rank+'</p>'
  }
  function line(name,symbol,color,value,max,suffix=''){
    const ratio=Math.min(100,Math.max(0,value/max*100))
    const amount=num(value)+(name==='修为'?'%':' <small>/ '+num(max)+suffix+'</small>')
    return '<div class="allyMeter" style="--tone:var(--'+color+');--progress:'+ratio+'%">'+icon(symbol)+
      '<span>'+name+'</span><b>'+amount+'</b><i></i></div>'
  }
  const damage=u=>u.成员.filter(m=>m[0]<u.hp).length
  function meters(u){
    return '<div class="allyMeters">'+line(beast(u)?'气血':'结构',beast(u)?'气血':'机',beast(u)?'red':'earth',u.health,u.hp*u.数量)+
      line('灵气','灵气','blue',u.mana,u.mp*u.数量)+(beast(u)?
        line('修为','修为','gold',u.修炼进度.修炼进度,100)+line('寿元','沙漏','jade',u.寿元.年龄,u.寿元.寿命,' 岁'):
        '<div class="allyCondition">'+icon('装备')+'完整度 <b>'+num(100*u.health/(u.数量*u.hp))+'%</b></div>'+
        button('allyShow:info',icon('机')+'机体 <span>'+u.数量+'具 · '+(damage(u)?damage(u)+'具受损':'完好')+'</span>'+icon('right'),'aria-haspopup="dialog"','allyCondition'))+'</div>'
  }
  function skills(u){
    const moves=u.技能.map((a,i)=>{
      const damage=a.基础数值?.伤害
      const brief=damage&&u.技能.length===1?'<em>基础伤害 <strong>'+num(damage)+'</strong></em>':''
      return button('allyShow:skill.'+i,art(a)+'<span><b>'+esc(a.名称)+'</b><small><span class="allyCost">'+a.类型+' · </span>'+
        esc(a.消耗).replace(/: (\d+)/,(_,n)=>' '+num(+n))+'</small></span>'+brief+icon('right'),'aria-haspopup="dialog"','allySkill')
    }).join('')
    return '<div class="allySkills"><span>技能</span>'+moves+'</div>'
  }
  function commands(p,u,list){
    const reason=lock(p)
    const more=button('allyShow:info',icon('scroll')+'详录','aria-haspopup="dialog"')
    if(reason)return '<div class="allyActions">'+more+'<small>'+reason+'</small></div>'
    const canRaise=u.数量===1&&u.health&&u.寿元?.年龄<u.寿元?.寿命
    const prepare=beast(u)?(canRaise?button('allyShow:feed',icon('root')+'喂养','aria-haspopup="dialog"')+
      button('allyShow:teach',icon('book')+'授技','aria-haspopup="dialog"'):''):
      button('allyShow:repair',icon('装备')+'维修',damage(u)?'aria-haspopup="dialog"':'disabled')
    const name=u.出战?'收回':list.some(t=>t.出战)?'改派出战':'指定出战'
    return '<div class="allyActions">'+more+prepare+
      button('allyOrder',icon(u.出战?'rewind':'战况')+name,u.出战||u.health?'':'disabled','dispatch')+'</div>'
  }
  function page(p){
    const list=group(p),u=current(p,list)
    if(!u)return '<div class="noKit">'+icon('随行')+'<p>未见'+p.name+'携带灵兽或傀儡。</p></div>'
    return '<div class="allyBook">'+entries(list,u)+'<section class="allyPage" aria-live="polite">'+
      '<div class="allyScene">'+button('allyShow:portrait',picture(u),'aria-label="查看'+u.name+'详录" aria-haspopup="dialog"','allyPortrait')+
      '<div class="allyVitals">'+title(u)+meters(u)+'</div></div>'+skills(u)+commands(p,u,list)+'</section></div>'
  }
  function mount(){
    const selected=document.querySelector('.allyEntry[aria-pressed=true]')
    if(!selected)return
    const nav=selected.closest('nav')
    const a=selected.getBoundingClientRect(),b=nav.getBoundingClientRect()
    if(a.bottom>b.bottom)nav.scrollTop=a.bottom-b.bottom
    if(a.right>b.right)nav.scrollLeft=a.right-b.right
  }
  function dispatch(p){
    const u=current(p)
    if(!u||lock(p)||(!u.出战&&!u.health))return
    fillActionDraft((u.出战?'我收回出战的':'我指定')+u.类别+'「'+rawName(u)+'」'+(u.出战?'':'出战')+'。')
  }

  function member(u,i){
    const [hp,mp]=u.成员[i]
    return '<li><b>第 '+(i+1)+' 具</b><span>结构 '+num(hp)+'</span><span>灵气 '+num(mp)+'</span>'+
      '<small class="'+(hp<u.hp?'cracked':'')+'">'+(hp===u.hp?'完好':hp?'受损':'停机')+'</small></li>'
  }
  const members=u=>section('机体明细','每具结构 '+num(u.hp)+' · 灵气 '+num(u.mp))+'<ul class="machineList">'+u.成员.map((_,i)=>member(u,i)).join('')+'</ul>'
  function details(u){
    const power=beast(u)?u.特长:u.战斗倾向
    const header='<div class="allyBio">'+picture(u)+'<div>'+title(u)+
      '<p>'+u.体型+(power?' · '+power.join('、'):'')+'</p>'+(u.生产特长?'<p>'+u.生产特长+' · '+u.生产词条+'</p>':'')+'</div></div>'
    const stats=beast(u)?section('五维','寿元 '+u.寿元.年龄+' / '+u.寿元.寿命+' 岁')+
      '<dl class="allyAttrs">'+attributes.map(k=>'<div><dt>'+k+'</dt><dd>'+u.属性[k]+'</dd></div>').join('')+'</dl>':members(u)
    const parts=beast(u)?[u.天然攻击,u.天然防御]:[{名称:'机体',五行精华:u.五行精华}]
    return '<div class="inset allyFile">'+header+'<p class="allyStory">'+u.text+'</p>'+stats+section('五行精华')+
      '<table class="allyEssence"><thead><tr><th>部位</th>'+[...'金木水火土'].map(k=>'<th>'+elementBadge(k)+'</th>').join('')+
      '</tr></thead><tbody>'+parts.map(x=>'<tr><th>'+x.名称+'</th>'+[...'金木水火土'].map(k=>'<td>'+num(x.五行精华[k])+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>'
  }
  const options=items=>items.map((s,i)=>'<option value="'+i+'">'+s+'</option>').join('')
  const food=p=>p.bag.filter(x=>x[0]==='素材'&&x[2]>0)
  function lessons(p,u,slot){
    const occupied=u.技能.filter((_,i)=>i!==slot).map(a=>a.类型)
    return p.moves.map(row=>row[4]).filter(Boolean).map(a=>{
      const t=study.teaching(p,u,a)
      const conflict=([...study.slots,'阵法'].includes(a.类型)&&occupied.includes(a.类型))
      return {a,...t,lock:conflict?'请替换已有的'+a.类型+'技能':t.lock}
    }).sort((x,y)=>Number(!!x.lock)-Number(!!y.lock))
  }
  function field(name,key,choices){
    return '<label>'+name+'<select name="'+key+'">'+options(choices)+'</select></label>'
  }
  function actionBody(p,u,part){
    if(part==='repair'){
      const choices=['修复所有受损机体',...u.成员.map(([hp],i)=>'第 '+(i+1)+' 具 · '+(hp===u.hp?'完好':'结构 '+num(hp)))]
      return members(u)+(u.数量>1?field('维修范围','unit',choices):'')
    }
    if(part==='feed'){
      const items=food(p)
      return section('喂养素材',u.五行+'属 · 修为 '+num(u.修炼进度.修炼进度)+'%')+(items.length?
        field('选择素材','food',items.map(x=>esc(x[1])+' · '+x[4]+' × '+num(x[2])))+
        '<div class="ration">喂养数量'+smallButton('ration:less','minus','减少一份')+
        '<input type="number" min="1" value="1" step="1" aria-label="喂养数量">'+smallButton('ration:more','plus','增加一份')+'</div>':'<p>暂无可喂养的素材。</p>')
    }
    return section('传授功法','悟性 '+u.属性.悟性)+field('替换技能','slot',u.技能.map((a,i)=>'第 '+(i+1)+' 槽 · '+a.名称))+
      field('选择功法','lesson',[])
  }
  function panel(p,which){
    const u=current(p),[part,i]=which.split('.')
    if(part==='skill'){
      return {title:u.name+' · 随行技能',mode:'功法',body:study.detail(p,u.技能[+i])}
    }
    const title=u.类别+' · '+u.name
    if(!['feed','repair','teach'].includes(part)||lock(p))return {title,body:details(u)}
    const label={feed:'喂养',repair:'维修',teach:'授技'}[part]
    const body='<div class="inset allySetup" data-task="'+part+'">'+actionBody(p,u,part)+
      '<div class="allyPreview" role="status"></div></div><footer><small>仅填入指令，发送后结算。</small>'+
      button('allyConfirm','确认'+label,'disabled','apply')+'</footer>'
    return {title:label+' · '+u.name,body}
  }
  function refresh(dialog,p,change){
    const el=dialog.querySelector('.allySetup')
    if(!el||lock(p))return ''
    const u=current(p),part=el.dataset.task
    const field=k=>el.querySelector('[name="'+k+'"]')
    const preview=el.querySelector('.allyPreview')
    let command='',message=''
    if(part==='feed'&&field('food')){
      const x=food(p)[Number(field('food').value)]
      const qty=el.querySelector('input')
      qty.max=x[2]
      if(change==='food')qty.value='1'
      if(change==='more')qty.stepUp()
      if(change==='less')qty.stepDown()
      const n=qty.valueAsNumber
      el.querySelector('[data-key="ration:less"]').disabled=n<=1
      el.querySelector('[data-key="ration:more"]').disabled=n>=x[2]
      const ready=qty.validity.valid&&Number.isInteger(n)
      message=goodsArt(x)+'<div>'+esc(x[1])+' · 持有 '+num(x[2])+' 份<small>'+
        (ready?'预计余下 '+num(x[2]-n)+' 份':'请输入 1 至 '+num(x[2])+' 的整数')+'</small></div>'
      if(ready)command='我用 '+n+' 份「'+x[1]+'」喂养灵兽「'+rawName(u)+'」。'
    }else if(part==='teach'){
      const slot=Number(field('slot').value),items=lessons(p,u,slot)
      const select=field('lesson')
      if(change==='slot'||!select.options.length)select.innerHTML=options(items.map(({a,lock})=>esc(a.名称)+' · '+a.大境界+' · '+a.品质+'品'+(lock?'（'+lock+'）':'')))
      const item=items[Number(select.value)]
      if(item){
        const {a,lock,points,gate,hours}=item
        message=art(a)+'<div>'+esc(a.名称)+' · '+a.类型+'<small>研读分 '+num(points)+' / 门槛 '+gate+' · <span>'+(lock||'需 '+hours+' 时辰')+'</span></small></div>'
        if(!lock)command='我将《'+a.名称+'》传授给灵兽「'+rawName(u)+'」，替换第 '+(slot+1)+' 槽的「'+u.技能[slot].名称+'」。'
      }else message='尚无可传授的功法。'
    }else if(part==='repair'){
      const n=Number(field('unit')?.value||0)
      const cost=n?Number(u.成员[n-1][0]<u.hp):damage(u)
      message=cost?'需 '+cost+' 灵石 · 持有 '+num(p.purse)+' 灵石'+(cost>p.purse?' · 灵石不足':''):'机体完好，无需维修。'
      if(cost&&cost<=p.purse)command='我维修傀儡「'+rawName(u)+'」'+(n?'中的第 '+n+' 具':u.数量>1?'中所有受损的机体':'')+'。'
    }
    preview.innerHTML=message
    dialog.querySelector('[data-key="allyConfirm"]').disabled=!command
    return command
  }
  return {page,mount,dispatch,panel,refresh}
})()
