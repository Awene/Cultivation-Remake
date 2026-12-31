// 校录目录只维护筛选和翻页。选择时交回人物编号或底档条目编号，不用名称、显示次序回写。
const editDirectory=(()=>{
  const join=(...s)=>s.filter(Boolean).join(' · ')
  const grade=x=>join(x.大境界,x.品质&&x.品质+'品')
  function people(owners,read){
    return Array.from(owners,([id,{data:p}])=>{
      const main=id==='su',title=read(id,'title').split(/\r?\n/)[0],relation=read(id,'relation')
      const tags=[p.present&&'在场',p.star&&'关注',relation==='道侣'&&'道侣',p.importance?.replace(/人物$/,'')].filter(Boolean)
      return {id,name:read(id,'name')||p.name,meta:title||relation||'尚不知其身份',
        note:main?'主角':p.present?'在场':read(id,'rank'),star:p.star,tags,
        search:[p.name,read(id,'title'),relation,p.importance,read(id,'rank'),p.race,main&&'主角'],art:()=>avatar(p)}
    })
  }
  function items(p,group,pages,read){
    const get=path=>read(p.id,path)
    const gear=new Map(group==='装备'&&p.gear?outfit.possessions(p).map(x=>[x.id,x]):[])
    const worn=new Set(Object.values(p.战斗配装?.装备栏||{}).map(x=>typeof x==='string'?x:x.装备ID??x.名称))
    const ally=group==='随行'?escort.editItems(p):null
    return Array.from(pages,([id,title])=>{
      const n=Number(id.match(/\d+$/)?.[0])
      let name=title,meta='',note='',tags=[],search=[],art=()=>icon(group)
      if(group==='装备'&&id!=='known'){
        const spare=id.startsWith('spare'),key=(spare?'备用/':'装备/')+(n+1)
        const x=gear.get(key)
        const on=p.战斗配装?worn.has(key):!spare
        const health=get(spare?'spares.'+n+'.完整度':'gear.'+n+'.4')
        const slot=x.位置||x.slot.replace(/[一二]$/,'')
        const part=['上装','下装','内衣','外套'].includes(slot)?'衣装':slot==='袜装'?'足部':slot
        tags=[on?'穿戴中':'备用',part,health<80&&'破损'].filter(Boolean)
        meta=join(slot,grade(x))
        note=on?'穿戴中':health+'%'
        search=[x.子类,x.五行]
        art=()=>RemakeIcons.icon(x,{kind:'装备',type:slot})
      }else if(group==='行囊'){
        if(id==='purse'){
          meta='灵石';note=num(get('purse'))
          art=()=>RemakeIcons.icon(null,{kind:'灵石',type:'灵石'})
        }else{
          const x=p.bag[n]
          tags=[x[0]];meta=join(x[0],x[4]);note='×'+num(get('bag.'+n+'.2'))
          search=[x[5]?.skill,x[6]?.五行,x[6]?.element]
          art=()=>goodsArt(x)
        }
      }else if(group==='随行'){
        const u=ally.get(id)
        if(id==='pet')name=get('companion.name')||name
        tags=[u.类别,u.出战&&'出战'].filter(Boolean)
        meta=join(u.原型,u.rank,u.品质&&u.品质+'品')
        note=u.出战?'出战':u.类别==='傀儡'?num(u.数量)+' 具':'灵兽'
        search=[u.五行,u.生产特长,...u.技能.map(a=>a.名称)]
        art=()=>escort.thumbnail(u)
      }else if(group==='修行'&&id!=='practice'){
        const [k,,,,x]=p.moves[n]
        tags=[k];meta=join(k,x&&grade(x));note=x&&p.运转功法?.[k]===x.id?'运转中':''
        search=[x?.五行]
        art=()=>RemakeIcons.icon(x,{kind:'功法',type:k,name})
      }else if(group==='技艺'&&id!=='skills'){
        const x=p.recipes[n]
        tags=[x.skill];meta=join(x.skill,x.realm,x.quality+'品')
        art=()=>RemakeIcons.icon(x,{kind:'配方',type:x.type,name,rank:x.quality})
      }else if(group==='历练'){
        const closed=id.startsWith('closed'),path='journal.'+(closed?'closed.'+n:'quests.'+id)+'.'
        tags=[closed?'已结案':'未结']
        name=get(path+'title')||name
        meta=closed?'结案簿':get(path+'issuer')
        note=get(path+'status').replace('待结算','待交差')
      }else if(group==='消息'){
        const rumor=id.startsWith('rumor-')
        tags=[rumor?'传闻':'联络']
        if(rumor)name=get('journal.news.'+id+'.title')||name
        else name=read(id.slice(8),'name')||name
        meta=rumor?get('journal.news.'+id+'.origin'):'来讯'
      }else meta=group
      return {id,name,meta,note,tags,search:[title,...search],art}
    })
  }
  const hint={人物:'姓名、身份、关系或境界',随行:'名称、原型、五行或技能',行囊:'物品名、类别或品阶',装备:'名称、部位、品阶或五行',修行:'功法名、类别或境界'}
  const unit={人物:'人',随行:'组',装备:'件',行囊:'项',修行:'项',技艺:'项',历练:'份',消息:'条'}
  const btn=(key,body,label='')=>'<button type="button" data-dir="'+key+'"'+(label?' aria-label="'+label+'"':'')+'>'+body+'</button>'
  function choose(kind,rows,current,memory,commit){
    const d=document.createElement('dialog')
    d.id='edDirectory'
    d.setAttribute('aria-labelledby','dirTitle')
    const get=s=>d.querySelector(s)
    const tags=new Set(rows.flatMap(r=>r.tags))
    const order={人物:['在场','关注','道侣','核心','重要','普通'],装备:['穿戴中','备用','破损','武器','头部','衣装','足部','饰品'],
      随行:['灵兽','傀儡','出战']}
    const tabs=['全部',...(memory.recent.length?['最近']:[]),...(order[kind]||[...tags]).filter(k=>tags.has(k))]
    let active=tabs.includes(memory.tag)?memory.tag:'全部'
    let filtered=[],page=0,cols=0,size=0,total=0
    const tally=n=>num(n)+' '+unit[kind]
    for(const r of rows)r.key=[r.name,r.meta,r.note,...r.tags,...r.search].filter(Boolean).join(' ').toLocaleLowerCase()
    d.innerHTML='<div class="dirHead"><h2 id="dirTitle">选择'+kind+'</h2><span>'+tally(rows.length)+'</span>'+
      '<label>'+icon('search')+'<input id="edLookup" autocomplete="off" type="search" maxlength="80" aria-label="搜索'+kind+'" placeholder="'+
      (hint[kind]||'搜索名称或类别')+'"></label>'+btn('close',icon('close'),'返回编辑')+'</div>'+
      '<nav class="dirTabs" aria-label="筛选'+kind+'">'+tabs.map((k,i)=>btn('tab'+i,k)).join('')+'</nav>'+
      '<div class="dirList" role="group" aria-label="'+kind+'目录"></div>'+
      '<div class="dirFoot"><span role="status"></span>'+btn('here',icon('pin')+'当前','定位当前选择')+
      (kind==='人物'&&current!=='su'?btn('hero','主角','切回主角'):'')+
      '<div class="dirTurn">'+btn('prev',icon('prev'),'上一页')+'<label><input type="text" inputmode="numeric" autocomplete="off" aria-label="跳至页码"> / <span></span></label>'+
      btn('next',icon('right'),'下一页')+'</div></div>'
    const find=get('#edLookup'),list=get('.dirList'),turn=get('.dirTurn input')
    const tabButtons=[...get('.dirTabs').children]
    function show(index,focus=false){
      total=Math.ceil(filtered.length/size)
      page=Math.min(Math.max(0,index),Math.max(0,total-1))
      const start=page*size
      list.innerHTML=filtered.slice(start,start+size).map((r,i)=>{
        const selected=current===r.id
        const detail=join(r.name,r.meta,r.note)
        return '<button type="button" data-row="'+(start+i)+'" title="'+esc(detail)+'" '+isOn(selected)+'>'+
          '<span class="dirIcon">'+r.art()+'</span><span class="dirText"><b'+(r.name.length>9?' class="dirLong"':'')+'>'+esc(r.name)+(r.star?icon('star'):'')+
          '</b><small>'+esc(r.meta)+'</small></span>'+(selected?'<em>已选</em>':r.note?'<i>'+esc(r.note)+'</i>':'')+'</button>'
      }).join('')||'<div class="dirEmpty">没有符合条件的'+kind+btn('clear','清除筛选')+'</div>'
      list.scrollTop=0
      turn.value=total?page+1:0
      get('.dirTurn span').textContent=total
      get('[data-dir=prev]').disabled=page===0
      get('[data-dir=next]').disabled=page+1>=total
      get('.dirFoot [role=status]').textContent=filtered.length?'共 '+tally(filtered.length):'无结果'
      turn.disabled=total<2
      if(focus)list.querySelector('button')?.focus()
    }
    function filter(locate=false){
      const q=find.value.toLocaleLowerCase().trim().split(/\s+/)
      const source=active==='最近'?memory.recent.map(id=>rows.find(r=>r.id===id)).filter(Boolean):
        active==='全部'?rows:rows.filter(r=>r.tags.includes(active))
      filtered=source.filter(r=>q.every(word=>r.key.includes(word)))
      for(const [i,b] of tabButtons.entries())b.setAttribute('aria-pressed',String(active===tabs[i]))
      const at=locate?filtered.findIndex(r=>r.id===current):0
      if(at<0)return reset(true)
      show(Math.floor(at/size))
    }
    function reset(locate=false){active='全部';find.value='';filter(locate)}
    function resize(){
      const c=list.clientWidth>=610?2:1
      const lines=Math.max(1,Math.floor(list.clientHeight/(c===2?71:65)))
      const n=lines*c
      if(n===size&&cols===c)return
      const at=filtered.findIndex(r=>r.id===current)
      const first=Math.floor(at/size)===page?at:page*size
      cols=c;size=n
      list.style.setProperty('--cols',cols)
      list.style.setProperty('--lines',lines)
      if(filtered.length)show(Math.floor(first/size))
    }
    const observer=new ResizeObserver(resize)
    d.onclose=()=>{observer.disconnect();d.remove()}
    function select(id){
      memory.tag=active
      memory.recent=[id,...memory.recent.filter(k=>k!==id)].slice(0,12)
      d.close()
      commit(id)
    }
    d.onclick=e=>{
      const b=e.target.closest('button')
      if(!b)return
      if(b.hasAttribute('data-row'))return select(filtered[+b.dataset.row].id)
      const cmd=b.dataset.dir
      if(cmd==='close')d.close()
      else if(cmd==='hero')select('su')
      else if(cmd==='clear'){reset();find.focus()}
      else if(cmd==='here'){reset(true);get('[data-row][aria-pressed=true]')?.focus()}
      else if(cmd.startsWith('tab')){active=tabs[+cmd.slice(3)];filter()}
      else show(page+(cmd==='prev'?-1:1))
    }
    find.oninput=e=>{if(!e.isComposing)filter()}
    find.oncompositionend=()=>filter()
    turn.onfocus=()=>turn.select()
    turn.onchange=()=>show(/^\d+$/.test(turn.value)?Number(turn.value)-1:page)
    d.onkeydown=e=>{
      if(e.isComposing)return
      const k=e.key,b=e.target
      if(k==='Escape'){
        e.preventDefault()
        if(find.value){find.value='';filter();find.focus()}
        else d.close()
        return
      }
      if(k==='Enter'&&b===turn){e.preventDefault();turn.onchange();return}
      if(k==='Enter'&&b===find){e.preventDefault();if(filtered.length)select(filtered[page*size].id);return}
      if(k==='PageDown'||k==='PageUp'){e.preventDefault();show(page+(k==='PageDown'?1:-1),true);return}
      if(b===find&&k==='ArrowDown'){e.preventDefault();list.querySelector('button')?.focus();return}
      if(!b.hasAttribute('data-row'))return
      const delta={ArrowRight:1,ArrowLeft:-1,ArrowDown:cols,ArrowUp:-cols}[k]
      if(!delta)return
      e.preventDefault()
      const index=+b.dataset.row+delta
      if(index<0)return find.focus()
      if(index>=filtered.length)return
      if(Math.floor(index/size)!==page)show(Math.floor(index/size))
      get('[data-row="'+index+'"]').focus()
    }
    d.style.setProperty('--entries',rows.length)
    document.body.append(d)
    if(matchMedia('(pointer:fine)').matches)find.autofocus=true
    else get('[data-dir=close]').autofocus=true
    d.showModal()
    resize();filter(true)
    observer.observe(list)
  }
  return {people,items,choose}
})()
