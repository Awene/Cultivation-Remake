// 所有数值来自该候选当次的文字回执。缺少前值时共用修为条只画终点。
import * as view from './library.mjs'
import {art} from './media.mjs'
import {node,pointNotice} from './common.mjs'

const scenes=new Map([['资产变动','bill'],['物品变动','changes'],['快捷维修','repair'],
  ['素材加工','production'],['自由炼制','production'],['按方炼制','production'],['装备改铸','production'],
  ['遭遇妖兽','encounter'],['伙伴进化','evolution'],
  ['喂养灵兽','feed'],['传授灵兽','teach'],['器灵','spirit']])
export function sceneKind(data){
  if(data.标题)return scenes.get(data.标题)
  if(data.时间||data.地点)return 'scene'
}
function picture(kind,name,size=38,definition){
  const span=node('span')
  span.innerHTML=RemakeIcons.icon(definition??{名称:name},{kind,name,size})
  if(kind==='灵兽'&&definition){
    span.style.display='block'
    RemakeCompanionArt.mount(span,RemakeIcons.ref(definition,{kind,name}))
  }
  return span
}
function notes(parent,rows){
  if(!rows.length)return
  const box=node('div','notes')
  for(const text of rows)box.append(node('span',/失败|中断|寿尽|重创|溢出|已失元[阴阳]|丹毒已满/.test(text)?'cost':'',pointNotice(text)))
  parent.append(box)
}

function banner({data:d}){
  if(!d.时间&&!d.地点)return
  const card=node('section','compact')
  card.id='banner'
  card.innerHTML=view.bannerHTML
  const find=key=>card.querySelector('#'+key)
  const {date,hour}=view.splitTime(d.时间||'')
  const month=Number(date.match(/(\d+)月/)?.[1])
  if(hour&&month>=1&&month<=12){
    const sky=view.linkSky(month,'子丑寅卯辰巳午未申酉戌亥'.indexOf(hour[0]),view.readWeather(d.天气||''),card)
    card.querySelector('.dial').dataset.season=sky.season
    card.querySelector('.almanac').setAttribute('href',art('seasons'))
  }else card.querySelector('.dial').remove()
  const places=(d.地点||'').split(' · ')
  const where=places.pop()
  for(const [k,v] of Object.entries({date,hour,weather:d.天气,region:places.join(' · '),where})){
    find(k).textContent=v||''
    find(k).hidden=!v
  }
  if(d.经过时间||d.变化?.length)notes(card,[d.经过时间&&'经过 '+d.经过时间,...(d.变化||[])].filter(Boolean))
  return card
}

function contract({data:d}){
  const title=d.标题?.match(/^历练 · (.+) · (.+)$/)
  if(!title||!d.变化?.length)return
  const card=node('section','deed'),sheet=node('div','scrollPaper'),artwork=node('div','illust')
  artwork.append(node('div','painting'))
  const writing=node('div','writing'),head=node('div','deedTitle'),subject=node('div','subject')
  subject.append(node('h2',title[1].length>10?'longTitle':'',title[1]))
  head.append(subject,node('span','status',title[2]))
  writing.append(head)
  const terms=node('details')
  terms.append(node('summary','','委托约定'))
  for(const line of d.变化){
    const pair=line.match(/^(委托方|目标|交付|约定报酬|交物|期限|进展) · (.+)$/)
    const row=node('div','term')
    if(pair)row.append(node('b','',pair[1]),node('span','',pair[2]))
    else row.textContent=line
    if(pair&&title[2]==='已结清'&&pair[1]!=='进展')terms.append(row)
    else writing.append(row)
  }
  if(terms.childElementCount>1)writing.append(terms)
  sheet.append(artwork,writing)
  card.append(sheet)
  return card
}

