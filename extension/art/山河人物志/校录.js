// 仅覆盖雪谷试阅数据。存储按示例分支和人物编号隔离，不依赖名称，不读写 TT。
const elements=['金','木','水','火','土']
const rootLabel=s=>s?('零单双三四五'[s.length]+'灵根'):'未检测'
const reward=5
const register=(()=>{
  const cache=new Map(), prefix='山河人物志/校录/2/'
  const statusNotes={
    轻伤:'灵盾压下时，剑柄震伤了右手虎口。握剑时仍有些发麻。',
    安好:'未见伤病或行动限制。',巡山:'正沿东线巡查雪谷石标。',护阵:'留在石阶前维持飞雪剑阵，护住身后山道。',
    持盾:'灵盾挡在石阶前，尚未撤去。',离场:'绿衫修士已退出视野，之后的情况不明。',
    静修:'上次来讯时正在问剑崖静修。',采药:'已出松津城，前往松海采药。'
  }
  const profile=RemakePrivateProfile
  const isProfile=path=>path.startsWith('体质.')||path.startsWith('私密档案.')
  function snapshot(raw,before,demo){
    const p=structuredClone(raw)
    if(p.id==='su'){
      const src=before?valley.start:valley.latest
      Object.assign(p,npcSample.traits(src))
      if(profile.adult(src.寿元?.年龄)&&src.私密档案)p.私密档案=structuredClone(src.私密档案)
    }
    p.体质={...p.essence}
    delete p.essence
    delete p.anatomy
    p.title??=''
    p.story??=''
    if(!p.hiddenLook){p.appearance??='';p.clothes??=''}
    if(p.id!=='su'){
      p.publicFacts??={}
      for(const k of ['身世片段','已知关系','关系转折','行事习惯','眼前所求','近期打算','人生心愿','价值取舍','共同经历'])p.publicFacts[k]??=''
      if(p.id==='han')p.addedFacts={...p.publicFacts,...npcSample.snow('补录').publicFacts}
    }
    p.statusText=statusNotes[p.status]||''
    p.elements=p.root?.match(/[金木水火土]/g)?.join('')||''
    if(p.id==='su'){
      p.grade=valley.start.体质.品阶
      p.effects={...valley.start.体质.效果}
      p.bodyDesc='天生亲剑，持剑静立时，能觉出剑锋上最细微的颤动。'
      // 独立试排档。仙体的三条数值取自 prototype/character/physique.mjs 元婴词表。
      if(demo){
        p.title=[p.title,'雪谷巡山使','问剑崖守剑人','松津城客卿'].join('\n')
        p.elements='金木水火土'
        p.body='照雪剑体'
        p.grade='仙体'
        p.effects={命中:'+1',闪避:'+1',伤害:'+6.28%'}
        p.bodyDesc='剑意映雪，飞花落叶近身时，皆可循势引为剑锋。'
      }
      const src=valley.start
      p.apparent=src.寿元.外观年龄
      p.assigned=[0,0,0,0,0]
      p.purse=src.灵石;p.bag=structuredClone(valley.bag);p.gear=structuredClone(valley.equipment)
      if(before)p.gear[0][4]=src.装备[0].完整度
      p.战斗配装={装备栏:outfit.initial(p)}
      if(src.出战配置)p.出战配置=structuredClone(src.出战配置)
      p.skills=structuredClone(src.技艺)
      p.practice=structuredClone(src.修炼进度)
      // 战斗准备的三格按 ID 互斥。逐门排除仅是试阅里的托管偏好，不能删掉持有的功法。
      p.运转功法=Object.fromEntries(study.slots.map(k=>[k,p.moves.find(m=>m[0]===k&&m[3]==='运转中')?.[4].id??null]))
      p.停用功法=demo?[7,10,16,17,19,21,25,36,40,43].map(i=>p.moves[i][4].id):[]
      if(demo){
        Object.assign(p.practice,{丹毒:64,天谴:87})
        // 仅试排场景补齐轴线，炼丹为元婴前期大师参考值的百倍。已保存的字段仍由 restore 覆盖。
        Object.assign(p.skills.战斗类,{炼体:110000,神识:380000,幻术:62000,阵法:630000})
        Object.assign(p.skills.生产类,{炼器:480000,驯兽:35000,培育:175000,医术:92000,炼丹:80000000,制符:260000})
        p.recipes=structuredClone(valley.recipes)
        p.spares=structuredClone(gearCatalog.spare)
        // 在原有物品之后追加试读本和素材，旧档的物品下标保持不变。
        p.bag.push(...structuredClone(valley.extraGoods))
        if(view.books)valley.bookExamples(p)
        if(view.stress)trialStock.expand(p)
        // 试排三种长度，状态栏只缩写角标，不改变原值。
        const stacks={寒霜:376821,护体:3864,凝神:26590}
        for(const effect of p.conditions)if(Object.hasOwn(stacks,effect.name))effect.layers=stacks[effect.name]
      }
      p.time={year:src.时间.年,month:'十二月',day:'初六',hour:before?'申时末':'酉时',weather:'小雪',
        domain:src.地点.地域.replace(/^\d+\s*·\s*/,''),sect:src.地点.节点名,node:src.地点.节点,where:src.地点.具体地点}
      p.followers=trialStock.escorts(view.stress).flatMap(x=>x.id!=='su:灵兽:413'&&escort.available(x,p,demo)?
        [{id:x.id,name:x.名称,kind:x.类别,text:x.描述||''}]:[])
    }
    return p
  }
  // 按试样原编号保存文字，改题名、改称呼不会串到另一条委托或消息。
  function journal(list){
    const {active,closed}=questBook.source(),quests={},news={}
    for(const {id,title,issuer,goal,progress,delivery,deadline,currency,favor,status,art} of active){
      quests[id]={title,issuer,goal,progress,delivery,deadline,currency,favor,status,art:structuredClone(art)}
    }
    const {save,story}=newsSample(list,view)
    for(const x of newsView.rows(save,list,story)){
      news[x.id]=x.group==='传闻'?{title:x.title,origin:x.origin,body:x.body}:{body:x.body}
    }
    return {quests,closed,news}
  }
  // 字段同时限定编辑入口、落盘和读回。效果表、品阶、物件标识与程序词条永远不进入表单。
  const read=(p,path)=>isProfile(path)?profile.read(p,path):path.split('.').reduce((v,k)=>v[k],p)
  function write(p,path,value){
    if(isProfile(path))return profile.write(p,path,value)
    const keys=path.split('.'),key=keys.pop()
    keys.reduce((v,k)=>v[k],p)[key]=value
  }
  function fields(p){
    const entries=[]
    let group='人物',item='',itemId=''
    function section(name,title='',id=title){group=name;item=title;itemId=id}
    const field=(path,label,kind='text',max=64,min=0,step=1)=>entries.push({group,item,itemId,path,label,kind,max,min,step})
    const number=(path,label,max=999999999,min=0,step=1)=>field(path,label,'number',max,min,step)
    const choice=(path,label,options)=>entries.push({group,item,itemId,path,label,kind:'choice',options})
    const prose=(path,label)=>field(path,label,'textarea',12000)
    field('name',p.id==='su'?'姓名':'称呼','text',p.id==='su'?16:32)
    if(p.race)field('race','种族','text',12)
    if(p.rank)field('rank','境界','text',16)
    if(p.relation!=null)field('relation','关系','optional')
    prose('title','身份（每行一项）')
    if(p.age){number('age.0','年龄');number('age.1','寿命',999999999,1)}
    if(p.apparent!=null)number('apparent','外观年龄')
    if(p.favor!=null)number('favor','好感度',100,-100)
    section('背景')
    if(p.体质)for(const {path,label} of profile.traits)choice(path,label,profile.options)
    if(p.体质&&profile.adult(p.age?.[0]))for(const {fields} of profile.groups)
      for(const {path,label} of fields)prose(path,label)
    prose('story',p.id==='su'?'身世与经历':'已见片段')
    if(!p.hiddenLook&&p.appearance!=null)prose('appearance','外貌')
    if(!p.hiddenLook&&p.clothes!=null)prose('clothes','着装')
    for(const key of Object.keys(p.publicFacts||{}))prose('publicFacts.'+key,key)
    for(const key of Object.keys(p.addedFacts||{}))prose('addedFacts.'+key,key)
    if(p.meters||p.status!=null){
      group='状态'
      if(p.meters){
        ;['当前气血','气血上限','当前灵气','灵气上限'].forEach((k,i)=>number('meters.'+i,k,999999999,i%2))
        number('meters.4','修为进度（%）',100,0,.01)
      }
      if(p.status!=null){field('status','叙述状态名','optional',32);prose('statusText','状态说明')}
      p.conditions?.forEach((x,i)=>{
        prose('conditions.'+i+'.text',x.name+' · 说明')
        if(x.source!=null)prose('conditions.'+i+'.source',x.name+' · 来源')
      })
    }
    group='根基'
    if(p.elements&&!p.variant)field('elements','灵根','elements')
    if(p.body)field('body','体质名称','text',18)
    if(p.bodyDesc!=null)prose('bodyDesc','体质描述')
    if(p.traitText!=null)prose('traitText','叙述词条')
    group='五维'
    if(p.stats)attributes.forEach((name,i)=>number('stats.'+i,name,9999))
    if(p.birth)attributes.forEach((name,i)=>number('birth.'+i,'先天'+name,9999))
    if(p.practice){
      section('修行','修炼进度','practice')
      for(const k of ['丹毒','天谴'])if(p.practice[k]!=null)number('practice.'+k,k+'（%）',100,0,.01)
    }
    p.moves?.forEach(([type,name],i)=>{
      section('修行',name,'move'+i)
      prose('moves.'+i+'.2',type+' · 描述')
    })
    if(p.skills){
      section('技艺','熟练度','skills')
      for(const [type,skills] of Object.entries(p.skills))for(const k of Object.keys(skills))number('skills.'+type+'.'+k,k+'熟练度')
    }
    p.recipes?.forEach((x,i)=>{
      section('技艺',x.name,'recipe'+i)
      prose('recipes.'+i+'.text',x.skill+' · 配方说明')
    })
    p.gear?.forEach(([slot,name],i)=>{
      if(!name)return
      section('装备',name,'gear'+i)
      number('gear.'+i+'.4',name+' · 完整度（%）',100)
      prose('gear.'+i+'.2',slot+' · '+name+'描述')
    })
    if(!p.gear&&p.item?.[2]!=null){
      section('装备',p.item[1],'known')
      prose('item.2',p.item[1]+'描述')
    }
    p.spares?.forEach((x,i)=>{
      section('装备',x.名称,'spare'+i)
      number('spares.'+i+'.完整度','备用 · 完整度（%）',100)
      prose('spares.'+i+'.描述','装备描述')
    })
    if(p.bag){
      if(p.purse!=null){section('行囊','灵石','purse');number('purse','灵石')}
      p.bag.forEach(([,name],i)=>{
        section('行囊',name,'bag'+i)
        number('bag.'+i+'.2',name+'数量')
        prose('bag.'+i+'.3',name+'描述')
      })
    }
    if(p.companion){
      section('随行',p.companion.name,'pet');field('companion.name','灵兽名');field('companion.rank','境界');prose('companion.text','灵兽描述')
    }
    p.followers?.forEach((x,i)=>{section('随行',x.name,'ally'+i);prose('followers.'+i+'.text','随行描述')})
    p.entourage?.forEach((x,i)=>{
      if(x.描述!=null){section('随行',x.名称,'ally'+i);prose('entourage.'+i+'.描述','随行描述')}
    })
    if(p.time){
      section('时地')
      number('time.year','年',999999,1)
      for(const [k,label] of Object.entries({month:'月份',day:'日期',hour:'时辰',weather:'天气',domain:'地域',sect:'所在',where:'具体地点'}))field('time.'+k,label)
    }
    if(p.journal)journalFields(p.journal)
    return entries
    function journalFields({quests,closed,news}){
      for(const [id,q] of Object.entries(quests)){
        const path='journal.quests.'+id+'.'
        section('历练',q.title,id)
        field(path+'title','委托名','text',160)
        field(path+'issuer','委托方')
        prose(path+'goal','目标')
        prose(path+'progress','进展')
        prose(path+'delivery','交差')
        choice(path+'status','委托状态',['进行中','待结算'])
        field(path+'deadline','期限','optional')
        number(path+'currency','约定灵石')
        prose(path+'favor','其他报酬')
        q.art.forEach((a,i)=>{
          const base=path+'art.'+i+'.'
          const role=a.role==='reward'?'奖品':'交物'
          field(base+'name',role+'名称')
          number(base+'qty',role+' · '+a.name+'数量',999999999,1)
          prose(base+'def.描述',a.name+'描述')
        })
      }
      closed.forEach((q,i)=>{
        section('历练','结案 · '+q.title,'closed'+i)
        field('journal.closed.'+i+'.title','委托名','text',160)
        choice('journal.closed.'+i+'.status','结案结果',['已结清','失败','逾期'])
      })
      for(const [id,n] of Object.entries(news)){
        const path='journal.news.'+id+'.'
        section('消息',n.title||id,id)
        if(n.title!=null){field(path+'title','传闻标题','text',160);field(path+'origin','传出地')}
        prose(path+'body',n.title?'传闻内容':'来讯内容')
      }
    }
  }
  function validate(f,v){
    if(f.kind==='choice')return f.options.includes(v)
    if(f.kind==='number')return typeof v==='number'&&Number.isFinite(v)&&v>=f.min&&v<=f.max&&
      (f.step===1?Number.isInteger(v):Math.abs(v*100-Math.round(v*100))<1e-7)
    if(f.kind==='elements')return typeof v==='string'&&/^[金木水火土]{1,5}$/.test(v)&&new Set(v).size===v.length
    return typeof v==='string'&&v.length<=f.max&&(['textarea','optional'].includes(f.kind)||v.trim().length>0)
  }
  function check(p){
    if(p.meters&&p.meters[0]>p.meters[1])return ['meters.0','当前气血不能超过上限。']
    if(p.meters&&p.meters[2]>p.meters[3])return ['meters.2','当前灵气不能超过上限。']
    if(p.age&&p.age[0]>p.age[1])return ['age.0','年龄不能超过寿命。']
    const i=p.birth?.findIndex((n,i)=>n>p.stats[i])
    if(i>=0)return ['stats.'+i,attributes[i]+'不能低于先天值。']
  }
  function restore(seed,key,demo){
    let data
    try{data=JSON.parse(localStorage.getItem(prefix+key))}catch{}
    if(!data)return seed
    const p=structuredClone(seed)
    // 旧试阅的三栏没有逐项对应关系，保留用户录入的原文，勿推断其属于哪个部位。
    if(profile.adult(seed.age?.[0]))for(const label of ['部位','形貌','状况']){
      const v=data['性器信息.'+label]
      if(typeof v==='string'&&v.trim())(p.旧版补录??={})[label]=v
    }
    if(p.id!=='su'&&typeof data.star==='boolean')p.star=data.star
    for(const f of fields(seed)){
      const v=data[f.path]??(f.path.startsWith('体质.')?data['性征.'+f.label]:undefined)
      if(validate(f,v))write(p,f.path,v)
    }
    if(p.运转功法){
      for(const k of study.slots){
        const id=data.运转功法?.[k]
        if(id===null||p.moves.some(m=>m[0]===k&&m[4].id===id))p.运转功法[k]=id
      }
      if(Array.isArray(data.停用功法))p.停用功法=p.moves.filter(m=>!study.slots.includes(m[0])&&data.停用功法.includes(m[4].id)).map(m=>m[4].id)
    }
    if(p.战斗配装)outfit.restore(p,data.战斗配装?.装备栏)
    // 试阅按图录内的原名定位，改显示名不影响出战位。旧档缺此键时沿用初始配置。
    if(p.id==='su'&&Object.hasOwn(data,'出战配置')){
      const cfg=data.出战配置
      if(cfg===null)delete p.出战配置
      else if(trialStock.escorts(view.stress).some(x=>x.类别===cfg.类别&&x.名称===cfg.名称&&escort.available(x,p,demo)))
        p.出战配置={类别:cfg.类别,名称:cfg.名称}
    }
    if(p.assigned&&Array.isArray(data.assigned)&&data.assigned.length===5&&
      data.assigned.every(x=>Number.isInteger(x)&&x>=0&&x<=2)&&sum(data.assigned)<=reward)p.assigned=data.assigned
    return check(p)?seed:p
  }
  const sum=a=>a.reduce((n,v)=>n+v,0)
  function get(scene,local){
    const before=scene==='old'&&local
    const demo=view.demo&&scene==='walk'
    const training=scene==='fight'&&typeof battleSkills!=='undefined'
    const aid=training&&view.battle==='aid',drill=training&&view.battle==='drill'
    const id=demo?(view.stress?'千人校录':view.crowd?'名册试排':view.books?'典籍试排':'仙体试排'):before?'早楼':aid?'救治队友':drill?'战技演练':training?'战况试阅':scene==='fight'?'交锋':'巡山'
    if(!cache.has(id)){
      const seeds=valley.sample(scene,local,demo,view.crowd).map(raw=>snapshot(raw,before,demo))
      if(training){
        const hero=seeds[0]
        const active=battleSkills.filter(a=>drill||a.类型!=='幻术'||a.特殊效果?.length)
        const skills=aid||drill?active.concat(battleAid):active
        for(const a of skills)hero.moves.push([a.类型,a.名称,a.描述,'已学',a])
        if(aid)hero.conditions.push({name:'禁疗',type:'减益',glyph:'injury',layers:2,text:'禁疗期间无法恢复气血，施术仍会消耗资源。'})
        if(drill){
          const shoe=battleShoes
          const foot=hero.gear.find(g=>g[0]===shoe.位置)
          foot.splice(1,foot.length-1,shoe.名称,shoe.描述,shoe.品质+'品',100,shoe)
        }
        if(drill)hero.conditions.push({name:'迷惑',type:'减益',glyph:'note',layers:1,text:'进攻时可能误认目标，可用主动作挣脱。'})
      }
      seeds[0].journal=journal(seeds)
      const people=seeds.map(seed=>{
        const key=id+'/'+seed.id
        return {seed,key,data:restore(seed,key,demo)}
      })
      cache.set(id,people)
    }
    return cache.get(id)
  }
  function current(id){return get(view.scene,view.local).find(item=>item.seed.id===id)}
  function stage(id,data){
    const entry=current(id)
    const changes={}
    for(const [label,v] of Object.entries(data.旧版补录||{}))changes['性器信息.'+label]=v
    for(const f of fields(entry.seed)){
      const value=read(data,f.path)
      if(!validate(f,value))throw Error(f.label+'填写有误。')
      if(value!==read(entry.seed,f.path))changes[f.path]=value
    }
    if(data.战斗配装)changes.战斗配装=data.战斗配装
    if(id!=='su'&&data.star!==entry.seed.star)changes.star=data.star
    if(id==='su')changes.出战配置=data.出战配置??null
    if(data.assigned)changes.assigned=data.assigned
    if(data.运转功法){
      changes.运转功法=data.运转功法
      changes.停用功法=data.停用功法
    }
    return {entry,data:structuredClone(data),key:prefix+entry.key,json:JSON.stringify(changes)}
  }
  function saveMany(records){
    // 先检查整批资料。若浏览器在中途拒绝写入，恢复已写的旧值，整批仍能在本页查看。
    const batch=Array.from(records,([id,data])=>stage(id,data)),written=[]
    for(const {entry,data} of batch)entry.data=data
    try{
      for(const {key,json} of batch){
        const old=localStorage.getItem(key)
        localStorage.setItem(key,json)
        written.push({key,old})
      }
      return '已保存到本机试阅。'
    }catch{
      for(const {key,old} of written.reverse()){
        try{if(old==null)localStorage.removeItem(key);else localStorage.setItem(key,old)}
        catch{return '浏览器存储异常，部分修改可能未保存，请检查。'}
      }
      return '仅本页生效，浏览器未开放本地存储或空间不足。'
    }
  }
  const save=(id,data)=>saveMany([[id,data]])
  function profiles(scene,local){
    return get(scene,local).map(entry=>{
      const {data}=entry
      // 试阅额外人物保存时替换整条记录，搜索和翻页复用已转义的展示字段。
      if(data.id.startsWith('guest')&&entry.snapshot===data)return entry.profile
      const p=structuredClone(data)
      if(p.id==='han'&&view.archive==='added'&&scene==='walk')p.publicFacts=p.addedFacts
      p.rawName=p.name
      delete p.addedFacts
      if(p.journal)p.newsNotes=p.journal.news
      delete p.journal
      const anatomy=profile.rows(p,p.age?.[0],p.sex)
      if(profile.adult(p.age?.[0]))for(const [label,v] of Object.entries(p.旧版补录||{}))anatomy.push(['旧录·'+label,v])
      if(Object.keys(p.体质).length||anatomy.length)Object.assign(p,{essence:p.体质,anatomy})
      delete p.体质
      delete p.私密档案
      delete p.旧版补录
      for(const f of fields(p))if(f.kind!=='number'&&!/^(recipes|entourage|followers|moves)\./.test(f.path))write(p,f.path,esc(read(p,f.path)))
      if(p.战斗配装)outfit.project(p)
      p.titles=[...new Set(p.title.split(/\r?\n/).map(s=>s.trim()).filter(Boolean))]
      if(p.assigned)p.unspent=reward-sum(p.assigned)
      if(p.elements)p.root=p.elements+' · '+rootLabel(p.elements)
      if(data.id.startsWith('guest')){entry.snapshot=data;entry.profile=p}
      return p
    })
  }
  return {profiles,current,entries:()=>get(view.scene,view.local),save,saveMany,check,validate,fields,read,write,sum}
})()
