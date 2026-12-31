// 只读复用人物卷开局样本。进度、交游、来信、装备与战况等增补内容仅供试排，均不写回。
const valley = (() => {
  const [first, , next] = folio.messages
  const start = first.variables[0], latest = next.variables[0]
  const face = (src, x, y, zoom) => ({src, x, y, zoom})
  // 剪影只供缺图时显示，不写入玩家上传和取景记录。
  const shadows={男:{src:'./男修剪影.png'},女:{src:'./女修剪影.png'}}
  // 连性别都没有披露时用斗笠背影，不代入任何预设人物。
  const traveler={src:'data:image/svg+xml,'+encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 320 400">
    <defs><linearGradient id="ink" x2="0" y2="1"><stop stop-color="#101321"/><stop offset="1" stop-color="#323953"/></linearGradient></defs>
    <g fill="url(#ink)"><path d="M110 104h98l-10 40 9 21 34 16 24 34-13-5 20 44-6-4 39 139H10l38-145 24-47-17 13 28-32 32-21 6-18Z"/>
    <path d="M155 27 10 96l-8 9q150 31 314-1L168 27l-2-9h-8Z"/><path d="m157 30-23-11 12 11-40-5 27 6-45 1 29 4-63 10 78-6Z"/>
    <path d="M197 130q62 4 104-31-30 32-81 39 56-2 96 11-39-9-89-2l46 11-55-4 59 33-72-30Z"/></g>
    <g fill="none" stroke="#d4d4d2" opacity=".62"><path d="M21 93q150 24 267 0M89 107l63-70-40 68m55-68 72 65m-72-65 36 63"/>
    <path stroke-width="2" d="M112 158q63-9 102 15m-85-10-34 11 24-2-57 47m151-42 18 27-30-17 42 54M114 197 61 348m170-127 42 123"/></g></svg>`)}
  const shadow=p=>shadows[p.性别??p.sex]||traveler
  const portraits = {
    su: face('../朱砂开局/画稿/女剑修.webp', 55, 27, 3.3), han: face('../雪谷三式/画稿/韩映雪.png',60,31,1.35),
    ji: face('../朱砂开局/画稿/男剑修.webp', 50, 23.5, 3.5), xu: face('../月下问道/画稿/九族主角/灵族_女.webp', 57.4, 21.1, 2.9),
    zhou: face('../月下问道/画稿/九族主角/人族_男.webp', 57, 15.8, 3.7), yun: face('../月下问道/画稿/九族主角/妖族_女.webp', 56.6, 22.6, 2.9),
    bai: face('../月下问道/画稿/九族主角/灵族_男.webp', 51.6, 23, 3.1), hua: face('../月下问道/画稿/九族主角/物化生灵_女.webp', 54.8, 22.9, 3.1),
    qin: face('../月下问道/画稿/九族主角/巫族_男.webp', 53.6, 15.8, 3.6)
  }
  const hero = {
    id:'su', sex:start.性别||'女', name:start.姓名, race:start.种族, rank:'元婴前期', title:'天玄剑宗 · 飞雪剑脉弟子',
    root:'水系单灵根', body:start.体质.名称, age:[start.寿元.年龄, start.寿元.寿命],
    story:start.身世+'入门那年，师父教你以檐下融雪练剑。直到春分，那两柄剑才第一次接住了同一滴水。',
    stats:Object.values(start.属性), birth:Object.values(start.先天属性), status:'轻伤',
    meters:[latest.气血,latest.气血上限,latest.灵气,latest.灵气上限,68.4],
    moves:start.功法.map((g,i)=>[g.类型,g.名称,g.描述,g.运转?'运转中':'已学',artCatalog.records[i]]),
    companion:{name:'拂雾',kind:'霜隼',rank:'金丹前期',skill:'流萤印',text:'通身雪羽，双翼末端一线青灰。巡山时常在云层下盘旋，听到两声短哨便落回肩头。'}
  }
  const people=[hero,...npcSample.main]
  // “旧楼”允许比较相同人物在两次结算时的状态。三个情境共享试读角色，不共享剧情写入。
  // 同屏试排用的额外状态。层数、来源及效果都是样例，不触发战斗或时间结算。
  const snowEffects=[
    {name:'寒霜',type:'减益',glyph:'frost',layers:3,source:'雪谷寒气',text:'霜气缠住足踝，腾挪时脚步发沉。寒霜会随层数衰减而减弱。'},
    {name:'护体',type:'增益',glyph:'shield',layers:2,source:'飞瀑护体诀',text:'护身气劲沿双臂合拢，受到的伤害降低 10%。每次行动消耗 1 层。'},
    {name:'凝神',type:'增益',glyph:'lotus',layers:3,source:'平湖养气诀',text:'运气收摄心神，命中 +1。每次行动消耗 1 层。'}
  ]
  const battleEffects=[
    {name:'流血',type:'减益',glyph:'bleed',layers:5,source:'剑锋擦伤',text:'伤口尚未止血，按当前气血结算损失。层数越高，流血越重。'},
    {name:'轻身',type:'增益',glyph:'feather',layers:2,source:'怀沙步',text:'足下生雾，闪避 +1。每次行动消耗 1 层。'},
    {name:'蓄力',type:'增益',glyph:'blade',layers:2,source:'回澜剑式',text:'剑势已聚在锋尖，施展相应招式时消耗。'}
  ]
  // 保留已有校录的索引。运转与出战设置使用功法 ID，允许同名。
  const demoMoves=artCatalog.records.map((art,i)=>[art.类型,art.名称,art.描述,hero.moves[i]?.[3]||'已学',art])
  function sample(scene,local,demo=false,crowd=false) {
    const before=scene==='old'&&local
    const cast=demo?(crowd?people.concat(npcSample.many()):people):people.slice(0,-1)
    return cast.map(raw=>{
      const p=npcSample.belongings(raw,npcInventory[raw.id],equipment,artCatalog.records,before)
      if(p.id==='su' && before) return {...p, status:'安好', meters:[start.气血,start.气血上限,start.灵气,start.灵气上限,68.4]}
      if(p.id==='su')return {...p,moves:demo?demoMoves:p.moves,conditions:demo||scene==='fight'?[...snowEffects,...battleEffects]:snowEffects}
      if(p.id==='han'){
        // 雪谷交锋保留当轮的战损，在详情、战况两处使用同一份读数。
        if(scene==='fight')return {...p,meters:[18800,20400,24400,31000,p.meters[4]]}
        return {...p,status:before?'巡山':'安好'}
      }
      if(p.id==='stranger' && !before && scene!=='fight') return {...p,present:false,status:'离场'}
      return p
    })
  }
  const [blade] = start.装备
  const equipment = [
    [blade.槽位, blade.名称, blade.描述, blade.品质+'品', 97, blade.图标],
    ['武器二'],['头部','月魄簪','髻间一弯白玉，簪尾嵌着一粒寒潭珠。','玄品',100],
    ['上装','流云剑衣','袖口收得极窄，拔剑时衣袂不触剑锷。','玄品',82],
    ['下装','霜华裙','裙裾暗绣轻云纹，行走时不易沾湿。','黄品',90],
    ['足部','踏雪履','底缀细小铜钉，走过结冰的山道也能站稳。','黄品',95],
    ['外套'],['内衣'],['袜装'],['饰品一','听泉佩','佩上有两道旧裂，贴近耳畔能听见泉声。','地品',100],['饰品二']
  ]
  const bag = [
    // 与人物卷开局器的“月下行囊”种子 410、411 一致，仅补试阅快照未带的公开效果。
    ...start.物品.map(x=>{
      const art={...x.图标}
      if(x.名称==='沉岳狼毫')art.五行精华={金:199,木:150,水:176,火:161,土:564}
      const effect=x.名称==='素月护身丹'?'目标受伤倍率降低 17.35%，持续至下次行动轮末。':''
      return [x.类型,x.名称,x.数量,x.描述,x.大境界+' · '+x.品质+'品',null,art,effect]
    }),
    ['符箓','引路符',3,'循着注入符中的一缕气息，指向来路。','筑基 · 玄品'],
    ['丹药','归元散',2,'一只白瓷瓶盛着两包淡青药末，瓶口有新封的火漆。','金丹 · 黄品'],
    ['素材','寒潭玉',6,'玉色如冰，边缘透出一点青。','元婴 · 玄品',null,{五行:'水',五行精华:{水:15000}}],
    ['杂物','飞雪令',1,'剑脉巡山凭信。背面刻了你的姓名。','宗门信物']
  ]
  // 第六项为研读元数据。可读与否按试阅者当前的境界、技艺与悟性判断。
  const recipe=bag.find(x=>x[0]==='典籍')
  if(recipe)recipe[5]={bookId:'雪谷/生肌丹方',kind:'丹方',skill:'炼丹',realm:'炼气',grade:'黄'}
  // 离线试排用的已学配方，按开局的 generate_recipe 取样，与行囊中尚未研读的丹方分开。
  const recipes=[
    {id:'雪谷/还元丹',skill:'炼丹',name:'玉露还元丹方',product:'玉露还元丹',realm:'元婴',quality:'地',type:'丹药',
      materials:['青帝兰','南明灵露'],text:'丹丸浑圆，表面浮着一圈极细的金纹。'},
    {skill:'炼丹',name:'寒星修为丹方',product:'寒星修为丹',realm:'金丹',quality:'玄',type:'丹药',
      materials:['银线杏','沧浪洞泉'],text:'细密的丹纹由浅入深，在丹心处汇成一点。'},
    {skill:'炼丹',name:'续脉酒方',product:'续脉酒',realm:'筑基',quality:'黄',type:'灵酒',
      materials:['暖玉葵','沙黄琼浆'],text:'封泥下透出一丝果香，酒液挂杯不散。'},
    {skill:'炼器',name:'照夜匕首铸谱',product:'照夜匕首',form:'武器',subtype:'刀剑',定制:{shape:'匕首'}, realm:'元婴',quality:'地',type:'装备',
      materials:['碧落铁砂','朱砂松脂','岩纹虎骨'],text:'鞘口包了一层细软的皮子，抽出时几乎没有声响。刃面磨得乌亮，只有锋口泛白。灵光沉在寸许之内，细看竟有远近数重山影。'},
    {skill:'炼器',name:'龙鳞纹道袍铸谱',product:'龙鳞纹道袍',form:'上装',subtype:'法衣',定制:{shape:'道袍'}, realm:'金丹',quality:'玄',type:'装备',
      materials:['霜纹银砂','听潮桐木'],text:'道袍的衣襟饰有龙鳞纹，鳞片一层压着一层。光从侧面掠过，鳞缘便逐片泛起微光。'},
    {skill:'医术',name:'凝露破军散药方',product:'凝露破军散',realm:'金丹',quality:'玄',type:'毒物',
      materials:['月白兰','浅碧蝉蜕','碧落泉液'],text:'粉末细如烟尘，轻轻一晃便贴上了瓶壁。'},
    {skill:'制符',name:'九宫护体符谱',product:'九宫护体符',realm:'元婴',quality:'玄',type:'符箓',
      materials:['流火藤丝','磐山鹿角','错金砂'],text:'符纸薄如蝉翼，朱砂落笔处仍透着微光。'}
  ]
  const extraGoods=[
    ['典籍','踏云御剑录',1,'卷中绘有九幅行剑图，朱笔标出了每一次借风转向时剑尖所指的方位。','元婴 · 玄品',
      {bookId:'雪谷/踏云御剑录',kind:'技艺',skill:'御物',realm:'元婴',grade:'玄'}],
    ['典籍','松风阵图',1,'图上只画了一片松林。沿着树影逐一落子，才能见到藏在山谷中的阵眼。','元婴 · 天品',
      {bookId:'雪谷/松风阵图',kind:'技艺',skill:'阵法',realm:'元婴',grade:'天'}],
    // 只给雪谷试排角色备料，配方和行囊共用这些可编辑的数量。
    ['素材','月白兰',3,'根须卷成细环，断面留着一圈淡色的汁痕。','金丹 · 玄品',null,{五行:'金',五行精华:{金:1500}}],
    ['素材','浅碧蝉蜕',2,'边沿有层叠的生长纹，内侧比外侧光滑许多。','金丹 · 玄品',null,{五行:'水',五行精华:{水:1500}}],
    ['素材','碧落泉液',7,'盛在小瓷瓶里，摇动时有细珠沿瓶壁滚落。','金丹 · 玄品',null,{五行:'木',五行精华:{木:1500}}],
    ['素材','青帝兰',8,'根须卷成细环，断面留着一圈淡色的汁痕。','元婴 · 地品',null,{五行:'木',五行精华:{木:17500}}],
    ['素材','南明灵露',6,'盛在小瓷瓶里，摇动时有细珠沿瓶壁滚落。','元婴 · 地品',null,{五行:'火',五行精华:{火:17500}}],
    ['素材','沧浪洞泉',4,'盛在小瓷瓶里，摇动时有细珠沿瓶壁滚落。','金丹 · 玄品',null,{五行:'水',五行精华:{水:1500}}],
    ['素材','暖玉葵',5,'根须卷成细环，断面留着一圈淡色的汁痕。','筑基 · 黄品',null,{五行:'火',五行精华:{火:125}}],
    ['素材','霜纹银砂',1,'矿面露出细碎的金属光点，两块相碰，声响清脆。','金丹 · 玄品',null,{五行:'金',五行精华:{金:1500}}],
    ['素材','听潮桐木',3,'木纹细密，切面上深浅相间的年轮清晰可辨。','金丹 · 玄品',null,{五行:'水',五行精华:{水:1500}}],
    ['素材','流火藤丝',12,'一束束绕在竹轴上，抽出单股，对光才看得清。','元婴 · 玄品',null,{五行:'火',五行精华:{火:15000}}],
    ['素材','磐山鹿角',5,'根部还留有浅浅的血痕，质地坚硬，掂来颇沉。','元婴 · 玄品',null,{五行:'土',五行精华:{土:15000}}],
    ['素材','错金砂',9,'用指腹轻捻，便有几粒细砂嵌进指纹。','元婴 · 玄品',null,{五行:'金',五行精华:{金:15000}}],
    ['素材','玄铁精',5,'漆黑如墨，刃口泛着银光。','金丹 · 地品',null,{五行:'金',五行精华:{金:1750}}]
  ]
  // 典籍对照档。读过的书、已学内容各自按 ID 关联，进度不随册数变化。
  function bookExamples(p){
    p.研读进度={'雪谷/松风阵图':true,'雪谷/还元丹方':true,'雪谷/凝露残方':true}
    p.bag.push(
      ['典籍','玉露还元丹方',1,'方末另附一行小字，叮嘱丹师待火色转青，再滴入南明灵露。','元婴 · 地品',
        {bookId:'雪谷/还元丹方',kind:'丹方',skill:'炼丹',realm:'元婴',grade:'地',配方ID:'雪谷/还元丹'}],
      ['典籍','平湖养气诀',1,'扉页画一面无风的湖，行气的路线隐在水下。','元婴 · 黄品',
        {bookId:'雪谷/平湖抄本',kind:'功法',skill:'神识',realm:'元婴',grade:'黄',功法ID:'开局/功法/1'}],
      ['典籍','凝露丹残方',1,'前几页记着收露和温炉的时辰，记载药材分量的那页已被撕去。','金丹 · 玄品',
        {bookId:'雪谷/凝露残方',kind:'丹方',skill:'炼丹',realm:'金丹',grade:'玄',配方ID:'雪谷/凝露丹',完整度:70}]
    )
  }
  return {sample,portraits,shadow,equipment,bag,extraGoods,recipes,bookExamples,start,latest,
    cast:(scene,local)=>register.profiles(scene,local)}
})()
