// 本格修仙共用器物图鉴。兼容 TT、ShadowRoot 与直接打开的 file: 试阅。
// 只读物件定义，不接触聊天、存档或随机数。图片资源按纹样/五行/品阶复用。
;(() => {
'use strict'
if(globalThis.RemakeIcons?.register)return
if(globalThis.window?.frameElement?.remakeOpening && globalThis.parent.RemakeIcons?.register){
  globalThis.RemakeIcons=globalThis.parent.RemakeIcons
  return
}
const forms = new Map()
const make = (id, draw) => forms.set(id,draw)
const grades = ['凡','黄','玄','地','天']
const elements = ['金','木','水','火','土']
// 高光、主色、中调、暗部、底色。未记录五行的物品使用墨青。
const colors = {
  金:['#ffffef','#fff7a9','#e0bb4a','#8d7024','#312b1d'],
  木:['#f5ffce','#96ffa7','#28be83','#116a55','#0b2632'],
  水:['#f2ffff','#97eaff','#37a9ea','#18589e','#111a45'],
  火:['#fffbd2','#ffaf50','#f04427','#a21c29','#400e27'],
  土:['#fff3c6','#eca772','#ae6439','#683528','#331e24'],
  混沌:['#fff9ff','#fdc7fa','#aa73f7','#523b91','#211737'],
  无:['#ffffff','#c1e2df','#7b9aae','#455c77','#1a283d']
}
const slots = {
  武器:'blade',头部:'hat',上装:'top',下装:'skirt',足部:'shoe',饰品:'jade',外套:'mantle',
  内衣:'wrap',袜装:'hose',灵兽:'fox',傀儡:'doll',心法:'meditate',身法:'move',护体:'protect'
}
const types = {
  武器:'jian',头部:'crown',上装:'robe',下装:'skirt',足部:'boots',饰品:'pendant',外套:'mantle',内衣:'wrap',袜装:'hose',
  刀剑:'jian',长兵:'spear',重器:'hammer',软兵:'whip',拳套:'fist',射器:'bow',盾牌:'guard',扇类:'fan',乐器:'lute',
  术器:'staff',阵器:'halo-ring',幡类:'banner',奇门:'split-light',戒指:'ring',项链:'necklace',手饰:'bracelet',佩饰:'pendant',耳饰:'earring',
  心法:'lotus',身法:'feather',护体:'guard',咒法:'sun-strike',近身:'wind-claw',御物:'sword-rain',阵法:'split-light',
  神识:'gaze',幻术:'mirage',辅助:'sprout',灵兽:'fox',傀儡:'doll',典籍:'book',功法:'book',配方:'recipe',灵石:'crystal',
  丹药:'pills',灵酒:'wine',毒物:'poison',火焰:'fire',素材:'herb',器具:'tool',工具:'tool',符箓:'charm',蛊虫:'beetle',爆珠:'bomb'
}
const from = (table,key) => typeof key==='string' && Object.hasOwn(table,key) ? table[key] : undefined
function beast(species){
  for(const [re,id] of [
    [/鸦|鹤|隼|鹰|鸟|鹏|凤|雀|雕|鹫|鸾/,'bird'],[/虎|豹|狮/,'tiger'],[/猿|猴/,'monkey'],
    [/鹿|马|驹/,'deer'],[/蛇|蟒|蛟|龙/,'serpent'],[/龟|鳖/,'turtle'],[/蜂|蚁|虫/,'beetle'],
    [/木精|藤|花妖|参精/,'herb'],[/剑灵/,'jian'],[/镜器灵|印器灵/,'pendant'],[/幡/,'banner'],[/魂|鬼/,'spirit']
  ])if(re.test(species))return id
  return 'fox'
}
// 技艺的名称与同名功法类型分开。顺序为战斗六艺、生产六艺。
const trainingTypes={
  炼体:'fist',御物:'sword-rain',咒法:'sun-strike',阵法:'halo-ring',神识:'gaze',幻术:'mirage',
  炼器:'hammer',驯兽:'fox',培育:'sprout',医术:'herb',炼丹:'pills',制符:'charm'
}
function motif(kind,type,form,name,prototypeName) {
  if(kind==='技艺')return catalog.get(indexKey(kind,type))?.id||from(types,type)||'book'
  if(kind==='灵兽'||type==='灵兽')return beast(prototypeName||name)
  if(kind==='傀儡'||kind==='配方'||kind==='典籍'||kind==='灵石')return types[kind]
  if(type==='典籍')return 'book'
  if(type==='傀儡'||type==='灵石')return types[type]
  if(kind==='功法'||skillTypes.includes(type)){
    if(/雷|电光/.test(name))return 'storm'
    if(/剑雨|剑阵/.test(name))return 'sword-rain'
    return from(types,type)||'book'
  }
  if(type==='下装'&&name.includes('裤'))return 'trousers'
  // 穿戴件可借用兵器模板，足部刀剑仍画鞋履。专属图已由 lookup 优先处理。
  if(type==='足部'&&/跟鞋|高跟靴/.test(name))return 'heel'
  if(type==='足部'&&/履|鞋$/.test(name))return 'shoe'
  if(['头部','上装','下装','足部','外套','内衣','袜装'].includes(type))return types[type]
  if(from(types,form))return types[form]
  if(from(types,type))return types[type]
  if(from(types,kind))return types[kind]
  // 旧回执可能只有物品名。仅识别直观形制，不从名称推断五行或品阶。
  for(const [re,id] of [
    [/灵石$/,'crystal'],[/傀儡|机关偶/,'doll'],[/甲裙|长裙/,'skirt'],[/长裤/,'trousers'],
    [/剑|刀$/,'jian'],[/枪$|戟$/,'spear'],[/弓$/,'bow'],[/法袍|法衣/,'robe'],[/靴$/,'boots'],[/冠$/,'crown'],
    [/丹$|丸$|药液/,'pills'],[/酒$|酿$/,'wine'],[/符$|符箓/,'charm'],[/草$|花$|灵芝/,'herb'],
    [/配方|丹方/,'recipe'],[/秘籍|典籍|诀$|经$/,'book'],[/灵火|真火|真焰/,'fire']
  ])if(re.test(name))return id
  return kind==='装备'?'jian':'bag'
}
// 与 lib/combat/rules.mjs 的主五行一致。没有精华字段时不虚构混沌。
function dominant(essence) {
  if(!essence||!elements.some(k=>Number.isFinite(essence[k])))return '无'
  const [first,second]=[...elements].sort((a,b)=>(essence[b]??0)-(essence[a]??0))
  return (essence[first]??0)===(essence[second]??0)?'混沌':first
}
const skillTypes=['心法','身法','护体','咒法','近身','御物','阵法','神识','幻术','辅助']
const label=v=>typeof v==='string'?v.trim().normalize('NFC'):''
function category(kind,type){
  if(kind==='技能'||(!kind&&type==='技能'))return '功法'
  if(kind)return kind
  if(skillTypes.includes(type))return '功法'
  if(['灵兽','傀儡','功法','典籍','配方','灵石','装备'].includes(type))return type
  if(from(slots,type))return '装备'
  return '物品'
}

// 面板间只传这几个公开字段。不要把某次查到的通用图当成永久标识。
function ref(value,options={}) {
  const x=value??{}
  // 战场遗留只有本次列出的遗骸自带素材定义，不读取当前人物的物品库。
  const remains=x.类别==='尸体'||x.类别==='遗骸'
  const def=x.def??(remains?x.素材:null)??x
  const name=label(options.name??x.name??x.名称??def.名称)
  const type=label(options.type??x.type??def.类型??x.spec?.position??def.部位??def.槽位??def.位置).replace(/[一二]$/,'')
  const companion=!type&&(def.成长?.原型||def.原型||def.种族)?(def.成长?.战斗倾向?'傀儡':'灵兽'):''
  const stored=remains?x.类别:def.内容?.配方ID?'配方':type==='典籍'?'典籍':def.类别
  const kind=category(label(options.kind??x.kind??stored)||companion,type)
  const book=type==='典籍'&&def.内容?.技艺?'技艺典籍':undefined
  const form=label(options.form??x.form??book??def.形式??def.子类??x.spec?.form)
  const craft=label(options.craft??x.craft??def.生产特长??x.spec?.craft)
  const prototypeName=kind==='灵兽'||kind==='傀儡'?
    label(options.prototypeName||x.prototypeName||def.成长?.原型||def.原型||x.spec?.prototypeName||def.种族):''
  const key=label(options.key??x.key??def.图标键)
  const empty=!!(options.empty??x.empty)
  const attr=options.element||x.element||def.五行||def.成长?.五行
  const element=empty?'无':from(colors,attr)?attr:dominant(def.五行精华)
  const grade=String(options.rank??x.rank??def.品质??def.品阶??'').replace(/品$/,'')
  const base={element,rank:!empty&&grades.includes(grade)?grade:'',empty}
  // 兼容旧试阅样本中没有名称和类别、仅保存图案编号的描述。
  if(typeof x.empty==='boolean'&&x.empty===empty&&forms.has(x.id)&&!x.kind&&!name&&!type&&!key&&!prototypeName)
    return {...base,id:x.id}
  const pointer={...base,kind}
  if(kind==='技艺'&&!name&&from(trainingTypes,type))pointer.name=type
  if(type)pointer.type=type
  if(form)pointer.form=form
  if(craft&&(type==='工具'||['器具','火焰'].includes(form)||['器具','火焰'].includes(type)))pointer.craft=craft
  if(name)pointer.name=name
  if(prototypeName)pointer.prototypeName=prototypeName
  if(key)pointer.key=key
  const tier=options.tier??x.tier
  if(kind==='灵石袋'&&[0,1,2,3].includes(tier))pointer.tier=tier
  return pointer
}

const catalog=new Map()
const indexKey=(kind,name)=>JSON.stringify([kind,name])
function lookup({id,kind,type,form,name='',prototypeName,key,empty,tier}){
  if(id)return id
  if(empty)return from(slots,type)||from(slots,kind)||'bag'
  if(kind==='灵石袋'&&tier!==undefined)return 'pouch'+tier
  for(const token of [key,prototypeName,name]){
    const match=token&&catalog.get(indexKey(kind,token))
    if(match)return match.id
  }
  // 战场上区分修士和灵兽，入包后两者都沿用「某某的尸体」的素材定义。
  if(kind==='尸体'||kind==='遗骸'||(kind==='物品'&&(!type||type==='素材')&&/(?:的尸体|遗骸)$/.test(name)))
    return catalog.get(indexKey('物品','尸体')).id
  return motif(kind,type,form,name,prototypeName)
}
function describe(value,options){
  const pointer=ref(value,options)
  return {...pointer,id:lookup(pointer)}
}

const path=(fill,d,stroke='none',w=.9)=>'<path fill="'+fill+'" d="'+d+'" stroke="'+stroke+'" stroke-width="'+w+'" stroke-linejoin="round" stroke-linecap="round"/>'
// 纯横竖线没有可供渐变使用的包围盒，细金丝直接使用亮金。
const line=(d,c='#ffe9a4',w=1.25)=>path('none',d,c==='url(#gold)'?'#f7d18a':c,w)
const group=(t,...contents)=>'<g transform="'+t+'">'+contents.join('')+'</g>'
const circle=(x,y,r,c,edge='none',w=1)=>'<circle cx="'+x+'" cy="'+y+'" r="'+r+'" fill="'+c+'" stroke="'+edge+'" stroke-width="'+w+'"/>'
const use=(id,t='',c='#fff7c1')=>'<use href="#'+id+'" transform="'+t+'" color="'+c+'"/>'
const ray=(x,y,k=.7,c)=>use('glare','translate('+x+' '+y+') scale('+k+')',c)
const url=id=>'url(#'+id+')'

const gold=url('gold'),ice=url('body'),jade=ice,rose=url('gem'),lilac=ice,ink='#17203e',pale='#fff4c2',white='#f7ffff'
const jewel=(x,y,r,c=jade)=>circle(x,y,r,c,pale,1.5)+circle(x-r*.28,y-r*.35,r*.23,'white')
const dual=(...chunks)=>chunks.join('')+group('translate(100 0) scale(-1 1)',...chunks)

const details = {
  glare:`<path id="glare" fill="currentColor" d="M0-12Q1-1 9 0Q1 1 0 12Q-1 1-9 0Q-1-1 0-12"/>`,
  stars:`<g id="stars" fill="#fff6ce">
<use href="#glare" transform="translate(19 31) scale(.4)"/>
<use href="#glare" transform="translate(77 78) scale(.5)"/>
<circle cx="62" cy="14" r="1.4"/><circle cx="18" cy="64" r="1.4"/><circle cx="58" cy="87" r="1.8"/>
<circle cx="86" cy="41" r="1"/><circle cx="42" cy="15" r="1"/><circle cx="32" cy="82" r="1"/>
</g>`,
  saber:`<g id="saber" stroke-linejoin="round">
<path d="M-5 6L-4 58 0 72 4 58 5 6Z" fill="#e2f9ff" stroke="#aedcff"/>
<path d="M0 70V6H4Z" fill="#548cce"/>
<path d="M0-11V6M-13 2L0 6 13 2" fill="none" stroke="#fbe5a0" stroke-width="3.8"/>
<path d="M0-3L5 5 0 14 -5 5Z" fill="#2b4573" stroke="#ffe6af" stroke-width="1.4"/>
</g>`,
  formation:`<g id="formation" fill="none" stroke="currentColor" stroke-width="2">
<circle r="45"/><circle r="40" stroke-dasharray="12 5 6 5" stroke-width="4"/><circle r="28"/>
<path d="M0-35L35 0 0 35-35 0Z M-25-25H25V25H-25Z M0-46V46M-46 0H46"/>
<circle r="18" stroke-dasharray="2 3"/>
</g>`
}

// 伙伴进化原画，颜色与阵纹同全卡共享。
make('sun-strike',()=>`<g fill="none" stroke="var(--light)">
      <circle cx="65" cy="34" r="22" stroke-width="1.3"/><circle cx="65" cy="34" r="28" stroke-dasharray="18 3 6 8"/>
      <path d="M1 99Q13 55 75 18M11 100Q45 61 97 45M5 36Q39 1 76 1"/>
    </g>
    <circle cx="65" cy="34" r="15" fill="var(--light)"/>
    <circle cx="65" cy="34" r="12" fill="#fff9d2"/>
    <path d="M3 94Q34 63 13 40Q29 47 29 60Q27 39 49 19Q36 44 45 55L54 38 56 51Q72 36 95 32Q82 44 78 48L96 46Q79 62 52 65L67 67Q38 73 3 94" fill="var(--edge)"/>
    <path d="M9 100Q40 54 28 38Q32 43 36 55Q37 28 56 16Q43 29 45 51Q65 37 89 30Q63 53 59 54L95 42Q76 60 48 62L70 64Q37 68 9 100" fill="url(#body)"/>
    <path d="M-3 97L50 46Q51 32 74 28L80 25 68 38Q69 44 58 46L3 103 32 64Z" fill="#fff9c2"/>
    <path d="M14 89L85 14M32 92L63 64M8 73L19 62" stroke="#fffad7" stroke-width="1.4"/>
    <use href="#glare" x="74" y="27" color="white"/>`)
make('wind-claw',()=>`<path d="M-5 27Q27 20 64 16Q26 24 45 34L82 29 28 64 3 98Q21 62 13 52L0 53Q27 36-5 27" fill="var(--edge)" opacity=".8"/>
    <g fill="url(#body)" stroke="#b6fff2" stroke-width=".8">
      <path id="slash" d="M0 70Q15 21 85 5Q29 26 0 70Z"/>
      <use href="#slash" transform="translate(6 14) rotate(-5 50 50)"/>
      <use href="#slash" transform="translate(19 27) rotate(-8 50 50)"/>
    </g>
    <path d="M5 92Q40 42 93 22M3 58Q17 24 51 15M27 99Q51 62 96 43M70 19Q81 33 72 53" fill="none" stroke="#ecffcd" stroke-width="1.6"/>
    <path d="M75 83Q82 61 86 42Q83 66 93 71Q75 65 75 83" fill="var(--light)"/>
    <use href="#glare" x="69" y="27" color="#fff"/>`)
make('sword-rain',()=>`<path d="M0 88L28 74 35 85 80 64 100 70V100H0" fill="var(--edge)"/>
    <path d="M66 0L5 68M36 3L0 44M97 10L20 87M100 20L36 93M93 50L67 81" stroke="var(--light)" stroke-width="1.5"/>
    <use href="#saber" transform="translate(45 14) rotate(32) scale(.7)"/>
    <use href="#saber" transform="translate(91 46) rotate(51) scale(.68)"/>
    <use href="#saber" transform="translate(75 20) rotate(40) scale(1.18)"/>
    <path d="M4 92Q38 56 96 88Q41 67 4 92" fill="var(--light)"/>
    <use href="#glare" transform="translate(22 82) scale(2 1.3)" color="white"/>`)
make('split-light',()=>`<use href="#formation" transform="translate(50 65) scale(1 .53)" color="var(--light)"/>
    <path d="M12 6L50 80 89 4 73 62 50 85 28 62Z" fill="var(--light)" opacity=".48"/>
    <path d="M50 86L42 41 50 4 58 41Z M17 28L35 52 39 71Z M83 28L65 52 61 71Z" fill="#fcf9ea"/>
    <use href="#glare" transform="translate(50 60) scale(3)" color="white"/>`)
make('halo-ring',()=>`<use href="#formation" transform="translate(50 50) rotate(21)" color="#ffdf9e"/>
    <path d="M5 66C50 76 84 35 69 28C91 37 49 83 5 66M97 33C54 29 16 64 30 75C6 58 53 19 97 33" fill="#fffbdc" stroke="#fffcd0" stroke-width="2"/>
    <use href="#glare" transform="translate(50 50) scale(2)" color="#fff"/>`)


// 空槽和衣饰。框、背光及纹饰由品阶决定。
make('blade',(body,edge,belt,dark,hi)=>group('rotate(42 50 50)',
 path(body,'M50 -1L58 15 56 68H44L42 15Z',dark,2.1),path(edge,'M50 1V67H55L57 16Z'),line('M46 17V57',hi,2.3),
 path(dark,'M46 67H54V95H46Z',belt,2),path(belt,'M50 61L25 55 32 66 43 70 50 77 57 70 68 66 75 55Z',dark,1.5),
 line('M43 81H57M43 90H57',belt,3),jewel(50,68,5,edge),jewel(50,95,4,belt)))
make('hat',(body,edge,belt,dark,hi)=>dual(
 path(body,'M50 12L37 37 18 25 22 56 13 45 25 76 50 83Z',dark,2.5),
 path(edge,'M50 19L43 50 25 39 34 66 50 79Z'),path(belt,'M18 64L50 72V82L24 77Z',dark,1.8),
 line('M27 61L38 65 43 41',hi,2.5),path(belt,'M50 35L39 58 50 70',hi,1.3)))
make('top',(body,edge,belt,dark,hi)=>dual(path(body,'M50 14L40 9 17 20 5 57 22 66 32 44 23 84 50 90Z',dark,2.2),
 path(edge,'M50 14L39 10 50 40V51L41 50 29 86 50 90'),path(belt,'M4 54L24 60 21 68 3 62ZM28 45H50V54H28Z',dark,1.5),
 line('M31 15L46 44M31 78L50 83',hi,3))+path(belt,'M65 9L74 13 44 52 35 49Z',dark,1.3)+jewel(50,49,5,edge))
make('skirt',(body,edge,belt,dark,hi)=>path(body,'M32 13Q50 16 68 13Q72 52 93 79Q52 98 7 79Q27 49 32 13Z',dark,2.3)+
 dual(path(edge,'M38 20Q35 54 13 78L29 83Q39 59 42 20ZM47 19L38 86 46 88 49 19Z'),
 line('M32 30Q28 51 17 69M43 31L35 71',hi,2.2))+
 path(belt,'M29 9Q50 13 71 9L70 21Q50 26 30 21Z M10 74Q51 92 90 74L94 81Q50 101 6 81Z',dark,1.6)+
 line('M15 69Q50 84 85 69',belt,2.6)+path(belt,'M53 22Q56 42 67 51L61 54 60 64 49 24Z',dark,1.3)+jewel(50,19,6,edge))

make('trousers',(body,edge,belt,dark,hi)=>dual(
 path(body,'M50 12L30 10 16 79 39 85 50 45Z',dark,2.2),
 path(edge,'M50 24L42 24 25 81 40 84 50 48Z'),
 path(belt,'M31 9L50 13V25L28 21ZM16 72L41 78 39 87 14 81Z',dark,1.8),
 line('M36 28L25 67M19 66L39 71',hi,2.5))+path(body,'M41 27H59L50 47Z')+
 line('M50 20V48',dark,2)+jewel(50,17,6,edge))
make('shoe',(body,edge,belt,dark,hi)=>group('rotate(-9 50 50)',
 path(edge,'M48 12H83Q70 43 73 81L56 86Q49 80 35 84Q8 88 6 61Q32 69 43 53Q51 39 48 12Z',dark,2.6),
 path(body,'M51 19L69 20Q53 50 64 69L48 59 38 72 22 67Q48 57 51 19Z'),
 path(belt,'M43 8H87L85 22H43Z M8 67Q16 82 40 74L74 70V80L56 85Q51 78 33 85Q12 85 8 67',dark,1.6),
 line('M50 27L66 32 47 39 60 45',hi,2.4),jewel(49,53,5,belt)))
make('jade',(body,edge,belt,dark,hi)=>line('M32-1Q50 11 53 24M68-1Q50 11 47 24',belt,4)+
 path(edge,'M44 65H56L62 93 51 90 43 96 37 89Z',dark,1.9)+
 circle(50,46,29,edge,dark,2.4)+circle(50,46,25,body,belt,3)+circle(50,46,13,edge,hi,2.5)+
 path(belt,'M50 26L56 40 68 46 56 52 50 66 44 52 32 46 44 40Z',dark,1.4)+jewel(50,46,6,edge)+jewel(50,17,5,belt)+jewel(50,75,5,belt))
make('mantle',(body,edge,belt,dark,hi)=>path(dark,'M40 11H60L78 27 95 81Q50 110 5 81L22 27Z')+
 dual(path(body,'M50 30Q46 70 32 87L4 80Q20 58 21 32L35 16Z',dark,2.4),
 path(edge,'M44 32Q43 60 29 86L18 81Q37 51 35 36ZM23 35Q25 51 13 73L31 35Z'),
 line('M43 33Q40 61 25 83M9 75L31 83',belt,3.2),
 path(body,'M50 8Q32 5 22 28L28 27 17 40 39 38 50 33Z',dark,2.1),
 path(edge,'M50 12Q39 10 34 21L50 31Z'),line('M18 39L49 33',belt,3))+
 jewel(50,34,7,belt)+jewel(50,34,4,edge))
make('wrap',(body,edge,belt,dark,hi)=>dual(path(body,'M50 41L28 18 27 7 20 8 22 25 11 42 25 61 19 84 50 89Z',dark,2.1),
 path(edge,'M50 44L22 30 18 42 34 63 26 84 50 87Z'),path(belt,'M25 58H50V68H24ZM13 38L21 26 50 45V53L22 35 16 43Z',dark,1.3),
 line('M26 78L50 82M36 69L33 83',hi,2.4))+path(belt,'M72 21L78 28 41 64 33 59Z',dark,1.1)+jewel(50,62,6,body))
make('hose',(body,edge,belt,dark,hi)=>group('rotate(14 48 50)',
 path(edge,'M28 15H59L55 59Q41 77 16 76Q0 74 11 63L29 50Z',dark,2.4),path(belt,'M25 10H61V23H25Z',dark,2))+
 group('rotate(12 48 50)',path(body,'M53 11H83L81 65Q56 95 28 91Q14 87 25 77L50 60Z',dark,2.6),
 path(edge,'M54 47Q61 61 81 56V68L61 82 54 71 33 89 21 86 32 74 59 59Z'),path(belt,'M49 8H87V21H49Z',dark,2.1),
 line('M53 29H81M40 69L53 82',belt,3),jewel(69,35,5,edge)))
// 通用灵兽与狐类。耳尖、眉纹及飘带取五行色，白毛和琥珀眼保留本色。
make('fox',(body,edge,belt,dark,hi)=>{
  const outline='#253750',fur='#fbfdff',shadow='#b0c7e0',frost='#e1eef8',accent='var(--light)'
  return [
    // 远耳与颈后蓬起的毛束
    path(shadow,'M35 35Q49 18 71 3L61 25 59 37Z',outline,1.8),
    path(edge,'M50 24L69 6 60 22Z'),line('M51 23L62 16','#f6d08a',1.7),
    path(shadow,'M40 56L68 48 81 65 72 64Q87 72 97 91L83 85 95 105H40Z',outline,1.9),
    path(frost,'M54 68L84 78 74 77Q86 85 91 98L76 89 81 99H54Z'),
    // 上扬的口鼻，耳根到颊鬃的外轮廓
    path(fur,'M5 46L20 43Q27 34 37 32L50 23Q63 18 92 7Q81 18 75 31L67 41 77 40 69 47 83 49 72 55 78 61 63 59 53 73 48 83 31 84Q41 70 32 64Q13 57 5 49Z',outline,2.1),
    path(shadow,'M50 36L67 37 62 44 73 42 66 49 79 50 68 55 74 59 62 57 50 68 54 57 45 53 62 54 58 48 63 49Z'),
    path(frost,'M13 52L38 59 48 64 44 57 53 62 47 72 41 67 37 77Q40 66 32 63Z'),
    // 近耳的釉色与两道金线
    path(body,'M45 40Q62 25 89 10Q80 18 74 32L66 40 56 38Z',outline,1.25),
    path(accent,'M54 36L83 15 71 30 65 36Z'),
    path(edge,'M59 37L79 23 74 29 66 36Z'),
    line('M73 24L78 21M66 31L74 29M60 36L69 35','#f7ce70',1.65),
    path(fur,'M42 39L58 34 55 39 65 40 59 44 63 49 50 43Z'),
    path(frost,'M25 41Q39 30 54 23L78 15 48 34Z'),
    // 眼尾上挑，缩到行囊尺寸仍可见眼线
    path(body,'M18 46L29 36 41 35 57 28 43 39 28 40Z'),
    path(outline,'M21 49L27 41 42 41 54 36 42 45 34 49Z'),
    path('#ffb438','M26 47L30 43 41 43 34 47Z'),circle(32,45.2,2.1,'#6c330e'),
    circle(33.6,44,1.15,'#fffbd2'),line('M28 50L36 49 46 43','#d39e45',1.25),
    path(outline,'M4 46L12 45 8 51 5 49Z'),line('M13 53Q19 55 24 54','#698394',1.1),
    // 绕颈锦带与正前方的玉坠
    path(body,'M33 75Q86 76 92 42Q104 72 64 82L84 86Q57 95 48 84L32 86Z',outline,2),
    path(accent,'M46 77Q84 74 92 49Q92 70 61 77Z'),
    path(body,'M44 82Q39 92 45 102L30 102 26 89 20 102 16 95 22 80Z',outline,1.7),
    path(belt,'M20 76L27 77 28 68 36 74 44 68 43 79 50 80 35 91 26 88Z',outline,1.6),
    circle(34,81,8.6,'#d2943e',outline,1.6),circle(34,81,6.4,'#ffe989',hi,1.4),
    circle(32,79,2.7,'#ffffef'),jewel(34,95,4.2,body)
  ].join('')
})

make('meditate',(body,edge,belt,dark,hi)=>dual(path(edge,'M50 79Q11 79 6 47Q36 45 50 79Z',dark,2.5),
 path(body,'M50 76Q19 60 22 24Q52 35 50 76Z',dark,2.4),line('M14 81Q30 87 50 85',belt,3))+
 path(belt,'M50 75Q24 47 50 10Q76 47 50 75Z',dark,2.2)+path(body,'M50 64Q39 44 50 26Q61 44 50 64Z'))
make('move',(body,edge,belt,dark,hi)=>path(body,'M12 89Q18 51 36 36L36 49Q45 25 65 20L57 33Q73 16 91 10Q86 35 68 42L83 40Q71 62 42 63L54 68Q34 78 12 89Z',dark,2.4)+path(edge,'M13 88L84 17 63 45 80 42Q58 67 40 60L47 68Z')+line('M9 93Q34 54 84 17',belt,4))
make('protect',(body,edge,belt,dark,hi)=>path(body,'M50 8Q63 21 88 21Q87 67 50 92Q13 67 12 21Q37 21 50 8Z',dark,2.7)+path(edge,'M50 16Q65 27 78 28Q77 61 50 80Q23 61 22 28Q35 27 50 16Z',belt,3)+path(belt,'M50 22L58 41 72 48 58 54 50 74 42 54 28 48 42 41Z',hi,1.6)+jewel(50,47,7,body))

// 功法、消耗品及成品器物。
const lotus=dual(path(jade,'M50 76Q26 86 4 56Q22 55 50 66Q10 41 18 30Q49 34 50 76Z','#aeffdd'),
 path(ice,'M50 76Q30 57 34 26Q58 45 50 76M50 76Q28 46 6 41Q20 70 50 76','#faffe7'),
 line('M8 42Q32 68 50 76M35 28Q39 62 50 76','#dcfff3',1.2))
make('lotus',()=>[use('formation','translate(50 76) scale(.98 .26)','#bae9bb'),lotus,
 path(gold,'M50 69Q27 45 50 12Q73 45 50 69',pale),path('#ffffec','M50 62Q38 44 50 24Q62 44 50 62'),ray(50,42,1.7),ray(78,25)].join(''))
make('feather',()=>[path('var(--edge)','M1 83Q62 60 67 0L95 0 63 76Z'),path(ice,'M14 87Q11 68 33 40L33 54Q40 28 58 24L49 40Q69 18 93 5Q79 39 63 43L82 40Q63 63 40 63L56 66Q37 78 14 87',white),
 path(white,'M6 96Q52 36 90 10L61 40 40 63Z'),line('M7 63Q21 23 65 12M2 54Q11 24 38 17M22 93Q64 84 96 45',pale,1.6),ray(24,73,1.2),ray(69,26)].join(''))
make('guard',()=>[path(gold,'M50 6Q65 23 88 20Q88 67 50 94Q12 67 12 20Q35 23 50 6',pale,1.3),
 path(ink,'M50 15Q64 29 81 27Q80 62 50 85Q20 62 19 27Q37 29 50 15'),
 path('#884221','M50 20Q63 33 77 31Q73 65 50 79Z'),dual(line('M50 24L24 36L36 43 28 45Q33 58 50 71',gold,2)),
 path(gold,'M50 23L56 42 69 46 55 52 50 70 44 52 31 46 44 42Z',pale),jewel(50,47,6,rose),ray(77,22),ray(48,49,.63)].join(''))
make('gaze',()=>[use('formation','translate(50 49) rotate(45) scale(.88)','var(--mid)'),
 path(ink,'M3 55Q46 4 97 44Q51 95 3 55Z','#ffe195',2),circle(50,49,19,lilac,pale,1.7),
 path(ink,'M50 30Q33 49 50 68Q67 49 50 30'),path(pale,'M50 35L54 49 50 63 46 49Z'),line('M3 47Q52 3 93 37M6 65Q55 99 98 51','#fbe7ff',1.9),ray(60,39,1.18)].join(''))
make('mirage',()=>[path(gold,'M71 8A37 37 0 1 0 91 59A32 32 0 1 1 71 8',pale),
 group('rotate(-18 57 50)',dual(path(lilac,'M50 57Q22 10 14 27Q16 48 34 56Q16 69 34 83Q44 80 50 57','#ffdfeb',1.8),line('M22 33L48 56 33 68M50 55Q47 36 38 36','#ffeeba',1.3)),ray(50,55,1.5)),ray(78,22,.7)].join(''))
make('sprout',()=>[path(jade,'M40 67Q45 23 88 21Q87 62 40 67M39 73Q6 70 12 34Q47 46 39 73','#d9ffe5',1.3),
 line('M28 94Q48 49 83 26M39 73L16 41M54 51L57 34M54 51L73 47','#fffcd2',2.1),circle(68,70,15,'var(--edge)','#cfffab',1.7),
 path('#fffdc0','M64 59H72V66H79V74H72V81H64V74H57V66H64Z'),ray(39,33,.8)].join(''))
make('storm',()=>[path('var(--edge)','M0 13L70 40 48 57 100 89 100 100 26 68 36 46 3 35Z'),path(ice,'M79 -7L16 57 46 53 20 103 87 34 55 40Z',white,2),path(white,'M78 0L28 52 53 47 25 98 74 41 46 45Z'),line('M59 3L30 21 34 24 2 47M98 43L74 61 82 61 43 98',white,1.6),ray(60,43,1.85)].join(''))

const flask=(c,gem)=>group('rotate(13 50 50)',path(c,'M39 13H61V33Q62 38 75 45C100 62 75 90 51 90C19 90 3 62 26 45Q38 39 39 33Z','#f8fecf',1.5),
 path('#ffffff64','M23 56Q32 40 44 39Q30 46 28 60Q27 75 43 83Q16 77 23 56'),
 line('M32 42Q51 49 69 42M27 77Q50 87 73 77',pale,1.4),
 path(gold,'M38 6H62L60 20H40ZM34 16H66V22H34ZM37 30H63V35H37ZM34 85H66V89H34Z','#5f3118'),
 path('#8f2530','M34 24H65V31H34Z'),path(gold,'M35 29Q78 38 85 61L82 74 76 57Q71 42 36 31'),
 path(gold,'M50 43L66 61 50 80 34 61Z',pale),jewel(50,61,8,gem),ray(29,49,.68,white),ray(60,11,.45))
make('pills',()=>[flask(ice,rose),jewel(72,79,10,rose),jewel(86,71,6,rose),ray(68,74,.53)].join(''))
make('poison',()=>[path('var(--edge)','M5 83Q83 70 21 0Q90 25 67 80Z'),flask(lilac,jade),path(jade,'M81 48Q63 72 82 74Q96 73 81 48',white),ray(82,62,.42)].join(''))
make('charm',()=>[group('rotate(20 50 50)',path('#65191d','M30 8L77 9 74 94 59 87 32 94Z'),path(ice,'M27 7H72V92L50 85 27 92Z',pale),line('M31 86V11H68V86L50 80Z','#90242b',1.5),line('M37 18L43 24 50 16 57 24 63 18M36 29H64M48 29L40 43 62 36 44 54 59 48 47 62 50 76M39 63L36 72M57 60L62 73','#9d1821',3.5)),path('#ffde68','M1 90Q29 65 20 40Q35 59 25 66L43 58 22 88Z'),ray(80,27,1.1),ray(26,70,.64)].join(''))
make('herb',()=>[path(gold,'M20 91Q50 56 66 22Q64 47 20 91'),group('translate(43 60) rotate(38)',dual(path(jade,'M0 1Q-25 12 -39-14Q-10-16 0 1M0-14Q-14-12-25-37Q-3-35 0-14',pale),line('M0 0L-31-11M0-14L-18-30'))),
 group('translate(60 27)',...[0,72,144,216,288].map(n=>group('rotate('+n+')',path(rose,'M0 4Q-20-17 0-22Q16-17 0 4',pale))),jewel(0,0,7,gold)),line('M19 85L24 73M23 86L11 87M19 82L8 76',gold,1.8),ray(57,23,.63)].join(''))
make('wine',()=>[group('rotate(-24 47 50)',path(ice,'M43 7H57L56 17Q76 32 59 43C102 71 66 94 48 93C13 93 8 58 42 43Q23 30 44 17Z','#ffedb2'),
 path('#ad3917','M55 18Q65 24 56 38Q77 29 55 18M37 48Q7 71 41 86Q27 72 37 48M60 46Q68 76 53 89Q101 73 60 46'),
 path('#b5221a','M40 5H60V13H40ZM36 39Q50 43 64 39V46H36Z'),
 line('M39 16H61M36 47H65',pale,2.1),circle(49,69,13,'#752125',pale,1.8),
 path(gold,'M49 57L54 65 60 68 49 80 39 68 45 65Z'),ray(37,57,.77)),path('#e73c1e','M42 38Q74 29 93 68L81 60 84 79Q74 46 42 43Z','#ffbf5b')].join(''))
make('fire',()=>[path(ice,'M54 92Q15 93 14 63Q23 70 25 56Q25 33 46 27Q39 42 51 44Q69 24 51 2Q83 19 72 50Q86 46 84 36Q105 74 54 92',white),
 path('var(--mid)','M50 91Q18 69 38 44L40 61Q61 47 64 30Q68 50 62 58L77 49Q79 78 50 91'),
 path('#edfffd','M50 89Q28 73 44 56L45 68Q61 60 58 45Q78 73 50 89'),ray(55,73,1.16),ray(30,21)].join(''))
make('beetle',()=>[dual(path(gold,'M46 24Q24 26 33 5Q15 22 37 34M35 39L19 27 19 15 14 30 32 46M30 49L11 45 8 60 15 52 33 55M33 67L17 72 27 92 24 78 39 72Z'),
 path(lilac,'M48 39Q5 50 41 88L49 85Z','#fbd69e',1.7),path('var(--edge)','M29 55L43 47 46 63 33 70Z'),ray(39,56,.55)),path(gold,'M30 40Q50 3 70 40L50 53Z'),jewel(50,35,7,rose),ray(65,38)].join(''))
make('bomb',()=>[group('rotate(25 50 50)',path(gold,'M40 26H61V14H40Z'),circle(50,57,34,ink,'#f0b25b',1.4),circle(50,57,30,'#412140','#fc9041',2.2),line('M65 29L50 38 52 50 30 60 34 78M22 44L51 54 66 78 76 79M80 47L61 56 52 50M51 53L40 88',rose,4),ray(48,54,1.45),path(rose,'M50 16L32 3 43 1 48-6 55 5 63 1Z')),ray(66,11,.89)].join(''))

make('jian',()=>[group('rotate(41 50 50)',
 path(ice,'M50-9L59 12 56 73H44L41 12Z',white,1.4),path('#fff','M50-9V72H45L41 12Z'),line('M50 12V64','var(--mid)',1.8),
 path('#78262e','M46 74H54V98H46Z',gold,1.8),line('M46 78L54 82 46 86 54 90',gold,2.1),
 dual(path(gold,'M50 64L37 59 26 58 33 66 28 69 44 73 50 78Z',pale)),jewel(50,69,5,jade),jewel(50,99,5,gold)),ray(71,18,1.2),ray(38,46,.8)].join(''))
make('spear',()=>[group('rotate(43 50 50)',path(gold,'M46 34H54V122H46Z',ink),path(ice,'M50-10L62 27 50 44 38 27Z',pale),path('#fff','M50-10V41L39 27Z'),
 path(rose,'M45 36Q-3 48 24 98Q19 78 30 75L33 87Q35 55 51 41Q65 50 66 70Q84 44 53 36Z','#ffba75'),
 path(gold,'M39 33H61L56 45 50 53 44 45Z'),jewel(50,40,4,rose)),ray(69,17,.92)].join(''))
make('robe',()=>[path(ice,'M39 11L17 21 2 60 22 71 31 47 23 87Q49 97 78 87L69 47 78 71 98 60 83 21 62 11Z',pale,1.4),
 path('var(--edge)','M39 11L53 40 61 12 73 17 58 47 69 88 46 92 41 69 35 91 22 88 36 47 26 17Z'),
 path(gold,'M30 13L39 10 52 36 48 44ZM62 10L71 15 47 54 40 46Z M31 46H69V54H31ZM4 52L25 64 22 71 2 60ZM75 64L95 52 98 60 78 71Z'),line('M25 81Q51 90 74 81M40 53L33 83M60 53L66 83M30 22L41 45',pale,2),jewel(50,50,6,jade),ray(21,26)].join(''))
make('fan',()=>[group('rotate(-14 49 49)',path(lilac,'M50 84L-2 40Q40-21 102 40Z',pale,1.6),path('var(--edge)','M50 84L2 42Q18 45 28 31L42 35 66 20 67 32 80 30 98 42Z'),line('M3 44Q50 0 97 44M33 69Q51 56 67 69',pale,2),...[...Array(9)].map((_,i)=>group('rotate('+(i-4)*12+' 50 84)',line('M50 84V15',gold,1.7))),line('M-1 39L52 86 101 39',gold,4),jewel(50,83,5,rose)),ray(51,24,1)].join(''))
make('crown',()=>[dual(path(gold,'M50 84L20 77Q21 57 6 33L28 47 24 20 41 42 50 7Z',pale),path('#692b38','M26 72L16 49 39 61 31 37 47 51 50 79Z'),line('M17 56L34 69 35 56M19 72L48 66',gold,2.4),jewel(24,54,4,jade)),path(gold,'M50 18L66 58 50 80 34 58Z',pale),path(rose,'M50 28L59 54 50 67 41 54Z',pale),ray(49,42,1.08),ray(20,21)].join(''))
// 鞋尖、弓底、刃跟在 30px 下仍留出独立轮廓。
make('heel',()=>[
  path(gold,'M71 30L90 31Q84 46 84 84H79Q78 48 68 43Z',pale,1.2),
  path(ink,'M8 67L29 60C49 72 56 28 78 14L89 13Q96 30 87 45Q72 36 60 57L49 76Q42 86 22 81Q10 79 8 67Z',pale,2),
  path(ice,'M10 67L31 55L40 64Q54 64 68 33L79 13L90 12L86 36Q71 32 55 61Q44 78 10 67Z'),
  path(gold,'M8 66Q29 79 48 70Q41 83 20 78Q11 75 8 66ZM72 20L90 8L85 27L80 22L69 31Z'),
  line('M31 55L42 64Q51 67 64 40M57 43L73 51M80 82H84',pale,2),
  jewel(66,45,5,rose),ray(69,41,.62),ray(22,69,.44)
].join(''))
make('boots',()=>[group('rotate(-12 50 50)',path('var(--edge)','M50 10L88 17Q67 42 68 80L53 85Q49 74 34 80Q4 86 5 58Q20 71 43 53Q53 42 50 10',pale,1.4),path(ice,'M58 21Q62 53 27 69Q48 69 59 54L62 65Q60 36 79 25Z'),path(gold,'M45 6L92 13 86 26 47 18ZM6 60Q16 77 42 71L68 67V80L52 84Q50 74 35 79Q3 87 6 60Z'),line('M55 28L70 34 50 40 65 48 44 55',pale,2),jewel(53,54,6,jade)),ray(35,64)].join(''))
make('bow',()=>[path('var(--edge)','M6 26L72 96 67 33Z'),line('M12 21L78 92','#f3fddd',1.6),path(gold,'M5 16Q18 6 30 15Q43 22 57 21L80 44Q76 64 88 74L78 95Q83 77 72 70Q64 63 67 47L53 33Q34 36 23 24Z',pale),line('M16 16L57 27 73 46 82 80',jade,3),path(ice,'M5 95L15 76 23 76 74 24 73 17 97 3 85 26 78 26 24 80 25 88Z',white),jewel(66,34,6,jade),ray(79,20,.9)].join(''))
make('pendant',()=>[line('M39-1Q60 19 46 31M61-1Q40 19 54 31',gold,3),path(rose,'M42 65H58L63 99 52 94 47 102 39 95Z','#ffad56'),circle(50,47,32,ice,gold,3),circle(50,47,27,'none',pale,1.1),use('formation','translate(50 47) scale(.51)','#fce6aa'),jewel(50,46,11,jade),jewel(50,15,5,rose),jewel(50,78,6,gold),ray(33,34,.95)].join(''))

make('seed',()=>circle(50,50,35,gold,pale,2)+circle(50,50,30,ice,ink,2)+line('M50 76Q52 55 36 35M48 57Q50 39 67 30',ink,3)+path('#176b46','M50 55Q46 30 72 29Q72 50 50 55M49 62Q24 57 26 38Q46 39 49 62Z',pale,1.4)+ray(33,28))
// 提线木偶。丝线从画外垂下，左右手不等高；各段留缝，以铜销连接。
make('doll',(body,edge,belt,dark,hi)=>{
  const wood=url('lacquer'),rim='#ffe0a3',brass='#e2b873',joint='#382329'
  const pin=(x,y,r)=>circle(x,y,r,joint,rim,1)+circle(x-.25,y-.3,r*.55,brass)
  const cord='M12 -4V68M30 -4V34M47 -4V13M69 -4V35M76 -4V66'
  const leg=dual(
    pin(43,68,3.5),
    path(wood,'M37 72L48 72 47 89 40 90Z',rim,1.35),
    pin(43.5,93,3.3),path(wood,'M39 97H48L46 113H40Z',rim,1.3))
  return [
    line(cord,'#342328',2.55),line(cord,rim,1.18),
    // 小幅侧倾的整块木胎，无五官
    group('rotate(-10 48 22)',
      path(wood,'M39 17C40 7 55 7 57 16Q58 24 53 29L44 29Q38 24 39 17Z',rim,1.7),
      line('M42 19Q42 13 48 12','#f2c382',1.25)),
    pin(49,31.3,3.15),
    // 右臂自然垂落，左臂向外折出
    line('M28 37L27 53 13 65M69 38L72 55 74 72',joint,4.2),
    pin(29,36,4.7),pin(69,38,4.7),
    path(wood,'M24.5 41L33 41 30 51 24 51ZM65 43L74 42 75 53 68 54Z',rim,1.4),
    pin(26.5,54.4,3.25),pin(72,57,3.25),
    path(wood,'M21 55L26 60 14 69 10 65ZM68 61L76 60 77 74 71 74Z',rim,1.4),
    path(wood,'M10 67L14 71 7 81 6 76ZM71 76H77L75 87 72 84Z',rim,1.2),
    leg,
    // 腰节、胸甲和嵌在漆木里的五行心石
    path(wood,'M37 55L60 56 63 65 36 64Z',rim,1.45),
    path(wood,'M34 35Q49 30 64 36L60 53Q50 56 38 52Z',rim,1.8),
    line('M38 37L41 48M39 58L58 59',brass,1.3),
    path(belt,'M39 38L49 43 60 38 49 51Z'),
    path(body,'M49 37L54 44 49 50 44 44Z',rim,1.2),
    circle(48.5,42.5,1.4,hi)
  ].join('')
})

make('hammer',(body,edge,belt,dark,hi)=>group('translate(6 12) scale(.81) rotate(39 50 50)',
  path(edge,'M44 32H56V94H44Z',dark,2.6),line('M44 56L56 62 44 68 56 74 44 80',belt,3),
  path(body,'M15 13H85V42H15Z',dark,2.6),path(edge,'M15 34H85V42H15Z'),
  dual(path(belt,'M12 9H24V46H12L7 38V16Z',dark,2.2),line('M14 14V36',hi,2.4),line('M30 18V37',belt,3)),
  path(belt,'M39 7H61V51L50 56 39 51ZM40 84H60V94H40Z',dark,2),jewel(50,27,10,edge),jewel(50,27,5,body)))
make('whip',(body,edge,belt,dark,hi)=>{
  const lash='M42 55C18 40 35 18 57 29C81 44 86 8 51 10C8 10 6 56 34 67C60 79 84 68 86 46Q91 68 65 87'
  return line(lash,dark,11)+line(lash,body,7)+line(lash,hi,1.6)+
    [[55,28],[69,17],[36,13],[17,38],[32,66],[64,71],[80,60]].map(([x,y])=>circle(x,y,4,belt,dark,1.4)).join('')+
    path(belt,'M87 51L81 67 91 64 74 87 55 94 67 77 73 81Z',dark,2)+
    group('rotate(43 28 73)',path(edge,'M22 50H34V94H22Z',dark,2),
      line('M23 60L33 66 23 72 33 78',belt,3),path(belt,'M17 47H39L34 58H22ZM19 84H37V94H19Z',dark,1.6),jewel(28,53,4,body))
})
make('fist',(body,edge,belt,dark,hi)=>group('translate(2 3) scale(.95) rotate(13 50 50)',
  path(edge,'M19 38L25 19 81 16 86 42 73 66 69 89H27L26 65 13 51Z',dark,2.6),
  [12,7,10,17].map((y,i)=>group('translate('+(17+17*i)+' '+y+')',
    path(body,'M0 6L5 1H14L18 6V28L9 33 0 28Z',dark,2),line('M3 21H15M3 8H15',belt,2.5))).join(''),
  path(body,'M23 62L12 47 16 32 46 34 53 44 34 51 42 58 34 68Z',dark,2.4),
  line('M33 34L32 47M23 39L21 46M54 58L64 53 73 55',hi,2.6),
  path(belt,'M21 63H77L73 91H25Z',dark,2.5),path(edge,'M25 70H73L72 83H26Z'),jewel(49,76,10,body)))
make('lute',(body,edge,belt,dark,hi)=>group('rotate(35 50 50)',
  path(belt,'M43 4H57V20L55 33H45L43 20Z',dark,2),
  dual(line('M43 8H35M43 17H35',belt,4),circle(35,8,3,body,dark),circle(35,17,3,body,dark)),
  path(body,'M44 19L56 19C55 46 78 45 78 68C78 102 22 102 22 68C22 45 45 46 44 19Z',dark,2.2),
  path(edge,'M45 34H55Q58 49 67 55Q78 69 65 82Q50 92 35 82Q22 69 33 55Q42 49 45 34',belt,2.2),
  line('M42 26H58M41 33H59M38 41H62M34 50H66M33 74H67',belt,3.2),
  line('M46 10V75M50 10V75M54 10V75',hi,1.6),jewel(50,82,5,belt)))
make('staff',(body,edge,belt,dark,hi)=>group('rotate(40 50 50)',
  path(edge,'M43 38H57L54 87 50 95 46 87Z',belt,2.1),line('M47 59L54 63 47 67 54 71 47 75',hi,2),
  dual(path(belt,'M50 59L38 50 42 47Q12 30 30 8Q26 28 40 31L35 17Q40 28 50 30Z',dark,1.8),
    path(body,'M50 53Q31 44 28 29L41 38Z',hi,1.5)),
  jewel(50,20,15,body),circle(50,20,8,edge,hi,1.3),
  path(hi,'M50 10L53 18 60 20 53 22 50 29 47 22 41 20 47 18Z'),jewel(50,45,5,edge)))
make('banner',(body,edge,belt,dark,hi)=>group('translate(3 3) scale(.93) rotate(12 50 50)',
  path(belt,'M23 19H30V95H23ZM15 15H91V22H15Z',dark,2),
  path(body,'M31 22H83V73L67 65 56 79 45 66 31 74Z',dark,2.2),
  path(edge,'M36 23H78V65L65 58 56 69 46 58 36 65Z',belt,2),
  line('M34 72L39 85M81 72L86 83M40 29H74',belt,3.4),
  path(belt,'M56 28L63 39 74 45 63 50 56 62 49 50 38 45 49 39Z',hi,1.6),
  jewel(56,45,6,body),jewel(26,14,8,body)))

make('ring',(body,edge,belt,dark,hi)=>group('translate(1 3) scale(.95) rotate(28 50 50)',
  circle(50,56,30,'none',dark,18),circle(50,56,30,'none',belt,13),circle(50,56,30,'none',edge,5),
  dual(path(body,'M41 20L22 24 16 47 31 38 47 38Z',dark,2.3),jewel(27,31,4,belt)),
  path(belt,'M25 17L34 7H66L75 17 65 37 50 44 35 37Z',dark,2.1),
  path(body,'M31 18L39 10H61L69 18 60 33 50 38 40 33Z',hi,1.8),
  path(edge,'M34 19H66L50 36Z'),line('M37 19L48 14 62 19 50 35Z',hi,2)))
make('necklace',(body,edge,belt,dark,hi)=>dual(
  line('M10 10Q7 38 50 56M18 8Q26 36 50 43',dark,5),
  line('M10 10Q7 38 50 56M18 8Q26 36 50 43',belt,3.4),
  jewel(14,26,5,body),jewel(25,40,6,body),jewel(35,34,4,belt),
  path(belt,'M50 57Q37 47 27 51L35 67 50 71Z',dark,1.8))+
  path(belt,'M50 44Q85 73 50 95Q15 73 50 44Z',dark,2.1)+
  path(body,'M50 52Q76 74 50 88Q24 74 50 52Z',hi,1.8)+
  path(edge,'M50 61Q66 74 50 83Q34 74 50 61Z')+jewel(50,44,7,edge)+circle(46,69,3,hi))
make('bracelet',(body,edge,belt,dark,hi)=>group('rotate(-24 50 50)',
  '<ellipse cx="50" cy="47" rx="37" ry="25" fill="none" stroke="'+dark+'" stroke-width="14"/>',
  '<ellipse cx="50" cy="47" rx="37" ry="25" fill="none" stroke="'+belt+'" stroke-width="9"/>',
  Array.from({length:12},(_,i)=>{
    const a=i*Math.PI/6,x=Math.round(50+37*Math.cos(a)),y=Math.round(47+25*Math.sin(a))
    return circle(x,y,8,dark)+jewel(x,y,7,i%3===0?belt:body)
  }).join(''),path(edge,'M45 76L37 92 50 88 60 94 53 76Z',hi,1.6),jewel(50,74,9,body)))
make('earring',(body,edge,belt,dark,hi)=>dual(group('rotate(9 29 50)',
  line('M32 29C5 15 34-6 39 17',dark,6),line('M32 29C5 15 34-6 39 17',belt,3.6),
  path(edge,'M27 56L17 80 25 75 31 91 36 76 43 85 36 57Z',belt,2.3),
  path(belt,'M31 18L49 46 31 66 13 46Z',dark,2),
  path(body,'M31 28L42 46 31 58 20 46Z',hi,1.7),
  jewel(31,25,6,edge),jewel(31,47,4,edge),line('M31 66V81',hi,2))))
make('book',(body,edge,belt,dark,hi)=>group('translate(3 3) scale(.93) rotate(14 50 50)',
  path(edge,'M18 20L29 10H82V83L70 94H18Z',dark,2.5),
  path('#fce9be','M21 16L29 8H81L73 17V90H20Z',dark,2),
  path(body,'M18 16H72V92H18Z',dark,2.5),path(edge,'M18 16H31V92H18Z'),
  line('M18 27H32M18 42H32M18 65H32M18 81H32M25 24V85',belt,2.9),
  path(hi,'M47 23H64V65H47Z',dark,1.5),
  line('M51 31H60M53 28V36L59 33M51 42H60M56 39V49M51 46H61M52 54H60L53 59H61',dark,1.7),
  line('M36 84Q44 71 53 78Q59 70 67 74',belt,2)))
make('recipe',(body,edge,belt,dark,hi)=>group('translate(7 8) scale(.87) rotate(24 50 50)',
  path('#fff0cc','M22 12H73Q63 43 77 80H22Q10 57 22 12Z',dark,2.5),
  path(body,'M24 17H35Q29 55 39 76H24Q13 56 24 17Z',belt,1.8),
  path(body,'M13 8H81Q88 14 81 21H13Q6 15 13 8ZM20 75H85Q94 82 85 89H20Q12 82 20 75Z',dark,2.3),
  line('M17 9V20M76 9V20M24 76V88M80 76V88',belt,4),
  line('M43 29H62M43 35H56M43 65H64',dark,2.7),
  path(edge,'M42 58Q41 41 64 41Q58 57 42 58Z',dark,1.6),line('M39 60L58 46',hi,2.1)))
make('tool',(body,edge,belt,dark,hi)=>dual(
  path(belt,'M25 45Q2 24 7 49Q10 62 27 61L29 53Q11 52 13 40L21 50Z',dark,2),
  path(edge,'M27 64L22 88H33L41 67Z',belt,2))+
  path(body,'M25 40H75C99 88 1 88 25 40Z',dark,2.6)+
  path(edge,'M21 54Q50 46 79 54Q78 74 50 74Q22 74 21 54Z',belt,2.2)+
  path(belt,'M18 34H82V44H18ZM25 33L36 21H64L75 33Z',dark,2)+
  jewel(50,16,8,body)+path(body,'M50 43Q51 55 58 56L62 50Q70 66 50 72Q30 66 42 54L44 60Z',hi,1.6)+
  line('M35 28H65M30 80H70',hi,2))
make('bag',(body,edge,belt,dark,hi)=>path(body,'M19 14L33 8 49 15 66 8 81 14 65 32Q100 52 85 78Q75 92 50 92Q25 92 15 78Q0 52 35 32Z',dark,2.4)+
  dual(path(edge,'M34 14L41 35Q11 67 38 87Q-3 74 34 34Z'),line('M23 75Q31 84 50 85',belt,2.6))+
  path(belt,'M30 27H70V37H30Z',dark,2)+
  line('M50 33Q82 23 76 46Q68 51 56 36M66 35Q94 43 88 71',belt,3)+
  path(edge,'M50 40L70 60 50 80 30 60Z',hi,2)+circle(50,60,12,belt,dark,1.5)+path(edge,'M46 56H54V64H46Z')+jewel(50,32,6,body))
make('crystal',(body,edge,belt,dark,hi)=>dual(
  path(body,'M50 5L18 32 22 60 50 94Z',dark,2.5),
  path(edge,'M50 6L37 35 50 93 23 58 19 33Z',hi,1.7),
  line('M19 33L50 41M25 60L43 58M50 7L37 35 50 93',belt,2.2))+
  path(hi,'M50 21L54 42 64 48 54 53 50 72 46 53 36 48 46 42Z'))
make('dial',(body,edge,belt,dark,hi)=>group('translate(3 4) scale(.94) rotate(-15 50 50)',
  circle(50,52,40,edge,dark,2.6),circle(50,52,35,body,belt,3.6),circle(50,52,23,edge,hi,1.6),
  Array.from({length:16},(_,i)=>group('rotate('+(22.5*i)+' 50 52)',line(i%2?'M50 21V26':'M50 18V30',hi,i%2?1.7:3.2))).join(''),
  path(belt,'M39 59L64 6 71 51 51 64Z',dark,2.2),path(hi,'M40 58L64 7 52 57Z'),
  path(dark,'M52 52L74 70 55 63Z'),jewel(50,55,7,body)))



// 大轮廓先行，在行囊、随行页的小格中也能分清原型。
make('bird',(body,edge,belt,dark,hi)=>
  path(edge,'M42 52L26 88 42 80 50 95 58 80 74 88 58 52Z',hi,1.7)+
  dual(path(body,'M48 46L33 28Q19 24 5 6Q5 27 17 36L6 33Q12 48 25 54L13 53Q23 68 44 66Z',dark,2),
    path(edge,'M9 17Q17 35 29 40L19 39 35 55 27 54 42 62 34 37Z'),
    line('M8 12Q19 28 31 31L42 47M12 40L31 53',hi,2.5))+
  path(body,'M38 32Q39 19 55 23L65 16 61 31Q52 38 61 47Q70 61 50 79Q32 63 38 47L44 36Z',dark,2)+
  path(belt,'M44 29Q25 27 30 43Q32 37 43 37Z',dark,1.7)+
  path(hi,'M43 37L57 33 49 45 55 46 47 58 39 51Z')+
  line('M46 28L58 25',dark,2.8)+circle(50,29,3.1,dark)+circle(49,28,1.3,hi)+jewel(50,65,5,belt))
make('tiger',(body,edge,belt,dark,hi)=>
  dual(circle(21,26,15,body,dark,2.6),circle(21,26,9,edge,hi,2))+
  path(body,'M50 14Q83 14 87 45L94 63 80 61 84 74 68 72 59 88H41L32 72 16 74 20 61 6 63 13 45Q17 14 50 14Z',dark,2.2)+
  dual(path(dark,'M16 34L39 45 23 43 40 56 28 55 12 48Z M16 60L31 59 20 66Z'),
    path(hi,'M50 63Q38 59 40 49L30 56 25 67 40 75 42 84H50Z'),
    path(belt,'M21 40Q39 40 43 54Q27 54 21 40Z',dark,2),circle(33,47,3,dark),
    line('M35 69L50 73',dark,2.4))+
  line('M37 24H63M42 32H58M35 40H65M50 21V44',dark,4)+
  path(dark,'M40 59H60L50 72Z')+circle(47,62,1.8,hi))
make('monkey',(body,edge,belt,dark,hi)=>
  dual(circle(17,52,14,belt,dark,2),circle(17,52,8,edge,hi,1.6))+
  path(body,'M18 45Q22 20 38 19L34 11 49 14 62 5 62 18Q84 21 82 48L90 68 74 64Q73 85 50 93Q27 85 26 64L10 68Z',dark,2.4)+
  path('#efb478','M50 42C27 17 17 53 36 60C22 88 78 88 64 60C83 53 73 17 50 42Z',dark,2)+
  dual(path(hi,'M50 44C28 19 25 58 41 58L50 54Z'),circle(39,48,5,dark),circle(40,46,1.7,hi),
    line('M20 39Q29 24 49 31',belt,4),line('M45 59L47 61',dark,2.4))+
  line('M39 67Q50 76 61 67',dark,2.4)+jewel(50,29,6,edge))
make('deer',(body,edge,belt,dark,hi)=>
  dual(path(belt,'M42 45Q16 36 18 7L27 23 34 8 31 29 40 34 43 22 48 41Z',dark,1.8),
    path(body,'M36 44Q16 32 5 39Q14 60 33 60Z',dark,2.4),
    line('M14 43L35 55',hi,2.6))+
  path(body,'M50 32Q84 30 68 62L59 87 50 94 41 87 32 62Q16 30 50 32Z',dark,2)+
  dual(path(edge,'M31 45L43 57 47 82 36 64Z'),path(dark,'M30 53L45 58Q38 69 30 53Z',hi,1.7),
    circle(36,47,2.6,hi),line('M44 64L47 77',hi,2.7))+
  path(belt,'M50 35L57 46 50 59 43 46Z',hi,1.6)+path(dark,'M40 79Q50 76 60 79L50 89Z'))
make('serpent',(body,edge,belt,dark,hi)=>
  path(body,'M40 20C83 9 98 55 56 64C23 72 55 91 84 61C69 106 4 96 16 65C22 48 46 51 55 43Q62 35 47 37Z',dark,2.4)+
  path(edge,'M48 22C87 27 79 55 49 59C17 64 38 103 78 71C61 100 24 90 22 70Q19 55 49 51Q76 37 48 31Z')+
  line('M59 63Q86 56 78 34M21 65Q31 49 57 50M38 78Q54 90 73 73',hi,2.3)+
  path(belt,'M32 26L22 7 39 19 58 6 51 16 68 14 51 28Z',dark,1.7)+
  path(body,'M45 18L68 24 54 30 64 39 40 36 28 45 9 43 6 34 19 29 28 19Z',dark,2.3)+
  path(belt,'M22 24L48 20 34 32Z',dark,1.8)+circle(33,26,3,dark)+circle(13,35,2,dark)+
  line('M8 39Q22 45 36 34M17 43Q5 49 9 59',hi,2.5))
make('turtle',(body,edge,belt,dark,hi)=>
  path(edge,'M33 49V15L50 5 67 15V49Z',belt,2.4)+path(body,'M38 44V18L50 11 62 18V44Z',dark,2)+
  line('M43 24H57M43 31H57M50 19V37',hi,2.5)+path(belt,'M27 38H73V47H27Z',dark,2.2)+
  dual(path(edge,'M24 64L6 82 24 84 40 69Z M29 74L24 93 38 89 43 77Z',hi,1.8))+
  path(body,'M11 68Q17 39 50 42Q83 39 89 68L76 77H24Z',dark,2.4)+
  dual(path(edge,'M15 66L27 50 39 56 32 69Z',belt,2.3),line('M10 69L50 73',belt,4))+
  path(body,'M33 71Q33 54 50 54Q67 54 67 71L59 87 41 87Z',dark,2.3)+
  dual(circle(41,69,4,dark,hi,1.8))+line('M43 79Q50 83 57 79',dark,2.4))
make('spirit',(body,edge,belt,dark,hi)=>
  path(body,'M54 5C54 30 89 26 78 57L92 42C94 77 73 96 38 90Q55 87 55 75C18 109 3 57 14 34Q15 52 25 52C13 31 44 32 54 5Z',hi,2)+
  path(edge,'M52 29C71 40 79 57 67 75Q70 63 60 64L41 78C23 91 15 65 29 50Z')+
  path(hi,'M48 28C53 40 75 52 56 65L57 56C46 80 20 69 33 50Z')+
  circle(39,54,3.3,dark)+circle(51,54,3.3,dark)+path(belt,'M47 33L53 41 47 48 41 41Z',dark,1.3)+
  path(body,'M24 6Q40 18 23 26Q17 21 24 6ZM77 8Q74 18 82 26Q93 19 77 8Z',hi,1.7))

// 遗骸。白骨衬深色裹布，交襟与两侧魂火取素材五行，金符上的朱印保持原色。
make('corpse',(body,edge,belt,dark,hi)=>
  dual(path(body,'M20 76C4 71 0 53 12 39Q10 51 16 52C10 28 29 27 23 10Q39 24 25 47L32 43Z',hi,1.5),
    path(hi,'M17 68Q7 61 9 54L15 59Q16 54 20 49Z'))+
  path(dark,'M12 75L20 54C12 24 31 9 50 9S88 24 80 54L88 75 50 96Z',belt,2.4)+
  path('#c4ad91','M20 40C17 1 82-1 80 40L76 51Q84 63 65 65L62 77H38L35 65Q16 63 24 51Z',dark,2.5)+
  path('#fff3ce','M22 39C20 5 74 2 77 35L72 49 75 58 62 63 60 73H39L37 62 24 58 27 49Z')+
  path('#fffef0','M26 35Q31 11 58 16L47 21 51 24 33 28Z')+
  dual(path(dark,'M28 45Q29 34 40 39L47 43Q46 57 33 56Q26 55 28 45Z'),
    path(edge,'M30 47Q33 53 43 49Q31 60 30 47Z'),
    line('M40 64L41 71M46 65V73',dark,2.1))+
  path(dark,'M45 62L50 52 55 62 50 60Z')+
  path(body,'M6 65L18 55Q27 70 63 84L50 96Q20 83 6 65Z',dark,2)+
  line('M12 64Q27 78 50 87',hi,2)+
  path(body,'M82 55L95 65Q81 84 50 97L35 87Q71 70 82 55Z',dark,2.3)+
  line('M42 88Q76 73 86 60',belt,3)+
  group('rotate(12 53 22)',path('#ffda68','M44 5H62V38L53 34 44 38Z','#713427',1.6),
    line('M47 10H59M48 15L53 18 58 15M53 12V21L48 24 58 22 52 30','#ac201c',2.4))+
  ray(24,26,.63))

// 锦囊色标对应四种袋装数量，与装备品质无关。
;['#6e849c','#366678','#705383','#af3930'].forEach((silk,i)=>{
  make('pouch'+i,()=>group('translate(2 2) scale(1.2)',
    '<path fill="'+silk+'" d="M28 24 22 8Q31 13 39 5Q47 12 57 7L51 24C64 37 77 60 56 69Q40 76 23 69C3 60 16 37 28 24Z"/>'+
    '<path fill="#fff" opacity=".2" d="M33 24 29 12 38 8 36 25Q16 57 32 70C7 65 16 42 33 24Z"/>'+
    '<path fill="#2c1c23" opacity=".19" d="M45 24 50 12 48 25Q74 68 30 71C65 78 83 60 49 24Z"/>'+
    '<g fill="none" stroke="#ffe5af" stroke-linejoin="round" stroke-linecap="round">'+
    '<path d="M23 10Q32 16 39 8Q49 15 56 9M27 22 52 24M26 25 53 21M18 51q2 14 21 17 19-1 23-17"/>'+
    '<path stroke-width="1.65" d="M50 23q14-15 14-8t-14 8q18-3 14 4t-14-4q20 11 19 24M28 23Q15 28 11 43"/>'+
    '<path stroke="#af803f" d="M69 43v11m-2-2 2-8 3 8M11 42 8 51m3-8v9m0-9 2 7"/>'+
    (i>0?'<path d="M23 49Q28 35 40 31Q52 35 57 49Q52 61 40 64Q28 61 23 49Z"/>':'')+
    (i>1?'<path d="M15 52h11l-6-4 6-5h-8m46 9H54l6-4-6-5h7M34 27l6 6 6-6M34 68l6-6 6 6"/>':'')+
    (i>2?'<path stroke-width="2" d="M17 58q23 22 46 0M21 38 35 28m10 0 13 10"/>':'')+
    '<path fill="#fff0c9" fill-opacity=".22" stroke-width="1.5" d="m40 37 8 8-8 13-8-13Z M32 45h16m-8-8-3 8 3 13 3-13Z"/></g>'))
})

// 凡品平涂，黄品雕边，玄品有双层光晕，地品引星砂，天品添阵轮和四角凤翼。
const metals = [
  ['#fff9e5','#c8bc9c','#8d7e67','#ebe1c2','#9e876b'],
  ['#fff5cd','#f8c17b','#b76530','#ffde9f','#914d26'],
  ['#ffffff','#a9edff','#547eae','#d0f5ff','#566a88'],
  ['#fffadc','#ffeb95','#bf7a23','#ffe7a5','#8a4318'],
  ['#ffffd7','#ffdf67','#de681c','#ffffb2','#b6391b']
]
function gradient(id,palette,radial=false){
  const tag=radial?'radialGradient':'linearGradient'
  const dir=radial?'cx=".48" cy=".42" r=".71"':'x1=".12" x2=".86" y1="0" y2="1"'
  return '<'+tag+' id="'+id+'" '+dir+'>'+palette.map((stop,i)=>'<stop offset="'+i/(palette.length-1)+'" stop-color="'+stop+'"/>').join('')+'</'+tag+'>'
}
function frame(q,empty){
  let trim=''
  if(empty)return line('M8 23V8H23M77 8H92V23M92 77V92H77M23 92H8V77',gold,2.1)
  if(q>0){
    const corners=[0,90,180,270].map(a=>group('rotate('+a+' 50 50)',
      q===1?line('M7 16V7H16',gold,2):
      q===2?path(gold,'M5 22V5H22L14 9 12 12 9 14Z',pale,.65):
      q===3?path(gold,'M5 26V5H26L16 9 14 14 9 16Z','#743812',.75):
      path(gold,'M4 33V4H33Q12 13 7 29ZM11 21L17 12 26 9 19 17Z','#732617',.85)+circle(10,10,3,'#ffe488','#a85d2a',1))).join('')
    trim+=corners
  }
  if(q>=2){
    const pin=path(gold,'M42 5L50 0 58 5 50 11Z','#753e19',1)
    trim+=pin+group('rotate(180 50 50)',pin)
  }
  if(q===4)trim+=dual(path(gold,'M0 50L6 39 11 50 6 61Z','#832d1c',1),jewel(6,50,3,'#e34931'))
  return trim
}
function draw({id,element,rank,empty,portraitFrame}){
  const q=grades.indexOf(rank)
  const [hi,light,mid,edge,shade]=colors[element]
  const body=empty?['#fffef5','#eef4f1','#bad0de','#83a2b6','#c2d8de']:
    q===0?[light,mid,mid,edge]:q===1?[hi,light,mid,edge]:[hi,light,mid,edge,light]
  const field=empty?['#ffffff','#e5efef','#b9cdd6']:q<1?[mid,edge,shade]:[light,mid,edge,shade]
  const metal=empty?['#fff0c4','#debd81','#997344','#f6dca4','#ab7c41']:metals[Math.max(q,0)]
  const rect=(x,r,fill,border,w)=>'<rect x="'+x+'" y="'+x+'" width="'+(100-2*x)+'" height="'+(100-2*x)+'" rx="'+r+'" fill="'+fill+'" stroke="'+border+'" stroke-width="'+w+'"/>'
  // 头像由页面单独取景。框心透明，缓存只按五行和品阶区分，不接收玩家图片。
  if(portraitFrame){
    const defs=gradient('field',[light,mid,edge,mid])+gradient('gold',metal)
    const trim=rect(2.5,8,'none',gold,4.5)+rect(6,5,'none',url('field'),5)+rect(8.5,4,'none',shade,1.1)
    return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><defs>'+defs+'</defs>'+trim+frame(q,false)+'</svg>'
  }
  let art=forms.get(id)(ice,empty?'#58788e':edge,gold,empty?'#3f5971':'#23192e',empty?'#fffefa':pale)
  if(q<=0)art=art.replace(/<use href="#glare"[^>]*\/>/g,'')
  let back='',front=''
  if(empty)back=circle(50,50,41,'none','#ffffff',1.6)+path('#ffffff42','M0 67Q57 61 100 11V0H0Z')
  if(q>=1)back+='<g opacity=".56">'+circle(50,50,39,'none',hi,1.2)+line('M-5 86Q59 95 105 10',light,2)+'</g>'
  if(q>=2)back+='<g opacity=".68">'+circle(50,50,35,'none',hi,.7)+line('M-2 73Q36 88 97 32',hi,1.6)+'</g>'
  if(q>=3)front+=use('stars')
  if(q===4){
    back+='<g opacity=".43">'+use('formation','translate(50 50) rotate(-25) scale(1.08)','#ffea87')+'</g>'
    front+=ray(22,19,1.12)+ray(81,80,.94)
  }
  if(id==='fox'||id==='doll'){back='<g opacity=".54">'+back+front+'</g>';front=''}
  const inset=empty?8:q>2?6:4
  const picture=rect(1,9,gold,empty?'#aa9c83':'#573422',1.5)+rect(4.6,6,url('field'),empty?'#9a8868':shade,1.8)+
    '<g clip-path="url(#clip)">'+group('translate('+inset+' '+inset+') scale('+(100-inset*2)/100+')',back,art,front)+'</g>'+frame(q,empty)
  let defs='<clipPath id="clip">'+rect(5,5,'white','none',0)+'</clipPath>'+gradient('field',field,true)+gradient('gold',metal)
  if(picture.includes('#lacquer'))defs+=gradient('lacquer',empty?['#7590a2','#30465b','#485c72','#192e46']:['#b98143','#573021','#241722','#17131c','#6c3924'])
  if(picture.includes('#body'))defs+=gradient('body',body)
  if(picture.includes('#gem'))defs+=gradient('gem',['#fff7af','#ff873d','#ce1934','#631530'])
  for(const [key,svg] of Object.entries(details))if(picture.includes('#'+key+'"')||(key==='glare'&&q>=3))defs+=svg
  return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" style="--light:'+light+';--mid:'+mid+';--edge:'+edge+'"><defs>'+defs+'</defs>'+picture+'</svg>'
}

// 专属图在此按「类别 + 原型或名称」登记。可直接画，也可指向已有图案。
function define(kind,name,art){
  kind=label(kind)
  name=label(name)
  if(!kind||!name)throw new TypeError('图标需要类别和名称')
  kind=category(kind)
  const key=indexKey(kind,name)
  const prev=catalog.get(key)
  const custom='custom-'+(prev?.index??catalog.size)
  const id=typeof art==='function'?custom:art
  if(typeof art==='function')make(id,art)
  else if(!forms.has(id)||id.startsWith('custom-'))throw new TypeError('未知的基础图案')
  catalog.set(key,{kind,name,id,index:prev?.index??catalog.size})
}
function entries(){
  return Array.from(catalog.values(),({kind,name})=>({kind,name}))
}

define('装备','照心璧','pendant')
define('装备','踏雪穿云','heel')
define('物品','息壤珠','seed')
define('物品','溯光晷','dial')
define('物品','尸体','corpse')
for(const [name,art] of Object.entries({
  掠空贯日诀:'sun-strike',归翎撕风击:'wind-claw',剑雨破:'sword-rain',
  分光阵:'split-light',白虹回环阵:'halo-ring',九霄雷诀:'storm'
}))define('功法',name,art)


// 九束尾羽围成扇面，外侧两对尾梢收向身侧，狐首保留通用灵兽的金眼与白毛。
define('灵兽','九尾天狐',(body,edge,belt,dark,hi)=>{
  const fur='#fbfeff',blue='#a5c6df',ink='#213252'
  const tails=[]
  for(const n of [-4,4,-3,3,-2,2,-1,1,0]){
    const tip=[1,3,4,8,11][Math.abs(n)]
    tails.push(group('rotate('+(n*21.8)+' 50 58) translate(0 '+tip+') scale(1 '+(58-tip)/58+')',
      path(fur,'M50 58C38 41 33 30 43 15L51 1Q51 11 57 17C67 30 63 44 50 58Z',ink,1.8),
      path(body,'M50 56C42 45 37 32 42 21L44 27 51 13Q52 24 58 25L60 22Q65 37 50 56Z'),
      path(blue,'M50 55Q44 38 51 27Q50 42 55 46Z'),
      line('M46 24L50 29 56 23','#e5ad4b',1.4)))
  }
  return tails.join('')+
    dual(path(blue,'M52 88Q31 80 7 90L13 83 3 82Q13 68 31 68L19 61 38 60H52Z',ink,1.9),
      path(fur,'M50 84L15 87 23 81 10 81Q26 71 36 73L28 66H50Z'))+
    path(fur,'M17 35Q29 38 41 49Q50 46 59 49Q71 38 83 35L74 62 82 67 70 70 74 75 61 78 50 90 39 78 26 75 30 70 18 67 26 62Z',ink,2.2)+
    dual(path(body,'M21 40L37 52 30 61Z',ink,1.4),
      path(blue,'M25 64L40 70 45 78 35 73 36 70Z'),
      path(ink,'M26 57Q36 62 40 62L46 71 36 68Z'),
      path('#ffc242','M33 62L40 64 43 68 38 67Z'),
      line('M35 56L43 60 45 65','var(--mid)',2))+
    path(ink,'M46 77Q50 75 54 77L50 81Z')+
    path(belt,'M50 43L56 55 50 65 44 55Z',ink,1.1)+
    path(body,'M50 48L53 55 50 60 47 55Z')+
    jewel(50,90,6,belt)
})

// 技艺纹章共用双层金环，内纹沿用图鉴的器形，另加各门的纹饰。
const skillLines={
  炼体:'M19 58L10 49 17 34 23 43M81 58L90 49 83 34 77 43M31 80L50 86 69 80',
  御物:'M14 49Q35 12 75 25M85 51Q60 88 26 74',
  咒法:'M27 30L45 18 38 32M72 65L63 81 83 65',
  阵法:'M50 12L88 50 50 88 12 50ZM23 23H77V77H23Z',
  神识:'M10 50Q50 -9 90 50Q50 109 10 50Z',
  幻术:'M19 64Q6 37 39 16M59 84Q89 75 84 39M62 16L64 23 71 25 64 27 62 34 60 27 53 25 60 23Z',
  炼器:'M17 65H40L45 71H60L64 65H84L71 78H29Z',
  驯兽:'M19 60Q50 110 81 60M20 42L14 34 28 31M80 42L86 34 72 31',
  培育:'M12 60Q50 94 88 60M26 77Q50 92 74 77M50 13V24M33 18L37 26M67 18L63 26',
  医术:'M17 75L74 19 80 25 17 75M22 38L16 48H32L39 37 46 62 53 48H83',
  炼丹:'M22 68Q41 88 43 64Q59 73 52 85Q68 79 75 59',
  制符:'M17 69L22 30 31 20M76 78L85 54 77 30'
}
for(const [skill,base] of Object.entries(trainingTypes)){
  define('技艺',skill,(body,edge,belt,dark,hi)=>{
    const ring=circle(50,50,46,'#102338',belt,2.7)+circle(50,50,41,'var(--edge)',hi,.85)
    const studs=[0,90,180,270].map(a=>group('rotate('+a+' 50 50)',path(belt,'M50 0L57 7 50 15 43 7Z',dark,1),circle(50,7,2.5,'var(--light)'))).join('')
    let center
    if(skill==='阵法'){
      center=circle(50,50,24,'#15253d',belt,2)+path(body,'M50 25L56 44 75 50 56 56 50 75 44 56 25 50 44 44Z',hi,1.5)+circle(50,50,6,rose,belt,1.5)
    }else if(skill==='炼丹'){
      center=path(belt,'M26 31H74L71 39H29ZM32 27L45 18H55L68 27ZM32 42H68Q80 57 65 68L70 78H62L56 70H44L38 78H30L35 68Q20 57 32 42Z',dark,2)+circle(50,54,12,rose,hi,2)+circle(47,50,3,hi)
    }else center=group('translate(13 13) scale(.74)',forms.get(base)(body,edge,belt,dark,hi))
    return ring+line(skillLines[skill],'#f6d088',1.8)+center+studs
  })
}

// WebP 只参与显示。保留原 SVG 的图案编号，未随页交付的图、空槽和补画仍能原位显示。
const basePaint=globalThis.RemakePaintBase
const paintings=new Map()
for(const row of [...(basePaint?.rows??[]),...(globalThis.RemakePaintCollection??[])]){
  for(const name of row.names){
    const family=['灵兽','傀儡','功法'].includes(row.group)?row.group:row.family
    paintings.set(indexKey(family,name),row)
  }
}
const painted=(family,name)=>paintings.get(indexKey(family,name))
const overrides=new Set()
const beastForms={fox:'雪原白狐',bird:'霜隼',tiger:'白额虎',monkey:'灵猿',deer:'白泽鹿',serpent:'碧鳞蛇',
  turtle:'岩甲龟',beetle:'蜂后',herb:'古木精',jian:'青锋剑灵',pendant:'古镜器灵',banner:'万魂幡',spirit:'游魂'}
const legacyForms={
  jian:'刀剑',spear:'长兵',hammer:'重器',whip:'软兵',fist:'拳套',bow:'射器',guard:'盾牌',fan:'扇类',
  lute:'乐器',staff:'术器','halo-ring':'阵器',banner:'幡类','split-light':'奇门',
  ring:'戒指',necklace:'项链',bracelet:'手饰',pendant:'佩饰',earring:'耳饰',
  pills:'丹药',wine:'灵酒',poison:'毒物',charm:'符箓',beetle:'蛊虫',bomb:'爆珠'
}
const oldArts={'sun-strike':'咒法',storm:'咒法','wind-claw':'近身','sword-rain':'御物','split-light':'阵法','halo-ring':'阵法'}
// 正式素材只保留名称和描述。与入包后相同，按材料名末尾的实物词取形制，不读取五行前缀。
function materialShape(name){
  if(/(木|竹|竹节|藤芯|藤条|竹根|竹髓|藤皮|树脂|松脂|琥珀|胶脂|木珀)$/.test(name))return '灵木'
  if(/(铁|铜|钢|铁砂|银砂|铜砂|铁精|矿砂|铜精|玉|玉髓|玛瑙|晶石|石英|水晶|云母|砂晶|晶簇|砂|岩|页岩|砾石|陶土|细砂|石粉|岩屑|矿石)$/.test(name))return '矿石'
  if(/(露|泉液|洞泉|玉液|石乳|琼浆|灵浆|蜜髓|玉膏|髓液|灵液)$/.test(name))return '灵液'
  if(/(鳞|龟甲|蟹壳|蝉蜕|甲片|鹿角|狼牙|豹爪|犀角|猿骨|鲨齿|虎骨|鹰爪|鹤羽|鸾羽|狐尾绒|鹰翎|雉翎|狼毫|雁翎|妖材)$/.test(name))return '妖材'
  if(/(丝|麻线|绒线|纱|绫|锦|绸|绢|麻布|缎|鲛绡|织材)$/.test(name))return '织材'
  return '草药'
}
function paintingFor({id,kind,type,form,craft,key,name='',prototypeName,empty,portraitFrame}){
  if(!basePaint||!kind||empty||portraitFrame||kind==='技艺'||kind==='灵石袋')return
  for(const token of [key,prototypeName,name]){
    if(!token)continue
    if(overrides.has(indexKey(kind,token)))return
    // 有明确原型就不把玩家给伙伴取的昵称当成另一种生物。
    if(kind==='灵兽'||kind==='傀儡'){
      const exact=painted(kind,token)
      if(exact)return exact
      if(prototypeName&&token===prototypeName)break
    }
  }
  if(kind==='灵兽')return painted(kind,from(beastForms,prototypeName?beast(prototypeName):id)||'雪原白狐')
  if(kind==='傀儡')return painted(kind,'回春木偶')
  if(id==='corpse')return painted('素材','遗骸')
  if(kind==='灵石'||id==='crystal')return painted('灵石','灵石')
  if(kind==='配方'||id==='recipe')return painted('典籍','配方')
  if(kind==='典籍'||type==='典籍')return painted('典籍',form==='技艺典籍'?'技艺典籍':'功法传本')
  if(kind==='功法'||skillTypes.includes(type))return painted('功法',type)||painted('功法',from(oldArts,id))
  if(type==='素材'||form==='素材')return painted('素材',form)||painted('素材',materialShape(name))
  if(type==='杂物')return painted('杂物','杂物')
  if(type==='工具'||form==='火焰'||form==='器具'||type==='火焰'||type==='器具')
    return painted(form==='火焰'||type==='火焰'?'火焰':'器具',craft)
  if(['头部','上装','下装','足部','外套','内衣','袜装'].includes(type)){
    return painted(type,form)||painted(type,id==='trousers'||id==='shoe'?'常服':'法衣')
  }
  const shape=from(legacyForms,id)
  if(type==='武器')return painted(type,form)||painted(type,shape)||painted(type,'其他')
  if(type==='饰品')return painted(type,form)||painted(type,shape)||painted(type,'佩饰')
  if(type==='消耗品'||type==='物品'&&form)return painted('消耗品',form)||painted('消耗品',shape)||painted('消耗品','其他')
  if(id==='bag'&&!form)return painted('杂物','杂物')
  if(id==='herb')return painted('素材',materialShape(name))
  if(id==='book')return painted('典籍','功法传本')
  for(const family of ['武器','饰品','消耗品']){
    const row=painted(family,form||type)||painted(family,shape)
    if(row)return row
  }
}
// 外框在独立 SVG 的同一坐标系叠加。只嵌入本地画稿，适用于 img、SVG image 与画布。
function composition(art,rank){
  const border=from(basePaint.frames,rank)
  const layer=(image,offset,size)=>'<image x="'+offset+'" y="'+offset+'" width="'+size+'" height="'+size+'" href="data:image/webp;base64,'+image+'"/>'
  const body=border?'<clipPath id="inner"><rect x="3.25" y="3.25" width="93.5" height="93.5" rx="6.5"/></clipPath><g clip-path="url(#inner)">'+layer(art,3.25,93.5)+'</g>'+layer(border,0,100):layer(art,0,100)
  return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" width="160" height="160">'+body+'</svg>'
}

// 一个图标对应一个图片节点，不把整张符号表复制到各历史楼层的 ShadowRoot。
const cache=new Map()
function source(spec,row){
  const art=row&&(row.art.原色||from(row.art,spec.element))
  const key=[art?'@'+row.no:spec.portraitFrame?'@portrait':spec.id,spec.element,spec.rank,spec.empty].join('/')
  if(!cache.has(key)){
    if(cache.size>=192)cache.delete(cache.keys().next().value)
    cache.set(key,'data:image/svg+xml;charset=utf-8,'+encodeURIComponent(art?composition(art,spec.rank):draw(spec)).replaceAll("'",'%27'))
  }
  return cache.get(key)
}
function src(def,options){
  const spec=describe(def,options)
  return source(spec,paintingFor(spec))
}
const encodeRef=pointer=>encodeURIComponent(JSON.stringify(pointer)).replaceAll("'",'%27')
function icon(def,options={}){
  const pointer=ref(def,options)
  const spec={...pointer,id:lookup(pointer)}
  const framed=options.portraitFrame&&!pointer.empty&&['灵兽','傀儡'].includes(pointer.kind)
  const row=framed?undefined:paintingFor(spec)
  const link=framed?' data-portrait-frame=""':!pointer.empty&&(pointer.name||pointer.prototypeName||pointer.key)?
    ' data-icon-ref="'+encodeRef(pointer)+'"':''
  const size=Number.isFinite(options.size)?Math.max(1,Math.round(options.size)):36
  return '<img class="rm-item-art" alt="" aria-hidden="true" draggable="false" width="'+size+'" height="'+size+
    '" data-form="'+spec.id+'" data-element="'+spec.element+'" data-grade="'+spec.rank+'"'+(spec.empty?' data-empty=""':link)+(row?' data-paint="'+row.no+'"':'')+
    ' src="'+source(framed?{...spec,portraitFrame:true}:spec,row)+'">'
}
// SVG 的 image 节点保留所属面板的坐标与动画，仅由图鉴维护图像。
function bindImage(node,value,options){
  const pointer=ref(value,options)
  node.dataset.remakeArt=""
  node.dataset.iconRef=encodeRef(pointer)
  updateImage(node,pointer)
}
function updateImage(node,pointer){
  const spec=describe(pointer)
  const attr=node.localName==='image'?'href':'src'
  const row=paintingFor(spec)
  const next=source(spec,row)
  if(row)node.dataset.paint=row.no
  else delete node.dataset.paint
  if(node.getAttribute(attr)!==next)node.setAttribute(attr,next)
  node.dataset.form=spec.id
  node.dataset.element=spec.element
  node.dataset.grade=spec.rank
}
// 只在显式增补图案时更新已经绘制的图片。不轮询，不保留历史楼层的节点。
function refresh(root=globalThis.document){
  if(!root?.querySelectorAll)return
  for(const img of root.querySelectorAll('.rm-item-art[data-icon-ref],image[data-remake-art][data-icon-ref],img[data-remake-art][data-icon-ref]')){
    let pointer
    try{pointer=JSON.parse(decodeURIComponent(img.dataset.iconRef))}catch{continue}
    updateImage(img,pointer)
  }
  for(const host of root.querySelectorAll('.remake-floor-status,[data-remake-icons]')){
    if(host.shadowRoot)refresh(host.shadowRoot)
  }
  const frame=root.querySelector?.('#remake-opening iframe')
  if(frame?.remakeOpening&&frame.contentDocument)refresh(frame.contentDocument)
}
function register(kind,name,art){
  define(kind,name,art)
  overrides.add(indexKey(category(label(kind)),label(name)))
  cache.clear()
  refresh()
}
globalThis.RemakeIcons=Object.freeze({ref,describe,src,icon,bindImage,register,refresh,entries})
})()
