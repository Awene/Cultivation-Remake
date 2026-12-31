// 雪谷试阅独立的当楼公开记录。重要性决定可补录的字段，降级不抹去曾经公开的资料。
const npcSample=(()=>{
  const levels=['普通人物','重要人物','核心人物']
  const keys=['身世片段','行事习惯','眼前所求','已知关系','人生心愿','价值取舍','近期打算','关系转折','共同经历']
  function visible(id,info,seen={}){
    const profile=info.公开档案||{}
    const facts=Object.fromEntries(keys.filter(k=>profile[k]).map(k=>[k,profile[k]]))
    const appearance=info.隐藏预设外貌?'':info.外貌
    // 只收当楼可见的身份，沿用主角每行一项的校录格式。称号仅在身份未知时使用。
    const title=[profile.可见身份,...(Array.isArray(seen.身份)?seen.身份:[])].filter(Boolean).join('\n')||seen.称号||''
    return {id,name:info.称呼,title,sex:seen.性别,race:seen.种族,rank:seen.境界,
      relation:info.道侣?'道侣':info.关系,favor:info.好感度,star:!!info.特别关注,
      importance:info.重要性,locked:!!info.重要性锁定,hiddenLook:!!info.隐藏预设外貌,
      appearance,clothes:info.着装,publicFacts:facts,story:seen.见闻||'',
      present:!!seen.在场,status:seen.状态,item:seen.装备,moves:seen.功法}
  }
  // 单文件试阅不能直接加载引擎模块。人物试样测试逐项比对 managementOptions 的指令。
  function orders(p,list){
    const name=p.rawName,rank=levels.indexOf(p.importance)
    if(p.id==='su'||rank<0||!name||/[\r\n（）]/.test(name))return []
    const matched=list.filter(x=>x.id!=='su'&&(x.rawName===name||x.id===p.id))
    if(matched.length!==1||matched[0].id!==p.id||matched[0].rawName!==name)return []
    const options=levels.slice(rank+1).map(target=>({target,command:'（将'+name+'的人物重要性提升为'+target+'）'}))
    if(rank>0)options.push({target:levels[rank-1],command:'（降级'+name+'人物重要性）'})
    if(p.importance==='核心人物')options.push({target:'普通人物',command:'（将'+name+'的人物重要性降低为普通人物）'})
    const lock=p.locked?'解锁':'锁定'
    options.push({lock:!p.locked,command:'（'+lock+name+'人物重要性）'})
    return options
  }
  const han=npcInventory.han.档案
  const snow=stage=>visible('han',han[stage],{在场:true,性别:han.性别,种族:han.种族,境界:han.境界,称号:han.称号,状态:'护阵'})
  const main=[
    snow('开局'),
    visible('stranger',{称呼:'绿衫修士',重要性:'普通人物',关系:'初见',隐藏预设外貌:true,
      着装:'穿着一件绿衫，袖口露出半只绣鹿。'},{在场:true,状态:'持盾',见闻:'你在山道上见他以灵盾封住石阶。'}),
    visible('ji',{称呼:'纪临川',重要性:'核心人物',重要性锁定:true,道侣:true,好感度:92,特别关注:true,
      外貌:'眉目清朗，右手虎口磨出一层薄茧。',着装:'青衣束袖，腰间一柄松纹长剑。',
      公开档案:{可见身份:'天玄剑宗 · 问剑崖守剑人',身世片段:'他自述已在问剑崖守了四十年。',行事习惯:'每逢初雪，便折一枝新松试剑。',近期打算:'来信说等你巡山回来，在石台上再试一次剑。',共同经历:'你们初见时，他用一截松枝接下了你的回澜剑式。'}},
      {性别:'男',种族:'人族',境界:'元婴前期'}),
    visible('xu',{称呼:'许青蘅',重要性:'重要人物',特别关注:true,关系:'旧识',好感度:46,外貌:'发间簪着两片新叶。',着装:'浅碧衣裙，身边常带一柄小银锄。',
      公开档案:{可见身份:'松津城 · 药庐医修',行事习惯:'煎药向来不肯加糖。',眼前所求:'托人传话说，药已炼好，请你过路时来取。'}},
      {性别:'女',种族:'灵族',境界:'金丹后期',见闻:'你在松津城养伤时，她每日送来一盏苦药。'}),
    ...[
      ['zhou','周砚','天玄剑宗 · 巡山弟子','同门','男','筑基后期','在山门值夜时，曾为你指过路。',16],
      ['yun','云绯','千帆港 · 云舟主人','故交','女','金丹中期','你曾在千帆港借过她一条小舟。',32],
      ['bai','白鹤生','万年松海 · 采风客','萍水之交','男','金丹前期','你在松海听过他吹笛，笛声引来一群越冬的鹤。'],
      ['hua','花镜','松津城 · 瓷坊掌柜','旧识','女','筑基中期','她做的茶碗盛上雪水，碗底便浮起一轮月亮。'],
      ['qin','秦野','石门关 · 守关客','旧识','男','金丹后期','你在城门前见他护着一队山民进城。'],
      ['lan','兰舟','松津城 · 渡口船家','初见','女',null,'渡口封冻那晚，你循着灯火认出了来路。']
    ].map(([id,称呼,可见身份,关系,性别,境界,见闻,好感度])=>visible(id,{称呼,重要性:'普通人物',关系,好感度,公开档案:{可见身份}},{性别,境界,见闻}))
  ]
  // 仅 crowd=1 的试阅加入，覆盖重名、只知称呼、降级保留旧档、长称呼与传闻来源。
  let extra
  function many(){
    if(extra)return extra
    const surnames=[...'沈柳江宋林裴顾陈谢叶许苏秦温陆方季乔白祝孟徐萧燕纪阮罗李余周唐云']
    const first=[...'明秋远清长景雨星怀知月静初之行无']
    const last=[...'川舟岚雪溪尘青松霖风羽竹山微宁荷']
    const places=['松津城','石门关','千帆港','万年松海','清河渡','天玄剑宗','青霄岭']
    const roles=['药铺学徒','守门弟子','行脚医修','采风客','驿使','舟师','阵师','客商']
    const special=['青衣客','青衣客','戴着半张白狐面具的过路人','摇铃人','许掌柜']
    extra=Array.from({length:1024-main.length},(_,i)=>{
      // 按《人物登场与三段交接》里的药庐例子试排完整一页，保留不同的消息来源。
      if(i===5)return visible('guest5',{称呼:'林小满',重要性:'核心人物',关系:'亲传弟子',好感度:75,
        外貌:'左眉尾有一道浅疤，笑起来便弯成一钩。',着装:'灰布衣，袖口扎着细绳，怀里揣着一本磨破了边的药册。',
        公开档案:{可见身份:'南渡 · 药庐学徒',身世片段:'他自述七年前流落南渡，被老掌柜收留，从此在药庐帮工。',
          行事习惯:'每次收摊都要把药屉逐个拉开，查一遍有没有受潮。',眼前所求:'求你陪他去北山，找一味替老掌柜退热的药。',
          已知关系:'据渡口船家说，他和城中药铺的许掌柜是同乡。',人生心愿:'他曾说，想把医船开到沿河每一处没有药铺的小村。',
          价值取舍:'上次缺药时，他把留给自己的最后一包药给了渡船上发热的孩子。',近期打算:'昨日来信说，开春前先把药庐漏雨的屋顶补好。',
          关系转折:'南渡雪夜，你接过他端来的拜师茶，收他为亲传弟子。',共同经历:'你们在河滩守了一夜的炉火，天亮时终于熬好了第一锅汤药。'}},
        {性别:'男',境界:'炼气后期',身份:['亲传弟子']})
      const place=i===4?'松津城':places[i%places.length],role=i===4?'药铺掌柜':roles[i%roles.length]
      const name=special[i]||surnames[i%32]+first[Math.floor(i/32)%16]+last[Math.floor(i/512)+i%14]
      const level=i<5?0:i%13===0?2:i%4===0?1:0
      const profile={可见身份:place+' · '+role}
      if(level>0||i===4)profile.身世片段='据本人所述，年少时跟随家人迁到'+place+'。'
      if(level>0){
        profile.行事习惯='说话时习惯将袖口向上折两道。'
        profile.已知关系='据渡口船家说，此人与松津城的许掌柜是旧识。'
      }
      if(level===2)profile.共同经历='上次渡河时，你们曾在同一间茶棚里避雨。'
      const info=i===3?{称呼:name,重要性:'普通人物',隐藏预设外貌:true}:
        {称呼:name,重要性:levels[level],重要性锁定:i%17===0,公开档案:profile,
         关系:i%2?'初见':'旧识',好感度:i%5===0?undefined:(i%151)-50,特别关注:i%9===0,
         着装:['腰间挂着青玉牌。','袍角绣有卷云纹。','戴一顶宽檐斗笠。'][i%3]}
      return visible('guest'+i,info,{在场:i%23===0,性别:i<4?undefined:i%2?'男':'女',
        境界:i<4||i%5===0?undefined:['炼气后期','筑基中期','金丹初期'][i%3]})
    })
    return extra
  }
  function traits(person,sex=person.性别){
    const {体质,寿元}=person
    // null 表示不具备。字段缺失的旧楼保持未详，不按性别或关系推定。
    const essence={}
    for(const key of ['元阴','元阳']){
      const value=体质?.[key]
      if(value===null||typeof value==='boolean')essence[key]=value
    }
    const anatomy=RemakePrivateProfile.rows(person,寿元?.年龄,sex)
    return Object.keys(essence).length||anatomy.length?{essence,anatomy}:{}
  }
  // 根基独立于公开档案、重要性与持有。未知值保持缺省，五维依照雷达轴的固定顺序读取。
  function profile(p,d){
    if(!d)return p
    const {灵根,体质,属性,寿元,修炼进度}=d
    const stats=['悟性','根骨','气感','机敏','神魂'].map(k=>属性?.[k])
    const meters=[d.气血,d.气血上限,d.灵气,d.灵气上限,修炼进度?.修炼进度]
    return {...p,
      ...traits(d,p.sex),
      ...(RemakePrivateProfile.adult(寿元?.年龄)&&d.私密档案&&{私密档案:d.私密档案}),
      ...(灵根&&{root:灵根.五行?.join('')||灵根.品阶,rootGrade:灵根.品阶,variant:灵根.变异名}),
      ...(体质?.名称&&{body:体质.名称,grade:体质.品阶,effects:体质.效果,bodyDesc:体质.描述}),
      ...(stats.every(Number.isFinite)&&{stats}),
      ...(寿元?.寿命>0&&Number.isFinite(寿元.年龄)&&{age:[寿元.年龄,寿元.寿命]}),
      ...(meters.every(Number.isFinite)&&meters[1]>0&&meters[3]>0&&{meters}),
      ...(Number.isFinite(修炼进度?.丹毒)&&Number.isFinite(修炼进度?.天谴)&&{practice:修炼进度})}
  }
  // 只读当前人物的持有快照。按实例分开穿戴和备用，定义库只用于解析已持有的编号。
  function belongings(p,record,slots,arts,before){
    if(!record)return p
    const snapshot=before&&record.旧楼?record.旧楼:record
    p=profile(p,snapshot.详情)
    if(!snapshot.持有)return p
    const {持有:h,物品库,功法库,战斗配装,运转功法,技艺,随行}={...record,...snapshot}
    const owned=new Map()
    for(const [id,inst] of Object.entries(h.装备||{})){
      const x=物品库[inst.物品ID]
      if(!x||(inst.来源??'正式')!=='正式')continue
      owned.set(id,{...x,id,完整度:inst.完整度})
    }
    const gear=slots.map(([slot])=>{
      const entry=战斗配装?.装备栏?.[slot]
      const id=typeof entry==='string'?entry:entry?.装备ID??entry?.名称
      const x=owned.get(id)
      if(!x)return [slot]
      owned.delete(id)
      return [slot,x.名称,x.描述,x.品质+'品',x.完整度,x]
    })
    const bag=Object.entries(h.物品||{}).flatMap(([id,n])=>{
      const x=物品库[id]
      return x&&n>0?[[x.形式||x.类型,x.名称,n,x.描述,x.大境界+' · '+x.品质+'品',null,x,x.说明]]:[]
    })
    const moves=(h.功法||[]).flatMap(id=>{
      const a=功法库?.[id]||arts.find(x=>x.id===id)
      if(!a)return []
      return [[a.类型,a.名称,a.描述,运转功法?.[a.类型]===id?'运转中':'已学',{...a,id}]]
    })
    return {...p,...(h.装备&&{gear,item:gear.find(g=>g[1])}),spares:[...owned.values()],
      bag:h.物品||owned.size?bag:undefined,purse:h.灵石,
      moves:h.功法?moves:p.moves,skills:技艺,entourage:随行||[]}
  }
  return {main,many,visible,orders,levels,belongings,snow,traits}
})()
