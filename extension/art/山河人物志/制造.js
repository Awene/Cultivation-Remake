// 山河人物志 · 百工。分支和人物的备料单只存于当前页面，切换方法保留各自的选料。
const craftDesk=(()=>{
  const c=craftCatalog, model=craftPlan, {methods}=model
  const sessions=new WeakMap(),drafts=new WeakMap()
  const hero=()=>register.current('su').data
  function session(){
    const actor=register.current('su')
    if(!sessions.has(actor)){
      const s={plans:{},leaf:null}
      sessions.set(actor,s)
      // 仅在独立定制试阅初次打开时预填一单，所有字段与普通手填共用同一流程。
      if(view.demo&&view.work==='炼制'&&new URLSearchParams(location.hash.slice(1)).get('design')==='heel'){
        const d=s.plans.炼制={...model.create('炼制'),form:'装备',slot:'足部',shape:'高跟鞋',subtype:'刀剑',
          name:'踏雪穿云',description:'黑缎高跟鞋，玄铁细跟，跟尖磨出三道锋棱。',bias:'进攻',mode:'custom',近身:'以鞋跟踢刺',
          words:['穿透','暴击倍率'],materials:['玄铁精','霜纹银砂']}
        s.leaf={kind:'form',stage:'details',key:'form',edit:structuredClone(d)}
      }
      if(view.demo&&view.work==='装备改铸'&&new URLSearchParams(location.hash.slice(1)).get('design')==='refit'){
        const g=outfit.possessions(actor.data).find(x=>x.位置==='上装')
        if(g){
          const d=s.plans.装备改铸={...model.create('装备改铸'),gearId:g.id,slot:g.位置,subtype:'',ops:['改形'],materials:['寒潭玉']}
          s.leaf={kind:'ops',key:'ops',edit:structuredClone(d)}
          tailor.openTypes(s.leaf)
        }
      }
    }
    return sessions.get(actor)
  }
  const active=()=>session().plans[view.work]??=model.create(view.work)
  const act=(k,body,attr='',cls='')=>button('forge:'+k,body,attr,cls)
  const image=(kind,name,type,def,rank)=>RemakeIcons.icon(def,{kind,name,type,rank})
  const mat=(name,item)=>image('物品',name,'素材',item?.[6],model.level(item).quality)
  const weapon=g=>image('装备',g.名称,g.位置,g,g.品质)
  const product=r=>image(r.type==='装备'?'装备':r.type==='傀儡'?'傀儡':'物品',r.product,r.type,r,r.quality)
  const empty=type=>RemakeIcons.icon(null,{empty:true,type})
  const grade=r=>esc(r.realm)+' · '+esc(r.quality)+'品'
  const silk=k=>'<i aria-hidden="true" class="craftArt" data-art="'+k+'"></i>'
  function home(){
    const paths=['自由投料 · 按方复刻','五行提纯 · 取材','升阶 · 重铸 · 修复']
    return '<div class="craftHome"><nav aria-label="选择制造方法">'+methods.map((name,i)=>
      act('method.'+i,silk(['pill','material','forge'][i])+
        '<span class="craftCaption"><strong>'+name+'</strong><small>'+paths[i]+'</small></span>'+icon('right'),
        '','craftPath')).join('')+'</nav>'+
      (!view.demo&&view.scene==='walk'?button('craftDemo','试阅更多材料和配方'+icon('right'),'','craftDemo'):'')+'</div>'
  }
  const backButton=(key,text)=>act(key,icon('prev')+text,'','forgeBack')
  const link=(key,label,value,picture='',attrs='')=>act(key,'<small>'+label+'</small>'+picture+'<span>'+esc(value)+'</span>'+icon('right'),attrs+' title="'+esc(value)+'"','forgeLink')
  const textField=(key,label,placeholder,value)=>'<label class="craftField"><small>'+label+'</small><input name="'+key+'" autocomplete="off" maxlength="96" placeholder="'+esc(placeholder)+'…" value="'+esc(value)+'"></label>'
  const scene=d=>'<div class="craftScene" aria-hidden="true">'+silk(model.kind(d))+'</div>'
  function board(p,d){
    const cook=d.method==='炼制',process=d.method==='素材加工',r=d.recipe,g=model.gear(p,d)
    const change=act('reset',icon('rewind')+'重置','','craftReset')
    const bookLink=act('book',icon('分典籍')+'配方簿','','craftBook')
    const header='<header>'+backButton('home','制造')+'<h3>'+(cook?r?'按方炼制':'自由炼制':d.method)+'</h3>'+
      (cook?bookLink:'')+change+'</header>'
    const type=d.form==='装备'?tailor.label(d):
      ['器具','火焰'].includes(d.form)?d.specialty+d.form:d.form
    const traits=link('words','词条',[...d.words,d.condition,d.debt].filter(Boolean).join('、')||(r?'沿用配方 · 另选词条':'指定词条'))
    const craft=r?link('product','成品',r.product,product(r))+
      '<div class="craftBy"><span>'+esc(r.name)+'</span>'+act('free','转为自由'+icon('right'))+'</div>'+traits:
      link('form','炼制',type,d.form==='装备'?tailor.figure(d.slot||c.slots[d.subtype],d.shape||d.name||d.subtype,d.subtype):image(d.form==='傀儡'?'傀儡':'物品',d.form,d.form))+traits
    const smith=link('equipment','原件',g?g.名称:'选择装备',g?weapon(g):empty('武器'))+
      link('ops','工序',d.ops.join('、')||'选择改铸工序','',g?'':' disabled')+(d.ops.includes('重铸')?traits:'')
    const raw=model.source(p,d)
    const processRow=link('slot.0','原料',raw?raw[1]:'选择素材',raw?mat(raw[1],raw):empty('素材'))+
      textField('name','产物','如玄铁精',d.name)
    const zones=process?'<div class="craftElements"><h4>提纯方向</h4><div>'+[...'金木水火土'].map(x=>
      act('element.'+x,x,isOn(d.element===x)+' data-ink="'+x+'"')).join('')+'</div><small>可单独指定产物名或五行，二者可同时填写。</small></div>':
      slots(p,d)
    return header+'<div class="craftBody"><section class="craftIntent">'+scene(d)+'<div class="craftFields">'+
      (cook?craft:process?processRow:smith)+'</div></section>'+zones+'</div>'+
      '<footer class="craftOrder"><div role="status" id="stockNote"></div>'+
      (cook?'<div class="craftStep">'+smallButton('forge:down','minus','少一份')+
        '<label><input name="quantity" id="craftQty" type="text" inputmode="numeric" autocomplete="off" aria-label="制作份数" aria-describedby="stockNote" value="'+esc(d.qty)+'">份</label>'+
        smallButton('forge:up','plus','多一份')+act('max','最大','','craftMax')+'</div>':'')+
      (historical()||view.scene==='fight'||p.在途?'<span>只可查阅</span>':
        '<div class="craftActions">'+act('simulate','结果模拟','disabled aria-describedby="stockNote"','craftSim')+
        act('make','确认','disabled aria-describedby="stockNote" title="将行动写入草稿，暂不发送"','craftApply')+'</div>')+'</footer>'
  }
  function slots(p,d){
    const {rows}=study.supplies(p,d)
    const main=rows[0]?.item?.[4]
    return '<section class="craftLoad"><div class="craftRule"><h4>投料</h4><small>'+
      (d.recipe?'更换用料后转为自由炼制':main?'主材上限　'+esc(main):'首格主材，依次投放辅材')+'</small></div>'+
      '<div class="craftRow">'+Array.from({length:5},(_,i)=>{
        const name=d.materials[i],m=rows.find(x=>x.name===name)
        const role=i?'辅材':'主材'
        return act('slot.'+i,'<span class="craftSocket">'+(m?mat(name,m.item):empty('素材')+'<i>'+icon('plus')+'</i>')+
          '</span><strong>'+esc(name||role)+'</strong><small data-count></small>',
          'aria-label="'+role+' '+esc(name||'添加素材')+'" data-slot="'+i+'"','craftSlot'+(m?' filled':''))
      }).join('')+'</div></section>'
  }
  function page(){
    const p=hero(),s=session()
    if(s.leaf&&s.leaf.edit.method!==view.work)s.leaf=null
    return '<div class="workshop" id="craftPage">'+(!view.work?home():s.leaf?leaf(p,active(),s.leaf):board(p,active()))+'</div>'
  }
  function refresh(p,d){
    const box=$('#craftPage')
    const t=model.plan(p,d)
    const error=!t.command
    const note=box.querySelector('#stockNote')
    note.classList.toggle('short',error)
    note.textContent=t.message
    box.querySelectorAll('.craftActions button').forEach(b=>b.disabled=error)
    const field=$('#craftQty')
    if(field){
      field.setAttribute('aria-invalid',!t.valid)
      const n=Number(d.qty)
      box.querySelector('[data-key="forge:down"]').disabled=t.valid&&n<=1
      box.querySelector('[data-key="forge:up"]').disabled=t.valid&&n>=9999
      const max=box.querySelector('.craftMax')
      max.disabled=!t.limit||t.valid&&n===t.limit
      max.title='按库存最多可做 '+num(t.limit)+' 份'
      if(!error||!d.materials.length&&t.valid){
        const h=model.harmony(t.rows)
        const links=h.links?.map(text=>'<span class="'+(text.includes('克')?'clash':text.includes('生')?'boost':'same')+'">'+esc(text)+'</span>').join('')
        note.innerHTML='<strong>'+(links||esc(h.text))+'</strong><small>'+esc(h.hint)+'</small>'
      }
    }
    box.querySelectorAll('.craftSlot.filled').forEach(b=>{
      const m=t.rows.find(x=>x.name===d.materials[+b.dataset.slot]),n=m.each*Number(d.qty)
      b.classList.toggle('short',t.valid&&n>m.held)
      const label='需 '+(t.valid?num(n):'—')+' / 有 '+num(m.held)
      b.title=m.name+'　'+label
      b.querySelector('small').innerHTML='<span>需'+(t.valid?num(n):'—')+'</span><i>/</i><span>有'+num(m.held)+'</span>'
      b.setAttribute('aria-label',(+b.dataset.slot?'辅材':'主材')+m.name+'，'+label+'，点按换料')
    })
  }
  let resize
  function mount(){
    resize?.disconnect()
    resize=null
    const box=$('#craftPage')
    if(!box||!view.work)return
    const p=hero(),d=active(),l=session().leaf
    if(l?.kind==='simulation'){
      if(l.report){
        RemakeProduction.draw(box.querySelector('.craftReceipt'),l.report,{
          renderDetail:(content,entry)=>craftInspect.show(content,entry,l.report)
        })
        const kind=model.kind(d)
        if(kind==='material'||kind==='seal')box.querySelector('.pr-heading').insertAdjacentHTML('beforeend',silk(kind))
      }
      return
    }
    if(l)return mountLeaf(box,l)
    refresh(p,d)
    box.oninput=e=>{
      const input=e.target
      if(!['name','quantity'].includes(input.name))return
      d[input.name==='quantity'?'qty':'name']=input.value
      refresh(p,d)
    }
    const field=box.querySelector('#craftQty')
    if(field){
      field.onfocus=()=>field.select()
      field.onkeydown=e=>{
        if(['ArrowUp','ArrowDown'].includes(e.key)){
          e.preventDefault()
          activate(e.key==='ArrowUp'?'up':'down')
        }
      }
    }
  }

  const option=(k,v)=>'<option value="'+esc(k)+'">'+esc(v||k)+'</option>'
  const select=(name,label,values,value)=>'<label class="craftField"><small>'+label+'</small><select name="'+name+'">'+
    values.map(k=>option(k).replace('<option ',k===value?'<option selected ':'<option ')).join('')+'</select></label>'
  const tailor=craftTailor({act,image,select,textField,backButton,refresh:key=>draw(key?'forge:'+key:'')})
  const opHelp=['提升大境界','提升品质','重分五行精华','替换词条和代价','提高制造加成','更名或更改外形','恢复完整度']
  function opsSheet(p,l){
    const d=l.edit,g=model.gear(p,d)
    const target=(op,field,pool,base)=>{
      if(!d.ops.includes(op))return ''
      return select(field,op+'目标',['随主材',...pool.slice(pool.indexOf(base)+1)],d[field]||'随主材')
    }
    return '<div class="forgeOps">'+c.ops.map((op,i)=>act('op.'+i,'<b>'+op+'</b><small>'+opHelp[i]+'</small>',
      isOn(d.ops.includes(op))+((g?.来源==='特殊'&&op!=='修复')||(g?.完整度===100&&op==='修复')?' disabled':''))).join('')+'</div>'+
      '<div class="forgeSettings">'+target('升阶','realm',c.realms,g?.大境界)+target('升品','quality',c.grades,g?.品质)+
      (d.ops.includes('改形')?textField('name','新名称','如凝霜剑',d.name)+
        act('reshape',esc(d.subtypeName||d.shape||d.subtype||'款式、器型与动作')+icon('right'),'','craftBook'):'')+
      '</div>'+(d.ops.includes('重铸')?'<p>重铸会替换整组效果和代价。返回后请指定要保留和新增的词条。</p>':'')
  }
  function entries(p,d,l){
    if(l.kind==='book')return (p.recipes||[]).map((r,i)=>{
      const {limit}=study.supplies(p,r)
      return {i,title:r.name,more:r.skill+' · '+grade(r),info:limit?'可制 '+num(limit)+' 份':'缺料',
        ready:limit,selected:r.name===d.recipe?.name,query:[r.product,...r.materials].join(' '),pic:()=>product(r)}
    })
    if(l.kind==='equipment'){
      const slots=p.战斗配装.装备栏
      return outfit.possessions(p).map((g,i)=>{
        const loc=Object.keys(slots).find(k=>(slots[k]?.装备ID??slots[k])===g.id)||'行囊'
        return {i,title:g.名称,more:loc+' · '+g.大境界+g.品质+'品',info:'完整 '+g.完整度+'%',selected:g.id===d.gearId,
          element:g.五行||'未知',realm:g.大境界,quality:g.品质,query:g.位置+g.子类+(g.器型名||''),pic:()=>weapon(g)}
      })
    }
    if(l.kind==='slot'){
      const names=[...new Set(p.bag.filter(x=>x[0]==='素材'&&x[2]>0).map(x=>x[1]))]
      return study.supplies(p,{materials:names}).rows.map(({name,held,item},i)=>{
        const at=d.materials.indexOf(name)
        const element=item[6]?.五行||item[6]?.element||'未知'
        return {i,title:name,element,...model.level(item),more:item[4]+' · '+element,info:at<0?'持有 '+num(held):at?'辅材 '+at:'主材',
          selected:at===l.index,disabled:at>=0&&at!==l.index,pic:()=>mat(name,item)}
      })
    }
    return []
  }
  const filterBy=(key,label,values)=>'<select name="'+key+'" title="'+({realm:'境界（L）',quality:'品质（Q）',filter:'词条方向'}[key]||label)+'" aria-label="'+(key==='filter'?'词条方向':'按'+label+'筛选')+'">'+
    option('',label)+values.map(x=>option(x)).join('')+'</select>'
  function searchHeader(p,d,l,title){
    const k=l.kind,word=k==='words'
    let badge='',filters='',end=''
    if(word){
      const choice=l.words=model.options(p,l.edit)
      l.previous=model.gear(p,d)?.词条?.map(x=>x.名称).filter(Boolean).join('、')
      const groups=[...new Set(choice.list.map(x=>x.dir))]
      badge='<span class="craftCount">'+esc(choice.label)+' <b></b></span>'
      if(groups.length>1)filters=filterBy('filter','全部',groups)
      if(choice.family)end=act('advanced','条件与代价',isOn(!!l.advanced),'craftExtra')
      end+=act('unpick','清除','aria-label="清除所选词条"','craftClear')
    }else{
      l.entries=entries(p,d,l)
      if(k==='book')filters='<label><input type="checkbox" name="ready">材料齐备</label>'
      else{
        const available=(key,values)=>values.filter(v=>l.entries.some(x=>x[key]===v))
        filters='<span class="craftFilters">'+filterBy('element','五行',available('element',[...'金木水火土','未知']))+
          filterBy('realm','境界',available('realm',c.realms))+filterBy('quality','品质',available('quality',c.grades))+'</span>'
      }
      end='<nav class="craftPager" aria-label="'+title+'翻页">'+smallButton('forge:prev','prev','上一页')+
        '<span role="status"></span>'+smallButton('forge:next','right','下一页')+'</nav>'
    }
    const prompt=word?'搜词条、别名或作用':k==='book'?'搜方名、成品或用料':k==='equipment'?'搜装备或部位':'搜'+title.slice(2)
    return '<header class="craftSearch" data-list="'+k+'">'+backButton('back','返回')+
      '<h3 class="assist">'+title+'</h3>'+badge+'<label class="craftLookup">'+icon('search')+
      '<input id="craftSearch" type="search" name="lookup" aria-label="搜索'+title+'" placeholder="'+prompt+'…" autocomplete="off"></label>'+
      filters+'<small role="status"></small>'+end+'</header>'
  }
  function simulate(p,d,rows){
    const original=model.gear(p,d)
    const skill=d.method==='炼制'?d.recipe?.skill||model.skill(d.form):'炼器'
    const l={kind:'simulation',edit:d,key:'simulate',skill}
    try{
      l.report=RemakeCraftTrial.simulate({actor:p,d,original,skill,start:valley.start,known:p.recipes||[],
        rows:rows.map(r=>({...r,...model.level(r.item)}))})
    }catch(e){
      l.error=e.message
    }
    return l
  }
  function reportPage(l){
    const d=l.edit,r=l.report
    const header='<header>'+backButton('back','返回')+'<h3>结果模拟</h3><small>仅供参考 · 不扣料</small></header>'
    const note=[]
    if(d.element)note.push('向'+d.element+'行提纯')
    const terms=[...d.words,d.condition,d.debt].filter(Boolean)
    if(terms.length)note.push('指定词条　'+terms.join('、'))
    if(r?.tool==='process_material'&&r.result&&[...'金木水火土'].every(k=>r.mats[0].五行精华[k]===r.result.五行精华[k]))
      note.push('五行精华未变')
    if(r?.score<0)note.push('距成功还差 '+(-r.score)+' 分')
    if(d.method!=='素材加工')note.push('按主材同境凡品'+l.skill+'器具试算')
    const content=r?'<div class="craftReceipt"></div>':
      '<div class="craftBlocked" role="status"><h4>暂时无法完成'+esc(d.method)+'</h4><p>'+esc(l.error)+'</p>'+
      '<small>'+esc([d.recipe?.name,...d.ops,...d.materials].filter(Boolean).join(' · '))+'</small></div>'
    return '<div class="craftLeaf">'+header+'<div class="craftScroll craftReport" tabindex="0" aria-label="试算明细">'+
      content+(note.length?'<div class="craftBasis">'+note.map(t=>'<span>'+esc(t)+'</span>').join('')+'</div>':'')+'</div></div>'
  }
  function leaf(p,d,l){
    if(l.kind==='simulation')return reportPage(l)
    const {kind:k,index:i}=l
    const op=k==='ops',word=k==='words',form=k==='form'
    const title={book:'配方簿',slot:d.method==='素材加工'?'选择原料':i&&d.materials.length?'选择辅材':'选择主材',product:'成品详录',
      equipment:'选择装备',ops:'改铸工序',form:'炼制目标',words:'指定词条'}[k]
    let body='',foot='',header=''
    if(form||op&&l.stage)return tailor.sheet(p,l)
    if(op){
      body='<div class="craftScroll">'+opsSheet(p,l)+'</div>'
    }else if(k==='product'){
      const r=d.recipe
      body='<div class="craftInfo"><h3>'+product(r)+esc(r.product)+'</h3><small>'+grade(r)+'</small><p>'+esc(r.text)+'</p><p>'+
        esc(r.name)+'所需材料　'+esc(r.materials.join('、'))+'</p></div>'
    }else{
      if(k==='slot'&&d.materials[i]){
        const m=study.supplies(p,d).rows.find(x=>x.name===d.materials[i])
        body='<div class="forgeCurrent">'+mat(m.name,m.item)+'<span><strong>'+esc(m.name)+'</strong><small>'+
          esc(m.item?.[3]||'行囊暂无此材料')+'</small></span>'+(i?act('promote','设为主材'):'')+act('remove','移出')+'</div>'
      }
      header=searchHeader(p,d,l,title)
      if(word&&l.words.family){
        const f=l.edit,weapon=l.words.attack&&l.words.label==='武器'
        const debts=c.debts.filter(t=>!t.weapon||weapon||t.name===f.debt).map(t=>t.name)
        if(l.advanced)body+='<div class="craftExtras">'+
          select('condition','触发',['不指定','低血',...[...'金木水火土'].map(k=>k+'灵根')],f.condition||'不指定')+
          select('debt','代价',['不指定','负面',...debts],f.debt||'不指定')+
          '<span>接受一项代价，可多一条正面效果。</span></div>'
      }
      body+='<div class="craftScroll '+(word?'forgeWords':'craftIndex')+'"></div>'
    }
    if(op||word)foot='<footer class="craftOrder'+(word?' craftGlossary':'')+'"><span role="status" id="craftSelection">'+
      esc(op?l.edit.ops.join('、')||'可同时选多道工序':'')+'</span>'+act('confirm','确定','','craftApply')+'</footer>'
    header||='<header>'+backButton('back','返回')+'<h3>'+title+'</h3></header>'
    return '<div class="craftLeaf">'+header+body+foot+'</div>'
  }
  // 搜索、筛选和翻页只替换列表。换页不丢筛选，改条件从头开始。
  function mountSearch(box,l){
    const list=box.querySelector('.craftScroll'),head=box.querySelector('.craftSearch')
    const search=head.querySelector('#craftSearch')
    const entries=l.words?l.words.list.map(({name,dir,aliases,help},i)=>({i,title:name,more:dir,query:aliases,help})):l.entries
    const fields=[...head.querySelectorAll('select')]
    const ready=head.querySelector('[name=ready]')
    const prev=head.querySelector('[data-key="forge:prev"]'),next=head.querySelector('[data-key="forge:next"]')
    const state=l.search??={page:0,q:'',ready:false}
    search.value=state.q
    if(ready)ready.checked=state.ready
    for(const el of fields)el.value=state[el.name]||''
    function render(){
      const q=state.q.trim().toLowerCase()
      const matches=entries.filter(x=>(!state.ready||x.ready)&&fields.every(el=>!el.value||x[el.name==='filter'?'more':el.name]===el.value)&&
        [x.title,x.more,x.query,x.help].some(t=>t?.toLowerCase().includes(q)))
      head.querySelector('small').textContent=matches.length+' 项'
      let items=matches
      if(!l.words){
        const cols=getComputedStyle(list).gridTemplateColumns.split(' ').length
        const rows=Math.max(1,Math.floor((list.clientHeight-8)/59))
        const count=cols*rows,pages=Math.max(1,Math.ceil(matches.length/count))
        state.page=Math.max(0,Math.min(pages-1,state.page))
        items=matches.slice(state.page*count,(state.page+1)*count)
        head.querySelector('.craftPager').hidden=pages===1
        prev.disabled=state.page===0
        next.disabled=state.page===pages-1
        head.querySelector('.craftPager span').textContent=(state.page+1)+' / '+pages
        list.style.setProperty('--rows',rows)
      }
      list.innerHTML=items.length?items.map(x=>l.words?
        act('pick.'+x.i,esc(x.title),isOn(l.edit.words.includes(x.title))+' title="'+esc(x.help)+'" aria-description="'+esc(x.help)+'"'):
        act('pick.'+x.i,x.pic()+'<span><strong>'+esc(x.title)+'</strong><small>'+esc(x.more)+'</small></span><b>'+
          x.info+'</b>'+icon('right'),isOn(!!x.selected)+(x.disabled?' disabled':''))).join(''):
        '<p class="craftNone">'+(!entries.length?'暂无可选条目。':'没有匹配项，请换个名称或取消筛选。')+'</p>'
      if(l.words?.family&&!l.words.attack&&l.words.label!=='饰品'&&
        (q&&c.gear.some(x=>x.attack&&x.name.includes(q))||l.edit.words.some(w=>!l.words.family.has(w)))){
        if(!items.length)list.innerHTML=''
        list.insertAdjacentHTML('afterbegin','<div class="craftUnlock">本件出招时才可使用攻击词条。'+
          act('enable','设置出招'+icon('right'))+'</div>')
      }
      list.scrollTop=0
      if(l.words)showWords(l)
    }
    const extra=box.querySelector('.craftExtras')
    if(extra)extra.onchange=e=>{
      l.edit[e.target.name]=e.target.value==='不指定'?'':e.target.value
      l.words=model.options(hero(),l.edit)
      showWords(l)
    }
    head.oninput=()=>{
      state.page=0
      state.q=search.value
      state.ready=!!ready?.checked
      for(const el of fields)state[el.name]=el.value
      render()
    }
    render()
    if(!l.words){
      l.turn=step=>{
        state.page+=step
        render()
        if(step>0?next.disabled:prev.disabled)(step>0?prev:next).focus({preventScroll:true})
      }
      let lastWidth=list.clientWidth,lastHeight=list.clientHeight
      resize=new ResizeObserver(()=>{
        if(lastWidth===list.clientWidth&&lastHeight===list.clientHeight)return
        lastWidth=list.clientWidth;lastHeight=list.clientHeight
        render()
      })
      resize.observe(list)
    }
    if(matchMedia('(pointer:fine)').matches)search.focus({preventScroll:true})
  }
  function mountLeaf(box,l){
    if(box.querySelector('.tailor'))return tailor.mount(box,hero(),l)
    if(box.querySelector('#craftSearch'))return mountSearch(box,l)
    box.oninput=e=>{
      const el=e.target
      if(el.matches('input,select'))l.edit[el.name]=el.value==='随主材'?'':el.value
    }
  }
  function showWords(l){
    const {words,recipe,gearId}=l.edit
    const family=l.words.family
    const selected=family?new Set(words.map(w=>family.get(w))):null
    const badge=$('#craftPage .craftCount b')
    badge.textContent=words.length+'/'+l.words.max
    badge.setAttribute('aria-label','已选 '+words.length+' 项，最多 '+l.words.max+' 项')
    const hint=recipe?'另选词条将转为自由炼制':gearId?'重铸将替换原词条和代价':'未指定，按工艺生成'
    const notes=$('#craftSelection')
    const meaning=name=>{
      const t=l.words.list.find(t=>t.name===name)
      if(!t)return act('obsolete.'+words.indexOf(name),esc(name)+' · 移除','','craftClear')
      const text=(t.attack&&l.words.label!=='饰品'?'本件出招 · ':'')+t.help
      return '<span class="craftDefinition"><strong>'+esc(name)+'</strong><span>'+esc(text)+'</span></span>'
    }
    const problem=model.conflicts(l.edit,l.words)
    const extras=[l.edit.condition,l.edit.debt].filter(Boolean).join(' · ')
    const warning=recipe?'确认后转为自由炼制':gearId?'重铸将替换原词条和代价':''
    const old=l.previous?'　原词条　'+l.previous:''
    const info=[problem,extras,(words.length||extras?warning:hint)+old].filter(Boolean).join('　')
    notes.innerHTML=words.map(meaning).join('')+(info?'<span class="craftWordHint">'+esc(info)+'</span>':'')
    if(words.length)notes.scrollTop=notes.scrollHeight
    notes.tabIndex=notes.scrollHeight>notes.clientHeight?0:-1
    $('#craftPage .craftApply').disabled=!!gearId&&!words.length||!!problem||words.length>l.words.max
    for(const b of book.querySelectorAll('.forgeWords button')){
      if(!b.dataset.key?.startsWith('forge:pick.'))continue
      const chosen=words.includes(b.textContent)
      b.setAttribute('aria-pressed',chosen)
      b.disabled=!chosen&&l.words.max>1&&(words.length>=l.words.max||!!selected?.has(family.get(b.textContent)))
    }
  }

  function back(){
    const s=session()
    if(!view.work)return false
    if(s.leaf){
      if(s.leaf.writing){activate('cancelLook');return true}
      if(s.leaf.stage==='types'){activate('closeType');return true}
      if(s.leaf.stage==='shapes'){activate('target');return true}
      const key=s.leaf.key
      s.leaf=null
      draw('forge:'+key)
    }else{
      const i=methods.indexOf(view.work)
      view.work=''
      draw('forge:method.'+i)
    }
    return true
  }
  function activate(key){
    if(!$('#craftPage'))return
    const [a,id]=key.split('.'),i=Number(id),s=session(),l=s.leaf,p=hero()
    const refreshAt=(focus=key)=>draw('forge:'+focus)
    if(a==='method'){
      view.work=methods[i];s.leaf=null
      return refreshAt('home')
    }
    if(a==='back'||a==='home')return back()
    const d=active()
    if(['equipment','book','slot','form','ops','words','product'].includes(a)){
      s.leaf={kind:a,key,index:i,stage:a==='form'&&d.form==='装备'?'details':'',edit:{...d,words:[...d.words],ops:[...d.ops]}}
      draw()
      const box=$('#craftPage')
      if(!box.contains(document.activeElement))box.querySelector('button').focus({preventScroll:true})
      return
    }
    if(a==='reset'){
      s.plans[view.work]=model.create(view.work)
      return refreshAt()
    }
    if(a==='simulate'){
      const {command,rows}=model.plan(p,d)
      if(!command)return
      s.leaf=simulate(p,d,rows)
      return refreshAt('back')
    }
    if(a==='make'){
      const {command}=model.plan(p,d)
      if(command&&fillActionDraft(command,drafts.get(d)))drafts.set(d,command)
      return
    }
    if(a==='element'){
      d.element=d.element===id?'':id
      return refreshAt()
    }
    if(['up','down','max'].includes(a)){
      const field=$('#craftQty')
      const count=Number(d.qty)||1
      d.qty=Math.max(1,Math.min(9999,a==='max'?study.supplies(p,d).limit:count+(a==='up'?1:-1)))
      field.value=d.qty
      refresh(p,d)
      if(book.querySelector('[data-key="forge:'+a+'"]:disabled'))field.focus({preventScroll:true})
      return
    }
    if(a==='free'){
      drafts.delete(d)
      model.release(d)
      return refreshAt('form')
    }
    if(!l)return
    const f=l.edit
    if(a==='reshape'){l.stage='details';return refreshAt('target')}
    if((l.kind==='form'||l.kind==='ops')&&tailor.handle(p,l,a,id))return
    if(a==='op'){
      const op=c.ops[i]
      f.ops=f.ops.includes(op)?f.ops.filter(x=>x!==op):[...f.ops,op]
      return refreshAt()
    }
    if(a==='prev'||a==='next')return l.turn(a==='next'?1:-1)
    if(a==='advanced'){l.advanced=!l.advanced;return refreshAt()}
    if(a==='obsolete'){f.words.splice(i,1);return refreshAt('unpick')}
    if(a==='returnWords'){
      l.edit=l.wordCopy;l.kind='words';l.stage='';l.resumeWords=false
      return refreshAt('unpick')
    }
    if(a==='enable'){
      l.wordCopy={...f}
      if(f.gearId&&!f.ops.includes('改形'))f.ops=[...f.ops,'改形']
      l.kind=f.gearId?'ops':'form';l.stage='details';l.resumeWords=true
      return refreshAt('motion.近身')
    }
    if(a==='unpick'){
      f.words=[];f.debt=f.condition=''
      return refreshAt()
    }
    if(a==='pick'&&l.kind==='words'){
      const word=l.words.list[i].name
      f.words=f.words.includes(word)?f.words.filter(w=>w!==word):l.words.max===1?[word]:[...f.words,word]
      return showWords(l)
    }
    if(a==='confirm'){
      if(l.resumeWords&&l.stage==='details'){
        if(model.checkDesign(f,model.gear(p,f)))return
        l.kind='words';l.stage='';l.resumeWords=false
        return refreshAt('unpick')
      }
      if(l.kind==='ops'&&l.stage){l.stage='';return refreshAt('reshape')}
      if(l.kind==='words'&&f.recipe&&(f.words.length||f.debt||f.condition||f.mode!==d.mode||f.shape!==d.shape||f.近身!==d.近身||f.御物!==d.御物)){f.recipe=null;drafts.delete(d)}
      if(l.kind==='form'){
        if(f.form!==d.form||f.slot!==d.slot||f.subtype!==d.subtype||f.subtypeName!==d.subtypeName||f.specialty!==d.specialty)drafts.delete(d)
      }
      if(l.kind==='ops'&&!f.ops.includes('重铸')){f.words=[];f.debt=f.condition=''}
      if(l.kind==='ops'&&!f.ops.includes('改形')){
        Object.assign(f,{subtype:'',subtypeName:'',shape:'',name:'',description:'',mode:'',近身:null,御物:null})
      }
      Object.assign(d,f)
    }else if(l.kind==='book'){
      s.plans[view.work]=model.load(p.recipes[i])
    }else if(l.kind==='equipment'){
      const g=outfit.possessions(p)[i]
      if(g.id!==d.gearId){
        drafts.delete(d)
        Object.assign(d,{...model.create('装备改铸'),materials:d.materials,gearId:g.id,slot:g.位置,subtype:''})
      }
    }else if(l.kind==='slot'){
      const j=l.index
      if(a==='remove')d.materials.splice(j,1)
      else if(a==='promote')d.materials.unshift(...d.materials.splice(j,1))
      else{
        const chosen=l.entries[i]
        if(chosen.disabled)return
        if(d.materials[j]===chosen.title)return back()
        d.materials[Math.min(j,d.materials.length)]=chosen.title
      }
      if(d.recipe||d.method==='素材加工')drafts.delete(d)
      model.release(d)
    }
    return back()
  }
  return {page,mount,activate,back,methods}
})()
