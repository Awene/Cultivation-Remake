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
  function snapshot(raw,before,demo){
    const p=structuredClone(raw)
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
        p.recipes=valley.recipes
        p.spares=gearCatalog.spare
        // 在原有物品之后追加试读本和素材，旧档的物品下标保持不变。
        p.bag.push(...structuredClone(valley.extraGoods))
        if(view.books)valley.bookExamples(p)
        // 试排三种长度，状态栏只缩写角标，不改变原值。
        const stacks={寒霜:376821,护体:3864,凝神:26590}
        for(const effect of p.conditions)if(Object.hasOwn(stacks,effect.name))effect.layers=stacks[effect.name]
      }
      p.time={year:src.时间.年,month:'十二月',day:'初六',hour:before?'申时末':'酉时',weather:'小雪',
        domain:src.地点.地域.replace(/^\d+\s*·\s*/,''),sect:src.地点.节点名,node:src.地点.节点,where:src.地点.具体地点}
    }
    return p
  }
  // 字段同时限定编辑入口、落盘和读回。效果表、品阶、物件标识与程序词条永远不进入表单。
  const read=(p,path)=>path.split('.').reduce((v,k)=>v[k],p)
  function write(p,path,value){
    const keys=path.split('.'),key=keys.pop()
    keys.reduce((v,k)=>v[k],p)[key]=value
  }
  function fields(p){
    const entries=[]
    let group='人物'
    const field=(path,label,kind='text',max=32,min=0,step=1)=>entries.push({group,path,label,kind,max,min,step})
    const number=(path,label,max=999999999,min=0,step=1)=>field(path,label,'number',max,min,step)
    const prose=(path,label,max=300)=>field(path,label,'textarea',max)
    field('name',p.id==='su'?'姓名':'称呼','text',p.id==='su'?16:32)
    if(p.race)field('race','种族','text',12)
    if(p.rank)field('rank','境界','text',16)
    if(p.id==='su'||p.title)prose('title','身份（可留空，每行一项，首行显示在正面）',600)
    if(p.age){number('age.0','年龄');number('age.1','寿命',999999999,1)}
    if(p.apparent!=null)number('apparent','外观年龄')
    if(p.favor!=null)number('favor','好感度',100,-100)
    if(p.id==='su'||p.story)prose('story',p.id==='su'?'身世与经历':'已见片段',1000)
    if(p.appearance)prose('appearance','外貌',600)
    if(p.clothes)prose('clothes','着装',600)
    for(const key of Object.keys(p.publicFacts||{}))prose('publicFacts.'+key,key,600)
    if(p.meters||p.status){
      group='状态'
      if(p.meters){
        ;['当前气血','气血上限','当前灵气','灵气上限'].forEach((k,i)=>number('meters.'+i,k,999999999,i%2))
        number('meters.4','修为进度（%）',100,0,.01)
      }
      if(p.status){field('status','叙述状态名','text',16);prose('statusText','状态说明')}
    }
    group='根基'
    if(p.elements&&!p.variant)field('elements','灵根','elements')
    if(p.body)field('body','体质名称','text',18)
    if(p.bodyDesc!=null)prose('bodyDesc','体质描述',180)
    if(p.traitText!=null)prose('traitText','叙述词条',180)
    group='五维'
    if(p.stats)attributes.forEach((name,i)=>number('stats.'+i,name,9999))
    if(p.birth)attributes.forEach((name,i)=>number('birth.'+i,'先天'+name,9999))
    // NPC 的持有、技艺和运转只供查阅，不接入主角的校录字段和旧试阅覆写。
    if(p.id!=='su')return entries
    group='修行'
    if(p.practice){
      for(const k of ['丹毒','天谴'])number('practice.'+k,k+'（%）',100,0,.01)
    }
    p.moves?.forEach(([type,name],i)=>prose('moves.'+i+'.2',name+' · 描述',1200))
    if(p.skills){
      group='技艺'
      for(const [type,skills] of Object.entries(p.skills))for(const k of Object.keys(skills))number('skills.'+type+'.'+k,k+'熟练度')
    }
    group='装备'
    p.gear?.forEach(([slot,name],i)=>{
      if(!name)return
      number('gear.'+i+'.4',name+' · 完整度（%）',100)
      prose('gear.'+i+'.2',slot+' · '+name+'描述')
    })
    if(p.item)prose('item.2',p.item[1]+'描述')
    group='行囊'
    if(p.bag){
      number('purse','灵石')
      p.bag.forEach(([,name],i)=>{
        number('bag.'+i+'.2',name+'数量')
        prose('bag.'+i+'.3',name+'描述')
      })
    }
    if(p.companion){
      group='随行';field('companion.name','灵兽名');field('companion.rank','境界');prose('companion.text','灵兽描述')
    }
    if(p.time){
      group='时地'
      number('time.year','年',999999,1)
      for(const [k,label] of Object.entries({month:'月份',day:'日期',hour:'时辰',weather:'天气',domain:'地域',sect:'所在',where:'具体地点'}))field('time.'+k,label,'text',16)
    }
    return entries
  }
  function validate(f,v){
    if(f.kind==='number')return typeof v==='number'&&Number.isFinite(v)&&v>=f.min&&v<=f.max&&
      (f.step===1?Number.isInteger(v):Math.abs(v*100-Math.round(v*100))<1e-7)
    if(f.kind==='elements')return typeof v==='string'&&/^[金木水火土]{1,5}$/.test(v)&&new Set(v).size===v.length
    return typeof v==='string'&&v.length<=f.max&&(f.path==='title'||v.trim().length>0)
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
    if(p.id!=='su'&&typeof data.star==='boolean')p.star=data.star
    for(const f of fields(seed)){
      const v=data[f.path]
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
      else if(escortCatalog.some(x=>x.类别===cfg.类别&&x.名称===cfg.名称&&escort.available(x,p,demo)))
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
    const id=demo?(view.crowd?'名册试排':view.books?'典籍试排':'仙体试排'):before?'早楼':scene==='fight'?'交锋':'巡山'
    if(!cache.has(id)){
      const people=valley.sample(scene,local,demo,view.crowd).map(raw=>{
        const seed=snapshot(raw,before,demo),key=id+'/'+raw.id
        return {seed,key,data:restore(seed,key,demo)}
      })
      cache.set(id,people)
    }
    return cache.get(id)
  }
  function current(id){return get(view.scene,view.local).find(item=>item.seed.id===id)}
  function save(id,data){
    const entry=current(id)
    const changes={}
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
    entry.data=structuredClone(data)
    try{
      localStorage.setItem(prefix+entry.key,JSON.stringify(changes))
      return '已保存到本机试阅。'
    }catch{return '仅本页生效，浏览器未开放本地存储。'}
  }
  function profiles(scene,local){
    return get(scene,local).map(entry=>{
      const {data}=entry
      // 试阅额外人物保存时替换整条记录，搜索和翻页复用已转义的展示字段。
      if(data.id.startsWith('guest')&&entry.snapshot===data)return entry.profile
      const p=structuredClone(data)
      if(p.id==='han'&&view.archive==='added'&&scene==='walk')p.publicFacts=npcSample.snow('补录').publicFacts
      p.rawName=p.name
      for(const f of fields(p))if(f.kind!=='number')write(p,f.path,esc(read(p,f.path)))
      if(p.战斗配装)outfit.project(p)
      p.titles=[...new Set(p.title.split(/\r?\n/).map(s=>s.trim()).filter(Boolean))]
      if(p.assigned)p.unspent=reward-sum(p.assigned)
      if(p.elements)p.root=p.elements+' · '+rootLabel(p.elements)
      if(data.id.startsWith('guest')){entry.snapshot=data;entry.profile=p}
      return p
    })
  }
  return {profiles,current,save,check,validate,fields,read,write,sum}
})()