function progress(page,entries){
  const track=node('div','progress')
  page.append(track)
  view.Progress.draw(track,entries)
}
function result(title,symbol,context,portrait){
  const page=node('section','result'),head=node('header','result-top'),mark=node('span','art')
  if(portrait)mark.append(portrait)
  else mark.innerHTML='<svg viewBox="0 0 180 150" aria-hidden="true"><use href="#'+symbol+'"/></svg>'
  head.append(mark,node('h2','',title),node('span','ruling'))
  if(context)head.append(node('div','context',context))
  page.append(head)
  return page
}
function practice({type,data:d}){
  if(!d.变化?.length)return
  const page=result(d.标题||'打坐',type==='dual'?'dual':type==='medicine'?'pill':'lotus',d.经过时间)
  const tail=[],entries=[]
  let current,delta
  for(const row of d.变化){
    const both=type==='dual'&&row.match(/^(.+) · 修为 \+([\d.e+-]+) 个百分点(（含额外 .+?）)? · (\S+) ([\d.e+-]+)%$/)
    const gain=type!=='dual'&&row.match(/^修为 \+([\d.e+-]+) 个百分点$/)
    const end=type!=='dual'&&row.match(/^(\S+) · 进度 ([\d.e+-]+)% · (丹毒 .+)$/)
    if(both){
      entries.push({name:both[1],delta:Number(both[2]),current:{realm:both[4],progress:Number(both[5])},note:both[3]})
    }else if(gain&&delta==null)delta=Number(gain[1])
    else if(end&&!current){
      current={realm:end[1],progress:Number(end[2])}
      tail.push(end[3])
    }else tail.push(row)
  }
  if(current)entries.push({actor:'',current,delta})
  else if(delta!=null)tail.unshift('修为 +'+delta+' 个百分点')
  if(entries.length)progress(page,entries)
  if(type==='medicine'&&tail.some(line=>/^丹毒 100(?: · |$)/.test(line))&&!tail.some(line=>line.includes('丹毒已满')))
    tail.push('丹毒已满')
  notes(page,tail)
  return page
}

function breakthrough({data:d}){
  const title=d.标题?.match(/^(?:(.+) · )?(突破成功|突破失败|引气入体) · (\S+) → (\S+)$/)
  if(!title||!d.变化?.length)return
  const page=result(title[2],'gate',title[1])
  const realm=d.变化.find(s=>s.startsWith('当前 '))?.slice(3)
  const end=d.变化.find(s=>s.startsWith('修炼进度 '))?.match(/^修炼进度 ([\d.e+-]+)%$/)
  const success=title[2]!=='突破失败'
  if(!realm||!end||!Number.isFinite(Number(end[1]))||success&&realm!==title[4])return
  if(!success)page.append(node('p','target',title[3]+' → '+title[4]+' · 未成'))
  progress(page,[{actor:title[1]??'',current:{realm,progress:Number(end[1])},previous:success?{realm:title[3]}:undefined}])
  const more=node('details','reckoning')
  more.append(node('summary','','破境明细'))
  for(const line of d.变化){
    if(line==='当前 '+realm||line===end[0])continue
    if(/^(品质 · |五维 \+|寿命 |剩余气血 |强度 |体质 · |气血)/.test(line))page.append(node('p','keyline',pointNotice(line)))
    else more.append(node('p','',line))
  }
  if(more.childElementCount>1)page.append(more)
  return page
}

