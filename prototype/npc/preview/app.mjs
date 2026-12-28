const $ = id=>document.getElementById(id)
const levels = ['普通人物','重要人物','核心人物']
const scenes = [
  {
    place:'回春堂 · 柜前', title:'药铺初遇', identity:'药铺学徒',
    lead:'午后的日头照进药铺。你屈指叩了叩柜台，柜后探出半张脸来。\n“我叫林小满。掌柜出诊去了，您若信得过我，把方子给我瞧一眼？”',
    end:'他把空秤盘放平，又将你递来的药方捋了捋，移到窗下亮处。',
    fields:[['相貌','左眉尾有一道浅疤，笑时那半截眉毛总要先挑起来。'],['衣着','青布短衫，袖口扎着细绳，指尖还沾着药粉。']]
  },
  {
    place:'回春堂 · 后院', title:'灯下托付', identity:'回春堂学徒',
    lead:'灯芯噼啪一响。林小满从怀里摸出一本薄册，封皮上印着两枚褪色的手印。\n“闹疫那年，掌柜把我从渡口捡回来。我跟了他七年，头一次见他连脉也摸不准。明早您去南渡，能带上我么？”',
    turning:'你应了下来，把渡船的时辰写在册子末页。',
    end:'他看了两遍，把薄册仔细塞回怀里。起身走到门边，又回头问了一句：“船上让带药炉么？”',
    fields:[['来历','七年前流落南渡，回春堂掌柜收留了他，教他辨药。'],['所求','想随你回南渡，查清这场旧疫为何又起。'],['牵挂','救过他性命的掌柜，如今也染了病。']]
  },
  {
    place:'南渡 · 旧药庐', title:'风雪拜师', identity:'亲传弟子',
    lead:'林小满捧起拜师茶，茶盏上那道裂纹已经用铜钉锔好了。\n“师父，等我学成了，想沿河设几处药庐。往后再闹病，穷人家也能就近看上大夫。”',
    turning:'你接过茶，喝了一口。他伏地行完了最后一礼。',
    end:'门外积雪簌簌落下。林小满起身去扶那扇歪斜的门，仰头打量了片刻：“这根梁，明日就得换。”',
    fields:[['师徒之缘','你在南渡旧药庐受了他的拜师茶，正式收他为亲传弟子。'],['心愿','沿河开设药庐，叫两岸穷苦人家也能求医。'],['眼前打算','先修好南渡这间旧药庐，开春便能接诊。']]
  }
]
const oldFields = [
  ['旧日印象','左眉尾一道浅疤，笑时眉梢微挑。'],
  ['一同走过','你曾带他从回春堂渡江寻药，合力救下染疫的掌柜。']
]
const options = [
  ['first','首次正式登场'], ['up','普通人物 → 重要人物'],
  ['core','重要人物 → 核心人物'], ['jump','普通人物 → 核心人物'],
  ['again','同级重逢'], ['late','本轮临场转折'], ['follow','下一轮主动补升'], ['manual','玩家指定升级']
]
let tier=1, mode='up', fields=[], sent=false
const upgrading=()=>['up','core','jump','late','follow','manual'].includes(mode)
const command=()=>'（将林小满的人物重要性提升为'+levels[tier]+'）'
const el=(tag,text,cls)=>{
  const node=document.createElement(tag)
  if(text!=null) node.textContent=text
  if(cls) node.className=cls
  return node
}
function rows(list, marked=false){
  const dl=el('dl')
  for(const [key,value] of list){
    if(!value.trim())continue
    const row=el('div',null,marked?'row new':'row')
    row.append(el('dt',key),el('dd',value))
    dl.append(row)
  }
  return dl
}
function render(){
  const scene=scenes[tier], card=$('portrait')
  const late=mode==='late', declined=upgrading() && !late && !$('accept').checked
  const again=mode==='again'
  const follow=mode==='follow', manual=mode==='manual'
  const prior = mode==='jump' ? 0 : tier-1
  const priorRows=oldFields.slice(0,Math.max(0,prior+1))
  $('place').textContent=scene.place
  $('scene').textContent=again?'故人重逢':scene.title
  $('before').textContent=again?'隔着药铺门口那排晒干的紫苏，你一眼就认出了林小满。'
    :scene.lead+(scene.turning && !declined?'\n'+scene.turning:'')
  $('after').textContent=again?'他从柜台后探出头来，左边的眉梢先挑了一下。“好久不见。”'
    : declined ? (tier===1?'你摇了摇头。“留下来照看掌柜。南渡的事，我先去探个究竟。”':'你将茶盏轻轻推了回去。“这一礼，等你想清楚再拜。”')
    :scene.end
  if(again && tier===2) $('after').textContent='他搁下手中的药杵，掀帘迎了出来。“师父，您回来了！”'
  if(follow){
    $('scene').textContent=tier===1?'次日启程':'修缮药庐'
    $('before').textContent=tier===1?'天才蒙蒙亮，林小满就抱着药炉等在门外。他展开昨夜记下船期的册子，指了指东边。':'翌日，林小满踩着梯子量屋梁。听见你的脚步，他低头唤了声“师父”。'
    $('after').textContent=tier===1?'“再不走就误船了。”':'“这根梁要换。您帮我扶一扶梯子。”'
  }
  if(manual){
    $('place').textContent='回春堂 · 柜前'
    $('scene').textContent='午后理药'
    $('before').textContent='林小满将晒好的甘草装进柜斗。门前风铃响了两声，他抬起头来。'
    $('after').textContent='“掌柜在后院，您稍坐。”'
  }
  card.className='t'+tier
  card.replaceChildren()
  if(manual && !sent){
    card.hidden=true
    $('result').textContent='林小满仍是普通人物。点击填入指令不会调级，删除后不生效。'
    return
  }
  card.hidden=late || declined
  if(late || declined){
    $('result').textContent=late?'本轮记下'+(tier===1?'同行约定':'师徒关系')+'，保留'+levels[prior]+'等级。下一轮 DS 可以依据这段已选正文重新判断。'
      :follow?'本轮未通过补升核验。保留上轮事实和原等级。'
      :'沿用'+levels[prior]+'。撤销本次补录和升级面板，原档不变。'
    return
  }
  const head=el('div',null,'cardHead')
  head.append($('herb').content.cloneNode(true))
  const label=el('div',null,'label')
  label.append(el('span',levels[tier]),el('span',again?'重逢':follow?'接续补录':upgrading()?'档案补录':'初见'))
  const name=el('div',null,'name')
  name.append(el('h3','林小满'),el('span',manual?'药铺学徒':scene.identity))
  head.append(label,name)
  card.append(head)
  const entries = fields.filter(([,v])=>v.trim())
  if(!again) card.append(rows(entries,upgrading()))
  const history = again ? [...oldFields.slice(0,tier),...scene.fields] : manual ? oldFields.slice(0,1) : upgrading() ? priorRows : []
  if(history.length){
    const details=el('details')
    details.append(el('summary',again?'展开已知档案':'查看此前已知的资料'),rows(history))
    card.append(details)
  }
  $('result').textContent=again?'沿用原档，默认折叠。持续同场交谈不重复弹出面板。'
    :manual?'按玩家指令升为'+levels[tier]+'。林小满仍是药铺学徒，身份、修为和好感保持不变。'
    :follow?'上轮的'+(tier===1?'同行约定':'拜师礼')+'已核实。本轮补升为'+levels[tier]+'，不重复演出，也不改上轮正文。'
    :upgrading()?'采用'+levels[tier]+'面板，新增 '+entries.length+' 项公开资料。保留往事与原有数值。'
    :'按'+levels[tier]+'直接登场。仅显示当前已知的 '+entries.length+' 项描写。'
}
function setup(submitted=false){
  sent=submitted
  const manual=mode==='manual'
  const scene=scenes[tier], canEdit=mode!=='again' && mode!=='late' && (!manual || sent)
  $('accept').checked=true
  $('choice').hidden=!upgrading() || !canEdit || manual
  $('choice').lastChild.textContent=mode==='follow'?'已核实上轮事实，允许补升':'正文已满足升级条件'
  $('next').hidden=mode!=='late'
  $('manual').hidden=!manual || sent
  $('insert').textContent='填入升为'+levels[tier]+'的指令'
  $('command').value=''
  $('submit').disabled=true
  $('plan').textContent=mode==='late'?'事先没有预留面板。转折在正文里自然发生，本轮只核验事实。'
    :mode==='follow'?'DS 读取上轮已选正文，确认'+(tier===1?'两人已约好同行':'拜师礼已完成')+'。本轮补写档案即可。'
    :manual?'玩家指定从普通人物升为'+levels[tier]+'。本例只模拟输入和发送，不连接酒馆。'
    :mode==='again'?'旧人再次进入场景，不重写外貌与往事。'
    :mode==='jump'?'一次跨两级。合并所缺字段，只展示一张核心人物面板。'
    :upgrading()?'先预留升级位置。承诺或拜师确实成立后，才采用补录。'
    :'直接使用本级面板，已有资料由程序带入。'
  $('hint').textContent=!canEdit?'本轮没有补录请求。':'改写下方文字可即时试读。清空某项即可隐藏，旧档不受影响。'
  fields=scene.fields.map(row=>[...row])
  if(manual){
    fields=[['做事习惯','晒过的药材，他都先掰开一截，确认芯里也干透了才肯装柜。'],['眼前所求','想趁掌柜在店里，学会独自核对一张药方。']]
    if(tier===2) fields.push(['心愿','有朝一日，能像掌柜一样独自出诊。'])
  }
  if(mode==='jump') fields.unshift(['往事','他曾随你渡江寻药，救回了养大他的掌柜。'])
  if(tier>0 && mode==='first') fields.unshift(['相貌','左眉尾一道浅疤，笑时眉梢微挑。'])
  $('editor').replaceChildren()
  if(canEdit){
    fields.forEach(([key,value],i)=>{
      const label=el('label',key), input=el('textarea')
      input.value=value
      input.rows=2
      input.maxLength=160
      input.oninput=()=>{fields[i][1]=input.value;render()}
      label.append(input)
      $('editor').append(label)
    })
  }
  render()
}
function selectTier(value){
  tier=value
  mode=['first','up','core'][tier]
  for(const button of document.querySelectorAll('nav button'))button.setAttribute('aria-pressed',String(+button.dataset.tier===tier))
  $('mode').replaceChildren()
  for(const [key,text] of options){
    if((key==='up' && tier!==1) || (['core','jump'].includes(key) && tier!==2) || (['late','follow','manual'].includes(key) && tier===0))continue
    $('mode').append(new Option(text,key))
  }
  $('mode').value=mode
  setup()
}
for(const button of document.querySelectorAll('nav button'))button.onclick=()=>selectTier(+button.dataset.tier)
$('mode').onchange=()=>{mode=$('mode').value;setup()}
$('accept').onchange=render
$('next').onclick=()=>{mode='follow';$('mode').value=mode;setup()}
const hasCommand=()=>$('command').value.split(/\r?\n/).some(line=>line.trim()===command())
$('command').oninput=()=>{$('submit').disabled=!hasCommand()}
$('insert').onclick=()=>{
  const input=$('command')
  if(!hasCommand())input.value+=(input.value?'\n':'')+command()
  input.oninput()
  input.focus()
}
$('submit').onclick=()=>{if(hasCommand())setup(true)}
$('reset').onclick=()=>setup()
selectTier(1)
