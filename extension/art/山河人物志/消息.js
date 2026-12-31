// 传闻沿用坊间传闻图册，来讯只读同一候选已经送达的主线。消息页不写入存档。
const newsView=(()=>{
  const kinds=['全部','联络','传闻'],size=4
  const subjects=['灵气潮汐','航路异闻','妖兽异动','素材奇遇','民间悬赏','坊市集会','秘境传闻','通缉逃犯','宝物现世','古迹奇谭','市井见闻']
  const clean=x=>typeof x==='string'?x.trim():''
  function stamp(t){
    // 与修仙历的时辰、月长一致，只比较先后，不以本机日期推算流传期。
    const hour=[...'子丑寅卯辰巳午未申酉戌亥'].findIndex(k=>t?.时辰===k+'时')
    if(hour<0||![t.年,t.月,t.日,t.秒].every(Number.isSafeInteger)||t.年<1||t.月<1||t.月>12||
      t.日<1||t.日>[31,28,31,30,31,30,31,31,30,31,30,31][t.月-1]||t.秒<0||t.秒>=7200)return NaN
    return (((t.年*12+t.月)*32+t.日)*12+hour)*7200+t.秒
  }
  function rows(save,list=[],story=''){
    const delivered=save?.联络?.上轮
    const refs=Array.isArray(delivered)?delivered.filter(x=>x?.人物ID&&clean(x.称呼)&&clean(x.渠道)):[]
    const prefix=x=>'【'+x.称呼+' · '+x.渠道+'】'
    const lines=clean(story).split(/\r?\n/)
    const contacts=refs.map(x=>{
      const label=prefix(x),found=lines.filter(line=>line.startsWith(label))
      // 不从上一条相似的称呼或私下切镜猜原文。重复、缺正文时只列通知。
      const line=found.length===1&&refs.filter(r=>prefix(r)===label).length===1?found[0].slice(label.length).trim():''
      const channel=x.渠道
      const people=list.filter(p=>p.id===x.人物ID)
      return {id:'contact-'+x.人物ID,group:'联络',title:x.称呼,topic:channel,
        person:people.length===1?people[0].id:'',body:line.length<=600&&!/[<>]/.test(line)?line:''}
    })
    const now=stamp(save?.时间),pool=save?.传闻?.条目
    const reports=(Array.isArray(pool)?pool:[]).filter(r=>r?.heardByPlayer===true&&
      ['流传中','已解决'].includes(r.status)&&stamp(r.published)<=now&&now<stamp(r.expires)&&clean(r.text))
      .sort((a,b)=>stamp(b.published)-stamp(a.published))
      .map(r=>{
        const origin=clean(r.originName),title=clean(r.title),prefix=origin+'·'+title+'。'
        const text=clean(r.text),date=r.published
        return {id:'rumor-'+r.id,group:'传闻',title:title||'坊间传闻',topic:clean(r.kind),
          body:origin&&title&&text.startsWith(prefix)?text.slice(prefix.length).trim():text,
          origin,originNodeId:clean(r.originNodeId),scope:clean(r.spreadScope),solved:r.status==='已解决',
          published:date.年+'年'+date.月+'月'+date.日+'日'}
      })
    return contacts.concat(reports)
  }
  function restore(params){
    const old=params.get('world'),group=params.get('newsKind')
    const legacy=['传闻','联络'].includes(old)
    const previous=old==='传闻'?[['pine','rumor-pine'],['market','rumor-market']]:
      old==='联络'?[['letter0','contact-ji'],['letter1','contact-xu']]:[]
    const item=previous.find(([note])=>note===params.get('note'))?.[1]
    return {...(legacy&&{world:'消息'}),newsKind:legacy?old:kinds.includes(group)?group:'全部',
      newsQuery:(params.get('newsQuery')||'').slice(0,48),newsId:(params.get('newsId')||item||'').slice(0,128)}
  }
  // 原文只在当前页面使用。回复草稿留在内存，不写到书签或同名人物身上。
  const drafts=new Map()
  let all=[],cast=[],visible=[],active,first,editing=''
  const readonly=()=>historical()||view.scene==='fight'
  const sender=x=>x.person&&cast.find(p=>p.id===x.person)
  const reference=x=>[view.scene,x.id,x.topic,x.body].join('\n')
  function filter(){
    const q=view.newsQuery.trim().toLowerCase()
    visible=all.filter(x=>(view.newsKind==='全部'||view.newsKind===x.group)&&
      [x.title,x.topic,x.origin,x.body,x.scope,x.solved?'已解决':''].some(s=>s?.toLowerCase().includes(q)))
    const index=Math.max(0,visible.findIndex(x=>x.id===view.newsId))
    first=index-index%size
    active=visible[index]
    if(view.newsId&&view.newsId!==active?.id)view.newsId=''
  }
  function page(list,save,story){
    const local=save===undefined
    if(local)({save,story}=newsSample(list,view))
    cast=list
    all=rows(save,list,story)
    if(local&&list[0]?.newsNotes){
      const notes=list[0].newsNotes
      all=all.map(x=>({...x,...notes[x.id]}))
    }
    const choices=kinds.map(k=>button('newsKind:'+k,k+'<small>'+(k==='全部'?all.length:all.filter(x=>x.group===k).length)+'</small>',isOn(view.newsKind===k))).join('')
    return '<section class="newsDesk" aria-label="传闻与联络">'+
      '<div class="newsTools"><nav class="choices" aria-label="消息分类">'+choices+'</nav>'+
      '<label class="search">'+icon('search')+'<input id="newsSearch" type="search" name="newsSearch" autocomplete="off" maxlength="48" aria-label="搜索消息" placeholder="搜索消息…" value="'+esc(view.newsQuery)+'"></label></div>'+
      '<div class="newsBody">'+body()+'</div></section>'
  }
  function miniature(x){
    const i=subjects.indexOf(x.topic),n=i<0?11:i
    return '<span class="newsMini" aria-hidden="true" style="--nx:'+n%3*50+'%;--ny:'+Math.floor(n/3)*100/3+'%"></span>'
  }
  function entry(x,i){
    const p=sender(x),art=x.group==='传闻'?miniature(x):p?avatar(p):icon('联络')
    const subtitle=x.origin||x.topic
    const status=x.solved?'<em>已解</em>':''
    return button('newsPick:'+i,'<span class="newsThumb">'+art+'</span><span class="newsTitle"><b>'+esc(x.title)+'</b><small>'+esc(subtitle)+'</small></span>'+status,
      isOn(x===active)+' aria-controls="newsSheet"','newsEntry')
  }
  function pager(){
    if(visible.length<=size)return ''
    const end=first+size>=visible.length
    return '<nav class="newsPager" aria-label="消息翻页">'+
      smallButton('newsPage:prev','right','上一页',first?'':'disabled')+
      '<span>'+(first/size+1)+' / '+Math.ceil(visible.length/size)+'</span>'+
      smallButton('newsPage:next','right','下一页',end?'disabled':'')+'</nav>'
  }
  function empty(){
    const text=view.newsQuery?'没有找到相符的消息。':
      view.newsKind==='联络'?'本楼没有送达的来讯。':view.newsKind==='传闻'?'眼下没有听过的传闻。':'尚无来讯或传闻。'
    return '<div class="newsEmpty"><span class="newsBird" aria-hidden="true"></span><p role="status">'+text+'</p>'+
      (view.newsQuery?button('newsClear','清空搜索'):'')+'</div>'
  }
  function body(){
    filter()
    if(!active)return empty()
    return '<div class="newsIndex"><nav aria-label="消息目录">'+visible.slice(first,first+size).map((x,i)=>entry(x,first+i)).join('')+'</nav>'+pager()+'</div>'+
      '<article id="newsSheet" aria-live="polite" aria-atomic="true">'+detail(active)+'</article>'
  }
  function intent(x){
    if(readonly())return
    if(x.group==='传闻'){
      if(!x.solved)return ['打听','我想打听'+(x.origin?'从'+x.origin+'传来的':'')+'「'+x.title+'」一事。']
    }else if(x.topic==='青鸟信驿')return ['取信','我想去青鸟信驿领取'+x.title+'寄来的信。']
    else if(x.topic==='亲访'){
      if(/候见|等候|等你/.test(x.body))return ['应见','我去迎一迎正在等候的'+x.title+'。']
      return ['询问','我想问问'+x.title+'来访时留下了什么话。']
    }else return ['回讯']
  }
  function detail(x){
    const rumor=x.group==='传闻',p=sender(x),option=intent(x)
    const status=rumor?(x.solved?'已解决':'待查证'):x.topic==='青鸟信驿'?'待领取':x.topic==='亲访'?'来访通知':'已送达'
    const sign=rumor?'传闻':x.topic==='青鸟信驿'?'信驿':x.topic==='亲访'?'来访':'来讯'
    const art=rumor?miniature(x):'<span class="newsBird" aria-hidden="true"></span>'
    // 校录器已转义人物展示字段。MVU 引用和正文在此单独转义。
    const meta=rumor?[esc(x.topic),x.scope&&esc(x.scope)+'流传']:[esc(p?.relation),esc(x.topic)]
    const line=meta.filter(Boolean).join('　')
    const origin=rumor?esc(x.origin):p?.title
    let links=''
    if(p&&/^[\w-]+$/.test(p.id))links+=button('visit:'+p.id,icon('详情')+'人物')
    if(rumor&&(x.originNodeId||x.origin)&&typeof worldAtlas!=='undefined')links+=button('newsAction:atlas',icon('舆图')+'舆图')
    if(option)links+=button('newsAction:act',option[0],option[1]?'':'aria-expanded="false" aria-controls="newsCompose"','newsMain')
    const foot=historical()?'本楼只供回看':view.scene==='fight'?'交锋后再处理':''
    if(option&&!option[1]&&editing===reference(x))queueMicrotask(()=>{
      if(active===x&&view.world==='消息')compose(true,false)
    })
    return '<div class="newsStory" tabindex="0" role="region" aria-label="消息正文">'+
      '<header><span class="newsSeal">'+sign+'</span><div><h3>'+esc(x.title)+'</h3><span>'+line+'</span></div>'+art+'</header>'+
      '<p>'+esc(x.body||'来讯内容请查看本楼正文。')+'</p>'+
      '<div class="newsSource">'+(origin?'<span>'+(rumor?icon('pin'):'')+origin+'</span>':'')+
      (x.published?'<time>'+esc(x.published)+'</time>':'')+'</div></div>'+
      '<footer><span class="newsState">'+status+'</span>'+(foot?'<small>'+foot+'</small>':'')+links+'</footer>'+
      (option&&!option[1]?'<div id="newsCompose" hidden></div>':'')
  }
  function compose(open,focus=true){
    const el=book.querySelector('#newsCompose')
    if(!el)return
    const control=book.querySelector('[data-key="newsAction:act"]')
    control.setAttribute('aria-expanded',String(open))
    el.hidden=!open
    editing=open?reference(active):''
    if(!open){el.replaceChildren();control.focus({preventScroll:true});return}
    const key=reference(active)
    el.innerHTML='<label for="newsText">回讯给'+esc(active.title)+'</label>'+
      '<textarea id="newsText" name="newsText" rows="4" maxlength="300" placeholder="写下想说的话…">'+esc(drafts.get(key)||'')+'</textarea>'+
      '<div>'+button('newsAction:cancel','取消')+button('newsAction:fill','填入','','newsMain')+'</div>'
    const input=el.querySelector('textarea')
    input.oninput=()=>{drafts.set(key,input.value);input.setCustomValidity('')}
    input.onkeydown=e=>{if(e.key==='Escape'&&!e.isComposing){e.preventDefault();compose(false)}}
    if(focus)input.focus()
  }
  function search(value){
    view.newsQuery=value.slice(0,48)
    view.newsId=''
    book.querySelector('.newsBody').innerHTML=body()
    $('#notice').textContent='找到 '+visible.length+' 条消息'
    reflect()
  }
  function activate(action,arg){
    if(view.world!=='消息'||view.fold)return
    if(action==='newsKind'&&kinds.includes(arg)){
      view.newsKind=arg;view.newsId=''
      draw('newsKind:'+arg)
    }else if(action==='newsClear'){
      const input=book.querySelector('#newsSearch')
      input.value='';search('');input.focus()
    }else if(action==='newsPick'||action==='newsPage'){
      const i=action==='newsPick'?Number(arg):first+(arg==='prev'?-size:size)
      if(!visible[i])return
      view.newsId=visible[i].id
      draw('newsPick:'+i)
    }else if(action==='newsAction'&&active){
      if(arg==='atlas'&&typeof worldAtlas!=='undefined'){worldAtlas.open(active.originNodeId||active.origin);return}
      const option=intent(active)
      if(!option)return
      if(arg==='act'){
        if(option[1])fillActionDraft(option[1])
        else compose(true)
      }else if(arg==='cancel')compose(false)
      else if(arg==='fill'&&!option[1]){
        const input=book.querySelector('#newsText')
        if(!input)return
        const message=input.value.trim()
        if(!message){input.setCustomValidity('请先写下回讯。');input.reportValidity();return}
        drafts.delete(reference(active))
        compose(false)
        fillActionDraft('我想给'+active.title+'回讯：“'+message.replace(/[\r\n]+/g,' ')+'”')
      }
    }
  }
  return {rows,restore,page,activate,search,selected:()=>active?.id}
})()