function feeding({data:d,companion,feeding:record}){
  const tail=[...(d.变化||[])]
  const pattern=/^(.+)吞食「([^「」]+)」×(\d+)，(突破至|当前)(\S+) ([\d.e+-]+)%$/
  const index=tail.findIndex(line=>pattern.test(line))
  const m=index>=0&&tail.splice(index,1)[0].match(pattern)
  if(!m)return
  const page=result(m[1],null,null,picture('灵兽',m[1],52,companion))
  const food=node('div','context')
  food.append(picture('素材',m[2],38,record?.food),node('span','','吞食 '+m[2]+' × '+m[3]))
  page.firstChild.append(food)
  progress(page,[record?.current?record:{current:{realm:m[5],progress:Number(m[6])},breakthrough:m[4]==='突破至'}])
  notes(page,tail)
  return page
}
function teaching({data:d,companion,lesson}){
  if(!d.变化?.length)return
  const pair=view.parseReceipt(d)
  if(!pair){
    const page=result('传授灵兽','stream',d.经过时间)
    notes(page,d.变化)
    return page
  }
  const page=result(pair.name,null,'第 '+pair.slot+' 槽 · '+(d.经过时间||pair.hours+'时辰'),picture('灵兽',pair.name,52,companion))
  if(lesson?.before?.名称===pair.before&&lesson?.after?.名称===pair.after){
    const moves=node('div')
    moves.id='moves'
    page.append(moves)
    view.skillCards(page).draw(moves,{...lesson,name:pair.name,slot:pair.slot,teaching:true})
    notes(page,d.变化.filter(line=>!view.parseReceipt({变化:[line]})))
    return page
  }
  const move=node('div','lesson')
  for(const [i,name] of [pair.before,pair.after].entries()){
    if(i)move.append(node('span','','→'))
    const label=node(i?'strong':'span')
    label.append(picture('功法',name),name)
    move.append(label)
  }
  page.append(move)
  notes(page,d.变化.filter(line=>!view.parseReceipt({变化:[line]})))
  return page
}
function spirit({data:d}){
  const tail=[...(d.变化||[])]
  const pattern=/^(.+)已(绑定|离体|归器)，本体为(.+)的「(.+)」。$/
  const index=tail.findIndex(line=>pattern.test(line))
  const m=index>=0&&tail.splice(index,1)[0].match(pattern)
  if(!m)return
  const page=node('div'),wide=m[2]==='绑定'
  const row=node('section',wide?'wide':'fine')
  row.dataset.op=m[2]
  row.setAttribute('aria-label','器灵'+m[2])
  row.innerHTML=view.spiritMark
  row.querySelector('.sweep').setAttribute('d','M50 50V16')
  const info=node('div',wide?'details':'words')
  const title=wide?node('div','headline'):info
  if(wide){
    title.append(node('span','tag','器灵'))
    info.append(title)
  }
  title.append(node(wide?'h2':'span','who',m[1]),node('span','state','已'+m[2]))
  info.append(node('div',wide?'bodyline':'item','持有者　'+m[3]))
  row.append(info)
  if(!matchMedia('(prefers-reduced-motion:reduce)').matches)row.classList.add('play')
  page.append(row)
  notes(page,tail)
  return page
}
function inventory(panel){
  if(!panel.data.变化?.length)return
  const el=node('section')
  const bill=panel.data.标题==='资产变动'
  el.id=bill?'bill':'changes'
  el.setAttribute('aria-label',panel.data.标题)
  const paint=bill?view.drawBill:view.drawChanges
  paint(el,panel,node)
  if(!el.hidden)return el
}
const bannerCSS=`
.paper #banner{background:linear-gradient(105deg,var(--paper),transparent),var(--art-cloud) center 72%/cover;border-block:1px solid var(--line);overflow:hidden}
.paper #banner #region{display:block;flex:1 0 100%;font:15px/1.4 var(--kai);color:var(--soft)}
.paper #banner .notes{flex-basis:100%;display:flex;gap:4px 18px;color:var(--jade);flex-wrap:wrap;border-top:1px solid var(--edge);padding-top:5px}
.paper #banner .when{flex-wrap:wrap}
.paper #banner::before{opacity:.74}
.paper[data-theme=night] #banner{background:linear-gradient(110deg,#152035fa,#192740dc),var(--art-cloud) center/cover}
.paper #banner .dial{flex:none;width:58px}
@container(max-width:450px){.paper #banner .dial{width:42px}.paper .when{font-size:16px}}
`
const questCSS=`
.paper .deed{--axis:26%;margin:0}
.status{color:var(--seal);border:1px solid;padding:1px .45em;flex:none;letter-spacing:.05em}
.term{display:flex;align-items:baseline;margin-block:6px;gap:16px}
.term b{flex:none;color:var(--gold);font-weight:500;min-width:4em}
.deedTitle{padding-bottom:10px;margin-bottom:12px;border-bottom:1px solid var(--line)}
.deed details summary{color:var(--seal)}
@container(max-width:580px){.paper .deed .scrollPaper{display:block}.paper .deed .illust{display:none}
.paper .deed .writing{margin:0;padding:20px 28px}.term{gap:8px;flex-wrap:wrap}.term b{min-width:2em}.deedTitle{flex-wrap:wrap}}
`
const resultCSS=`
.paper .result{margin:0}.paper .art img{display:block}
.lesson,.lesson>*{display:flex;align-items:center;gap:10px;flex-wrap:wrap}
.lesson{justify-content:center;margin-top:10px;color:var(--soft)}
.lesson strong,.keyline{color:var(--jade)}
.keyline,.target{margin-top:6px}.target{color:var(--seal)}
.reckoning{border-top:1px solid var(--line);margin-top:12px;padding-top:6px;font-size:17px;color:var(--soft)}
summary{color:var(--gold);min-height:36px;display:flex;align-items:center;gap:8px}
summary::after{content:"⌄"}details[open]>summary::after{transform:rotate(180deg)}
`
const track=fn=>[[view.ProgressCSS,view.ResultCSS,resultCSS],fn,view.progressArt]
const time=[[view.BannerCSS,bannerCSS],banner]
export const receiptLayouts={
  start:time,scene:time,quest:[[view.QuestCSS,questCSS],contract],repair:[[view.RepairCSS],panel=>view.RepairUI.render({panel})],
  marrow:[[view.MarrowCSS],panel=>view.MarrowUI.render({panel})],
  bill:[[view.PackCSS,view.BillCSS],inventory],changes:[[view.PackCSS,view.ChangesCSS],inventory],
  cultivation:track(practice),medicine:track(practice),dual:track(practice),breakthrough:track(breakthrough),
  teach:[[view.ProgressCSS,view.ResultCSS,resultCSS,view.RiseCSS],teaching,view.riseArt+view.progressArt],feed:track(feeding),spirit:[[view.SpiritCSS],spirit,view.spiritArt]
}
