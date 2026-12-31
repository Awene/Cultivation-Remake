// 灵兽与傀儡共用一个战外出战位。维修直接追加草稿，喂养和授技需先选定素材或功法。
const escort=(()=>{
  const beast=u=>u.类别==='灵兽'
  const section=(name,aside='')=>'<h3 class="studyRule">'+name+'<i></i><small>'+aside+'</small></h3>'
  const badge=(u,portraitFrame=false)=>RemakeIcons.icon(u,{kind:u.类别,name:rawName(u),prototypeName:u.原型,element:u.五行,rank:u.品质,portraitFrame})
  const art=a=>RemakeIcons.icon(a,{kind:'功法'})
  const rank=u=>'<em data-quality="'+u.品质+'">'+u.品质+'品</em>'
  const status=u=>!u.health?(beast(u)?'力竭':'停机'):u.出战?'出战':''
  const label=u=>u.name+(u.数量>1?' × '+u.数量:'')
  // 试阅里的可编辑灵兽和巡山损耗都绑定生成时的个体，避免名册变动后串到另一位。
  const primary=u=>u.id==='su:灵兽:413'
  const available=(u,p,demo)=>primary(u)?!!p.companion:demo||!beast(u)
  const losses={
    'su:灵兽:413':[[162,340]],'su:灵兽:621':[[3500,6700]],'su:灵兽:622':[[0,2500]],
    'su:傀儡:414':[[0,0],[456,330],[1020,759]]
  }
  const rawName=u=>primary(u)?register.current('su').data.companion.name:u.名称
  const numbers=u=>u.成员.reduce((sum,m)=>[sum[0]+m[0],sum[1]+m[1]],[0,0])
  function group(p){
    const cfg=p.出战配置
    const mine=p.id==='su'
    const notes=new Map(p.followers?.map(f=>[f.id,f.text]))
    return (mine?trialStock.escorts(view.stress):p.entourage||[]).flatMap((x,index)=>{
      if(mine&&!available(x,p,view.demo))return []
      const u={...x,index,name:esc(x.名称),text:esc(notes.get(x.id)??x.描述),rank:x.大境界||x.修炼进度.大境界+x.修炼进度.小境界,
        出战:cfg?.类别===x.类别&&cfg.名称===x.名称}
      if(primary(x))Object.assign(u,{name:p.companion.name,text:p.companion.text,rank:p.companion.rank})
      const loss=view.demo?(x.试阅损耗??(x.数量===1?losses[x.id]:null)):null
      u.成员=loss?loss.map(([h,m])=>[u.hp-h,u.mp-m]):Array.from({length:u.数量},()=>[u.hp,u.mp])
      u.数量=u.成员.length
      ;[u.health,u.mana]=numbers(u)
      return [u]
    })
  }
  function current(p,list=group(p)){
    return list.find(x=>x.index===view.ally)||list.find(x=>x.出战)||list[0]
  }
  // 主灵兽和其他随行在资料中分开存放。名册、校录和取景按同一份对照表找个体。
  function editItems(p){
    const keys=new Map(p.followers?.map((x,i)=>[x.id,'ally'+i]))
    return new Map(group(p).map(u=>[primary(u)?'pet':keys.get(u.id)??'ally'+u.index,u]))
  }
  function select(index){
    if(view.ally!==index){view.unitPage=1;view.damaged=false}
    view.ally=index
    view.note=''
  }
  function lock(p){
    if(p.id!=='su')return '随行只读'
    if(historical())return '本楼为历史快照，只可查阅。'
    if(view.scene==='fight')return '交锋中，实际出战情况见战况。'
    if(!p.meters[0]||p.age[0]>=p.age[1])return '当前无法安排随行。'
    return ''
  }
  const types=['灵兽','傀儡']
  const byKind=list=>types.flatMap(k=>list.filter(t=>t.类别===k))
  const quantity=(list,k)=>num(list.reduce((n,t)=>n+t.数量,0))+(k==='灵兽'?' 只':' 具')
  function entry(t,u,full=false){
    const title=[t.类别,label(t),esc(t.原型),t.rank,status(t)].filter(Boolean).join('，')
    const meta=esc(t.原型)+(full?' · '+t.rank:'')
    return button((full?'allyPick:':'ally:')+t.index,thumbnail(t)+
      '<span class="allyName"><b>'+t.name+'</b><small>'+meta+'</small></span>'+
      (t.数量>1?'<span class="allyQty">×'+num(t.数量)+'</span>':'')+(status(t)?'<i>'+status(t)+'</i>':''),
      isOn(t.index===u.index)+' aria-label="'+title+'" title="'+title+'"','allyEntry')
  }
  // 两类伙伴共用一条名册。按当前画幅容纳的格数分页，不为数量较少的一类保留空位。
  function populate(nav,list,u){
    const horizontal=nav.clientWidth>nav.clientHeight
    const groups=types.filter(k=>list.some(t=>t.类别===k))
    const space=horizontal?nav.clientWidth:nav.clientHeight-6
    const cell=horizontal?49:54,heading=horizontal?22:30
    const starts=[0]
    if(list.length*cell+groups.length*heading>space){
      const limit=space-(horizontal?74:39)
      let used=0
      for(let i=0;i<list.length;i++){
        const size=cell+(list[i-1]?.类别===list[i].类别?0:heading)
        if(used&&used+size>limit){starts.push(i);used=heading+cell}
        else used+=size
      }
    }
    const selected=list.indexOf(u),pages=starts.length
    const page=starts.findLastIndex(start=>start<=selected)
    const key=starts.join(',')
    if(nav.dataset.pages===key)return
    const focused=nav.contains(document.activeElement)?document.activeElement.dataset.key:null
    const rows=list.slice(starts[page],starts[page+1])
    const turn=(direction,index)=>smallButton('allyPage:'+direction,direction==='prev'?'prev':'right',
      direction==='prev'?'上一页随行':'下一页随行',list[index]?'data-index="'+list[index].index+'"':'disabled')
    const browse=button('allyShow:directory',icon('search')+'名册','aria-label="查找随行伙伴，共 '+list.length+' 项" aria-haspopup="dialog"','allyBrowse')
    const tools=pages>1?'<div class="allyPager">'+browse+'<div>'+turn('prev',starts[page-1])+
      '<span aria-label="第 '+(page+1)+' 页，共 '+pages+' 页">'+(page+1)+'/'+pages+'</span>'+turn('next',starts[page+1])+'</div></div>':''
    nav.dataset.pages=key
    nav.innerHTML=tools+groups.map(k=>{
      const items=rows.filter(t=>t.类别===k)
      if(!items.length)return ''
      return section(k,quantity(list.filter(t=>t.类别===k),k))+items.map(t=>entry(t,u)).join('')
    }).join('')
    if(focused)([...nav.querySelectorAll('button:enabled')].find(b=>b.dataset.key===focused)||
      nav.querySelector('.allyEntry[aria-pressed=true]')).focus({preventScroll:true})
  }
  function directory(p){
    const list=group(p)
    const tabs=['全部',...types.filter(k=>list.some(t=>t.类别===k))]
    if(list.some(t=>t.出战))tabs.push('出战')
    const filters=tabs.map(k=>button('allyFilter:'+k,k,isOn(k==='全部'))).join('')
    return {title:'随行名册',mode:'随行名册',body:
      '<div class="allyFinder"><div class="allyFilters" role="group" aria-label="筛选随行">'+filters+'</div>'+
      '<label>'+icon('search')+'<input type="search" id="allySearch" name="allySearch" autocomplete="off" aria-label="搜索名字、原型或特长" placeholder="名字、原型或特长…" maxlength="48" autofocus></label></div>'+
      '<div class="allyCount" role="status"></div><div class="inset allyResults"></div>'}
  }
  function search(dialog,p,kind){
    const filters=dialog.querySelector('.allyFilters')
    if(kind)for(const b of filters.children)b.setAttribute('aria-pressed',b.dataset.key==='allyFilter:'+kind)
    const active=filters.querySelector('[aria-pressed=true]').dataset.key.split(':')[1]
    const q=dialog.querySelector('#allySearch').value.trim().toLocaleLowerCase()
    const list=group(p),u=current(p,list)
    const matches=list.filter(t=>(active==='全部'||active===t.类别||active==='出战'&&t.出战)&&
      (!q||[rawName(t),t.原型,t.类别,t.五行,t.品质+'品',t.rank,t.生产特长,t.生产词条,...specialties(t),...t.技能.map(a=>a.名称)]
        .some(s=>String(s??'').toLocaleLowerCase().includes(q))))
    dialog.querySelector('.allyCount').textContent=matches.length?'共 '+num(matches.length)+' 项':'没有找到符合条件的伙伴'
    const results=dialog.querySelector('.allyResults')
    results.innerHTML=types.map(k=>{
      const rows=matches.filter(t=>t.类别===k)
      return rows.length?section(k,quantity(rows,k))+rows.map(t=>entry(t,u,true)).join(''):''
    }).join('')||button('allyReset','清除筛选')
    results.scrollTop=0
  }
  // 头像位缺图用剪影，图标位缺图仍按当次定义查图鉴。已取景的伙伴共用一个方头像。
  function silhouette(u){
    return '<span class="allyShadow" data-kind="'+u.类别+'" data-shape="'+esc(u.形)+'" aria-hidden="true"></span>'
  }
  function thumbnail(u,avatar=false){
    const face=valley.portraits[u.id]
    if(!face&&!avatar)return badge(u)
    return '<span class="allyThumb" aria-hidden="true">'+(face?cropImage(face,'avatar'):silhouette(u))+badge(u,true)+'</span>'
  }
  function emblem(u){
    return '<span class="allyMoon" aria-hidden="true"><span class="allyHills">'+silhouette(u)+'</span></span>'
  }
  function picture(u,reason,battle=false){
    const face=valley.portraits[u.id],turned=!battle&&view.note==='history'
    const art=face?'<span class="allyPrint">'+cropImage(face,'card')+'</span>':emblem(u)
    const edit=historical()||!u.id?'':smallButton('allyShow:art','pencil',(face?'调整':'上传')+u.name+'立绘和头像','aria-haspopup="dialog"')
    const zoom=smallButton('allyZoom','zoom','放大查看'+u.name+'立绘','aria-haspopup="dialog"')
    const order=battle||view.person!=='su'?'':reason?'<small class="allyLocked" title="'+reason+'">'+
      (historical()?'历史快照':view.scene==='fight'?'交锋中':'无法出战')+'</small>':
      button('allyOrder',icon(u.出战?'rewind':'战况')+(u.出战?'收回':'出战'),
        u.出战||u.health?'':'disabled','dispatch'+(u.出战?' recall':''))
    const identity=[esc(u.原型),u.rank,esc(u.体型)]
    const title='<span class="allyCaption"><span class="allyTitle"><b>'+u.name+'</b>'+elementBadge(u.五行)+rank(u)+'</span>'+
      '<span class="allyRealm">'+identity.map(s=>'<span>'+s+'</span>').join('')+'</span></span>'
    const front=button('history','<span class="allyArt">'+art+'</span>'+title,
      'aria-label="翻看'+u.name+'的描述" aria-description="'+[u.五行+'属',u.品质+'品',...identity].join('，')+'" title="翻看描述"','allyFace')
    const effect=u.生产说明?'<p class="allyEffect">'+esc(u.生产词条)+'可'+esc(u.生产说明)+'。</p>':''
    const back='<header><h3>'+button('front',u.name,'aria-label="翻回'+u.name+'的正面"')+'</h3></header>'+
      '<div class="backText" tabindex="0" role="region" aria-label="'+u.name+'的描述"><p>'+(u.text||'暂无描述。')+'</p>'+effect+'</div>'
    return '<div class="allyPortrait"><div class="turning'+(turned?' turned':'')+'">'+
      '<div class="faceFront" '+(turned?'inert':'')+'>'+front+order+(battle?'':'<div class="artTools">'+zoom+edit+'</div>')+'</div>'+
      '<section class="faceBack" '+(turned?'':'inert')+'>'+back+'</section></div></div>'
  }
  function zoom(p){
    const u=current(p)
    if(!u)return
    const face=valley.portraits[u.id]
    const plate=face?.src?'':face?'<span class="artSample" data-print="'+face.sample+'"></span>':emblem(u)
    gallery.show({id:u.id,rawName:rawName(u)},plate)
  }
  const unitLimit=3
  const damage=u=>u.成员.filter(m=>m[0]<u.hp).length
  const hasDamagedPuppets=p=>group(p).some(u=>!beast(u)&&damage(u)>0)
  const specialties=u=>(beast(u)?u.特长:u.战斗倾向)||[]
  const canRaise=u=>beast(u)&&u.数量===1&&u.health&&u.寿元?.年龄<u.寿元?.寿命
  function meters(u,care){
    const meter=(k,n,max)=>ring(k,n,max,null,true)
    const vitality=meter(beast(u)?'气血':'结构',u.health,u.hp*u.数量)+meter('灵气',u.mana,u.mp*u.数量)
    const feed=care?smallButton('allyShow:feed','root','喂养'+u.name,'aria-haspopup="dialog"'):''
    const growth=beast(u)?'<div class="allyGrowth">'+meter('修为',u.修炼进度.修炼进度,100)+feed+'</div>'+
      meter('寿元',u.寿元.年龄,u.寿元.寿命):''
    return '<div class="allyRings">'+vitality+growth+'</div>'+traits(u)
  }
  function traits(u){
    const row=(label,items)=>'<div><dt>'+label+'</dt><dd>'+items+'</dd></div>'
    const entry=(key,value)=>'<span>'+esc(key)+' <b>'+value+'</b></span>'
    const combat=specialties(u).map(k=>{
      const n=u.战斗技艺?.[k]
      return entry(k,n==null?'':'<span class="fullScore">'+num(n)+'</span><span class="shortScore">'+chartNumber(n)+'</span>')
    }).join('')
    let other=''
    if(u.生产特长){
      const score=u.同境辅助==null?'':'同境辅助 +'+num(u.同境辅助)+' 分'
      other=row('生产',entry(u.生产特长,score))
      if(u.生产词条){
        const desc=u.生产说明||''
        const what=desc.replace(/^(提高|降低)/,'').replace('首次研发新配方的','首次研发')
        const sign=desc.startsWith('提高')?'+':desc.startsWith('降低')?'−':''
        const effect=u.词条值==null?'':sign+num(u.词条值*(u.词条单位==='%'?100:1))+u.词条单位
        other+=row('词条','<span title="'+esc(desc)+'">'+esc(u.生产词条)+' <b><span class="effectText">'+esc(what)+'</span> '+effect+'</b></span>')
      }
    }else if(beast(u)){
      const base=Object.entries(u.战斗技艺||{}).filter(([k])=>!specialties(u).includes(k))
      if(base.length)other=row('基础',entry('其余'+base.length+'项','各 '+num(base[0][1])))
    }
    if(!beast(u)){
      other+=row('机体',entry('完整度',num(100*u.health/(u.数量*u.hp))+'%')+
        entry('受损',damage(u)+(u.数量>unitLimit?'<span class="unitTotal">/'+u.数量+'</span>':'')+' 具'))
    }
    return '<dl class="allyFacts">'+(combat?row('战斗',combat):'')+other+'</dl>'
  }
  function skills(u,care){
    const moves=u.技能.map((a,i)=>{
      const detail=button('allyShow:skill.'+i,art(a)+'<span><b>'+esc(a.名称)+'</b><small><span class="allyCost">'+a.类型+' · </span>'+
        esc(a.消耗).replace(/: (\d+)/,(_,n)=>' '+num(+n))+'</small></span>','aria-haspopup="dialog"','allySkill')
      const teach=care?smallButton('allyShow:teach.'+i,'book','授技，替换第 '+(i+1)+' 槽的「'+esc(a.名称)+'」','aria-haspopup="dialog"'):''
      return '<div class="allyMove">'+detail+teach+'</div>'
    }).join('')
    return '<div class="allySkills"><span>技能</span>'+moves+'</div>'
  }
  const kinds=[...'金木水火土']
  const chartNumber=new Intl.NumberFormat('zh-CN',{notation:'compact',maximumFractionDigits:1,useGrouping:false}).format
  function equipment(u){
    const parts=beast(u)?[u.天然攻击,u.天然防御]:[{名称:'机体',五行精华:u.五行精华}]
    const max=Math.max(1,...parts.flatMap(x=>kinds.map(k=>x.五行精华[k]??0)))
    return {parts,max}
  }
  function chart(kind,name,axes,values,limit){
    const title=kind+(name?' · '+esc(name):'')
    const label=axes.map((k,i)=>k+' '+num(values[i])).join('，')
    const labels=axes.map((k,i)=>{
      const [x,y]=[[85,14],[143,41],[126,103],[44,103],[27,41]][i]
      const offset=i===1||i===4?'x="'+x+'" dy="1.15em"':'dx="4"'
      return '<text text-anchor="middle" x="'+x+'" y="'+y+'">'+k+'<tspan '+offset+'>'+chartNumber(values[i])+'</tspan></text>'
    }).join('')
    return '<span class="allyChart" data-part="'+kind+'"><b>'+title+'</b>'+
      '<svg class="radar" viewBox="0 0 170 110" role="img" aria-label="'+title+'雷达图，'+label+'">'+
      radarPlot(values,limit,85,54,36)+labels+'</svg></span>'
  }
  const machineState=(hp,max)=>hp===max?'完好':hp?'受损':'停机'
  function unitTools(pages,count){
    const page=view.unitPage
    const filter=button('damaged','只看受损',isOn(view.damaged)+(count?'':' disabled'),'unitFilter')
    const jump='<select id="unitJump" name="unitJump" data-key="unitJump" aria-label="跳转机体页码">'+
      Array.from({length:pages},(_,i)=>'<option value="'+(i+1)+'"'+(i+1===page?' selected':'')+'>'+(i+1)+'/'+pages+'</option>').join('')+'</select>'
    return '<div class="unitTools">'+filter+'<div>'+
      smallButton('unitStep:prev','prev','上一页机体',page===1?'disabled':'')+jump+
      smallButton('unitStep:next','right','下一页机体',page===pages?'disabled':'')+'</div></div>'
  }
  function unitTable(u,reason){
    const count=damage(u)
    const repair=n=>smallButton('allyRepair:'+n,'wrench','维修'+u.name+(n?'第 '+n+' 具':'全部受损机体'))
    const enabled=!reason&&count>0
    // 先保留原始成员序号，再筛选和分页。第 0 项始终代表该组全部受损机体。
    if(u.数量<=unitLimit||!count)view.damaged=false
    const indexes=u.成员.map((_,i)=>i).filter(i=>!view.damaged||u.成员[i][0]<u.hp)
    const pages=Math.ceil(indexes.length/unitLimit)
    view.unitPage=Math.max(1,Math.min(view.unitPage,pages))
    const start=(view.unitPage-1)*unitLimit
    const rows=indexes.slice(start,start+unitLimit).map(i=>{
      const [hp,mp]=u.成员[i]
      return '<tr><th scope="row">第'+(i+1)+'具</th><td>'+num(hp)+'</td><td>'+num(mp)+
        '</td><td class="'+(hp<u.hp?'cracked':'')+'">'+machineState(hp,u.hp)+'</td>'+
        (enabled?'<td class="allyRepair">'+(hp<u.hp?repair(i+1):'')+'</td>':'')+'</tr>'
    }).join('')
    const table='<div class="allyUnits"><table aria-label="机体明细"><thead><tr><th scope="col">机体</th>'+
      '<th scope="col">结构</th><th scope="col">灵气</th><th scope="col">状态</th>'+
      (enabled?'<th scope="col" class="allyRepair">'+repair(0)+'</th>':'')+'</tr></thead><tbody>'+rows+'</tbody></table></div>'
    return {table,tools:u.数量>unitLimit?unitTools(pages,count):''}
  }
  function overview(u,units){
    const {parts,max}=equipment(u)
    let graphs=''
    if(beast(u)){
      const stats=attributes.map(k=>u.属性[k])
      graphs=chart('五维','',attributes,stats,radarLimit(stats))
    }
    // 攻防两图按同一上限绘制。
    graphs+=parts.map((part,i)=>chart(beast(u)?(i?'防':'攻'):'机体五行',beast(u)?part.名称:'',
      kinds,kinds.map(k=>part.五行精华[k]??0),max)).join('')
    return '<div class="allyOverview"><div class="allyCharts">'+graphs+'</div>'+units+'</div>'
  }
  function page(p){
    const list=group(p),u=current(p,list)
    if(!u)return '<div class="noKit">'+icon('随行')+'<p>未见'+p.name+'携带灵兽或傀儡。</p></div>'
    const reason=lock(p),care=!reason&&canRaise(u)
    const {table,tools}=beast(u)?{table:'',tools:''}:unitTable(u,reason)
    return '<div class="allyBook"><nav class="entourage" aria-label="随行名册"></nav><section class="allyPage" aria-live="polite">'+
      '<div class="allyScene"><div class="allyVitals">'+meters(u,care)+tools+'</div>'+picture(u,reason)+'</div>'+
      overview(u,table)+skills(u,care)+'</section></div>'
  }
  let observer
  function mount(p){
    observer?.disconnect()
    const nav=document.querySelector('.entourage')
    if(!nav)return
    const list=byKind(group(p)),u=current(p,list)
    const update=()=>populate(nav,list,u)
    update()
    observer=new ResizeObserver(update)
    observer.observe(nav)
  }
  function dispatch(p){
    const u=current(p)
    if(!u||lock(p)||(!u.出战&&!u.health))return ''
    const data=structuredClone(register.current(p.id).data)
    if(u.出战)delete data.出战配置
    else data.出战配置={类别:u.类别,名称:u.名称}
    view.ally=u.index
    return rawName(u)+(u.出战?'已收回。':'已出战。')+register.save(p.id,data)
  }

  function repair(p,n){
    const u=current(p)
    if(!u||beast(u)||lock(p)||!Number.isSafeInteger(n)||n<0)return
    if(n===0&&!damage(u))return
    if(n>0&&(n>u.数量||u.成员[n-1][0]>=u.hp))return
    const scope=n?'中的第 '+n+' 具':u.数量>1?'中所有受损的机体':''
    fillActionDraft('我维修傀儡「'+rawName(u)+'」'+scope+'。')
  }
  function artForm(u,onChange){
    const fallback='<div class="allyBlankArt">'+emblem(u)+
      '<div>'+badge(u)+'<span>名册头像</span><p>选择一张图，分别调整立绘和方形头像。</p></div></div>'
    return illustrations.form(u,fallback,badge(u,true),onChange)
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
  function actionBody(p,u,part,slot){
    if(part==='feed'){
      const items=food(p)
      return section('喂养素材',u.五行+'属 · 修为 '+num(u.修炼进度.修炼进度)+'%')+(items.length?
        field('选择素材','food',items.map(x=>esc(x[1])+' · '+x[4]+' × '+num(x[2])))+
        '<div class="ration">喂养数量'+smallButton('ration:less','minus','减少一份')+
        '<input type="number" name="quantity" autocomplete="off" min="1" value="1" step="1" aria-label="喂养数量">'+smallButton('ration:more','plus','增加一份')+'</div>':'<p>暂无可喂养的素材。</p>')
    }
    return section('传授功法','悟性 '+u.属性.悟性)+'<p>替换第 '+(slot+1)+' 槽的「'+esc(u.技能[slot].名称)+'」</p>'+
      field('选择功法','lesson',[])
  }
  function panel(p,which){
    if(which==='directory')return directory(p)
    const u=current(p),[part,i]=which.split('.')
    if(part==='skill'){
      return {title:u.name+' · 随行技能',mode:'功法',body:study.detail(p,u.技能[+i])}
    }
    const slot=Number(i)
    const allowed=canRaise(u)&&(part==='feed'||(part==='teach'&&u.技能[slot]))
    if(!allowed||lock(p))return null
    const label={feed:'喂养',teach:'授技'}[part]
    const body='<div class="inset allySetup" data-task="'+part+'"'+(part==='feed'?'':' data-slot="'+slot+'"')+'>'+actionBody(p,u,part,slot)+
      '<div class="allyPreview" role="status"></div></div><footer><small>仅填入指令，发送后结算。</small>'+
      button('allyConfirm','确认'+label,'disabled','apply')+'</footer>'
    return {title:thumbnail(u,true)+label+' · '+u.name,body}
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
      const slot=Number(el.dataset.slot),items=lessons(p,u,slot)
      const select=field('lesson')
      if(!select.options.length)select.innerHTML=options(items.map(({a,lock})=>esc(a.名称)+' · '+a.大境界+' · '+a.品质+'品'+(lock?'（'+lock+'）':'')))
      const item=items[Number(select.value)]
      if(item){
        const {a,lock,points,gate,hours}=item
        message=art(a)+'<div>'+esc(a.名称)+' · '+a.类型+'<small>研读分 '+num(points)+' / 门槛 '+gate+' · <span>'+(lock||'需 '+hours+' 时辰')+'</span></small></div>'
        if(!lock)command='我将《'+a.名称+'》传授给灵兽「'+rawName(u)+'」，替换第 '+(slot+1)+' 槽的「'+u.技能[slot].名称+'」。'
      }else message='尚无可传授的功法。'
    }
    preview.innerHTML=message
    dialog.querySelector('[data-key="allyConfirm"]').disabled=!command
    return command
  }
  return {page,mount,dispatch,panel,refresh,zoom,search,available,repair,select,hasDamagedPuppets,group,current,thumbnail,editItems,artForm,
    traits,battleCard:u=>picture(u,'',true),battleCharts:u=>overview(u,'')}
})()
