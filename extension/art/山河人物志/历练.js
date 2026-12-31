// 与正文契书共用取样。只抽取当楼可见的原约，结案簿只保留原名和结果。
const questBook=(()=>{
  function sample(samples,earlier,crowd){
    const byId=new Map(samples.map(s=>[s.id,s.events]))
    const active=[],closed=[{title:'护送药材',status:'已结清'}]
    function add(id,op,node){
      const e=byId.get(id)?.find(row=>row.op===op)
      if(e)active.push({id,node,...e.terms,art:e.art,private:!!e.avatar})
    }
    const gate='loc_fj_04_001'
    add('bridge',earlier?'推进':'达成',gate)
    add('many','接取',gate)
    add('private','接取',gate)
    add('favor','接取')
    if(crowd)add('long','推进')
    for(const id of earlier?['fail']:['fail','expired']){
      const t=byId.get(id)?.[0]?.terms
      if(t)closed.push({title:t.title,status:t.status})
    }
    return {active,closed}
  }
  const source=()=>sample(window.QuestSamples,historical()||view.scene==='fight',view.crowd)
  const data=()=>{
    const {active,closed}=source(),journal=register.current('su').data.journal
    return {active:active.map(q=>({...q,...journal.quests[q.id]})),closed:journal.closed}
  }
  const selected=active=>active.find(q=>q.id===view.quest)??active[0]
  const status=q=>q.status==='待结算'?'待交差':q.status
  const grade=a=>[a.def.大境界,a.def.品质&&a.def.品质+'品'].filter(Boolean).join(' · ')
  const art=(a,size)=>RemakeIcons.icon(a.def,{kind:a.kind,name:a.name,size})
  const count=a=>a.qty>1?'<span class="qQty"> ×'+num(a.qty)+'</span>':''
  function contents(q,role){
    const all=q.art.filter(a=>a.role===role)
    if(!all.length)return ''
    const many=all.length>3
    const objects=all.slice(0,3).map(a=>{
      const sub=role==='reward'&&grade(a)
      return '<span class="qItem">'+art(a,many||role==='submit'?27:38)+
        (many?'':'<span>'+esc(a.name)+count(a)+(sub?'<small>'+esc(sub)+'</small>':'')+'</span>')+'</span>'
    }).join('')
    const label=(role==='submit'?'交物':'奖品')+'明细，共 '+all.length+' 项'
    return button('quest:'+role,objects+(many?'<span>共 '+all.length+' 项</span>':'')+icon('right'),
      'aria-haspopup="dialog" title="'+label+'"'+(many?' aria-label="'+label+'"':''),'qItems'+(many?' qMany':''))
  }
  function inspect(q,role){
    const dialog=document.createElement('dialog')
    dialog.className='qLedger'
    dialog.setAttribute('aria-labelledby','qLedgerTitle')
    const items=q.art.filter(a=>a.role===role)
    dialog.innerHTML='<header><h2 id="qLedgerTitle">'+esc(q.title)+' · '+(role==='submit'?'交物':'奖品')+'</h2>'+
      '<form method="dialog"><button autofocus aria-label="关闭明细">'+icon('close')+'</button></form></header>'+
      '<div tabindex="0">'+items.map(a=>'<article>'+art(a,44)+'<div><h3>'+esc(a.name)+' ×'+num(a.qty)+
        ' <small>'+esc([a.def.类型,grade(a)].filter(Boolean).join(' · '))+'</small></h3>'+
        (a.def.描述?'<p>'+esc(a.def.描述)+'</p>':'')+'</div></article>').join('')+'</div>'
    dialog.addEventListener('close',()=>dialog.remove(),{once:true})
    document.body.append(dialog)
    dialog.showModal()
  }
  function contract(q){
    if(!q)return '<p class="qEmpty">暂无未结委托</p>'
    const line=(symbol,label,body,cls='')=>body?'<div class="'+cls+'"><dt>'+icon(symbol)+label+'</dt><dd>'+body+'</dd></div>':''
    const pin=q.node?button('quest:map',icon('pin')+'查看交付地','aria-haspopup="dialog"','qPin'):''
    const ready=q.status==='待结算'
    const funds=q.currency?'<span class="qItem qFunds">'+RemakeIcons.icon(null,{kind:'灵石',type:'灵石',size:38})+
      '<span>灵石<small>'+num(q.currency)+'</small></span></span>':''
    return '<article class="qContract" tabindex="0" aria-labelledby="qTitle"><header>'+
      '<div><p>'+icon(q.private?'在场':'hill')+esc(q.issuer)+'</p><h2 id="qTitle">'+esc(q.title)+'</h2></div>'+
      '<span class="qSeal'+(ready?' qReady':'')+'">'+esc(status(q))+'</span></header>'+
      '<dl>'+line('level','目标',esc(q.goal))+line('背景','进展',esc(q.progress),'qProgress')+
      line('历练','交差',esc(q.delivery)+pin)+line('分杂物','交物',contents(q,'submit'))+
      line('date','期限',esc(q.deadline)||'不限时日',q.deadline?'qDeadline':'')+'</dl>'+
      '<footer><h3>约定报酬</h3><div>'+funds+contents(q,'reward')+
      (q.favor?'<p>'+esc(q.favor)+'</p>':'')+'</div></footer></article>'
  }
  function archive(closed){
    return '<div class="qArchive" tabindex="0" aria-label="委托结案簿">'+
      (closed.map(q=>'<div>'+icon('历练')+'<h3>'+esc(q.title)+'</h3><span class="qSeal" data-result="'+
        esc(q.status)+'">'+esc(q.status)+'</span></div>').join('')||'<p class="qEmpty">暂无已结委托</p>')+'</div>'
  }
  function page(){
    const {active,closed}=data(),current=selected(active)
    if(view.quest&&!active.some(q=>q.id===view.quest))view.quest=''
    const controls='<div class="qTabs">'+button('quest:active','未结 <span>'+active.length+'</span>',isOn(!view.questClosed))+
      button('quest:closed','已结案 <span>'+closed.length+'</span>',isOn(view.questClosed))+'</div>'
    const entries=active.map(q=>button('quest:'+q.id,
      '<i aria-hidden="true" class="qScene qScene-'+q.id+'"></i><span>'+esc(q.title)+
      '<small>'+esc(status(q))+(q.deadline?' · <span>'+esc(q.deadline.match(/\d+月\d+日/)?.[0]||q.deadline)+'止</span>':'')+'</small></span>',
      isOn(q===current),'qEntry'+(q.status==='待结算'?' qReady':''))).join('')
    const select=active.length?'<label class="qChoose"><select id="questSelect" aria-label="切换委托">'+
      active.map(q=>'<option value="'+q.id+'"'+(q===current?' selected':'')+'>'+esc(q.title)+'</option>').join('')+
      '</select>'+icon('down')+'</label>':''
    return '<div class="questBook"><nav aria-label="历练目录">'+controls+
      (view.questClosed?'<div class="qCover"><h2>结案簿</h2></div>':'<div class="qEntries">'+entries+'</div>'+select)+
      '</nav>'+(view.questClosed?archive(closed):contract(current))+'</div>'
  }
  function activate(arg,narrow=false){
    const {active}=data(),q=selected(active)
    if(arg==='active'||arg==='closed'){
      view.questClosed=arg==='closed'
      draw('quest:'+arg,view.questClosed?'委托结案簿':'未结委托')
    }else if(arg==='map'&&q?.node)worldAtlas.open(q.node)
    else if(q&&(arg==='submit'||arg==='reward'))inspect(q,arg)
    else if(active.some(row=>row.id===arg)){
      view.quest=arg
      draw(narrow?'':'quest:'+arg,selected(active).title)
      if(narrow)$('#questSelect').focus({preventScroll:true})
      else $('.qEntry[aria-pressed=true]')?.scrollIntoView({block:'nearest',container:'nearest'})
    }
  }
  return {source,page,activate}
})()
