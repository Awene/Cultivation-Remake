// 一份临时备料单只表达行动意向。所有数量取自当前示例，不在此扣料、生成物品或改写配方。
const craftPlan=(()=>{
  const c=craftCatalog
  const methods=['炼制','素材加工','装备改铸']
  const create=method=>({method,form:'丹药',subtype:'刀剑',subtypeName:'',slot:'',specialty:'炼丹',words:[],materials:[],recipe:null,
    qty:1,element:'',name:'',shape:'',description:'',mode:'',近身:null,御物:null,bias:'',condition:'',debt:'',gearId:'',ops:[],realm:'',quality:''})
  const gear=(p,d)=>outfit.possessions(p).find(g=>g.id===d.gearId)
  const skill=form=>({丹药:'炼丹',灵酒:'炼丹',符箓:'制符',毒物:'医术',蛊虫:'医术'})[form]||'炼器'
  const kind=d=>d.method==='装备改铸'?'forge':d.method==='素材加工'?'material':
    ({炼器:'forge',炼丹:'pill',制符:'seal',医术:'material'})[skill(d.form)]
  const source=(p,d)=>p.bag.find(x=>x[0]==='素材'&&x[1]===d.materials[0])
  const level=item=>{
    const [realm,quality]=item?.[4]?.split(/\s*·\s*/)||[]
    return {realm,quality:quality?.replace('品','')}
  }
  const parts=['武器','头部','上装','下装','足部','外套','内衣','袜装','饰品']
  const template=slot=>({武器:'刀剑',饰品:'佩饰',上装:'法衣'})[slot]||'常服'
  function load(r){
    const d={...create('炼制'),recipe:r,form:r.type,materials:[...r.materials]}
    if(r.type!=='装备')return d
    const x=r.产物||{},spec=r.定制||{}
    d.slot=x.类型||spec.slot||r.form
    d.subtype=x.子类||spec.subtype||r.subtype||template(d.slot)
    d.subtypeName=x.器型名||spec.subtypeName||r.器型名||''
    d.shape=spec.shape||''
    d.name=spec.name||x.名称||r.product
    d.description=spec.description||x.描述||r.text||''
    d.bias=spec.bias||''
    const moves=spec.attacks??x.攻击动作??r.攻击动作
    if(moves||x.类型){
      d.mode=moves&&Object.keys(moves).length?'custom':'off'
      Object.assign(d,moves)
    }
    return d
  }
  // 仅在明确转自由或改料时还原玩家原先点名的效果。没有记录的旧方不猜词条。
  function release(d){
    if(d.recipe?.type==='装备'){
      for(const key of d.recipe.定制?.keywords||[]){
        if(key==='低血'||/^[金木水火土]灵根$/.test(key))d.condition=key
        else if(key==='负面')d.debt=key
        else{
          const debt=c.debts.find(t=>t.name===key||t.aliases.includes(key))
          const t=c.gear.find(t=>t.name===key)||c.gear.find(t=>t.aliases.split(' ').includes(key))
          if(debt)d.debt=debt.name
          else if(t&&!d.words.includes(t.name))d.words.push(t.name)
        }
      }
    }
    d.recipe=null
  }
  function actions(d,g){
    if(!g||d.ops.includes('改形')){
      if(d.mode==='off')return {}
      if(d.mode==='custom')return RemakeCraftTrial.design(d).attacks
    }
    if(g)return g.攻击动作||{}
    return (d.slot||c.slots[d.subtype])==='武器'?c.motions[d.subtype]:{}
  }
  function checkDesign(d,g){
    if(g&&!d.ops.includes('改形'))return ''
    const slot=g?.位置||d.slot||c.slots[d.subtype]
    const sh=d.shape&&c.shapes.find(t=>t.name===d.shape)
    if(d.shape&&(!sh||sh.slot!==slot||sh.fixed&&sh.subtype!==(d.subtype||g?.子类)))return '款式与部位或器型不符'
    const moves=Object.values(actions(d,g))
    if(slot==='饰品'&&moves.length)return '饰品不能出招'
    if(d.mode==='custom'&&(!moves.length||moves.some(x=>!x.trim())))return '请补全出招动作'
    return ''
  }
  function options(p,d){
    const original=d.gearId&&gear(p,d)
    const {quality,realm}=level(source(p,d))
    const grade=original?(d.ops.includes('升品')?d.quality||quality:original.品质):quality
    const max=c.capacity[grade]??2
    if(original||d.form==='装备'){
      const slot=original?original.位置:d.slot||c.slots[d.subtype]
      const attack=!!Object.keys(actions(d,original)).length
      const list=c.allowed[slot][+attack].map(i=>c.gear[i])
      const family=new Map(list.map(({name,group})=>[name,group]))
      const debt=c.debts.find(t=>t.name===d.debt)
      return {max:max+Number(!!d.debt),list,label:slot,family,attack,debt}
    }
    if(['器具','火焰'].includes(d.form))return {max:c.toolCapacity[grade]??2,list:c.tools,label:'生产'}
    if(d.form==='傀儡')return {max:5,list:c.puppet,label:'傀儡'}
    if(d.form==='蛊虫')return {max:1,list:c.consumables.filter(({name:w})=>['中毒','蚀灵','禁疗'].includes(w)),label:'蛊虫'}
    const pills=d.form==='丹药'?c.pills.filter(({name:w})=>!realm||realm!=='凡人'&&
      !(realm==='炼气'&&w.endsWith('洗髓丹'))&&
      (w!=='突破辅助丹'||['筑基','金丹','元婴','化神'].includes(realm))):[]
    return {max:1,list:[...pills,...c.consumables],label:d.form}
  }
  function conflicts(d,choice){
    if(!choice.family)return ''
    const invalid=d.words.filter(w=>!choice.family.has(w))
    if(invalid.length)return invalid.join('、')+'不适用，请调整动作或词条'
    if(d.words.length>choice.max)return '当前品质最多 '+choice.max+' 条正面效果'
    const debt=choice.debt
    if(debt?.weapon&&(!choice.attack||choice.label!=='武器'))return '此代价仅限能出招的武器'
    if(debt&&d.words.some(w=>debt.exclude.includes(choice.family.get(w))))return '正面词条与代价冲突'
    if(d.condition&&d.words.length&&!choice.list.some(t=>t.conditional&&d.words.includes(t.name)))return '该条件可配增伤、吸血等效果，请调整词条'
    return ''
  }
  // 与 prototype/crafting/production.mjs 的环形共鸣相同。短句按主五行，
  // 共鸣结论按全部精华逐对相乘。最后一味回到主材，两味时仍计算两个方向。
  const cycle=[...'木火土金水']
  function harmony(rows){
    if(!rows.length)return {text:'请先放入主材',hint:'相生助炼，相克增难'}
    const mix=[]
    for(const {name,item} of rows){
      const profile=item?.[6]?.五行精华
      const amount=cycle.map(k=>profile?.[k]??0)
      const sum=amount.reduce((a,b)=>a+b,0)
      if(!sum)return {text:name+'五行未明',hint:'暂无法判断生克'}
      const top=Math.max(...amount)
      const main=amount.indexOf(top)
      mix.push({main:amount.lastIndexOf(top)===main?main:-1,parts:amount.map(n=>n/sum),weight:0.6**mix.length})
    }
    if(mix.length===1){
      const m=mix[0].main
      return m<0?{text:'主材五行混合',hint:'加入辅材查看共鸣',score:1}:
        {text:(mix[0].parts[m]===1?'主材属':'主材偏')+cycle[m],hint:cycle[m]+'生'+cycle[(m+1)%5]+'，'+cycle[m]+'克'+cycle[(m+2)%5],score:1}
    }
    let total=0,weights=0
    const links=new Set()
    for(const [i,a] of mix.entries()){
      const b=mix[(i+1)%mix.length],weight=Math.min(a.weight,b.weight)
      weights+=weight
      a.parts.forEach((x,j)=>b.parts.forEach((y,k)=>{
        total+=weight*x*y*[1,1.5,0.5,0.5,1.2][(k-j+5)%5]
      }))
      const left=cycle[a.main],right=cycle[b.main]
      if(!left||!right)continue
      const step=(b.main-a.main+5)%5
      links.add(['同属'+left,left+'生'+right,left+'克'+right,right+'克'+left,right+'生'+left][step])
    }
    const score=total/weights
    const tone=score>1+1e-9?'good':score<1-1e-9?'bad':'even'
    const hint={good:'共鸣增强，难度降低',bad:'共鸣减弱，难度提高',even:'共鸣平和，难度不变'}[tone]
    return {links:[...links],text:'五行混合',hint,tone,score}
  }
  function recipeDraft(r,n){return '我按已学的《'+r.name+'》制作 '+n+' 份'+r.product+'。'}
  const quote=s=>'「'+s+'」'
  function customText(d){
    const a=RemakeCraftTrial.design(d)
    return (a.subtypeName?'，自定器型名'+quote(a.subtypeName):'')+(a.shape?'，款式'+quote(a.shape):'')+(a.name?(d.gearId?'，更名为':'，命名为')+quote(a.name):'')+
      (a.description?'，外观'+quote(a.description):'')+(a.bias?'，倾向'+a.bias:'')+
      (a.attacks?Object.keys(a.attacks).length?'，仅启用'+Object.entries(a.attacks).map(([k,v])=>k+'动作'+quote(v)).join('、'):'，不启用攻击动作':'')+
      (d.condition?'，附加条件'+quote(d.condition):'')+(d.debt?'，接受代价'+quote(d.debt):'')
  }
  function plan(p,d){
    const cook=d.method==='炼制',process=d.method==='素材加工'
    const count=cook?Number(d.qty):1
    const {rows,limit}=study.supplies(p,d)
    const valid=!cook||/^\d{1,4}$/.test(d.qty)&&count>0
    const fail=message=>({rows,limit,message,command:'',valid})
    if(!valid)return fail('请填 1 至 9999 份')
    if(d.method==='装备改铸'&&!gear(p,d))return fail('请选择改铸的装备')
    if(!d.materials[0])return fail(process?'请选择一份原料':'请放入主材')
    const missing=rows.filter(r=>r.each*count>r.held)
    if(missing.length){
      const m=missing[0]
      return fail(missing.length===1?m.name+'缺 '+num(count*m.each-m.held)+' 份':missing.length+' 种材料不足')
    }
    if(!limit)return fail('材料不足')
    const main=d.materials[0],{quality,realm}=level(source(p,d))
    const name=d.name.trim(),shape=d.shape.trim()
    const list='以'+quote(main)+'为主材'+(d.materials.length>1?'，依次加入辅材'+d.materials.slice(1).map(quote).join('、'):'')
    const keywords=d.words.length?'，指定词条'+d.words.map(quote).join('、'):''
    let command,message=''
    if(process){
      if(!d.element&&(!name||name===main))return fail('请填产物名或选提纯方向')
      const essence=source(p,d)?.[6]?.五行精华
      if((!name||name===main)&&essence&&!Object.entries(essence).some(([k,v])=>k!==d.element&&v>0))
        return fail('已是纯'+d.element+'，请改选方向或产物')
      command='我将一份'+quote(main)+(name&&name!==main?'加工成'+quote(name)+(d.element?'，向'+d.element+'行提纯':''):'向'+d.element+'行提纯')+'。'
      message='一份原料 · 一个时辰'
    }else if(d.recipe){
      if(!p.recipes?.some(r=>r.id===d.recipe.id&&r.name===d.recipe.name&&r.product===d.recipe.product&&
        r.materials.length===d.materials.length&&r.materials.every((m,i)=>m===d.materials[i])))return fail('请重新选择已学配方')
      command=recipeDraft(d.recipe,count)
    }else{
      const choice=options(p,d)
      const conflict=choice.family&&(checkDesign(d,gear(p,d))||conflicts(d,choice))
      if(conflict)return fail(conflict)
      if(d.words.length>choice.max)return fail('请将词条减至 '+choice.max+' 项')
      if(d.words.some(w=>!choice.list.some(x=>x.name===w)))return fail('请重选适用的词条')
      if(choice.family&&new Set(d.words.map(w=>choice.family.get(w))).size<d.words.length)return fail('同类效果只能选一项')
      if(cook){
        const type=d.form==='装备'?d.subtype+(d.slot?'（'+d.slot+'）':'')+'类装备':
          ['器具','火焰'].includes(d.form)?d.specialty+'用'+d.form:d.form
        command='我'+list+'，自由炼制 '+count+' 份'+type+(d.form==='装备'?customText(d):'')+keywords+'。'
      }else{
        const g=gear(p,d),has=op=>d.ops.includes(op)
        if(!d.ops.length)return fail('请选择改铸工序')
        if(g.来源==='特殊'&&d.ops.some(op=>op!=='修复'))return fail('特殊配方装备仅可修复')
        const l=c.realms.indexOf(realm),q=c.grades.indexOf(quality)
        const oldL=c.realms.indexOf(g.大境界),oldQ=c.grades.indexOf(g.品质)
        const targetL=has('升阶')?d.realm||realm:g.大境界,targetQ=has('升品')?d.quality||quality:g.品质
        if(has('升阶')&&c.realms.indexOf(targetL)<=oldL)return fail('升阶需要更高境界的主材')
        if(has('升品')&&c.grades.indexOf(targetQ)<=oldQ)return fail('升品需要更高品质的主材')
        if(l<c.realms.indexOf(targetL)||q<c.grades.indexOf(targetQ))return fail('主材至少需'+targetL+targetQ+'品')
        if(has('重铸')&&!d.words.length)return fail('重铸须指定新词条')
        if(has('改形')&&!name&&!shape&&!d.description.trim()&&!d.subtype&&!d.subtypeName&&!d.mode)return fail('请指定改形内容')
        if(has('修复')&&g.完整度>=100&&d.ops.length===1)return fail('此件已完好')
        const location=Object.entries(p.战斗配装.装备栏).find(([,id])=>(id?.装备ID??id)===g.id)?.[0]||'行囊'
        const same=outfit.possessions(p).filter(x=>x.名称===g.名称)
        const id=same.length>1?'（编号'+g.id+'）':''
        const steps=d.ops.map(op=>op==='升阶'?'升至'+targetL:op==='升品'?'升至'+targetQ+'品':op)
        command='我'+list+'，改铸'+location+'中的'+quote(g.名称)+id+'，工序为'+steps.join('、')+
          (has('重铸')?'，以'+d.words.map(quote).join('、')+'替换原词条和代价':'')+
          (has('改形')&&d.subtype?'，器型改为'+d.subtype:'')+customText(d)+'。'
        message=d.ops.length+' 道工序 · '+(60+(d.ops.length-1)*15)+' 分钟'
      }
    }
    if(p.id!=='su'||historical()||view.scene==='fight'||p.在途)return fail('当前只可查阅')
    return {rows,limit,command,message,valid}
  }
  return {methods,create,load,release,parts,template,actions,checkDesign,conflicts,source,level,gear,kind,skill,options,plan,recipeDraft,harmony}
})()