// 编辑和正常加点相互独立。只在点击保存后才提交允许修改的字段。
function editForm(p,preferred){
  const source=register.current(p.id).data
  const schema=register.fields(source)
  const groups=[...new Set(schema.map(f=>f.group))]
  groups.splice(1,0,'立绘')
  const rootNote=view.trial&&p.elements?'（人物原有'+p.elements+'，预览组合未写入）':''
  const active=groups.includes(preferred)?preferred:groups[0]
  const renderField=f=>{
    const raw=register.read(source,f.path),v=esc(raw)
    const name=' name="'+f.path+'" autocomplete="off"'
    if(f.kind==='elements'){
      return '<fieldset class="selectRoot"><legend>灵根'+rootNote+'</legend>'+elements.map(k=>
        '<label><input type="checkbox" name="elements" value="'+k+'" '+(raw.includes(k)?'checked':'')+'>'+elementBadge(k)+'</label>').join('')+'</fieldset>'
    }
    const control=f.kind==='number'?
      '<input type="number" required inputmode="'+(f.step===1?'numeric':'decimal')+'"'+name+' value="'+v+'" min="'+f.min+'" max="'+f.max+'" step="'+f.step+'">':
      f.kind==='textarea'?'<textarea '+(f.path==='title'?'rows="3"':'required rows="2"')+name+' maxlength="'+f.max+'">'+v+'</textarea>':
      '<input type="text" required'+name+' maxlength="'+f.max+'" value="'+v+'">'
    return '<label class="field '+f.kind+'"><span>'+esc(f.label)+'</span>'+control+'</label>'
  }
  const nav=groups.map(k=>button('section:'+k,k,isOn(active===k))).join('')
  const pages=groups.map(k=>'<section class="editGrid" data-section="'+k+'" '+(k===active?'':'hidden')+'>'+
    (k==='立绘'?illustrations.form(p):(k==='根基'?lockedTraits(p):k==='状态'?fixedConditions(p):'')+
      schema.filter(f=>f.group===k).map(renderField).join(''))+'</section>').join('')
  return '<form id="editForm" novalidate><nav aria-label="编辑分组" class="sections">'+nav+'</nav>'+
    '<div class="scrollFields">'+pages+'</div><p id="editHelp" role="status">只修改本机试阅。程序生成的词条已锁定。</p>'+
    '<footer>'+button('reset','还原样例')+button('dismiss','取消')+'<button type="submit" class="apply">保存修改</button></footer></form>'
}
function switchSection(k){
  const form=document.querySelector('#editForm')
  for(const page of form.querySelectorAll('section[data-section]'))page.hidden=page.dataset.section!==k
  for(const b of form.querySelectorAll('nav button'))b.setAttribute('aria-pressed',b.dataset.key==='section:'+k)
  form.querySelector('.scrollFields').scrollTop=0
}
function saveChanges(form,id,reset){
  const entry=register.current(id)
  const p=structuredClone(reset?entry.seed:entry.data)
  const schema=register.fields(p)
  function error(path,message){
    const f=schema.find(x=>x.path===path)
    switchSection(f.group)
    const input=form.querySelector('[name="'+path+'"]')
    input.setAttribute('aria-invalid','true')
    input.setAttribute('aria-describedby','editHelp')
    input.focus()
    form.querySelector('#editHelp').textContent=message
    return false
  }
  const data=new FormData(form)
  for(const f of schema){
    const field=form.querySelector('[name="'+f.path+'"]')
    const raw=data.get(f.path)
    const v=f.kind==='elements'?data.getAll(f.path).join(''):f.kind==='number'?field.valueAsNumber:raw.trim()
    if(!register.validate(f,v)){
      const issue=f.kind==='elements'?'请至少选一种灵根。':f.kind==='number'?
        f.label+'须在 '+num(f.min)+' 至 '+num(f.max)+' 之间，'+(f.step===1?'请填整数。':'最多两位小数。'):f.label+'不能为空。'
      return error(f.path,issue)
    }
    register.write(p,f.path,v)
  }
  const issue=register.check(p)
  if(issue)return error(...issue)
  return register.save(id,p)
}
