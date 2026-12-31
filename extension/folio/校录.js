const elements=['金','木','水','火','土']
const rootLabel=s=>s?('零单双三四五'[s.length]+'灵根'):'未检测'
const register=(()=>{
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
    prose('story',p.id==='su'?'身世与经历':'已见片段',1000)
    if(p.appearance)prose('appearance','外貌',600)
    if(p.clothes)prose('clothes','着装',600)
    for(const key of Object.keys(p.publicFacts||{}))prose('publicFacts.'+key,key,600)
    if(p.meters||p.status){
      group='状态'
      if(p.meters){
        ;['当前气血','气血上限','当前灵气','灵气上限'].forEach((k,i)=>i%2===0&&number('meters.'+i,k,999999999,i%2))
        number('meters.4','修为进度（%）',100,0,.01)
      }
      if(p.status){field('status','叙述状态名','text',16);prose('statusText','状态说明')}
    }
    group='根基'
    if(p.elements&&!p.variant)field('elements','灵根','elements')
    if(p.body)field('body','体质名称','text',18)
    if(p.body)prose('bodyDesc','体质描述',180)
    if(p.body)prose('traitText','叙述词条',180)
    group='五维'
    if(p.stats)attributes.forEach((name,i)=>number('stats.'+i,name,9999))
    if(p.birth)attributes.forEach((name,i)=>number('birth.'+i,'先天'+name,9999))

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
    group='行囊';number('purse','灵石')
    p.bag.forEach(([,name],i)=>{number('bag.'+i+'.2',name+'数量');prose('bag.'+i+'.3',name+'描述',1200)})
    group='随行'
    p.entourage.forEach((u,i)=>{
      const k='entourage.'+i+'.'
      field(k+'别名',u.名称+'称呼');prose(k+'描述',u.名称+'描述',600)
      if(u.类别==='灵兽')field(k+'rank',u.名称+'境界')
    })
    if(p.time&&!model.traveling){
      group='时地'
      number('time.year','年',999999,1)
      number('time.month','月',12,1);number('time.day','日',31,1);number('time.second','秒',7199)
      for(const [k,label] of Object.entries({hour:'时辰',weather:'天气',sect:'所在',where:'具体地点'}))field('time.'+k,label,'text',64)
    }
    return entries
  }
  function validate(f,v){
    if(f.kind==='number')return typeof v==='number'&&Number.isFinite(v)&&v>=f.min&&v<=f.max&&
      (f.step===1?Number.isInteger(v):Math.abs(v*100-Math.round(v*100))<1e-7)
    if(f.kind==='elements')return typeof v==='string'&&/^[金木水火土]{1,5}$/.test(v)&&new Set(v).size===v.length
    return typeof v==='string'&&v.length<=f.max&&(f.path==='title'||v.trim().length>0)
  }
  const sum=a=>a.reduce((n,x)=>n+x,0)
  function current(id){const data=model.people.find(p=>p.id===id);return {seed:data,data}}
  return {read,fields,validate,sum,current}
})()
function editForm(p,preferred){
  const source=register.current(p.id).data
  const schema=register.fields(source)
  const groups=[...new Set(schema.map(f=>f.group))]
  groups.splice(1,0,'立绘')
  const rootNote=view.trial&&p.elements?'（人物原有'+p.elements+'，预览组合未写入）':''
  const active=groups.includes(preferred)?preferred:groups[0]
  const renderField=f=>{
    const raw=register.read(source,f.path),v=escapeText(raw)
    const name=' name="'+f.path+'" autocomplete="off"'
    if(f.kind==='elements'){
      return '<fieldset class="selectRoot"><legend>灵根'+rootNote+'</legend>'+elements.map(k=>
        '<label><input type="checkbox" name="elements" value="'+k+'" '+(raw.includes(k)?'checked':'')+'>'+elementBadge(k)+'</label>').join('')+'</fieldset>'
    }
    const control=f.kind==='number'?
      '<input type="number" required inputmode="'+(f.step===1?'numeric':'decimal')+'"'+name+' value="'+v+'" min="'+f.min+'" max="'+f.max+'" step="'+f.step+'">':
      f.kind==='textarea'?'<textarea '+(f.path==='title'?'rows="3"':'required rows="2"')+name+' maxlength="'+f.max+'">'+v+'</textarea>':
      '<input type="text" required'+name+' maxlength="'+f.max+'" value="'+v+'">'
    return '<label class="field '+f.kind+'"><span>'+escapeText(f.label)+'</span>'+control+'</label>'
  }
  const nav=groups.map(k=>button('section:'+k,k,isOn(active===k))).join('')
  const pages=groups.map(k=>'<section class="editGrid" data-section="'+k+'" '+(k===active?'':'hidden')+'>'+
    (k==='立绘'?illustrations.form(p):(k==='根基'?lockedTraits(p):k==='状态'?fixedConditions(p):'')+
      schema.filter(f=>f.group===k).map(renderField).join(''))+'</section>').join('')
  return '<form id="editForm" novalidate><nav aria-label="编辑分组" class="sections">'+nav+'</nav>'+
    '<div class="scrollFields">'+pages+'</div><p id="editHelp" role="status">只修改本楼当前候选。程序生成的词条已锁定。</p>'+
    '<footer>'+button('reset','撤销编辑')+button('dismiss','取消')+'<button type="submit" class="apply">保存修改</button></footer></form>'
}
function switchSection(k){
  const form=document.querySelector('#editForm')
  for(const page of form.querySelectorAll('section[data-section]'))page.hidden=page.dataset.section!==k
  for(const b of form.querySelectorAll('nav button'))b.setAttribute('aria-pressed',b.dataset.key==='section:'+k)
  form.querySelector('.scrollFields').scrollTop=0
}
async function saveChanges(form,id,reset){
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
  const data=new FormData(form),changes={}
  for(const f of schema){
    const field=form.querySelector('[name="'+f.path+'"]')
    const raw=data.get(f.path)
    const v=f.kind==='elements'?data.getAll(f.path).join(''):f.kind==='number'?field.valueAsNumber:raw.trim()
    const old=register.read(p,f.path)
    if(f.kind==='elements'?v.length===old.length&&[...v].every(k=>old.includes(k)):f.kind==='number'?v===old:raw===(old??''))continue
    if(!register.validate(f,v)){
      const issue=f.kind==='elements'?'请至少选一种灵根。':f.kind==='number'?
        f.label+'须在 '+num(f.min)+' 至 '+num(f.max)+' 之间，'+(f.step===1?'请填整数。':'最多两位小数。'):f.label+'不能为空。'
      return error(f.path,issue)
    }
    changes[f.path]=v
  }
  if(!Object.keys(changes).length)return '资料未变。'
  return persist(id,{type:'edit',fields:changes})
}
