// 全屏校录只持有尚未保存的差异。跨人物、换页、检索时不把表单内容写进试阅档。
const editDesk=(()=>{
  const shared=['时地','历练','消息']
  const symbols={时地:'hill',人物:'在场',状态:'气血',根基:'修为',五维:'level',行囊:'分杂物',立绘:'pencil'}
  let form,owners,actor,group,item,portrait,allyArt,query,review,zoom,limit,changes,index,lastItem
  const el=s=>form.querySelector(s)
  const owner=()=>shared.includes(group)?owners.get('su'):owners.get(actor)
  const key=f=>f.id+'/'+f.path
  const original=f=>register.read(owners.get(f.id).data,f.path)
  const value=f=>changes.has(key(f))?changes.get(key(f)).value:original(f)
  const show=v=>v===''?'（空）':String(v)
  const catalogs=new Map()
  const duplicates=new Set()
  const profile=RemakePrivateProfile
  const isDetail=f=>f.path.startsWith('私密档案.')
  const isTrait=f=>f.path.startsWith('体质.')
  let privatePage=0
  const trialLink='<a class="edTrial" target="_blank" rel="noopener" href="#demo=1&stress=1&tab=随行&pick=人物" title="另开千人名册与大量持有物试阅">千人试阅 ↗</a>'
  const lookup=(id,path)=>changes.get(id+'/'+path)?.value??owners.get(id)?.data[path]
  const directoryLabel=(id,label)=>'id="'+id+'" aria-label="'+label+'" aria-haspopup="dialog"'
  function directory(person){
    const kind=person?'人物':group
    const k=person?'人物':owner().data.id+'/'+kind
    if(!catalogs.has(k))catalogs.set(k,{recent:[],tag:'全部'})
    const contents=person?editDirectory.people(owners,lookup):
      editDirectory.items(owner().data,group,new Map(rows().map(f=>[f.itemId,f.item])),
        (id,path)=>changes.get(id+'/'+path)?.value??register.read(owners.get(id).data,path))
    editDirectory.choose(kind,contents,person?actor:item,catalogs.get(k),id=>{
      if(person){
        actor=id
        if(shared.includes(group)||!groups().includes(group))group='人物'
        item=''
      }else item=id
      leaveList();render()
      el(person?'#edPerson':'#edItem')?.focus({preventScroll:true})
    })
  }
  const control=(action,body,extra='',cls='')=>'<button type="button" data-edit="'+action+'" class="'+cls+'" '+extra+'>'+body+'</button>'
  const tool=(action,symbol,label,extra='')=>control(action,icon(symbol),'aria-label="'+label+'" title="'+label+'" '+extra,'small')
  const select=(id,label,body)=>'<select id="'+id+'" aria-label="'+label+'">'+body+'</select>'
  const option=(id,name,selected)=>'<option value="'+esc(id)+'"'+(selected?' selected':'')+'>'+esc(name)+'</option>'
  function subject(f){
    if(shared.includes(f.group))return '山河'
    const p=owners.get(f.id).data
    return duplicates.has(p.name)?[p.name,p.title.split('\n')[0]||p.relation].filter(Boolean).join(' · '):p.name
  }
  const place=f=>[subject(f),f.group,f.item].filter(Boolean).join(' · ')
  function fields(id){
    if(!index.has(id)){
      const data=owners.get(id).data
      const added=data.addedFacts&&view.archive==='added'
      const rows=register.fields(data).filter(f=>!f.path.startsWith(added?'publicFacts.':'addedFacts.'))
      for(const f of rows){
        f.id=id
        if(f.group==='消息'&&f.itemId.startsWith('contact-'))f.item=owners.get(f.itemId.slice(8))?.data.name||'来讯'
      }
      index.set(id,rows)
    }
    const age=changes.get(id+'/age.0')?.value??owners.get(id).data.age?.[0]
    const all=index.get(id)
    return profile.adult(age)||!owners.get(id).data.age?all:all.filter(f=>!isDetail(f))
  }
  function groups(){
    const personal=[...new Set(fields(actor).map(f=>f.group))].filter(g=>!shared.includes(g))
    const world=shared.filter(g=>fields('su').some(f=>f.group===g))
    return [...world,...personal,'立绘']
  }
  const rows=()=>fields(owner().data.id).filter(f=>f.group===group)
  const shown=()=>rows().filter(f=>f.itemId===item)
  const dirty=()=>!!changes?.size
  // 行囊经过筛选和排序，备用装备也会被穿上。按当前所见的物件反查底档。
  function currentItem(){
    if(group==='历练')return view.questClosed?'closed0':view.quest
    if(group==='消息')return newsView.selected()||view.newsId
    if(group==='修行')return 'move'+view.move
    const data=owner().data
    if(group==='随行'){
      const entries=escort.editItems(data)
      const u=escort.current(data,[...entries.values()])
      return [...entries].find(([,partner])=>partner===u)?.[0]??''
    }
    if(group!=='行囊'&&group!=='装备')return ''
    const p=structuredClone(data)
    if(p.战斗配装)outfit.project(p)
    const gearId=id=>{
      if(!id)return ''
      const [kind,n]=id.split('/')
      return (kind==='备用'?'spare':'gear')+(Number(n)-1)
    }
    if(group==='装备')return p.战斗配装?gearId(p.gear[view.slot]?.[5]?.id):'gear'+view.slot
    const entry=pack.selected(p)
    if(entry?.[0]==='装备'&&entry[6]?.id){
      group='装备'
      return gearId(entry[6].id)
    }
    return 'bag'+p.bag.indexOf(entry)
  }
  function open(dialog,id,preferred){
    owners=new Map(register.entries().map(e=>[e.data.id,e]))
    catalogs.clear()
    duplicates.clear()
    const names=new Set()
    for(const {data:p} of owners.values()){
      if(names.has(p.name))duplicates.add(p.name)
      names.add(p.name)
    }
    changes=new Map();index=new Map();lastItem=new Map()
    actor=id;portrait=null;query='';review=false;zoom='';limit=40
    allyArt=preferred==='随行立绘'
    privatePage=0
    const section=allyArt?'随行':preferred||({舆图:'时地',制造:'技艺',战况:'状态'})[view.world]||view.world||view.tab
    group=groups().includes(section)?section:'人物'
    if(shared.includes(group)&&owners.has(view.person))actor=view.person
    item=currentItem()
    dialog.dataset.mode='编辑'
    dialog.innerHTML='<form id="editForm" novalidate>'+
      '<header class="edMast"><h2 id="panelTitle" tabindex="-1" autofocus>'+icon('pencil')+'修改资料</h2>'+
      (view.stress?'<span>千人试阅</span>':trialLink)+
      '<label class="edSearch">'+icon('search')+'<input type="search" id="edSearch" autocomplete="off" placeholder="搜索'+(matchMedia('(max-width: 420px)').matches?'全部资料':'人物、条目或原文')+'" aria-label="搜索全部资料"></label>'+
      smallButton('dismiss','close','关闭编辑')+'</header>'+
      '<div class="edBody"><nav class="edNav" aria-label="编辑分组"></nav>'+
      '<div class="edMain"><div class="edHeading"></div><div class="edScroll">'+
      '<div class="edAllyTabs" role="group" aria-label="随行编辑" hidden>'+
      control('ally:info','随行资料')+control('ally:art','立绘与头像')+'</div>'+
      '<div class="edContent"></div><section data-section="立绘" hidden></section></div></div></div>'+
      '<footer>'+control('review','核对修改','aria-pressed="false"','edReview')+
      '<div class="edMessage"><p id="editHelp" role="status"></p>'+(view.stress?'':trialLink)+'</div>'+button('dismiss','取消')+
      '<button type="submit" class="apply">保存修改</button></footer></form>'
    form=dialog.querySelector('form')
    form.onclick=click
    form.onchange=change
    form.oninput=input
    el('#edSearch').oncompositionend=input
    form.onkeydown=keydown
    render()
    dialog.showModal()
    el('.edNav button[aria-pressed=true]')?.scrollIntoView({block:'nearest'})
  }
  function navigation(){
    const names=groups(),p=owners.get(actor).data
    const sectionName=g=>g==='立绘'?'人物立绘':g
    const list=arr=>arr.map(g=>control('section:'+g,icon(symbols[g]||g)+sectionName(g),isOn(!query&&!review&&g===group))).join('')
    const who=avatar(p)+'<span><b>'+esc(lookup(actor,'name')||p.name)+'</b><small>共 '+num(owners.size)+' 人</small></span>'+icon('down')
    el('.edNav').innerHTML='<div class="edWorld">'+list(names.filter(g=>shared.includes(g)))+'</div>'+
      control('people',who,directoryLabel('edPerson','选择人物')+' value="'+esc(actor)+'" title="'+esc(subject({id:actor}))+'"','edWho')+
      '<div class="edPersonal">'+list(names.filter(g=>!shared.includes(g)))+'</div>'+
      '<label class="edCompact">'+select('edSection','选择资料分组',names.map(g=>option(g,sectionName(g),g===group)).join(''))+icon('down')+'</label>'
  }
  function heading(title,caption,tools=''){
    el('.edHeading').innerHTML='<div><small>'+esc(caption)+'</small><h3>'+title+'</h3></div>'+tools
  }
  function field(f,n){
    const v=value(f),multiple=f.kind==='textarea',numeric=f.kind==='number'
    const attrs='data-index="'+n+'" name="'+esc(f.path)+'" autocomplete="off"'
    let entry
    if(f.kind==='elements')entry='<div class="selectRoot">'+elements.map(k=>'<label><input type="checkbox" '+attrs+
      ' value="'+k+'" '+(v.includes(k)?'checked':'')+'>'+elementBadge(k)+'</label>').join('')+'</div>'
    else if(f.kind==='choice')entry='<select id="edValue'+n+'" '+attrs+'>'+f.options.map(k=>option(k,k==='待结算'?'待交差':k,k===v)).join('')+'</select>'
    else if(multiple){
      const lines=f.group==='修行'||shown().length===1?7:3
      entry='<textarea id="edValue'+n+'" '+attrs+' rows="'+lines+'" maxlength="'+f.max+'">'+esc(v)+'</textarea>'
    }
    else entry='<input id="edValue'+n+'" '+attrs+' value="'+esc(v)+'" '+(numeric?'type="number" inputmode="'+
      (f.step===1?'numeric':'decimal')+'" min="'+f.min+'" max="'+f.max+'" step="'+f.step+'"':'type="text" maxlength="'+f.max+'"')+'>'
    const changed=changes.has(key(f)),trait=isTrait(f)
    const label=trait?essenceMark(f.label,v!=='已损')+f.label:esc(f.label)
    return '<div class="field '+f.kind+(changed?' changed':'')+(trait?' edTrait':'')+'" data-field="'+n+'">'+
      '<div class="edLabel"><label for="edValue'+n+'"'+(trait?' data-essence="'+f.label+'"':'')+'>'+label+'</label>'+
      control('undo:'+n,'撤回',changed?'':'hidden','edUndo')+
      (multiple?tool('zoom:'+n,zoom?'minus':'zoom',zoom?'收起长文':'展开编辑'+esc(f.label)):'')+'</div>'+entry+'</div>'
  }
  function grid(entries){
    if(zoom){
      const n=entries.findIndex(f=>key(f)===zoom)
      return field(entries[n],n)
    }
    if(group!=='背景')return entries.map(field).join('')
    const parts=new Map(),traits=[],bio=[]
    entries.forEach((f,n)=>{
      if(isDetail(f))parts.set(f.path,field(f,n))
      else (isTrait(f)?traits:bio).push(field(f,n))
    })
    const tabs=profile.groups.map(({title},i)=>control('private:'+i,title,'aria-controls="edPrivate'+i+'"')).join('')
    const sheets=profile.groups.map(({fields},i)=>'<div class="edGrid" id="edPrivate'+i+'">'+
      fields.map(f=>parts.get(f.path)).join('')+'</div>').join('')
    const detail=parts.size?'<details class="edAnatomy"><summary>私密档案<small></small>'+icon('down')+'</summary>'+
      '<div class="edPrivateTabs" role="group" aria-label="私密档案分组">'+tabs+'</div>'+sheets+'</details>':
      '<small class="edNoDetails">档案未确认成年，私密档案暂不可编辑。</small>'
    return traits.join('')+detail+bio.join('')
  }
  function showPrivate(page){
    const box=el('.edAnatomy')
    if(!box)return
    privatePage=page
    box.querySelectorAll('.edPrivateTabs button').forEach((b,i)=>{
      b.setAttribute('aria-pressed',String(i===page))
      el('#edPrivate'+i).hidden=i!==page
    })
  }
  function reveal(f){
    if(!isDetail(f))return
    showPrivate(profile.groups.findIndex(g=>g.fields.some(x=>x.path===f.path)))
    el('.edAnatomy').open=true
  }
  function detailCount(){
    const box=el('.edAnatomy')
    if(!box)return
    const n=[...box.querySelectorAll('textarea')].filter(t=>t.value.trim()).length
    box.querySelector('small').textContent=n?'已录 '+n+' / '+box.querySelectorAll('textarea').length:'暂无记录，可补录'
    const body={}
    for(const {label,path} of profile.traits)profile.write({体质:body},path,el('[name="'+path+'"]').value)
    const current=profile.branch(body,owner().data.sex)
    for(const suffix of ['intact','lost']){
      const row=box.querySelector('[name="私密档案.virginityNote.'+suffix+'"]').closest('.field')
      row.classList.toggle('edCurrent',current===suffix)
    }
  }
  // 取景器保留一张未保存的原图。离开后按所属人物、资料页和个体编号返回。
  function renderArt(target,name){
    const contents=el('.edContent'),art=el('[data-section="立绘"]')
    if(portrait?.id!==target.id){
      if(illustrations.changed()||illustrations.reading()){
        contents.innerHTML='<p>请先保存或撤销'+esc(portrait.name)+'的立绘调整。</p>'+control('portrait','返回立绘')
        return
      }
      portrait={id:target.id,actor,group,item,name}
      art.innerHTML=group==='随行'?escort.artForm(target,status):illustrations.form(target,'','',status)
    }
    contents.hidden=true
    art.hidden=false
  }
  function render(){
    const contents=el('.edContent'),art=el('[data-section="立绘"]')
    const scroller=el('.edScroll'),nav=el('.edNav'),top=nav.scrollTop
    navigation()
    nav.scrollTop=top
    art.hidden=true
    contents.hidden=false
    const tabs=el('.edAllyTabs')
    tabs.hidden=true
    form.classList.toggle('edZoom',!!zoom)
    form.dataset.group=group
    scroller.scrollTop=0
    if(query||review)results()
    else if(group==='立绘'){
      const p=owner().data
      heading('立绘与取景',p.name)
      renderArt(p,p.name)
    }else{
      const pages=new Map(rows().map(f=>[f.itemId,f.item]))
      const sectionKey=owner().data.id+'/'+group
      if(!pages.has(item))item=lastItem.get(sectionKey)??pages.keys().next().value
      lastItem.set(sectionKey,item)
      const entries=shown(),i=[...pages.keys()].indexOf(item),many=pages.size>1
      const partner=group==='随行'&&!zoom?escort.editItems(owner().data).get(item):null
      const name=(partner&&item==='pet'&&changes.get(actor+'/companion.name')?.value)||pages.get(item)||group
      const title=many?control('items','<span>'+esc(name)+'</span>'+icon('down'),
        directoryLabel('edItem','切换'+group+'条目')+' value="'+esc(item)+'" title="'+esc(name)+'"','edPick'):esc(name)
      const turn=many?'<div class="edTurns">'+tool('prev','prev','上一条',i?'':'disabled')+
        '<span>'+(i+1)+' / '+pages.size+'</span>'+tool('next','right','下一条',i+1===pages.size?'disabled':'')+'</div>':''
      heading(zoom?esc(entries.find(f=>key(f)===zoom).label):title,zoom?place(entries[0]):
        [subject(entries[0]),partner?.类别||pages.get(item)&&group].filter(Boolean).join(' · '),zoom?control('zoom:0','返回条目'):turn)
      if(partner?.id){
        tabs.hidden=false
        el('[data-edit="ally:info"]').setAttribute('aria-pressed',String(!allyArt))
        el('[data-edit="ally:art"]').setAttribute('aria-pressed',String(allyArt))
        if(allyArt){
          renderArt(partner,name)
          return status()
        }
      }
      const fixed=zoom?'':group==='根基'?lockedTraits(owner().data):group==='状态'?fixedConditions(owner().data):''
      contents.innerHTML='<div class="edGrid">'+grid(entries)+fixed+'</div>'+
        (zoom?'':control('restore',icon('rewind')+'还原本页样例','','edRestore'))
      showPrivate(privatePage)
      detailCount()
    }
    status()
  }
  function status(msg=''){
    const n=changes.size+Number(!!illustrations.changed())
    el('#editHelp').textContent=msg||(n?'已修改 '+n+' 项，尚未保存':'仅保存到此浏览器的试阅档')
    el('.edReview').textContent=review?'返回编辑':'核对修改'+(n?' · '+n:'')
    el('.edReview').setAttribute('aria-pressed',String(review))
    el('.edReview').disabled=!n&&!review
  }
  let matches=[]
  function results(){
    const q=query.toLowerCase()
    matches=[]
    if(review)matches=Array.from(changes.values(),x=>x.f)
    else for(const id of owners.keys())for(const f of fields(id)){
      if([f.label,f.item,f.group,subject(f),value(f),original(f)].some(x=>String(x).toLowerCase().includes(q)))matches.push(f)
    }
    heading(review?'核对修改':'搜索结果',review?'保存前可逐项撤回':'共找到 '+num(matches.length)+' 项',review?'':control('return','返回编辑'))
    const picture=review&&illustrations.changed()?control('portrait',esc(portrait.name)+' · 立绘调整'+icon('right')):''
    el('.edContent').innerHTML='<div class="edResults">'+picture+matches.slice(0,limit).map((f,i)=>{
      const s=show(value(f)),at=Math.max(0,s.toLowerCase().indexOf(q)-26)
      const excerpt=review?'<del>'+esc(show(original(f)))+'</del><ins>'+esc(s)+'</ins>':
        isDetail(f)?'<span>私密档案 · 点击查看</span>':
        '<span>'+(at?'…':'')+esc(s.slice(at,at+110))+(s.length>at+110?'…':'')+'</span>'
      return '<div>'+control('jump:'+i,'<small>'+esc(place(f))+'</small><b>'+esc(f.label)+'</b>'+excerpt,'','edMatch')+
        (review?control('revert:'+i,'撤回','','edUndo'):tool('jump:'+i,'right','转到'+esc(f.label)))+'</div>'
    }).join('')+(matches.length>limit?control('more','显示更多'):'')+
      (!picture&&!matches.length?'<p>'+(review?'暂无未保存的修改':'没有匹配的资料，换个词试试。')+'</p>':'')+'</div>'
  }
  function leaveList(){
    el('#edSearch').value=query=zoom=''
    review=false;limit=40
  }
  function go(f){
    const q=query
    leaveList()
    if(!shared.includes(f.group))actor=f.id
    group=f.group;item=f.itemId
    if(group==='随行')allyArt=false
    render()
    const input=el('[data-field="'+shown().indexOf(f)+'"] [data-index]')
    reveal(f)
    input.focus({preventScroll:true})
    input.scrollIntoView({block:'nearest'})
    const pos=input.value.toLowerCase().indexOf(q.toLowerCase())
    if(q&&pos>=0&&input.matches('input[type=text],textarea'))input.setSelectionRange(pos,pos+q.length)
    return input
  }
  function expand(f){
    const prev=el('[name="'+f.path+'"]')
    const {selectionStart,selectionEnd,scrollTop}=prev
    zoom=zoom?'':key(f)
    render()
    const next=el('[name="'+f.path+'"]')
    if(!zoom)reveal(f)
    next.focus({preventScroll:true})
    next.setSelectionRange(selectionStart,selectionEnd)
    next.scrollTop=scrollTop
    if(!zoom)next.scrollIntoView({block:'nearest'})
  }
  function set(f,v){
    if(original(f)===v)changes.delete(key(f))
    else changes.set(key(f),{f,value:v})
  }
  function input(event){
    const field=event.target
    if(field.id==='edSearch'){
      if(event.isComposing)return
      query=field.value.trim();zoom='';review=false;limit=40;render()
      return
    }
    if(!field.hasAttribute('data-index'))return
    const f=shown()[+field.dataset.index]
    const v=f.kind==='elements'?Array.from(el('.selectRoot').querySelectorAll(':checked'),c=>c.value).join(''):
      f.kind==='number'?(Number.isFinite(field.valueAsNumber)?field.valueAsNumber:''):field.value
    set(f,v)
    const wrap=field.closest('.field')
    if(isDetail(f)||isTrait(f))detailCount()
    if(isTrait(f))wrap.querySelector('label').innerHTML=essenceMark(f.label,v!=='已损')+f.label
    wrap.classList.toggle('changed',changes.has(key(f)))
    wrap.querySelector('.edUndo').hidden=!changes.has(key(f))
    field.removeAttribute('aria-invalid')
    status()
  }
  function change({target}){
    if(target.id!=='edSection')return
    group=target.value;item=''
    leaveList();render();el('#'+target.id)?.focus({preventScroll:true})
  }
  function click(e){
    const cmd=e.target.closest('[data-edit]')?.dataset.edit
    if(!cmd)return
    e.stopPropagation()
    const [action,arg]=cmd.split(':')
    if(action==='private')return showPrivate(+arg)
    if(action==='people'||action==='items')return directory(action==='people')
    const list=shown()
    if(action==='jump'){
      const f=matches[+arg]
      if(isDetail(f)&&!fields(f.id).includes(f))return go(fields(f.id).find(x=>x.path==='age.0'))
      return go(f)
    }
    if(action==='more'){limit+=40;results();return}
    if(action==='revert'){
      changes.delete(key(matches[+arg]))
      const top=el('.edScroll').scrollTop
      results();el('.edScroll').scrollTop=top;status()
      return
    }
    if(action==='review'&&!review){leaveList();review=true}
    else if(action==='review'||action==='return')leaveList()
    else if(action==='portrait'){
      leaveList()
      actor=portrait.actor;group=portrait.group;item=portrait.item
      allyArt=group==='随行'
    }
    else if(action==='ally')allyArt=arg==='art'
    else if(action==='section'){leaveList();group=arg;item=''}
    else if(action==='prev'||action==='next'){
      const ids=[...new Set(rows().map(f=>f.itemId))]
      item=ids[ids.indexOf(item)+(action==='prev'?-1:1)]
    }else if(action==='undo'){
      const f=list[+arg]
      changes.delete(key(f))
      return go(f)
    }else if(action==='restore'){
      if(!confirm('把本页字段还原为试阅样例？保存后生效，其他页面的改动会保留。'))return
      for(const f of list)set(f,register.read(owner().seed,f.path))
    }else if(action==='zoom'){
      const f=zoom?list.find(x=>key(x)===zoom):list[+arg]
      return expand(f)
    }
    render()
    if(['next','prev','section'].includes(action))el('[data-edit="'+cmd+'"]')?.focus({preventScroll:true})
  }
  function keydown(e){
    if(e.isComposing)return
    if(e.key==='Escape'&&(query||zoom||review)){
      e.preventDefault()
      if(zoom)return expand(shown().find(f=>key(f)===zoom))
      leaveList();render();el('#edSearch').focus()
    }
    if(e.key==='Enter'&&e.target.tagName==='INPUT'&&e.target.type!=='file'){
      e.preventDefault()
      if(query&&matches.length)go(matches[0])
    }
  }
  function save(){
    const drafts=new Map()
    function error(f,msg){
      go(f).setAttribute('aria-invalid','true')
      status(msg)
      return false
    }
    for(const {f,value} of changes.values()){
      const v=typeof value==='string'?value.trim():value
      if(!register.validate(f,v))return error(f,f.kind==='elements'?'请至少选择一种灵根。':f.kind==='number'?
        f.label+'须在 '+num(f.min)+' 至 '+num(f.max)+' 之间'+(f.step===1?'，请填整数。':'，最多两位小数。'):f.label+'不能为空。')
      if(!drafts.has(f.id))drafts.set(f.id,structuredClone(owners.get(f.id).data))
      register.write(drafts.get(f.id),f.path,v)
    }
    for(const [id,data] of drafts){
      if(data.age?.[0]<18&&[...changes.values()].some(({f})=>f.id===id&&isDetail(f)))
        return error(fields(id).find(f=>f.path==='age.0'),'请核对年龄，或撤回此人的私密档案修改。')
      const issue=register.check(data)
      if(issue)return error(fields(id).find(f=>f.path===issue[0]),issue[1])
    }
    if(!drafts.size)return ''
    try{
      const msg=register.saveMany(drafts)
      if(changes.has('su/elements'))view.trial=''
      return msg
    }catch(e){status(e.message);return false}
  }
  function release(){
    form=owners=index=changes=lastItem=portrait=null;matches=[]
  }
  return {open,dirty,release,save}
})()
