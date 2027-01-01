// 仅管理人物志的临时选择。读取未转义的投影，不从按钮文字或列表顺序反推存档 ID。
const folioDelete=(()=>{
  const types={npc:'人物',item:'物品',equip:'装备',puppet:'傀儡',beast:'灵兽'}
  const escape=escapeText
  const title='批量删除人物与持有物'
  function entry(){
    if(!port.deletion||historical()||model.battle)return ''
    return '<button type="button" class="trashOpen" aria-label="'+title+'" title="'+title+'" aria-haspopup="dialog">'+
      icon('trash')+'<b>批量删除</b></button>'
  }
  function records(actor){
    const hero=model.people.find(p=>p.actor==='player')
    const list=[]
    function add(kind,id,name,sub,art='',count=1){
      if(typeof id!=='string'||!id||!Number.isSafeInteger(count)||count<1)return
      const target=kind==='npc'?{kind,id}:{kind,id,ownerId:'player'}
      list.push({target,name,sub:sub.filter(Boolean).join(' · '),art,count,index:list.length})
    }
    for(const p of model.people)if(p.id!=='su'&&p.actor!=='player'){
      add('npc',p.actor,p.name,[p.actor===actor?'当前查看':'',p.present?'在场':'',p.partner?'道侣':'',p.rank,p.title?.split('\n')[0]],icon('背景'))
    }
    for(const row of hero.bag){
      const [type,name,count,,,,x]=row
      if(x?.id)add('item',x.id,name,[type,row[4]],goodsArt(row),count)
    }
    const equipment=(x,slot)=>{
      if(x?.id)add('equip',x.id,x.名称,[slot?'已穿戴 · '+slot:'未穿戴',x.品质&&x.品质+'品','完整度 '+x.完整度+'%'],
        RemakeIcons.icon(x,{kind:'装备',type:x.位置}))
    }
    for(const row of hero.gear)equipment(row[5],row[0])
    for(const x of hero.spares)equipment(x)
    for(const u of hero.entourage){
      const cfg=hero.出战配置
      const field=cfg?.类别===u.类别&&cfg.名称===u.名称
      // 名称为持有表原始键。别名仅用于显示，集群按整条持有记录处理。
      add(u.类别==='灵兽'?'beast':'puppet',u.名称,u.别名,
        [field?'已出战':'',u.别名!==u.名称?u.名称:u.原型,u.rank,u.数量>1?'整组 × '+u.数量:''],
        RemakeIcons.icon(u,{kind:u.类别,name:u.名称,prototypeName:u.原型,element:u.五行,rank:u.品质}))
    }
    const groups=new Map()
    for(const r of list){
      const key=JSON.stringify([r.target.kind,r.name])
      if(!groups.has(key))groups.set(key,[])
      groups.get(key).push(r)
    }
    for(const set of groups.values())if(set.length>1)set.forEach((r,i)=>{r.suffix='（'+(i+1)+'）';r.name+=r.suffix})
    return list
  }

  // 在编辑弹窗上再开独立的原生模态框，不借用校录表单，不在删除时一并保存草稿。
  function bind(editor,person,preferred,dirty){
    const trigger=editor.querySelector('.trashOpen')
    if(!trigger)return
    const reason=()=>port.deletion.reason()||(pending?'请等当前修改保存完成。':'')
    const update=()=>{
      const problem=reason()
      trigger.disabled=!!problem
      trigger.title=problem||title
    }
    update()
    const timer=setInterval(()=>{
      if(!editor.open||!trigger.isConnected)return clearInterval(timer)
      if(!document.hidden&&!document.querySelector('#folioDelete'))update()
    },350)
    trigger.onclick=e=>{
      e.stopPropagation()
      const problem=reason()||(dirty()?'请先保存或撤销编辑，再批量删除。':'')
      if(problem)return notifyError(Error(problem))
      const section=editor.querySelector('.sections [aria-pressed=true]')?.textContent||preferred
      const tab=person.id!=='su'?'npc':section==='装备'?'equip':section==='随行'?'beast':'item'
      open(trigger,tab,reason,person.actor)
    }
  }
  function open(trigger,tab,reason,actor){
    const list=records(actor)
    const picked=new Map()
    if(tab==='beast'&&!list.some(r=>r.target.kind===tab))tab='puppet'
    const restore=port.expandAtlas()
    const dlg=document.createElement('dialog')
    dlg.id='folioDelete'
    dlg.setAttribute('aria-labelledby','deleteTitle')
    document.body.append(dlg)
    const find=s=>dlg.querySelector(s)
    const action=(key,text,style='')=>'<button type="button" class="'+style+'" data-delete="'+key+'">'+text+'</button>'
    dlg.innerHTML='<header><h2 id="deleteTitle">批量删除</h2><span role="status" class="picked"></span>'+
      '<button type="button" class="small" data-delete="close" title="关闭" aria-label="关闭批量删除">'+icon('close')+'</button></header>'+
      '<section class="choose"><nav aria-label="删除类别">'+Object.entries(types).map(([k,v])=>
        '<button type="button" data-type="'+k+'">'+v+'</button>').join('')+'</nav>'+
      '<div class="tools"><label>'+icon('search')+'<input type="search" name="findDeletion" placeholder="搜索名称…" aria-label="搜索本类名称" autocomplete="off"></label>'+
      action('select','全选本类')+action('clear','清空选择')+'</div></section>'+
      '<section class="deleteBody" aria-label="删除对象" tabindex="0"></section>'+
      '<p class="error" role="alert" hidden></p><footer></footer>'
    const body=find('.deleteBody'),search=find('[type=search]'),footer=find('footer'),warn=find('.error')
    let page='choose',shown=[],ticket=0,review,checking=false,committing=false,invalid='',lastScroll=0
    const button=k=>find('[data-delete="'+k+'"]')
    const message=text=>{warn.hidden=!text;warn.textContent=text||''}
    const total=(r,v)=>v.all?r.count:Number(v.amount)
    const valid=(r,v)=>v.all||(/^[1-9]\d*$/.test(v.amount)&&Number(v.amount)<=r.count)
    const resetPlan=()=>{review=null;ticket++}
    function sync(){
      const n=picked.size
      find('.picked').textContent='已选 '+n+' 项'
      const bad=[...picked].find(([r,v])=>!valid(r,v))
      const next=button('next'),commit=button('commit')
      if(next){
        next.disabled=!n||!!bad||!!invalid||checking||page!=='choose'
        next.textContent=checking?'等待核对…':'核对清单'
      }
      if(commit)commit.disabled=committing||!!invalid||!review?.allowed||find('.accept input')?.checked===false
      button('clear').disabled=!n
      const all=shown.length&&shown.every(r=>picked.has(r))
      button('select').textContent=(all?'取消':'全选')+(search.value.trim()?'匹配':'本类')
      button('select').disabled=!shown.length
      if(invalid){message(invalid);button('cancel').textContent='关闭'}
      else if(bad)message(bad[0].name+'的数量须为 1 到 '+bad[0].count+' 的整数。')
      else if(page==='choose')message('')
    }
    function toggle(r,on){
      if(on&&!picked.has(r))picked.set(r,{amount:'1',all:r.count===1})
      if(!on)picked.delete(r)
    }
    function amount(r){
      if(r.target.kind!=='item'||r.count===1)return ''
      const v=picked.get(r)
      return '<div class="amount" '+(v?'':'hidden')+'><label>删除数量<input type="number" name="quantity-'+r.index+'" aria-label="'+
        escape(r.name)+'的删除数量" min="1" max="'+r.count+'" step="1" inputmode="numeric" autocomplete="off" value="'+
        escape(v?.all?r.count:v?.amount??'1')+'" '+(v?.all?'disabled':'')+'></label><label><input type="checkbox" data-all aria-label="全部删除'+
        escape(r.name)+'" '+(v?.all?'checked':'')+'>全部</label></div>'
    }
    function paint(){
      find('#deleteTitle').textContent=tab==='npc'?'删除人物':'删除主角'+types[tab]
      for(const b of dlg.querySelectorAll('[data-type]'))b.setAttribute('aria-pressed',String(b.dataset.type===tab))
      const query=search.value.trim().toLowerCase()
      shown=list.filter(r=>r.target.kind===tab&&r.name.toLowerCase().includes(query))
      body.innerHTML=shown.map(r=>'<div class="deleteRow" data-row="'+r.index+'"><label class="pick">'+
        '<input type="checkbox" data-pick '+(picked.has(r)?'checked':'')+'><span class="stamp" aria-hidden="true">'+r.art+'</span>'+
        '<span class="deleteName"><b>'+escape(r.name)+'</b><small>'+escape(r.sub)+'</small></span>'+
        (tab==='item'?'<strong>× '+num(r.count)+'</strong>':'')+'</label>'+amount(r)+'</div>').join('')||
        '<p class="nothing">'+(query?'没有匹配的名称。':'暂无可删除的'+types[tab]+'。')+'</p>'
      sync()
    }
    function choose(){
      resetPlan()
      page='choose'
      find('.choose').hidden=false
      footer.innerHTML=action('cancel','取消')+action('next','核对清单','primary')
      paint()
      body.scrollTop=lastScroll
    }
    function leave(){
      if(committing||!dlg.isConnected)return
      resetPlan()
      clearInterval(timer)
      dlg.close()
      dlg.remove()
      restore()
      if(trigger.isConnected)trigger.focus({preventScroll:true})
    }
    const stop=()=>{
      const problem=reason()
      if(problem&&!invalid){
        invalid=problem
        resetPlan()
        sync()
      }
      return invalid
    }
    // 预览与提交本身会占用宿主回合锁，等待期由接口在返回后核对候选。
    const timer=setInterval(()=>{if(!committing&&!checking&&!invalid)stop()},300)
    const cancel=()=>{
      if(committing)return
      if(page==='choose'||invalid)return leave()
      choose()
      button(checking?'cancel':'next').focus()
    }
    function target(r,v){
      if(r.target.kind!=='item')return {...r.target}
      return {...r.target,...(total(r,v)===r.count?{all:true}:{quantity:total(r,v)})}
    }
    async function preview(){
      if(page!=='choose'||checking||stop()||!picked.size||[...picked].some(([r,v])=>!valid(r,v)))return
      const targets=[...picked].map(([r,v])=>target(r,v))
      const request=++ticket
      lastScroll=body.scrollTop
      page='preview'
      checking=true
      find('#deleteTitle').textContent='核对删除'
      find('.choose').hidden=true
      body.innerHTML='<p class="nothing" role="status">正在核对删除范围…</p>'
      footer.innerHTML=action('cancel','返回选择')
      button('cancel').focus()
      try{
        const plan=await port.deletion.preview(targets).finally(()=>{
          checking=false
          if(request!==ticket&&dlg.isConnected)sync()
        })
        if(request!==ticket||!dlg.isConnected||stop())return
        review=reviewPlan(plan,targets,[...picked].map(([r,v])=>({...r,quantity:total(r,v)})))
        page='confirm'
        body.innerHTML=review.html
        body.scrollTop=0
        footer.innerHTML=action('cancel','返回选择')+action('commit','确认删除','primary')
        sync()
        button('cancel').focus()
      }catch(e){
        if(request!==ticket||!dlg.isConnected)return
        choose()
        message(e.message||'无法核对删除范围。')
        button('next').focus()
      }
    }
    async function submit(){
      if(committing||page!=='confirm'||stop()||!review?.allowed||button('commit').disabled)return
      committing=true
      button('commit').textContent='保存中…'
      for(const b of dlg.querySelectorAll('button,input'))b.disabled=true
      try{
        await port.deletion.submit(review.targets,review.planHash)
        committing=false
        leave()
      }catch(e){
        committing=false
        for(const b of dlg.querySelectorAll('button,input'))b.disabled=false
        resetPlan()
        message(e.message||'删除未完成，请重新核对。')
        sync()
        button('cancel').focus()
      }
    }
    dlg.oncancel=e=>{e.preventDefault();cancel()}
    dlg.onkeydown=e=>e.stopPropagation()
    dlg.onclick=e=>{
      e.stopPropagation()
      const b=e.target.closest('button')
      if(!b||b.disabled||committing)return
      if(b.dataset.type&&page==='choose'){
        tab=b.dataset.type
        search.value=''
        paint()
        body.scrollTop=0
        return
      }
      switch(b.dataset.delete){
        case 'close':return leave()
        case 'cancel':return cancel()
        case 'clear':picked.clear();return paint()
        case 'select':{
          const on=shown.some(r=>!picked.has(r))
          for(const r of shown)toggle(r,on)
          return paint()
        }
        case 'next':return preview()
        case 'commit':return submit()
      }
    }
    dlg.oninput=e=>{
      if(page==='confirm')return sync()
      if(page!=='choose')return
      const input=e.target
      if(input===search){paint();body.scrollTop=0;return}
      const row=input.closest('[data-row]')
      if(!row)return
      const r=list[row.dataset.row]
      if(input.hasAttribute('data-pick')){
        toggle(r,input.checked)
        const options=row.querySelector('.amount')
        if(options){
          options.outerHTML=amount(r)
          if(input.checked)row.scrollIntoView({block:'nearest',container:'nearest'})
        }
      }else{
        const num=row.querySelector('[type=number]'),v=picked.get(r)
        if(!v)return
        if(input.hasAttribute('data-all')){
          v.all=input.checked
          num.disabled=v.all
          num.value=v.all?String(r.count):v.amount
        }else v.amount=num.value
        num.setAttribute('aria-invalid',String(!valid(r,v)))
      }
      sync()
    }
    choose()
    dlg.showModal()
    find('[data-type="'+tab+'"]').focus({preventScroll:true})
  }

  // 只在预览结果完整时开放一次确认。错误或失效后保留原选择供重新核对。
  function reviewPlan(plan,targets,rows){
    const messages=(heading,lines,css='')=>lines?.length?'<h3 class="'+css+'">'+heading+'</h3>'+
      lines.map(t=>'<p class="'+css+'">'+escape(t)+'</p>').join(''):''
    if(plan?.blockers?.length){
      const html=messages('本批无法删除',plan.blockers,'danger')+
        messages('本次选择',rows.map(r=>types[r.target.kind]+' · '+r.name+' × '+num(r.quantity)))+
        '<p>未删除任何内容。请返回调整选择，再核对整批清单。</p>'
      return {html,allowed:false}
    }
    const entries=plan?.entries??plan?.targets
    if(!plan?.ok||!plan.canDelete||!plan.planHash||!Array.isArray(entries)||entries.length!==rows.length)
      throw Error(plan?.error||plan?.message||'未收到完整的删除清单，请重新核对。')
    const key=t=>JSON.stringify([t.kind,t.id])
    const byTarget=new Map(entries.map(o=>[key(o),o]))
    const lines=rows.map(r=>{
      const x=byTarget.get(key(r.target))
      if(!x||x.quantity!==r.quantity||x.before!==r.count||x.after!==x.before-x.quantity||
          (x.kind!=='npc'&&x.ownerId!=='player'))throw Error('预览与所选对象或数量不一致，请重新打开人物志。')
      const name=x.label||x.name
      if(!name)throw Error('删除清单缺少对象名称，请重新核对。')
      const desc=[x.kind==='npc'?'人物':'主角'+types[x.kind],r.sub,x.kind==='item'?'余 '+num(x.after):''].filter(Boolean)
      return '<li><div class="deleteName"><b>'+escape(name+(r.suffix||''))+'</b><small>'+
        escape(desc.join(' · '))+'</small></div><strong>× '+num(x.quantity)+'</strong></li>'
    }).join('')
    const npc=rows.some(r=>r.target.kind==='npc')
    const note=npc?'<p>本局将彻底忘记所选人物的动态资料，包括生死记录。不留隐藏档，也不会按姓名屏蔽。旧正文和记忆会保留。世界书人物和曾经死亡的人物今后都可能重新生成。</p>':''
    const items=rows.some(r=>r.target.kind==='item'||r.target.kind==='equip')?
      '<p>只移除所选持有物，不会全局删除物品和装备定义，不影响其他持有人。</p>':''
    const risk=npc?'<label class="accept"><input type="checkbox">我接受今后剧情可能与旧记录不一致。</label>':''
    const html='<ul>'+lines+'</ul>'+messages('同时解除',plan.unbind)+messages('请留意',plan.risks,'danger')+note+items+
      '<p>不调用 AI，不消耗游戏时间，不发奖励，也不生成剧情。</p>'+risk
    return {html,targets,planHash:plan.planHash,allowed:true}
  }
  return {entry,bind}
})()
