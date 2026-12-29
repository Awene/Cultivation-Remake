// 试阅的场景文字和画稿单独维护。切换样例仅选择已有回执。
function line(tag,text){
  const elem=document.createElement(tag)
  elem.textContent=text
  return elem
}
// 供楼末落点与合卷账单共用。
function splitTime(value){
  const m=value.match(/^(.*?)([子丑寅卯辰巳午未申酉戌亥]时)$/)
  return m?{date:m[1],hour:m[2]}:{date:value,hour:''}
}
function changeRow(text){return line('span',text)}
;(()=>{
  const $=id=>document.getElementById(id)
  const stories={
    bridge:[
      ['执事抬起镇纸，露出底下一张新契。墨还没干，落款处已经沾了几粒雪。','“桥南还有半截石墩。”他把一卷拓纸递给你，“趁天还亮，去瞧瞧。”'],
      ['你翻身攀住桥沿，伸手拂去薄雪。指尖触到一道突起的硬棱。','溪水明明往东流，那些细细的冰枝，却全朝着西边。'],
      ['最后一寸拓纸从石面揭开，断口两侧的冰纹在纸上严丝合缝地接了起来。','你把晾干的拓片卷进竹筒，沿来路下山。'],
      ['执事将拓片对着灯火看了两遍，取出一把鞘上镶银的长剑，连同药瓶和灵石一并递来。','归雪出鞘半寸，一线寒光便从案上掠了过去。']
    ],
    private:[
      ['韩映雪解下腰间的铜钥匙，放进你掌心。钥匙柄上也刻着一枝梅花。','“最里头那口樟木箱，一拧就开。”她顿了顿，“带回来就好。”'],
      ['韩映雪接过信，指腹轻轻抚过封口的梅花印。她把早已数好的灵石递给你。','她一直等到你走出院门，才把信翻到了正面。']
    ],
    many:[
      ['丹房檐下排开十二只空匣。值炉执事从袖里摸出一份折了三折的药单，铺满了半张桌子。','“从赤霞芝到寒潭雪蕊，依次装匣，分量都写在上头了。”'],
      ['执事验过最后一匣药材，在名册上勾下一笔。里间的弟子随即抬来两口大木箱。','炉里火势渐旺，檐下的积雪融成细细一线。']
    ],
    long:[
      ['老掌柜从柜底取出一卷舆图。长夜岭上，七个墨圈挨得极近。','他又补上一句，“庙里住的那几个人，也请替我打听打听。”'],
      ['换马簿翻到了底，账页上总共只有六道押印。','你合上簿子，把那片从门后取下来的货签夹进账页。']
    ],
    together:[['你把桥南看到的冰纹记在纸上，随值炉弟子穿过长廊。','丹房门前，送药的最后一只匣子也到了。','趁炉火还没升起，执事又托你办一件小事。','出门时正遇上韩映雪和藏书楼的弟子。你把家书和剑谱分别交还，两人当面付清了酬劳。']],
    fail:[['你拨开压住书匣的焦木，指尖一碰，匣中那角书皮就碎成了灰。','风从破窗灌进来，灰烬顺着墙根打了个旋。']],
    abandon:[['你将巡夜的木牌放回案上，说明今夜另有去处，请堂中另遣一人。','值守弟子点点头，从名簿上划去了你的名字。']],
    expired:[['你在山道上耽搁了一阵。赶到山门时，迎客的车马早已过去，只剩下一串浅浅的车辙。']],
    favor:[
      ['守阁弟子把手里的帚往墙边一靠。“你要见的人，平日很少下楼。”','他伸出三根手指，“古碑背后，三行字。你若拓得清楚，我替你引见。”'],
      ['守阁弟子把拓本捧到明处，逐字辨过，随即向你招了招手。','“走吧，我带你去见他。”']
    ]
  }
  const scenes={bridge:'bridge',private:'post',many:'fire',long:'maple',favor:'tablet',fail:'burn',abandon:'watch'}
  const stages={接取:'接取',推进:'推进',达成:'待交差',交付:'已结清',失败:'失败',放弃:'放弃',逾期:'逾期'}
  const all=window.QuestSamples
  const reduced=matchMedia('(prefers-reduced-motion: reduce)')
  let current,step,endMode,paused=false,visible=[]
  function button(text,fn){
    const b=line('button',text)
    b.type='button'
    b.onclick=fn
    return b
  }
  // 连阅只替换本地样例。打开细目、切到后台或主动换页时停止翻页。
  let timer
  function stop(){
    clearTimeout(timer)
    timer=null
    $('sequence').textContent='连看四幕'
    $('sequence').setAttribute('aria-pressed','false')
  }
  function play(i){
    step=i
    endMode=false
    display()
    if(i===current.events.length-1){stop();return}
    $('sequence').textContent='停止连阅'
    $('sequence').setAttribute('aria-pressed','true')
    timer=setTimeout(()=>play(i+1),i===1?4200:5900)
  }
  $('sequence').onclick=()=>timer?stop():play(0)
  document.addEventListener('click',event=>{
    if(timer&&!event.target.closest('#sequence'))stop()
  },true)
  document.addEventListener('keydown',event=>{
    if(event.key==='Escape'||event.key==='Tab')stop()
  })
  document.addEventListener('visibilitychange',()=>{if(document.hidden)stop()})
  function store(){
    const q=new URLSearchParams({case:current.id,step:step+1})
    if(endMode)q.set('place','end')
    if(paused)q.set('still','1')
    try{history.replaceState(null,'','#'+q)}catch{/* 只读浏览器仍可试阅 */}
  }
  function read(){
    stop()
    if($('viewer').open)$('viewer').close()
    const q=new URLSearchParams(location.hash.slice(1))
    current=all.find(v=>v.id===q.get('case'))||all[0]
    step=current.id==='together'?0:Math.min(current.events.length-1,Math.max(0,(Number.parseInt(q.get('step'),10)||1)-1))
    endMode=q.get('place')==='end'
    paused=q.has('still')
    preferences()
    display()
  }
  function preferences(){
    document.documentElement.dataset.theme=RemakeTheme.dark?'night':'day'
    document.documentElement.classList.toggle('quiet',paused||reduced.matches)
    document.querySelector('meta[name=theme-color]').content=RemakeTheme.dark?'#151f32':'#f4f5f8'
    $('theme').textContent=RemakeTheme.dark?'日读':'夜读'
    $('motion').textContent=reduced.matches?'已减弱动效':paused?'开启动效':'暂停动效'
    $('motion').disabled=reduced.matches
    $('again').disabled=reduced.matches
    $('motion').setAttribute('aria-pressed',String(paused||reduced.matches))
  }
  function ledger(toggle){
    $('report').hidden=!toggle
    $('bill').setAttribute('aria-expanded',String(toggle))
  }
  function book(expired,paid){
    $('book').hidden=!paid.length&&!expired
    $('entries').hidden=!paid.length
    ledger(false)
    $('ending').hidden=true
    if(expired)drawEnding({end:expired.panel})
    if(!paid.length)return
    $('bill').querySelector('small').textContent=paid.length
    renderLedger($('report'),paid.map(e=>e.panel))
    // 账单沿用合卷的收支汇总和明细；图标只补本楼可见的交割定义。
    for(const li of $('ledgerTotals').querySelectorAll('.goods li')){
      const name=Array.from(li.childNodes).find(n=>n.nodeType===Node.TEXT_NODE)?.textContent
      const item=paid.flatMap(e=>e.art).find(a=>a.name===name)
      if(item)li.querySelector('img').outerHTML=RemakeIcons.icon(item.def,{kind:item.kind,name,size:25})
    }
    ledger(true)
  }
  function display(){
    const {id,events}=current
    const together=id==='together',event=events[step]
    const mayPlace=!together&&event.op==='交付'&&Boolean(event.terms.currency||event.art.length)
    if(!mayPlace)endMode=false
    const position=$('position')
    position.hidden=!mayPlace
    position.textContent=endMode?'改放正文中段':'改放楼末账单'
    $('again').hidden=id==='expired'||endMode
    $('sequence').hidden=id!=='bridge'||endMode
    visible=together?events:[event]
    for(const b of $('situations').children)b.setAttribute('aria-pressed',String(b.dataset.case===id))
    if($('steps').dataset.sample!==id){
      $('steps').dataset.sample=id
      const controls=together||events.length===1?[]:events.map(({op},i)=>button(stages[op],()=>{
        step=i
        display()
      }))
      $('steps').replaceChildren(...controls)
    }
    Array.from($('steps').children).forEach((b,i)=>{
      b.setAttribute('aria-pressed',String(i===step))
      b.classList.toggle('done',i<step)
    })
    $('summary').textContent=current.description
    document.title=current.label+' · 历练委托'
    const prose=$('prose')
    const words=stories[id][step]
    const body=visible.filter(e=>e.placement==='body'&&!endMode)
    const end=visible.filter(e=>e.op==='交付'&&(endMode||e.placement==='end'))
    const out=[line('p',words[0])]
    for(const [i,e] of body.entries()){
      const scene=together?['bridge','fire','ward'][i]:id==='bridge'&&e.op==='交付'?'prize':scenes[id]
      out.push(QuestUI.render(e,scene,together&&i>0))
      if(words[i+1])out.push(line('p',words[i+1]))
    }
    if(endMode&&words[1])out.push(line('p',words[1]))
    prose.replaceChildren(...out)
    book(visible.find(e=>e.op==='逾期'),end)
    store()
  }
  $('situations').replaceChildren(...all.map(sample=>{
    const b=button(sample.label,()=>{current=sample;step=0;endMode=false;display()})
    b.dataset.case=sample.id
    return b
  }))
  $('position').onclick=()=>{
    endMode=!endMode
    display()
  }
  $('bill').onclick=()=>ledger($('report').hidden)
  $('book').onkeydown=ev=>{
    if(ev.key==='Escape'&&!$('report').hidden){ledger(false);$('bill').focus({preventScroll:true})}
  }
  $('raw').onclick=()=>{
    const pre=document.createElement('pre')
    pre.textContent=JSON.stringify(visible.map(e=>e.panel),null,2)
    QuestUI.open(current.label+' · 当楼回执',pre)
  }
  $('theme').onclick=RemakeTheme.toggle
  $('motion').onclick=()=>{
    paused=!paused
    preferences()
    store()
  }
  $('again').onclick=()=>{
    paused=false
    preferences()
    // CSS 入场动画结束后已从时间线移除，重绘试阅节点即可完整重放。
    display()
  }
  RemakeTheme.onChange(preferences)
  reduced.addEventListener('change',()=>{stop();preferences()})
  window.addEventListener('hashchange',read)
  read()
})()
