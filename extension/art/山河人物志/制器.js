// 炼制目标和改形复用款式与动作编辑。编辑期间只动当前卷页的副本。
function craftTailor({act,image,select,textField,backButton,refresh}){
  const m=craftPlan,c=craftCatalog
  const slots=m.parts, modes=['近身','御物']
  const figure=(slot,name=slot,subtype)=>image('装备',name,slot,{类型:slot,名称:name,子类:subtype})
  const shapeBy=name=>c.shapes.find(x=>x.name===name)
  const label=(f,g)=>[g?.位置||f.slot||c.slots[f.subtype],f.name.trim()||f.subtypeName||f.shape||f.subtype,
    ...Object.keys(m.actions(f,g))].filter(Boolean).join(' · ')
  const alias={足部:'鞋子鞋履靴子',袜装:'袜子',上装:'护甲盔甲衣服',下装:'裤子裙子',饰品:'首饰',头部:'头盔帽子',外套:'斗篷披风',武器:'兵器法宝'}
  const accepts=(slot,q)=>slot.includes(q)||alias[slot]?.includes(q)
  function setSlot(f,slot){
    f.slot=slot
    f.shape=''
    f.subtypeName=''
    f.subtype=m.template(slot)
    if(slot==='饰品'){f.mode='';f.近身=f.御物=null}
  }
  function changeForm(f,form){
    if(form!==f.form){
      const d=m.create('炼制')
      Object.assign(f,{...d,form,materials:f.materials,qty:f.qty})
    }
    if(form==='火焰'&&!['炼丹','炼器'].includes(f.specialty))f.specialty='炼丹'
  }
  const line=t=>'<h4 class="tailorRule">'+t+'<i></i></h4>'
  const tab=(k,t,yes)=>act(k,t,isOn(yes))
  const item=(form,f)=>tab('type.'+c.forms.indexOf(form),image(form==='傀儡'?'傀儡':'物品',form,form)+form,form===f.form)
  const pageSize=15
  function menu(l){
    const f=l.edit,part=l.stage==='shapes',q=l.query?.trim()||''
    const index=!part&&!q
    let body=''
    if(index){
      body=line('装备')+'<div class="craftChoose">'+slots.map((slot,i)=>
        tab('part.'+i,figure(slot)+slot,f.form==='装备'&&f.slot===slot)).join('')+
        act('custom',icon('pencil')+'自定外观','','tailorOwn')+'</div>'+
        line('消耗品与造物')+'<div class="craftChoose">'+c.forms.filter(x=>x!=='装备').map(k=>item(k,f)).join('')+'</div>'
    }else{
      const rows=[]
      if(!part)for(const t of c.forms)if(t!=='装备'&&t.includes(q))rows.push(()=>item(t,f))
      if(!part)slots.forEach((slot,i)=>{
        if(accepts(slot,q))rows.push(()=>act('part.'+i,figure(slot)+slot+icon('right')))
      })
      c.shapes.forEach(({name,slot,subtype},i)=>{
        if(part&&slot!==l.part)return
        if(!name.includes(q)&&!subtype.includes(q)&&!accepts(slot,q))return
        rows.push(()=>tab('style.'+i,figure(slot,name,subtype)+'<span>'+name+(!part?'<small>'+slot+'</small>':'')+'</span>',f.shape===name))
      })
      l.pages=Math.max(1,Math.ceil(rows.length/pageSize))
      l.page=Math.max(0,Math.min(l.page||0,l.pages-1))
      body='<div class="tailorLine">'+line((part?l.part+'款式':'匹配结果')+' · '+rows.length)+
        '<nav class="craftPager"'+(l.pages===1?' hidden':'')+' aria-label="款式翻页">'+
        act('prior',icon('prev'),'aria-label="上一页"'+(!l.page?' disabled':''))+
        '<span>'+(l.page+1)+' / '+l.pages+'</span>'+act('later',icon('right'),'aria-label="下一页"'+(l.page+1===l.pages?' disabled':''))+'</nav></div>'+
        '<div class="craftChoose">'+rows.slice(l.page*pageSize,(l.page+1)*pageSize).map(build=>build()).join('')+'</div>'+
        act('custom',icon('pencil')+(q?'以「'+esc(q)+'」自定外观':'自定外观'),'','tailorOwn')
    }
    return body
  }
  const types=Object.keys(c.slots)
  const sets=['全部','兵器','衣甲','饰品']
  const category=k=>({武器:'兵器',上装:'衣甲',饰品:'饰品'})[c.slots[k]]
  const typeCaption=(f,g)=>f.subtypeName||f.subtype||g?.器型名||(g?'沿用原件':'')
  const typeKey=(f,g)=>f.subtype||g?.子类||m.template(g?.位置||f.slot)
  const examples=k=>c.shapes.filter(t=>t.subtype===k).map(t=>t.name)
  function openTypes(l){
    Object.assign(l,{stage:'types',typePick:l.edit.subtype,typeName:l.edit.subtypeName||'',group:0,typeQuery:''})
  }
  function typeRows(l,g){
    const q=l.typeQuery.trim(),k=l.typePick||g?.子类
    const match=t=>(!l.group||category(t)===sets[l.group])&&
      [t,category(t),...examples(t)].some(s=>s.includes(q))
    const pool=types.filter(match)
    const fixed=shapeBy(l.edit.shape)?.fixed
    const option=t=>act('chooseType.'+types.indexOf(t),figure(c.slots[t],t,t)+t,
      isOn(l.typePick===t)+(fixed&&t!==k?' disabled':'')+' title="'+esc(examples(t).slice(0,5).join('、')||t)+'"')
    const origin=g&&(!l.group||category(g.子类)===sets[l.group])&&(!q||'沿用原件'.includes(q)||match(g.子类))?
      act('originalType',icon('rewind')+'沿用原件',isOn(!l.typePick)+(fixed&&g.子类!==k?' disabled':'')):''
    return '<div class="craftChoose typeTiles">'+origin+pool.map(option).join('')+'</div>'+
      (!pool.length&&!origin?'<p class="tailorHelp">没有匹配的模板。'+
        (q?act('adoptType','用「'+esc(q)+'」作器型名','','tailorOwn'):'')+'</p>':'')
  }
  function typeHint(l,g){
    const base=l.typePick||g?.子类, shape=l.edit.shape
    return (shapeBy(shape)?.fixed?shape+'限定'+base+'模板':(l.typePick?'采用':'沿用原件')+'「'+base+'」模板')+
      ' · '+(g?'出招沿用原件，可另改':l.edit.slot==='武器'?'默认'+Object.keys(c.motions[base]||{}).join('、'):'穿戴件出招另设')
  }
  function typeSheet(l,g){
    const example=({上装:'霜织甲',足部:'踏刃',饰品:'护心坠',头部:'月华冠',袜装:'云纹罗袜'})[g?.位置||l.edit.slot]||'袖中折刃'
    return '<div class="craftLeaf tailor typeSheet"><header class="craftSearch">'+backButton('closeType','返回')+
      '<label class="craftLookup">'+icon('search')+'<input type="search" name="findType" placeholder="搜器型或款式…" aria-label="搜索器型" autocomplete="off" value="'+esc(l.typeQuery)+'"></label><h3>选择器型</h3></header>'+
      '<nav class="typeTabs" aria-label="器型分类">'+sets.map((s,i)=>tab('typeSet.'+i,s,l.group===i)).join('')+
      '<small>'+esc(g?.位置||l.edit.slot)+'</small></nav>'+
      '<div class="craftScroll">'+typeRows(l,g)+'</div>'+
      '<footer class="craftOrder tailorWrite"><div class="typeChoice">'+
      textField('subtypeName','自定器型','选填，如'+example,l.typeName)+
      '<small role="status" id="typeHint">'+esc(typeHint(l,g))+'</small></div>'+
      act('useType','确定','','craftApply')+'</footer></div>'
  }
  function typeState(box,l,g){
    const invalid=/[<>\p{Cc}]/u.test(l.typeName)
    const hint=box.querySelector('#typeHint')
    hint.textContent=invalid?'器型名请使用单行文字，不含尖括号':typeHint(l,g)
    hint.classList.toggle('short',invalid)
    box.querySelector('.craftApply').disabled=invalid
    for(const b of box.querySelectorAll('.typeTiles button')){
      const [key,i]=b.dataset.key.split('.')
      b.setAttribute('aria-pressed',key==='forge:originalType'?!l.typePick:l.typePick===types[i])
    }
  }
  function appearance(l,g){
    const f=l.edit
    const keep=f.shape&&f.slot===l.writing.slot
    const note=keep?'保留「'+f.shape+'」款式，只改外观文字':g?'保留原件部位和器型':'未选款式时，外观按填写内容保存'
    return '<footer class="craftOrder tailorWrite">'+
      '<div class="typeChoice">'+textField('appearance','自定外观','填写材质、色泽或细节',l.writing.text)+
      '<small>'+esc(note)+'</small></div>'+
      act('cancelLook','取消','','tailorCancel')+act('useLook','应用','','craftApply')+'</footer>'
  }
  function editor(l,g){
    const f=l.edit,slot=g?.位置||f.slot
    const attacks=m.actions(f,g)
    const shoe=slot==='足部'&&/跟鞋|跟靴/.test(f.shape)
    const slotField=g?'<span class="craftField"><small>部位</small>'+slot+'</span>':select('slot','部位',slots,slot)
    const pick=act('patterns','<small>款式</small><span>'+esc(f.shape||(f.description.trim()?'自定外观':g?'沿用原款':'自动选款'))+'</span>'+icon('right'),'','craftField tailorPattern')
    const base=typeKey(f,g)
    const kind=act('types','<small>器型</small><span>'+esc(typeCaption(f,g))+'</span>'+
      (f.subtypeName||!f.subtype?'<em>'+esc(base)+'</em>':'')+icon('right'),'title="'+esc(base)+'模板"','craftField tailorPattern')
    const fields='<div class="tailorFields">'+slotField+pick+kind+
      (g?'':select('bias','倾向',['随工艺',...c.biases],f.bias||'随工艺'))+
      textField('name',g?'更名':'名称',g?g.名称:'留空自动拟名',f.name)+
      textField('description','外观',g?'留空沿用或按款式生成':'自写材质、样式或来历',f.description)+'</div>'
    if(slot==='饰品')return fields+'<p class="tailorHelp">饰品提供穿戴效果，不能用来出招。</p>'
    const desc=(!f.mode&&Object.keys(attacks).length)?Object.entries(attacks).map(([k,v])=>k+' · '+esc(v)).join('　'):''
    const motion=modes.filter(k=>f[k]!=null).map(k=>textField(k,k+'动作','填写动作',f[k])).join('')
    return fields+'<div class="tailorModes"><small>出招</small>'+
      tab('motion.auto',g?'沿用':'默认',!f.mode)+tab('motion.off','禁用',f.mode==='off')+
      modes.map(k=>tab('motion.'+k,k,f.mode==='custom'&&f[k]!=null)).join('')+
      (shoe?act('heel','鞋跟踢刺'+icon('right'),'','tailorHeel'):'')+'</div>'+
      (f.mode==='custom'?'<div class="tailorMoves">'+motion+'</div>':desc?'<p class="tailorHelp">'+desc+'</p>':'')+
      '<p class="tailorHelp">'+(Object.keys(attacks).length?
        (slot==='武器'?'攻击收益仅在使用本件时生效。':'穿戴后需点名出招。穿透、吸血等仅在使用本件时生效。'):
        '当前不出招。选择近身或御物，可自写动作并选用攻击词条。')+'</p>'
  }
  function sheet(p,l){
    const f=l.edit,g=m.gear(p,f),details=l.stage==='details',part=l.stage==='shapes'
    if(l.stage==='types')return typeSheet(l,g)
    const head=details?'<header>'+backButton(l.resumeWords?'returnWords':'target',l.resumeWords?'词条':g?'工序':'目标')+'<h3>'+(g?'装备改形':'装备定制')+'</h3>'+
      '<span class="tailorMark">'+figure(g?.位置||f.slot,f.shape||f.name||f.slot,f.subtype)+esc(g?.名称||f.shape||f.slot)+'</span></header>':
      '<header class="craftSearch">'+backButton(part?'target':'back','返回')+
      '<label class="craftLookup">'+icon('search')+'<input name="findShape" type="search" aria-label="搜索炼制目标" maxlength="48" placeholder="'+
      (part?'搜'+l.part+'款式':'搜目标、部位或款式')+'…" value="'+esc(l.query||'')+'"></label>'+
      (part&&!g?select('browse','部位',slots,l.part):'<h3>'+(part?l.part:'炼制目标')+'</h3>')+'</header>'
    const spec=!part&&['器具','火焰'].includes(f.form)
    const footer=part?'<span id="craftSelection">'+esc(l.part)+' · 选中款式后可继续定制</span>':!details&&spec?select('specialty','用途',f.form==='火焰'?['炼丹','炼器']:c.specialties,f.specialty):
      '<span role="status" id="craftSelection"></span>'
    const bottom=l.writing?appearance(l,g):'<footer class="craftOrder">'+footer+
      act(part?'autoShape':'confirm',part?'自动选款':g?'保存改形':'确定','','craftApply')+'</footer>'
    return '<div class="craftLeaf tailor">'+head+'<div class="craftScroll"'+(l.writing?' inert':'')+'>'+
      (details?editor(l,g):menu(l))+'</div>'+bottom+'</div>'
  }
  function mount(box,p,l){
    const f=l.edit,g=m.gear(p,f)
    if(l.stage==='types'){
      box.oninput=e=>{
        if(e.target.name==='findType'){
          l.typeQuery=e.target.value
          const list=box.querySelector('.craftScroll')
          list.innerHTML=typeRows(l,g)
          list.scrollTop=0
        }else if(e.target.name==='subtypeName')l.typeName=e.target.value
        typeState(box,l,g)
      }
      return typeState(box,l,g)
    }
    if(l.writing){
      const field=box.querySelector('[name=appearance]')
      box.querySelector('header').inert=true
      box.querySelector('.craftScroll').scrollTop=l.scroll||0
      const apply=box.querySelector('.craftApply')
      field.oninput=()=>{l.writing.text=field.value;apply.disabled=!field.value.trim()}
      field.oninput()
      field.focus({preventScroll:true})
      return
    }
    if(l.scroll!=null){
      box.querySelector('.craftScroll').scrollTop=l.scroll
      delete l.scroll
    }
    function status(){
      if(l.stage==='shapes')return
      const text=box.querySelector('#craftSelection'),gear=f.form==='装备'||g
      const issue=gear&&m.checkDesign(f,g)
      if(text){
        text.textContent=issue||(gear?label(f,g):f.form)
        text.classList.toggle('short',!!issue)
      }
      box.querySelector('.craftApply').disabled=!!issue
    }
    box.oninput=e=>{
      const el=e.target,k=el.name
      if(k==='findShape'){
        l.query=el.value;l.page=0
        const list=box.querySelector('.craftScroll')
        list.innerHTML=menu(l)
        list.scrollTop=0
      }else if(el.matches('input')){
        f[k]=el.value
        status()
      }
    }
    box.onchange=e=>{
      const el=e.target,k=el.name
      if(!el.matches('select'))return
      if(k==='browse'){l.part=el.value;l.page=0;l.query=''}
      else if(k==='slot'){if(f.slot!==el.value)setSlot(f,el.value)}
      else f[k]=['沿用原件','随工艺'].includes(el.value)?'':el.value
      if(k==='specialty'||k==='bias')return
      refresh()
      $('#craftPage').querySelector('[name="'+k+'"]')?.focus({preventScroll:true})
    }
    status()
  }
  function handle(p,l,a,id){
    const f=l.edit,g=m.gear(p,f)
    const detail=()=>{l.stage='details';l.query='';refresh('target')}
    if(a==='types'){
      openTypes(l)
      refresh('closeType')
    }else if(a==='typeSet'){
      l.group=+id
      refresh('typeSet.'+id)
    }else if(a==='adoptType'){
      l.typeName=l.typeQuery.trim()
      const field=$('#craftPage [name=subtypeName]')
      field.value=l.typeName
      typeState($('#craftPage'),l,g)
      field.focus()
    }else if(a==='chooseType'||a==='originalType'){
      l.typePick=a==='originalType'?'':types[+id]
      if(a==='originalType'){
        l.typeName=''
        $('#craftPage [name=subtypeName]').value=''
      }
      typeState($('#craftPage'),l,g)
    }else if(a==='useType'||a==='closeType'){
      if(a==='useType'){
        f.subtype=l.typePick
        f.subtypeName=l.typeName.trim()
      }
      l.stage='details'
      refresh('types')
    }else if(a==='custom'){
      const slot=l.stage==='shapes'?l.part:g?.位置||f.slot||'上装'
      const same=f.slot===slot
      l.scroll=$('#craftPage .craftScroll').scrollTop
      l.writing={slot,text:(same&&f.description)||l.query?.trim()||''}
      refresh()
    }else if(a==='cancelLook'){
      l.writing=null
      refresh('custom')
    }else if(a==='target'){
      if(l.stage==='shapes'&&l.returnDetail){detail();return true}
      l.stage='';l.query='';l.returnDetail=false;refresh(g?'reshape':'back')
    }else if(a==='part'||a==='patterns'){
      l.returnDetail=a==='patterns'
      l.part=a==='patterns'?g?.位置||f.slot:slots[+id]
      l.stage='shapes';l.page=0;l.query=''
      refresh('target')
    }else if(a==='prior'||a==='later'){
      l.page+=a==='later'?1:-1
      refresh(a==='later'?'prior':'later')
    }else if(['style','useLook','autoShape'].includes(a)){
      const shape=a==='style'&&c.shapes[+id]
      const slot=l.writing?.slot||shape?.slot||(l.stage==='shapes'?l.part:f.slot)||'上装'
      if(!g){
        if(f.form==='装备'&&!l.returnDetail&&slot!==f.slot){
          // 从总目录换成另一件，保留投料。编辑器内改部位则保留原意图，供玩家核对冲突。
          Object.assign(f,{...m.create('炼制'),materials:f.materials,qty:f.qty})
        }
        changeForm(f,'装备')
        if(f.slot!==slot)setSlot(f,slot)
      }
      if(a==='useLook'){
        f.description=l.writing.text.trim()
        delete l.writing
        delete l.scroll
      }else{
        f.shape=shape?.name||''
        if(shape?.fixed&&typeKey(f,g)!==shape.subtype){
          f.subtype=shape.subtype;f.subtypeName=''
        }else if(shape&&!g&&!l.returnDetail)f.subtype=shape.subtype
      }
      detail()
    }else if(a==='type'){
      changeForm(f,c.forms[+id]);l.query='';refresh('type.'+id)
    }else if(a==='heel'){
      if(!shapeBy(f.shape)?.fixed)f.subtype='刀剑'
      f.mode='custom';f.近身='以鞋跟踢刺'
      refresh('heel')
    }else if(a==='motion'){
      if(id==='off'||id==='auto'){
        f.mode=id==='off'?'off':''
        f.近身=f.御物=null
      }else{
        const slot=g?.位置||f.slot
        const preset=slot==='足部'?(id==='近身'?(/跟鞋|跟靴/.test(f.shape)?'以鞋跟踢刺':'抬脚踢击'):'御靴飞踢'):
          slot==='武器'?c.motions[f.subtype||g.子类]?.[id]:''
        f[id]=f[id]!=null?null:g?.攻击动作?.[id]||preset||''
        f.mode=modes.some(k=>f[k]!=null)?'custom':'off'
      }
      refresh('motion.'+id)
      if(f[id]!=null&&modes.includes(id))$('#craftPage [name="'+id+'"]').focus()
    }else return false
    return true
  }
  return {sheet,mount,handle,label,figure,openTypes}
}
