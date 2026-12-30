// 雪谷试阅的当轮公开读数。与出战配置分开，战况中的单位以本场名单为准。
const battleView=(()=>{
  const sample={
    类型:'死斗',
    参战:{su:{阵营:'己方'},han:{阵营:'己方'},
      fog:{阵营:'己方',主人:'su'},stranger:{阵营:'对方',status:'重伤 · 灵盾未撤'}},
    待回应:{求饶者:'stranger',求饶方:'对方'},
    阵法:[{id:'snow',name:'飞雪剑阵',阵营:'己方',owners:['han'],rank:'玄',element:'水',mana:[8700,15000],cost:1500,
      note:'护住石阶后两丈山道。'}]
  }
  const examples={
    snow:'停手交涉',
    clash:'三方混战',
    formation:'双人合阵',
    siege:'四队十二人',
    free:'十二方观战'
  }
  const exampleId=id=>Object.hasOwn(examples,id)?id:'snow'
  const parts=['头部','上身','下身','足部']
  const defaults={unit:'su',reply:'',main:'attack',target:'',part:parts[0],extra:'skip',recipient:''}
  let choice={...defaults},lastDraft=''
  const close=()=>smallButton('back','up','收起战况')
  const quoted=name=>'「'+name+'」'
  const unitName=unit=>quoted(unit.rawName??unit.name)
  const amount=([n,max])=>num(n)+' / '+num(max)

  function read(list){
    const me=list.find(p=>p.id==='su')
    const held=escort.group(me)
    const pet=held.find(u=>u.id==='su:灵兽:413')
    if(battlePreview&&view.battle!=='snow'){
      const report=battleCases.find(c=>c.id===view.battle)
      return fromReport(report,me,held,list)
    }
    const units=Object.entries(sample.参战).flatMap(([id,slot])=>{
      if(id==='fog'){
        if(!pet)return []
        return [{id,...slot,name:pet.name,rawName:register.current(me.id).data.companion.name,
          rank:pet.rank,kind:pet.类别,portrait:escort.thumbnail(pet),
          meters:[Math.max(0,pet.health-162),pet.hp,Math.max(0,pet.mana-340),pet.mp],
          status:'出战',equipment:[pet.天然攻击?.名称,pet.天然防御?.名称].filter(Boolean).map(esc)}]
      }
      const person=list.find(p=>p.id===id)
      if(!person)return []
      return [{...slot,...person,meters:person.meters??slot.meters,status:slot.status??person.status,
        portrait:avatar(person),person:true,equipment:person.item?[person.item[1]]:[]}]
    })
    return {me,held,units,pet:units.find(u=>u.id==='fog'),阵法:sample.阵法,类型:sample.类型,待回应:sample.待回应}
  }
  function fromReport(report,player,held,list){
    // 保留原回执的分组及战损。可操作案例让试阅主角接替其中一席，沿用她的指令选项。
    const combined=report.id==='formation'
    const spectator=report.id==='free'
    const names=[...report.teams,...report.allies]
    const seat=spectator?null:report.teams[0].name
    const ids=new Map(names.map((u,i)=>[u.name,u.name===seat?'su':'report-'+i]))
    const frame=combined?null:parseBattle(report).frames.at(-1)
    let me=player
    const units=names.map(u=>{
      const id=ids.get(u.name),actual=frame?.units.find(x=>x.name===u.name)
      const hp=[actual?.hp??u.hp,actual?.max??u.max]
      const owner=ids.get(u.owner)
      const left=actual?.status?.split(/[·/]/).find(s=>/^(落败|死亡|离场|被俘获|收回|脱战|逃离)$/.test(s.trim()))
      const status=actual?.status||left||(owner?'出战':'在场')
      if(id==='su'){
        me={...player,meters:[...hp,...player.meters.slice(2)],status,conditions:[]}
        return {...me,阵营:u.team,portrait:avatar(me),equipment:[],离场:left}
      }
      const person=list.find(p=>p.rawName===u.name)||{id,sex:u.sex}
      return {id,name:esc(u.name),rawName:u.name,kind:u.kind,阵营:u.team,主人:owner,
        portrait:u.kind?RemakeIcons.icon(u):avatar(person),meters:hp,status,
        离场:left,equipment:[]}
    })
    const fields=frame?.formations??report.formations??[]
    const 阵法=fields.map((f,i)=>({
      id:'array-'+i,name:f.name,阵营:f.team,owners:f.owners.map(n=>ids.get(n)).filter(Boolean),
      rank:f.rank,element:f.element,mana:[f.mp,f.max],toughness:f.toughness,status:f.status,active:f.active
    }))
    const pet=units.find(u=>u.主人==='su'&&!u.离场)
    return {me,held,units,pet,阵法,类型:report.battleType,spectator}
  }
  function pool(label,pair){
    const known=Number.isFinite(pair?.[0])&&pair[1]>0
    return '<div class="fieldPool" data-pool="'+label+'"><span>'+icon(label)+label+'</span>'+
      (known?'<b>'+amount(pair)+'</b><i aria-hidden="true" style="--level:'+Math.round(Math.max(0,Math.min(1,pair[0]/pair[1]))*100)+'%"></i>':'<b>未明</b>')+'</div>'
  }
  function unitRow(u){
    const ready=u.meters?.[1]>0
    const percent=ready?Math.floor(u.meters[0]/u.meters[1]*100):null
    const hp=u.meters?.[0]>0&&percent===0?'&lt;1%':percent==null?'':percent+'%'
    const owner=u.主人?'<em>'+u.kind+'</em>':''
    const hint=[u.status,u.rank].filter(Boolean).join(' · ')
    return button('battleUnit:'+u.id,u.portrait+'<span class="fieldIdentity"><b>'+u.name+owner+'</b><small>'+
      hint+'</small></span>'+(hp?'<span class="fieldHp">'+hp+'</span>':''),
      isOn(choice.unit===u.id)+' aria-controls="fieldReading" title="'+[u.name,hint,hp].filter(Boolean).join(' · ')+'"'+
      (u.离场?' data-left="true"':''),
      'fieldUnit'+(u.主人?' fieldCompanion':''))
  }
  function unitReading(ctx){
    const u=ctx.units.find(x=>x.id===choice.unit)||ctx.units[0]
    const target=orders(ctx)?.main.targets?.some(t=>t.id===choice.unit)?
      button('battleUnit:aim','设为目标','','battleLink'):''
    const formation=ctx.阵法.find(x=>x.id===choice.unit)
    if(formation){
      const facts=[holders(formation,ctx),formation.cost!=null?'每轮灵气 '+num(formation.cost):'',
        formation.toughness!=null?'坚韧度 '+num(formation.toughness):''].filter(Boolean)
      return '<header><h4>'+esc(formation.name)+' <small>阵法 · '+formation.阵营+'</small></h4>'+target+'</header>'+
        pool('灵气',formation.mana)+'<p>'+facts.join(' · ')+'</p>'+(formation.note?'<p>'+esc(formation.note)+'</p>':'')
    }
    const self=u.id==='su'
    const weapon=self?ctx.me.gear.filter(g=>g[0].startsWith('武器')&&g[1]).map(g=>g[1]+' '+g[4]+'%'):u.equipment
    const effects=u.conditions||[]
    const label=s=>s.name+(s.layers?' '+num(s.layers)+' 层':'')
    const badges=effects.map(s=>'<span data-effect="'+s.type+'" title="'+esc(s.text)+'">'+s.name+
      (s.layers?'<b>'+num(s.layers)+'</b>':'')+'</span>').join('')
    const state=effects.length?'<details class="fieldStates"><summary>状态详情</summary><dl>'+
      effects.map(s=>'<div><dt>'+label(s)+(s.source?' · '+s.source:'')+'</dt><dd>'+s.text+'</dd></div>').join('')+'</dl></details>':''
    const info=u.person&&!battlePreview?smallButton('visit:'+u.id,'right','查看'+u.name+'的人物资料'):''
    const owner=ctx.units.find(p=>p.id===u.主人)
    const identity=[self?'本人':u.kind||u.阵营,u.rank].filter(Boolean).join(' · ')
    return '<header><h4>'+u.name+' <small>'+identity+'</small></h4><div>'+target+info+'</div></header>'+
      '<div class="fieldPools">'+pool(u.kind==='傀儡'?'结构':'气血',u.meters?.slice(0,2))+
      pool('灵气',u.meters?.slice(2,4))+'</div>'+
      (badges?'<div class="fieldEffects" aria-label="状态与层数">'+badges+'</div>':'')+
      '<div class="fieldEquipment"><p>'+[self&&effects.length?'':u.status,owner?owner.name+'的随行':'',...weapon].filter(Boolean).join(' · ')+'</p>'+state+'</div>'
  }
  function holders(formation,ctx){
    if(formation.status)return esc(formation.status)
    const owners=formation.owners.map(id=>ctx.units.find(u=>u.id===id)?.name).filter(Boolean)
    return owners.length?owners.join('、')+(owners.length>1?'共持':'维持'):''
  }
  function formations(ctx){
    return ctx.阵法.map(f=>{
      const art=RemakeIcons.icon({...f,类型:'阵法'},{kind:'功法'})
      return button('battleUnit:'+f.id,art+'<span>'+esc(f.name)+'</span><small>'+holders(f,ctx)+'</small><b>'+amount(f.mana)+'</b>',
        isOn(choice.unit===f.id)+' aria-controls="fieldReading"','fieldFormation')
    }).join('')
  }
  function field(ctx){
    const teams=[...new Set(ctx.units.map(u=>u.阵营))]
    const solo=teams.length>4&&teams.length===ctx.units.length
    const arrays=formations(ctx)
    const crowded=ctx.units.length>8?' fieldCrowded':''
    return '<div class="fieldOverview'+crowded+'"><div class="fieldTeams'+(solo?' fieldSolos':'')+'">'+teams.map((team,index)=>{
      const list=ctx.units.filter(u=>u.阵营===team)
      const seated=ctx.units.find(u=>u.id===ctx.me.id)?.阵营===team
      const side=seated?'own':'opponent-'+index%3
      const active=list.filter(u=>!u.离场).length
      const count=active===list.length?active:active+'/'+list.length
      return '<section data-side="'+side+'"><h4>'+team+(solo?'':' <small title="在场 '+active+'，共 '+list.length+'">'+count+'</small>')+'</h4>'+
        list.map(unitRow).join('')+'</section>'
    }).join('')+'</div><section id="fieldReading" class="fieldReading" aria-live="polite">'+unitReading(ctx)+
      '</section></div>'+(arrays?'<div class="fieldFormations">'+arrays+'</div>':'')
  }

  function orders({me,held,units,pet,阵法,类型}){
    const own=units.find(u=>u.id===me.id)
    if(!own||own.离场||me.meters[0]<=0)return null
    const active=units.filter(u=>!u.离场&&u.meters?.[0]!==0)
    const enemies=active.filter(u=>u.阵营!==own.阵营)
    const friends=active.filter(u=>u.阵营===own.阵营)
    const move=(id,label,say,targets)=>({id,label,say,targets})
    const main=[
      move('attack','近身攻击',t=>'近身攻击'+unitName(t),enemies),
      move('precise','精准攻击',t=>'瞄准'+unitName(t)+'的'+choice.part+'进行近身攻击',enemies),
      move('disturb','干扰',t=>'干扰'+unitName(t),enemies),
      move('guard','保护',t=>'保护'+unitName(t),friends.filter(u=>u.id!==me.id)),
      move('hold','留手',t=>'留手攻击'+unitName(t),enemies),
      move('capture','俘获',t=>'尝试俘获'+unitName(t),类型==='死斗'?enemies:[]),
      move('arrayBreak','破阵',f=>'破除'+unitName(f),阵法.filter(f=>f.阵营!==own.阵营&&f.active!==false)),
      move('auto','本轮托管',()=> '将主动作交给托管'),
      move('skip','跳过',()=> '跳过主动作')
    ]
    const extra=[
      move('skip','跳过',()=> '跳过额外动作'),
      {...move('gather','聚气',()=> '聚气'),note:'恢复灵气'},
      move('leave','逃跑',()=> '尝试逃跑')
    ]
    const arts=[]
    for(const [,name,,,art] of me.moves){
      if(!art||study.rankLock(me,art))continue
      const fee=study.fee(art)
      if(art.类型==='阵法'){
        extra.push({...move('array/'+art.id,'结阵 · '+name,()=> '结成'+quoted(name)),
          icon:RemakeIcons.icon(art,{kind:'功法'}),note:fee})
      }else if(artCatalog.active.includes(art.类型)){
        const [resource,cost]=art.消耗?.split(': ')??[]
        const remaining=resource==='灵气'?me.meters[2]:resource==='气血'?me.meters[0]:Infinity
        const assist=art.类型==='辅助'
        arts.push({...move('art/'+art.id,name,t=>'施展'+quoted(name)+(assist?'辅助':'攻击')+unitName(t),
          assist?friends:enemies),icon:RemakeIcons.icon(art,{kind:'功法'}),note:fee,
          disabled:+cost>remaining||resource==='气血'&&+cost===remaining?'资源不足':''})
      }
    }
    for(const weapon of me.gear){
      const [slot,name,,,integrity,item]=weapon
      if(!slot.startsWith('武器')||!name||!integrity||!item?.攻击动作?.御物)continue
      arts.push({...move('weapon/'+slot,'御物 · '+name,t=>'御使'+slot+'的'+quoted(item.名称??name)+'攻击'+unitName(t),enemies),
        icon:RemakeIcons.icon(item,{kind:'装备'}),note:item.攻击动作.御物})
    }
    main.splice(1,0,...arts)
    // 战外文献和传讯符不能当作战斗用物。此处只列样例中已知有战斗效果的物品。
    for(const item of me.bag){
      const [,name,n,,,,,effect]=item
      if(!n||!effect)continue
      extra.push({...move('item/'+name,name,t=>'对'+(t.id===me.id?'自己':unitName(t))+'使用一份'+quoted(name),friends),
        icon:goodsArt(item),note:'余 '+n+' 份 · '+effect})
    }
    if(pet)extra.push(move('return','收回 '+pet.name,()=> '收回'+pet.kind+unitName(pet)))
    for(const u of held){
      if(u.name===pet?.name||u.health<=0)continue
      extra.push({...move('deploy/'+u.id,'放出 '+u.name,()=> '放出'+u.类别+quoted(u.名称)),
        icon:escort.thumbnail(u)})
    }
    const choices=(list,key)=>list.filter(a=>!a.targets||a.targets.length).map(a=>({...a,
      selected:a.targets?.find(t=>t.id===choice[key])||a.targets?.[0]}))
    const primaries=choices(main,'target'),extras=choices(extra,'recipient')
    const selected=(list,key)=>list.find(a=>a.id===choice[key]&&!a.disabled)||list.find(a=>!a.disabled)
    return {primaries,extras,main:selected(primaries,'main'),extra:selected(extras,'extra')}
  }
  function selects(label,key,list,selected,targetKey){
    const opts=list.map(a=>'<option value="'+esc(a.id)+'"'+(a===selected?' selected':'')+
      (a.disabled?' disabled':'')+'>'+a.label+(a.disabled?' · '+a.disabled:'')+'</option>').join('')
    const targets=selected.targets||[]
    const who=targets.length?
      '<select name="'+targetKey+'" aria-label="'+label+'目标">'+targets.map(t=>
        '<option value="'+t.id+'"'+(t===selected.selected?' selected':'')+'>'+t.name+'</option>').join('')+'</select>':''
    const aim=selected.id==='precise'?'<label class="orderAim">瞄准<select aria-label="瞄准部位" name="part">'+parts.map(p=>
      '<option'+(p===choice.part?' selected':'')+'>'+p+'</option>').join('')+'</select></label>':''
    return '<fieldset class="orderSlot"><legend>'+label+'</legend><div class="orderFields">'+
      (selected.icon?'<span class="orderIcon">'+selected.icon+'</span>':'')+
      '<select name="'+key+'" aria-label="'+label+'">'+opts+'</select>'+who+'</div>'+aim+
      (selected.note?'<small class="orderEffect">'+esc(selected.note)+'</small>':'')+'</fieldset>'
  }
  function draft(ctx,order){
    if(!order||ctx.待回应&&!choice.reply)return ''
    const asker=ctx.units.find(u=>u.id===ctx.待回应?.求饶者)
    if(choice.reply==='accept'&&asker)return '我同意'+unitName(asker)+'的停手请求。'
    const reply=asker?'我拒绝'+unitName(asker)+'的停手请求。':''
    return reply+'本轮我'+order.main.say(order.main.selected)+'，额外动作'+
      (order.extra.id==='skip'?'跳过':order.extra.say(order.extra.selected))+'。'
  }
  function composer(ctx){
    const order=orders(ctx)
    if(!order)return '<p class="fieldInactive">'+(ctx.spectator?'观战中':ctx.me.meters[0]<=0?'已失去行动能力':'已离场')+'</p>'
    const asker=ctx.units.find(u=>u.id===ctx.待回应?.求饶者)
    const reply=asker?'<div class="fieldReply"><span>'+asker.name+'请求停手</span><div>'+
      button('battleReply:accept','同意停手',isOn(choice.reply==='accept'))+
      button('battleReply:refuse','拒绝，继续交锋',isOn(choice.reply==='refuse'))+'</div></div>':''
    const command=draft(ctx,order)
    const pick=choice.reply==='accept'?'':'<div class="orderGrid">'+
      selects('主动作','main',order.primaries,order.main,'target')+
      selects('额外动作','extra',order.extras,order.extra,'recipient')+'</div>'
    return reply+pick+'<div class="orderFooter"><p id="roundDraft" aria-live="polite">'+
      (command?esc(command):'先选择如何回应停手请求。')+'</p>'+
      button('battleFill','填入对话框',(command?'':'disabled')+' aria-describedby="roundDraft"','battleFill')+'</div>'
  }
  function page(list){
    if(view.scene!=='fight')return '<div class="battleIdle">'+heading('战况',close())+
      '<p class="empty">眼下没有交战。</p>'+button('scene:fight','试阅雪谷交锋'+icon('next'),'','textLink')+'</div>'
    const ctx=read(list)
    if(!ctx.units.some(u=>u.id===choice.unit)&&!ctx.阵法.some(f=>f.id===choice.unit))choice.unit=ctx.units[0].id
    return '<div class="battlePage">'+field(ctx)+
      '<section id="battleOrders" class="battleOrders" aria-label="本轮指令">'+composer(ctx)+'</section></div>'
  }
  function toolbar(){
    const options=Object.entries(examples).map(([id,label])=>'<option value="'+id+'"'+
      (id===view.battle?' selected':'')+'>'+label+'</option>').join('')
    return '<div class="battleExamples"><label for="battleExample">战况样例</label>'+
      '<select id="battleExample" name="battleExample">'+options+'</select>'+
      smallButton('night',view.night?'day':'night',view.night?'切到日间':'切到夜间')+'</div>'
  }
  function refresh(ctx,focus){
    const node=book.querySelector('#battleOrders')
    node.innerHTML=composer(ctx)
    if(focus)node.querySelector(focus)?.focus({preventScroll:true})
  }
  function activate(action,arg){
    if(view.scene!=='fight'||view.world!=='战况')return
    const ctx=read(valley.cast(view.scene,view.local))
    if(action==='battleUnit'){
      if(arg==='aim'){
        choice.target=choice.unit
        refresh(ctx,'select[name="target"]')
        return
      }
      if(!ctx.units.some(u=>u.id===arg)&&!ctx.阵法.some(f=>f.id===arg))return
      choice.unit=arg
      for(const entry of book.querySelectorAll('[data-key^="battleUnit:"][aria-pressed]'))
        entry.setAttribute('aria-pressed',entry.dataset.key==='battleUnit:'+arg)
      book.querySelector('#fieldReading').innerHTML=unitReading(ctx)
    }else if(action==='battleReply'){
      if(!orders(ctx)||!ctx.待回应||!['accept','refuse'].includes(arg))return
      choice.reply=arg
      refresh(ctx,'[data-key="battleReply:'+arg+'"]')
    }else{
      const command=draft(ctx,orders(ctx))
      if(!command)return
      fillActionDraft(command,lastDraft)
      lastDraft=command
    }
  }
  function change(select){
    if(!select.matches('#battleOrders select'))return false
    choice[select.name]=select.value
    const ctx=read(valley.cast(view.scene,view.local))
    refresh(ctx,'select[name="'+select.name+'"]')
    book.querySelector('#fieldReading').innerHTML=unitReading(ctx)
    return true
  }
  return {page,toolbar,exampleId,activate,change,reset(){choice={...defaults}}}
})()
