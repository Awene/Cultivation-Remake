// 雪谷离线试阅。运转和选招只改本机试阅设置，不耗时间。
// 与 prototype/combat/rules.mjs 的层级及 growth/scales.mjs 的无加成技艺换算一致。
const study=(()=>{
  const realms=['凡人','炼气','筑基','金丹','元婴','化神','炼虚','合体','大乘']
  const realmIndex=realm=>realms.indexOf(realm)
  const stages=['凡人',...realms.slice(1).flatMap(r=>['前期','中期','后期'].map(s=>r+s))]
  function progress(rank){
    const i=stages.indexOf(rank)
    if(i<0)return {}
    const level=i===0?0:1+Math.floor((i-1)/3)+(i-1)%3/5
    return {level,scale:Math.round(10**level)}
  }
  const score=(scale,value)=>Math.round(5*Math.log10(scale+value/5))
  const slots=['心法','身法','护体']
  const section=(txt,aside='')=>'<h3 class="studyRule">'+txt+'<i></i><small>'+aside+'</small></h3>'
  function frontispiece(name,type,rank,landscape,picture){
    return '<header class="frontispiece" data-art="'+landscape+'"><h3>'+picture+name+
      '</h3><span class="folioMeta">'+type+'<i></i>'+rank+'</span></header>'
  }
  // 槽位及主动类型取自战斗准备与功法定义。阵法仅加入结阵候选，不能当作常驻增益。
  const kinds=[...slots,...artCatalog.active,'阵法']
  const landscape=k=>({心法:'moon',身法:'wind',护体:'waterfall',神识:'moon',御物:'wind',幻术:'moon',辅助:'waterfall'})[k]||'maple'
  function rankLock(p,a){
    const level=progress(p.rank).level
    if(level==null)return '境界未明'
    return level<realmIndex(a.大境界)?'需达到'+a.大境界:''
  }
  const isRunning=(p,a)=>!rankLock(p,a)&&(slots.includes(a.类型)?p.运转功法[a.类型]===a.id:!p.停用功法.includes(a.id))
  function lockReason(p,a){
    if(historical())return '本楼记录只读'
    if(p.id!=='su'||!a)return '仅查看已见功法'
    return rankLock(p,a)
  }
  function change(index){
    if(view.person!=='su'||view.tab!=='修行'||historical())return ''
    const p=structuredClone(register.current('su').data),a=p.moves[index]?.[4]
    if(!a||lockReason(p,a))return ''
    const on=isRunning(p,a),k=a.类型
    if(slots.includes(k))p.运转功法[k]=on?null:a.id
    else if(on)p.停用功法.push(a.id)
    else p.停用功法=p.停用功法.filter(id=>id!==a.id)
    const msg=register.save('su',p)
    const verb=slots.includes(k)?(on?'已停运':'已运转'):(on?'已停用':'已启用')
    return verb+'「'+a.名称+'」'+(msg.startsWith('仅')?'，本次更改仅在当前页面生效。':'')
  }
  function fee(a){
    if(a.类型==='阵法')return '每轮灵气 '+num(a.维持费)
    if(!a.消耗)return '无消耗'
    const [resource,n]=a.消耗.split(': ')
    return resource+' '+num(+n)
  }
  function control(p,index,a){
    if(p.id!=='su')return p.moves[index][3]==='运转中'?'<small class="artLock">运转中</small>':''
    if(!a)return ''
    const on=isRunning(p,a),passive=slots.includes(a.类型)
    const lock=lockReason(p,a)
    const idle=p.运转功法[a.类型]?'换用':'运转'
    const label=passive?(on?'停运':idle):(on?'停用':'启用')
    const attrs='aria-label="'+(passive?label:a.类型==='阵法'?'自动结阵 · ':'战斗选招 · ')+a.名称+'" title="'+(lock||label+a.名称)+'"'
    if(lock)return '<small class="artLock">'+(historical()?(on?(passive?'运转中':'已启用'):'未启用'):lock)+'</small>'
    if(passive)return button('toggleMove:'+index,on?'<span>运转中</span><span>停运</span>':idle,attrs+isOn(on),'equipArt')
    return button('toggleMove:'+index,'<i></i><span>'+(on?'已开':'已关')+'</span>',attrs+' role="switch" aria-checked="'+on+'"','artSwitch')
  }
  function row(p,i,all){
    const [k,name,,,a]=p.moves[i]
    const badge=RemakeIcons.icon(a,{kind:'功法',type:k,name})
    const basic=a&&Object.entries(a.基础数值||{}).find(([,n])=>n>0)
    const stat=slots.includes(k)&&basic?basic[0]+' '+num(basic[1]):a?fee(a):''
    const meta=a?'<small><em data-quality="'+a.品质+'">'+a.品质+'品</em><span class="moveRealm">'+a.大境界+'</span>'+(a.五行?'<span>'+a.五行+'</span>':'')+'<i></i>'+stat+'</small>':'<small>已见 · '+k+'</small>'
    const entry=button('move:'+i,badge+'<span><b>'+name+(all?'<em class="artCategory">'+k+'</em>':'')+'</b>'+meta+'</span>',
      'aria-haspopup="dialog" title="查看'+name+'详情"','artLink')
    return '<div class="moveRow" data-index="'+i+'">'+entry+control(p,i,a)+'</div>'
  }
  function page(p){
    if(!p.moves?.length)return '<div class="noKit">'+icon('修行')+'<p>尚未见过此人施展功法。</p></div>'
    const mine=p.id==='su',k=view.kind||(mine?p.moves[view.move]?.[0]||p.moves[0][0]:'')
    const groups=kinds.map(type=>{
      const n=p.moves.filter(m=>m[0]===type).length
      const art=RemakeIcons.icon(null,{kind:'功法',type,empty:!n&&slots.includes(type)})
      return button('kind:'+type,'<span class="kindSeal">'+art+'<small>'+n+'</small></span><span>'+type+'</span>',
        isOn(type===k)+' aria-label="'+type+'，'+n+' 门"'+(!n?' disabled':''),'artKind')
    }).join('')
    const list=p.moves.map((m,i)=>!k||m[0]===k?row(p,i,!k):'').join('')
    const plan=mine?button('inspect:战斗配置','<span>'+icon('战况')+'</span><b>战斗配置</b>',
      'aria-haspopup="dialog" title="战斗配置总览"','artPlan'):
      button('allMoves','<span>'+icon('分全部')+'</span><b>全部</b>',isOn(!k)+' aria-label="全部功法，'+p.moves.length+' 门"','artPlan')
    return '<div class="artBook"><nav class="artKinds" aria-label="功法种类">'+groups+plan+'</nav>'+
      '<section class="artRows" aria-label="'+(k||'全部')+'功法">'+list+'</section></div>'
  }
  function mount(){
    const el=document.querySelector('.artRows')
    if(!el)return
    const item=el.querySelector('[data-index="'+view.move+'"]')
    if(item&&item.offsetTop+item.offsetHeight>el.clientHeight)el.scrollTop=item.offsetTop
  }
  // 只有试阅设置影响这里的候选。战斗引擎仍需按装备、资源和战况判断能否使用。
  function plan(p){
    const ready=p.moves.map(m=>m[4]).filter(a=>a&&isRunning(p,a))
    const ofKind=k=>ready.filter(a=>a.类型===k)
    const emblem=a=>RemakeIcons.icon(a,{kind:'功法'})
    const active=ready.filter(a=>artCatalog.active.includes(a.类型)),arrays=ofKind('阵法')
    const running=slots.map(k=>{
      const a=ofKind(k)[0]
      return '<div><dt>'+k+'</dt><dd>'+(a?emblem(a)+'<b>'+a.名称+'</b>':
        RemakeIcons.icon(null,{kind:'功法',type:k,empty:true})+'<small>未运转</small>')+'</dd></div>'
    }).join('')
    const names=arts=>arts.map(a=>'<li>'+emblem(a)+'<span>'+a.名称+'</span></li>').join('')
    const groups=artCatalog.active.map(k=>{
      const arts=ofKind(k)
      return arts.length?'<div><dt>'+k+'</dt><dd><ul>'+names(arts)+'</ul></dd></div>':''
    }).join('')
    const title='<div class="planSky"><div class="battleSeal">'+icon('战况')+'</div><div><h3>战斗配置</h3>'+
      '<span>'+esc(p.name)+'</span></div></div>'
    return title+'<div class="artPlanBody" tabindex="0" role="region" aria-label="战斗配置总览">'+
      section('运转功法',slots.filter(k=>ofKind(k).length).length+' / '+slots.length)+
      '<dl class="planSlots">'+running+'</dl>'+section('主动招式',active.length+' 门')+
      (groups?'<dl class="planMoves">'+groups+'</dl>':'<p>未启用主动招式</p>')+
      section('结阵候选',arrays.length+' 门')+
      (arrays.length?'<ul class="planArrays">'+names(arrays)+'</ul>':'<p>暂无候选阵法</p>')+
      '<p class="planNote">试阅配置仅保存在本机。托管选招还受装备、消耗和战况限制，阵法需另行注灵。</p></div>'
  }

  // 与自定义开局 treasures.mjs 的图鉴采用同一套品色、星轨和五行纹印。
  const stars='<svg viewBox="0 0 170 148" class="starTracks" aria-hidden="true" fill="none" stroke="currentColor">'+
    '<circle cx="85" cy="74" r="68" stroke-dasharray="1 5"/><circle cx="85" cy="74" r="65" stroke-width=".55"/>'+
    '<ellipse cx="85" cy="74" rx="89" ry="32" transform="rotate(-32 85 74)" stroke-width=".7"/>'+
    '<path fill="currentColor" stroke="none" d="M18 92Q19 100 27 101 19 102 18 110 17 102 9 101 17 100 18 92M142 20Q143 29 152 30 143 31 142 40 141 31 132 30 141 29 142 20M128 122l3 4-3 4-3-4Z"/></svg>'
  function skillFacts(a){
    const passive=slots.includes(a.类型),formation=a.类型==='阵法'
    const values=Object.entries(a.基础数值||{}).filter(([,v])=>v>0)
    if(formation)values.push(['每轮灵气',a.维持费])
    else if(!passive){
      const [resource,n]=a.消耗?.split(': ')||['消耗',0]
      values.push([resource+'消耗',Number(n)])
    }
    const stats='<dl class="artStats">'+values.map(([label,n])=>'<div><dt>'+label+'</dt><dd>'+num(n)+'</dd></div>').join('')+'</dl>'
    const effectTitle=passive?'运转效果':formation?'阵法效果':'施展效果'
    const effects=a.词条.length?section(effectTitle)+'<ul class="artEffects">'+a.词条.map(s=>'<li>'+esc(s).replace(/([+−-]?\d+(?:,\d{3})*(?:\.\d+)?%?)/g,'<strong>$1</strong>')+'</li>').join('')+'</ul>':''
    const condition=a.需外部提供?.length?'<p class="artNeed">联动所需　'+a.需外部提供.join('、')+'</p>':''
    return stats+effects+condition
  }
  function detail(p,skill){
    const [k,name,description,,a]=skill?[skill.类型,skill.名称,skill.描述,null,skill]:p.moves[view.move]
    const passive=slots.includes(k),formation=k==='阵法'
    const meta=a?'<b>'+a.品质+'品</b>'+a.大境界:'已见'
    const crest='<div class="folioCrest" data-rank="'+(a?.品质||'')+'">'+
      '<div class="grandSeal" aria-hidden="true">'+stars+RemakeIcons.icon(a,{kind:'功法',type:k,name})+'</div>'+
      '<div class="artTitle"><div>'+meta+'</div><h3>'+esc(name)+'</h3><span>'+k+
      (a?.五行?elementBadge(a.五行):'')+'</span></div></div>'
    const text='<div class="artText">'+description.split(/\n+/).map(t=>'<p>'+esc(t)+'</p>').join('')+'</div>'
    const scroll=body=>'<div class="artScroll" tabindex="0" role="region" aria-label="'+name+'详情">'+body+'</div>'
    if(!a)return crest+scroll(text)
    const facts=skillFacts(a)
    if(skill||view.tab==='行囊'||p.id!=='su')return crest+scroll(facts+text)
    const on=isRunning(p,a),old=p.moves.find(m=>m[4].id===p.运转功法[k])
    const lock=lockReason(p,a)
    const label=passive?(on?'停运':old?'换用此法':'运转此法'):formation?(on?'移出候选':'加入候选'):(on?'战斗停用':'战斗启用')
    const hint=passive?(on?'正在运转':old?'将替换「'+old[1]+'」':k+'位空置'):formation?(on?'已列入结阵候选':'未列入结阵候选'):(on?'战斗中可自动选用':'战斗中不自动选用')
    const footer='<footer><span'+(on?' class="lit"':'')+'>'+(lock||hint)+'</span>'+(lock?'':button('toggleMove:'+view.move,label,'','apply'))+'</footer>'
    return crest+scroll(facts+text)+footer
  }

  // 四个参考档等距，档内按实际熟练度插值。封顶仅用于图形，不影响判定、研读或存档。
  const grades=['基础','兼修','专精','大师'],marks=[5,15,40,80]
  const compact=new Intl.NumberFormat('zh-CN',{notation:'compact',maximumSignificantDigits:3})
  function proficiency(value,scale){
    if(!scale)return {distance:0,tier:'',above:false}
    let from=0
    for(let i=0;i<marks.length;i++){
      const to=marks[i]*scale
      if(value<to)return {distance:(i+(value-from)/(to-from))/4,tier:grades[i-1]||(value?'初学':'未习'),above:false}
      from=to
    }
    return {distance:1,tier:'大师',above:value>from}
  }
  const spark='M0-8 Q1-1 8 0 Q1 1 0 8 Q-1 1-8 0 Q-1-1 0-8Z'
  function skillWheel(group,items,scale,selected){
    const keys=Object.keys(items)
    const data=keys.map(k=>proficiency(items[k],scale))
    const point=(i,r)=>{
      const a=i*Math.PI/3
      return [Math.round(120+Math.sin(a)*r),Math.round(120-Math.cos(a)*r)]
    }
    const outline=f=>keys.map((_,i)=>point(i,74*f(i)).join(',')).join(' ')
    const web=[1,.75,.5,.25].map(r=>'<polygon points="'+outline(()=>r)+'"/>').join('')
    const rays=keys.map((k,i)=>'<path d="M120 120L'+point(i,74)+'"'+(k===selected?' class="chosen"':'')+'/>').join('')
    const dots=keys.map((k,i)=>{
      const d=data[i]
      if(!items[k]||!scale)return ''
      const shape=d.above?'<path class="masterStar" d="'+spark+'"/>':'<circle r="3.5"/>'
      return '<g transform="translate('+point(i,d.distance*74)+')">'+
        (k===selected?'<circle class="selectedDot" r="7"/>':'')+shape+'</g>'
    }).join('')
    const areas=keys.map((k,i)=>'<path data-craft="'+k+'" d="M120 120L'+point(i-.5,91)+'L'+point(i+.5,91)+'Z">'+
      '<title>'+k+' · 熟练度 '+num(items[k])+'</title></path>').join('')
    const labels=keys.map((k,i)=>{
      const name=k+'，熟练度 '+num(items[k])+(data[i].above?'，超过同阶大师':'')
      return button('craft:'+k,'<span>'+k+'</span><b>'+compact.format(items[k])+'</b>',
        isOn(k===selected)+' aria-label="'+name+'" title="'+name+'"','axisLabel')
    }).join('')
    return '<section class="wheelGroup" data-group="'+group+'" data-current="'+keys.includes(selected)+'">'+
      '<h3>'+group+'</h3><div class="skillWheel" role="group" aria-label="'+group+'技艺">'+
      '<svg aria-hidden="true" viewBox="0 0 240 240">'+
      '<g class="wheelWeb"><circle cx="120" cy="120" r="79"/>'+web+rays+'</g>'+
      '<polygon class="wheelFill" points="'+outline(i=>data[i].distance)+'"/>'+
      '<g class="wheelDots">'+dots+'</g><g class="wheelHit">'+areas+'</g></svg>'+labels+'</div></section>'
  }
  function skillLinks(p,key,combat){
    const action=(id,sign,label,value,attrs='')=>button(id,icon(sign)+label+'<b>'+value+'</b>'+icon('right'),attrs,'skillJump')
    const kind=key==='炼体'?'近身':key
    const moves=p.moves.filter(m=>m[0]===kind)
    const recipes=(p.recipes||[]).filter(r=>r.skill===key)
    const books=p.bag.filter(x=>x[0]==='典籍'&&x[2]>0)
    const idx=books.findIndex(x=>x[5]?.skill===key)
    const related=combat&&moves.length?action('practice:'+kind,'修行',kind+'功法',moves.length+' 门'):''
    const recipe=recipes.length?action('inspect:配方','技艺','已学配方',recipes.length+' 张','aria-haspopup="dialog"'):''
    const book=idx<0?'':action('skillBook:'+idx,'历练','随身典籍',
      '<span>'+esc(books[idx][1])+'</span><span>'+num(books[idx][2])+' 册</span>','title="查看'+esc(books[idx][1])+'"')
    const empty=combat?'暂无相关功法或典籍':(['驯兽','培育'].includes(key)?'暂无相关典籍':'尚未掌握'+key+'配方')
    return '<div class="skillLinks">'+((related+recipe+book)||'<p>'+empty+'</p>')+'</div>'
  }
  function crafts(p){
    if(!p.skills)return '<div class="noKit">'+icon("技艺")+'<p>尚不清楚此人的技艺。</p></div>'
    const {scale}=progress(p.rank)
    const key=view.craft,combat=Object.hasOwn(p.skills.战斗类,key)
    const value=(combat?p.skills.战斗类:p.skills.生产类)[key]
    const {tier,distance,above}=proficiency(value,scale)
    const tabs='<nav class="wheelTabs" aria-label="技艺类别">'+
      button('discipline:战斗类','战斗类',isOn(combat))+button('discipline:生产类','生产类',isOn(!combat))+'</nav>'
    const charts=Object.entries(p.skills).map(([k,items])=>skillWheel(k,items,scale,key)).join('')
    const title='<header class="skillTitle" data-art="'+landscape(key)+'"><div><h3>'+key+'</h3>'+
      (tier?'<em>'+tier+'</em>':'')+'</div><span>熟练度 <b>'+num(value)+'</b></span>'+
      (scale?'<span>判定分 <b>'+score(scale,value)+'</b></span>':'')+'</header>'
    const ratio=above?value/(marks.at(-1)*scale):1
    const note=above?(ratio<1.01?'已超大师线':'大师线 × '+(ratio>=10000?compact.format(ratio):num(ratio))):''
    const scaleBar=scale?'<div class="tierScale">'+section('同阶参考',note)+
      '<ol style="--reached:'+distance*100+'%">'+marks.map((m,i)=>{
        const v=m*scale,exact=grades[i]+' '+num(v)
        return '<li class="'+(value>=v?'passed':'')+'" title="'+exact+'" aria-label="'+exact+'">'+
          grades[i]+'<i></i><span>'+compact.format(v)+'</span></li>'
      }).join('')+'</ol></div>':'<p>境界未明，暂无同阶参考。</p>'
    const caption=scale?'<p class="wheelLegend"><span>外圈为同阶大师</span><svg aria-hidden="true" viewBox="-9 -9 18 18"><path d="'+spark+'"/></svg>超出大师线</p>':''
    return '<div class="craftPage"><div class="wheelPair">'+tabs+charts+caption+'</div>'+
      '<section class="skillDetail" aria-live="polite">'+title+scaleBar+skillLinks(p,key,combat)+'</section></div>'
  }

  // 按 craft_batch 的用料顺序，首项为主材，每份消耗每一项各一个。
  const learned=p=>(p.recipes||[]).filter(r=>r.skill===view.craft)
  // 试阅配方按素材名识别，合并行囊分叠和同一张方上的重复用料。
  function supplies(p,entry){
    const cost=new Map()
    for(const name of entry.materials){
      if(!cost.has(name))cost.set(name,{name,held:0,each:0})
      cost.get(name).each++
    }
    for(const item of p.bag){
      const m=cost.get(item[1])
      if(item[0]!=='素材'||!m)continue
      m.held+=item[2]
      m.item??=item
    }
    const rows=[...cost.values()]
    return {rows,limit:rows.length?Math.min(9999,...rows.map(m=>Math.floor(m.held/m.each))):0}
  }
  function recipe(p,index){
    const options=learned(p),entry=options[index]
    if(!entry)return '<p class="inset">暂无已学配方。</p>'
    const picks=options.map((r,i)=>button('selectRecipe:'+i,RemakeIcons.icon(null,
      {kind:'配方',type:r.type,name:r.name,rank:r.quality})+esc(r.name),isOn(i===index),'recipeChoice')).join('')
    const product=RemakeIcons.icon(entry,{kind:entry.type==='装备'?'装备':'物品',type:entry.type,
      name:entry.product,rank:entry.quality,element:entry.element,size:46})
    const needs=supplies(p,entry).rows.map(({name,each,held,item},i)=>{
      return '<tr data-held="'+held+'" data-each="'+each+'"><th scope="row"><div><small>'+(i?'辅材':'主材')+'</small>'+
        RemakeIcons.icon(item?.[6],{kind:'物品',type:'素材',name,rank:entry.quality,size:26})+esc(name)+
        '</div></th><td data-need></td><td>'+num(held)+'</td><td data-balance></td></tr>'
    }).join('')
    const locked=historical()||p.id!=='su'||view.scene==='fight'
    return '<div class="recipeSheet"><nav aria-label="已学配方">'+picks+'</nav>'+
      '<section class="recipeProduct" data-art="'+landscape(entry.skill)+'">'+product+'<h3>'+esc(entry.product)+'</h3><span>'+
      entry.realm+' · <em data-quality="'+entry.quality+'">'+entry.quality+'品</em></span></section>'+
      '<p>'+esc(entry.text)+'</p><section class="measureRecipe">'+section('备料清单')+
      '<div class="batchStep">'+smallButton('batchDown','minus','少一份')+
      '<output id="recipeQty" aria-label="制作份数"></output>'+smallButton('batchUp','plus','多一份')+'</div></section>'+
      '<table class="materialList" aria-label="配方用料与行囊库存"><thead><tr><th scope="col">材料</th>'+
      '<th scope="col">所需</th><th scope="col">行囊</th><th scope="col">状态</th></tr></thead><tbody>'+needs+'</tbody></table></div>'+
      '<footer class="recipeAction"><div><p id="stockNote" role="status"></p>'+
      (locked?'<small>只可查阅</small>':'<small id="craftHint">仅填入指令，发送后结算。</small>')+'</div>'+
      (locked?'':button('makeRecipe:'+index,'制作','aria-describedby="stockNote craftHint"','apply'))+'</footer>'
  }
  function batch(panel,step){
    const qty=panel.querySelector('#recipeQty')
    if(!qty)return
    const n=Math.min(9999,Math.max(1,Number(qty.dataset.value||1)+step))
    qty.dataset.value=n
    qty.value=num(n)+' 份'
    panel.querySelector('[data-key="batchDown"]').disabled=n===1
    panel.querySelector('[data-key="batchUp"]').disabled=n===9999
    const missing=new Set()
    let available=9999,wide=n>=1000
    for(const row of panel.querySelectorAll('.materialList tbody tr')){
      const held=Number(row.dataset.held),each=Number(row.dataset.each)
      const required=n*each,short=required-held
      available=Math.min(available,Math.floor(held/each))
      if(held>=10000)wide=true
      row.querySelector('[data-need]').textContent=num(required)
      row.querySelector('[data-balance]').textContent=short>0?'缺 '+num(short):'齐备'
      row.classList.toggle('short',short>0)
      if(short>0)missing.add(row.querySelector('small').textContent)
    }
    panel.querySelector('.materialList').classList.toggle('wide',wide)
    const summary=panel.querySelector('#stockNote')
    const make=panel.querySelector('[data-key^="makeRecipe:"]')
    if(make)make.disabled=missing.size>0
    summary.classList.toggle('short',missing.size>0)
    summary.textContent=missing.size?[...missing].join('、')+'不足':'材料齐备'
    if(available){
      const limit=document.createElement('span')
      limit.textContent='最多 '+num(available)+' 份'
      summary.append(limit)
    }
  }
  function recipeCommand(p,index,panel){
    const entry=learned(p)[index]
    const n=Number(panel.querySelector('#recipeQty')?.dataset.value)
    if(!entry||historical()||view.scene==='fight'||p.id!=='su'||!Number.isInteger(n)||n<1||n>supplies(p,entry).limit)return ''
    return craftPlan.recipeDraft(entry,n)
  }

  // 雪谷样本没有参悟减难，依照 growth/study.mjs 的读书顺序先判战况、境界，再比较研读分。
  function reading(p,item,{level,scale},insight=p.stats[0]){
    const [,name,count,text,summary,data]=item
    if(!data)return {name,count,text,summary,notice:summary}
    const {grade,realm,skill,kind}=data
    const source=realms.indexOf(realm)
    const [offset,base]={凡:[-4,2],黄:[-2,2],玄:[0,3],地:[2,3],天:[4,4]}[grade]
    const hours=[1,1,1,2,2,3,3,4,4][source]*base
    const raw=p.skills.战斗类[skill]??p.skills.生产类[skill]
    const points=scale?score(scale,raw)+(insight-10)/5:null
    const gate=source*5+offset
    const lock=view.scene==='fight'?'交锋中，暂不可研读':points==null||level==null?'境界未明':
      level<source?'需达到'+realm:points<gate?'还差 '+num(gate-points)+' 分':''
    return {name,count,text,kind,grade,skill,hours,gate,points,summary:realm+' · '+grade+'品',lock,notice:lock||'可研读'}
  }
  // 读完按书号，习得按内容编号。同一功法的另一本传本可能尚未读过。
  function bookState(p,item){
    const data=item[5]
    if(!data)return null
    const read=!!data.bookId&&p.研读进度?.[data.bookId]===true
    const recipe=data.配方ID?(p.recipes||[]).findIndex(r=>r.id===data.配方ID):-1
    const move=data.功法ID?(p.moves||[]).findIndex(m=>m[4]?.id===data.功法ID):-1
    const learned=recipe>=0||move>=0
    if(!read&&!learned)return null
    return {read,learned,recipe,move,label:learned?'已习得':'已研读'}
  }
  function readBook(p,item){
    const state=bookState(p,item)
    if(state)return {...item[5],state,lock:state.label}
    if(p.id!=='su')return null
    return reading(p,item,progress(p.rank))
  }
  function teaching(p,u,a){
    // 授技取主人驯兽判定分和灵兽悟性，大境界上限取灵兽自身。
    const {level}=progress(u.rank)
    const {scale}=progress(p.rank)
    const meta={grade:a.品质,realm:a.大境界,skill:'驯兽',kind:'功法'}
    return reading(p,['典籍',a.名称,1,a.描述,'',meta],{level,scale},u.属性.悟性)
  }
  return {teaching,page,crafts,recipe,batch,supplies,recipeCommand,slots,detail,skillFacts,change,plan,mount,readBook,bookState,rankLock,realmIndex,fee}
})()
