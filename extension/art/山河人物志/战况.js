// 雪谷试阅的当轮公开读数。与出战配置分开，战况中的单位以本场名单为准。
const battleView=(()=>{
  const sample={
    类型:'死斗',
    参战:{su:{阵营:'己方'},han:{阵营:'己方'},
      fog:{阵营:'己方',主人:'su'},
      // 只为停手试阅拟定的战时读数，与人物公开档案分开。
      stranger:{阵营:'对方',status:'重伤 · 灵盾未撤',rank:'元婴前期',meters:[3540,20000,6520,23000]}},
    待回应:{求饶者:'stranger',求饶方:'对方'},
    阵法:[{id:'snow',name:'飞雪剑阵',阵营:'己方',owners:['han'],rank:'玄',element:'水',mana:[8700,15000],cost:1500,
      note:'护住石阶后两丈山道。'}]
  }
  const examples={
    snow:'停手交涉',
    aid:'救治队友',
    drill:'战技演练',
    clash:'三方混战',
    formation:'双人合阵',
    siege:'四队十二人',
    free:'十二方观战',
    stress:'四队混战 · 各50项',
    large:'千项名册',
    missing:'缺失读数对照'
  }
  const exampleId=id=>Object.hasOwn(examples,id)?id:'snow'
  const parts=['头部','上身','下身','足部']
  const defaults={reply:'',main:'attack',mode:'近身',weapon:'',technique:'',assist:'',target:'',part:parts[0],purpose:'损坏',slot:'',control:'',goal:'',goalTarget:'',block:'',rounds:1,extra:'skip',extraId:'',recipient:''}
  let choice={...defaults},lastDraft=''
  const close=()=>smallButton('back','up','收起战况')
  const orders=ctx=>battleCommands(ctx,choice)
  const dialog=document.querySelector('#battleDialog')
  const amount=([n,max])=>num(n)+' / '+num(max)

  function read(list){
    const me=list.find(p=>p.id==='su')
    const held=escort.group(me)
    const pet=held.find(u=>u.id==='su:灵兽:413')
    const aid=battlePreview&&view.battle==='aid'
    const drill=battlePreview&&view.battle==='drill'
    if(battlePreview&&!aid&&!drill&&!['snow','missing'].includes(view.battle)){
      const stress=['stress','large'].includes(view.battle)
      const report=battleCases.find(c=>c.id===(stress?'siege':view.battle))
      const ctx=fromReport(report,me,held,list)
      return stress?battleStress(ctx,view.battle==='large'):ctx
    }
    const units=Object.entries(sample.参战).flatMap(([id,slot])=>{
      if(id==='fog'){
        if(!pet)return []
        return [{id,...slot,name:pet.name,rawName:register.current(me.id).data.companion.name,
          rank:pet.rank,kind:pet.类别,portrait:escort.thumbnail(pet),companion:pet,
          meters:[Math.max(0,pet.health-162),pet.hp,Math.max(0,pet.mana-340),pet.mp],
          status:'出战'}]
      }
      const person=list.find(p=>p.id===id)
      if(!person)return []
      const missing=id==='stranger'&&view.battle==='missing'
      return [{...person,阵营:slot.阵营,rank:missing?null:slot.rank??person.rank,
        meters:missing?null:slot.meters??person.meters,status:slot.status??person.status,
        portrait:avatar(person),person:true}]
    })
    if(drill){
      const enemy=units.find(u=>u.id==='stranger')
      enemy.slots=[['武器一','青锋剑'],['上装','青藤法衣']]
      const home={...sample.阵法[0],owners:['su','han']}
      const foe={id:'flame',name:'赤焰阵',阵营:'对方',owners:['stranger'],rank:'玄',element:'火',mana:[10600,15000],toughness:3}
      return {me,held,units,pet:units.find(u=>u.id==='fog'),阵法:[home,foe],类型:sample.类型}
    }
    return {me,held,units,pet:units.find(u=>u.id==='fog'),阵法:sample.阵法,类型:sample.类型,待回应:aid?null:sample.待回应}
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
      const status=actual?.status||(owner?'出战':'在场')
      if(id==='su'){
        me={...player,meters:[...hp,...player.meters.slice(2)],status,conditions:[]}
        return {...me,阵营:u.team,portrait:avatar(me),离场:left}
      }
      const row=battleReadings[report.id]?.[u.name]
      const stats=row?.hp===hp[0]?row:null
      const meters=stats?[...hp,stats.mp,stats.capacity]:hp
      const face=list.find(p=>p.rawName===u.name)||{id,sex:u.sex}
      const companion=stats?.companion&&{...stats.companion,id,类别:u.kind,名称:u.name,name:esc(u.name),
        原型:u.prototypeName,五行:u.element,品质:u.rank,rank:stats.realm,text:esc(stats.companion.描述)}
      return {id,faceId:face.id,sex:u.sex,name:esc(u.name),rawName:u.name,kind:u.kind,rank:stats?.realm,slots:stats?.slots,阵营:u.team,主人:owner,
        portrait:u.kind?RemakeIcons.icon(u):avatar(face),meters,status,companion,
        离场:left}
    })
    const fields=frame?.formations??report.formations??[]
    const 阵法=fields.map((f,i)=>({
      id:'array-'+i,name:f.name,阵营:f.team,owners:f.owners.map(n=>ids.get(n)).filter(Boolean),
      rank:f.rank,element:f.element,mana:[f.mp,f.max],toughness:f.toughness,status:f.status,active:f.active
    }))
    const pet=units.find(u=>u.主人==='su'&&!u.离场)
    return {me,held,units,pet,阵法,类型:report.battleType,spectator}
  }
  // 虚线仅兜底缺失读数，资源确实耗尽时仍显示实线底环。
  const known=pair=>Number.isFinite(pair?.[0])&&Number.isFinite(pair[1])&&pair[1]>0
  const hpLabel=u=>u.kind==='傀儡'?'结构':'气血'
  const pools=u=>u.mana?[['灵气',u.mana]]:[[hpLabel(u),u.meters?.slice(0,2)],['灵气',u.meters?.slice(2,4)]]
  function dial([label,pair]){
    const pct=known(pair)?Math.max(0,Math.min(100,pair[0]*100/pair[1])):null
    const arc=pct==null?'':'<circle r="21" cx="25" cy="25" pathLength="100" transform="rotate(-90 25 25)" stroke-dasharray="'+pct+' 100"/>'
    return '<span class="dial" data-pool="'+label+'" aria-hidden="true"><svg viewBox="0 0 50 50">'+
      '<circle r="21" cx="25" cy="25"'+(pct==null?' stroke-dasharray="4 5"':'')+'/>'+arc+'</svg>'+
      icon(label==='结构'?'机':label)+'</span>'
  }
  const portrait=u=>u.mana?RemakeIcons.icon({...u,类型:'阵法'},{kind:'功法'}):u.portrait
  const displayName=u=>u.mana?esc(u.name):u.name
  const realm=u=>u.mana?[u.element,u.rank?u.rank+'品':'','阵法'].filter(Boolean).join(' '):u.rank||'境界未明'
  const targetLabel=key=>key==='target'?'主动作':key==='goal'?'战斗':'额外动作'
  const targetOf=(order,key)=>key==='target'?order?.main:key==='goal'?order?.goal:order?.extra
  function unitRow(u,order,aim){
    const resources=pools(u)
    const hint=[displayName(u),realm(u),u.status,...resources.map(([k,v])=>k+' '+(known(v)?amount(v):'暂无记录'))].filter(Boolean).join('，')
    const tags=(aim==='goal'?['goal']:['target','recipient']).filter(key=>targetOf(order,key)?.selected?.id===u.id)
    const mark=tags.map(k=>'<i data-mark="'+k+'">'+(k==='goal'?'令':k==='target'?'主':order.extra.id==='give'?'递':'物')+'</i>').join('')
    const target=aim&&targetOf(order,aim)
    const canPick=target&&target.targets?.some(t=>t.id===u.id)
    const recovery=canPick&&battleRecovery(target.pick,u)
    const advice=recovery?.blocked?'禁疗中':recovery?.label
    const action=target?(canPick?(advice?advice+'，':'')+'设为'+targetLabel(aim)+'目标':'不可选'):'查看详情'
    const state=tags.map(k=>'，'+targetLabel(k)+'目标').join('')
    const attrs=target?(canPick?isOn(tags.includes(aim)):' disabled'):' aria-haspopup="dialog"'
    const detail=advice?'<small class="aidHint'+(recovery.blocked?' blocked':'')+'">'+advice+'</small>':'<small>'+realm(u)+'</small>'
    return button('battleUnit:'+u.id,portrait(u)+'<span class="fieldIdentity"><b>'+displayName(u)+'</b>'+detail+'</span>'+
      (mark?'<span class="unitMarks" aria-hidden="true">'+mark+'</span>':'')+
      '<span class="fieldDials">'+resources.map(dial).join('')+'</span>',
      attrs+' aria-label="'+hint+state+'，'+action+'" title="'+hint+state+'，'+action+'"'+
      (u.离场||u.active===false?' data-left="true"':''),'fieldUnit'+(u.mana?' fieldFormation':''))
  }
  function field(ctx,order,aim=''){
    const teams=[...new Set([...ctx.units,...ctx.阵法].map(u=>u.阵营))]
    const solo=teams.length>4&&teams.length===ctx.units.length
    return '<div id="fieldTeams" class="fieldTeams'+(solo?' fieldSolos':ctx.阵法===sample.阵法?' fieldTruce':'')+
      '" data-teams="'+teams.length+'" data-aim="'+aim+'">'+teams.map((team,index)=>{
      const list=ctx.units.filter(u=>u.阵营===team)
      const arrays=ctx.阵法.filter(f=>f.阵营===team)
      const side=list.some(u=>u.id===ctx.me.id)?'own':'opponent-'+index%3
      const active=list.filter(u=>!u.离场).length
      const count=active===list.length?active:active+'/'+list.length
      return '<section data-side="'+side+'"><h3>'+esc(team)+(solo?'':'<small title="在场 '+active+'，共 '+list.length+'">'+count+'</small>')+'</h3>'+
        list.concat(arrays).map(u=>unitRow(u,choice.reply==='accept'?null:order,aim)).join('')+'</section>'
    }).join('')+'</div>'
  }
  function resources(u){
    return '<div class="fieldPools">'+pools(u).map(([label,pair])=>
      '<div>'+dial([label,pair])+'<span>'+label+'<b>'+(known(pair)?amount(pair):'暂无记录')+'</b></span></div>').join('')+'</div>'
  }
  function formationReading(ctx,u){
    const owners=u.owners.map(id=>ctx.units.find(p=>p.id===id)).filter(Boolean)
    const label=owners.map(p=>p.name).join('、')+(owners.length>1?'共持':'维持')
    const holders=owners.length?'<div class="arrayOwners">'+owners.map(p=>p.portrait).join('')+'<span>'+label+'</span></div>':''
    const facts=[['每轮灵气',u.cost],['坚韧度',u.toughness]].filter(([,n])=>n!=null)
    // 沿用开局宝物详情的品阶色、星轨与大图鉴。战时只显示阵法实例可核对的字段。
    const orbit='<svg viewBox="0 0 180 180" aria-hidden="true"><circle cx="90" cy="90" r="79"/>'+
      '<circle cx="90" cy="90" r="85" stroke-dasharray="1 5"/>'+
      '<path d="M90 9 167 115 42 156 42 24 167 65 90 171 13 65 138 24 138 156 13 115Z"/>'+
      '<ellipse cx="90" cy="90" rx="99" ry="34" transform="rotate(-32 90 90)"/>'+
      [0,90,180,270].map(a=>'<path transform="rotate('+a+' 90 90)" fill="currentColor" d="M90 3 94 11 90 19 86 11Z"/>').join('')+'</svg>'
    return '<div class="arraySky" data-grade="'+esc(u.rank)+'"><div class="arraySeal">'+orbit+portrait(u)+'</div>'+
      '<div class="arrayTitle"><div><b>'+esc(u.rank)+'品</b>'+elementBadge(u.element)+'阵法</div>'+
      '<h3>'+esc(u.name)+'</h3><span>'+esc(u.阵营)+' · '+esc(u.status||(u.active===false?'已散阵':'阵中'))+'</span></div></div>'+
      '<div class="arrayBody"><div class="arrayStats">'+resources(u)+facts.map(([k,n])=>'<div>'+k+'<b>'+num(n)+'</b></div>').join('')+
      '</div>'+holders+(u.note?'<p>'+esc(u.note)+'</p>':'')+'</div>'
  }
  function companionReading(ctx,u){
    const owner=ctx.units.find(p=>p.id===u.主人)
    const pet=u.companion
    const info='<div class="battleFacts">'+resources(u)+'<p class="fieldOwner"'+(u.离场?' data-left="true"':'')+'>'+
      (owner?'<span>'+owner.name+'的随行</span>':'')+'<span>'+u.status+'</span></p>'
    if(!pet)return info+'</div>'
    const skill=pet.技能?.map(a=>'<span>'+RemakeIcons.icon(a,{kind:'功法'})+esc(a.名称)+'</span>').join('')
    return '<div class="battleProfile allyProfile">'+escort.battleCard(pet)+info+
      (skill?'<div class="fieldSkills">'+skill+'</div>':'')+'</div></div>'+escort.battleCharts(pet)
  }
  function personReading(ctx,u){
    const p={...u,id:u.faceId||u.id,titles:u.titles||[],rank:u.rank||'境界未明'}
    const usable=u.id==='su'?new Set(battleGear(ctx.me).map(g=>g.slot)):null
    const weapons=usable?ctx.me.gear.filter(([slot,name])=>name&&(slot.startsWith('武器')||usable.has(slot))):u.item?[u.item]:[]
    const items=weapons.map(g=>'<span>'+RemakeIcons.icon(g[5]||{名称:g[1],类型:'武器'},{kind:'装备'})+
      (u.id==='su'&&!g[0].startsWith('武器')?g[0]+' · ':'')+g[1]+(g[4]!=null?' '+num(g[4])+'%':'')+'</span>').join('')
    const root=u.elements?'<p>灵根 '+rootMarks(u.elements)+'</p>':''
    const body=u.body?'<p>'+u.body+(u.grade?' <small>'+u.grade+'</small>':'')+'</p>':''
    const effects=u.conditions?.map(s=>'<div data-kind="'+s.type+'"><dt>'+conditionIcon(s)+s.name+
      (s.layers?' '+num(s.layers)+' 层':'')+(s.source?' · '+s.source:'')+'</dt><dd>'+s.text+'</dd></div>').join('')
    return '<div class="battleProfile">'+characterCard(p,true)+'<div class="battleFacts">'+resources(u)+
      '<div class="fieldBase"><div><p>'+u.status+'</p>'+root+body+'</div>'+(u.stats?radar(u.stats):'')+'</div>'+
      (items?'<div class="fieldSkills">'+items+'</div>':'')+(u.slots?'<p>'+u.slots.map(([k,v])=>k+' · '+v).join('　')+'</p>':'')+'</div></div>'+
      (effects?'<dl class="fieldStates">'+effects+'</dl>':'')
  }
  function inspectUnit(ctx,id){
    const u=ctx.units.concat(ctx.阵法).find(x=>x.id===id)
    if(!u)return
    const order=choice.reply==='accept'?null:orders(ctx)
    const canAim=order?.main.targets?.some(t=>t.id===id)
    const canGive=order?.extra.targets?.some(t=>t.id===id)
    const links=(u.person?button('visit:'+id,'人物资料'+icon('right')):'')+
      (canGive?button('battleAim:recipient',order.extra.id==='give'?'设为接收人':'设为用物目标'):'')+
      (canAim?button('battleAim:target','设为目标','','apply'):'')
    dialog.dataset.unit=id
    const render=u.mana?formationReading:u.kind?companionReading:personReading
    openPanel(displayName(u),[u.阵营,u.kind||'修士'].join(' · '),
      '<div class="fieldReading">'+render(ctx,u)+'</div>'+(links?'<footer>'+links+'</footer>':''),
      u.mana?'array':'profile')
  }

  const titles={tech:'选择功法',assist:'辅助功法',item:'使用物品',deploy:'放出伙伴',array:'选择阵法',give:'传递物品或装备'}
  const desk=document.querySelector('#battleAction')
  const hints={
    attack:'可以攻击敌人，或直接消耗敌阵的灵气。',precise:'指定部位攻击。神识只能瞄准头部。',hold:'致命一击会留下 1 点气血，目标落败离场。',
    sunder:'指定对方已穿戴的装备，选择损坏或挑落。',trade:'本轮放弃闪避和格挡，命中减 4，基础暴击门槛降至 18。',disturb:'成功后使对方失能一轮。',
    capture:'尝试活捉对手，成功后对方保留气血并离场。',guard:'替一名队友拦下攻击。',assist:'选一门辅助功法，施给自己或队友。',
    break:'选择身上的一项控制，尝试解除。',auto:'由战斗系统决定本次动作。',skip:'本轮主动放弃这个动作。',
    item:'使用丹药、符箓或叙事幻术。',give:'转交一件物品或装备。已穿戴的装备会同时卸下。',gather:'基础回复灵气上限的 20%，不超过上限。',
    deploy:'放出灵兽或傀儡。新伙伴下一轮开始行动。',array:'结阵、加入同名友阵，或给正在维持的阵法补灵。',leave:'与对方遁速最快的追击者较量。'
  }
  const methods={近身:'点选出招装备或徒手，可搭配近身功法。',御物:'选择能御使的装备，可搭配御物功法。',咒术:'以咒法攻击。',神识:'以神识攻击，忽略物理减免。',幻术:'命中后施加功法效果，不能攻阵。',破阵:'直接对抗敌阵，无需指定武器或功法。'}
  function dropdown(name,label,list,value){
    const options=list.map(([id,text])=>'<option value="'+esc(id)+'"'+(value===id?' selected':'')+'>'+text+'</option>').join('')
    return '<span class="orderSelect"><select name="'+name+'" aria-label="'+label+'">'+options+'</select>'+icon('down')+'</span>'
  }
  const single=(k,name,opts,value)=>'<label class="orderParam"><span>'+name+'</span>'+dropdown(k,name,opts.map(x=>Array.isArray(x)?x:[x,x]),value)+'</label>'
  function row(key,label,list,value){
    return '<div class="orderChoices '+key+'Choices" role="group" aria-label="'+label+'">'+list.map(m=>{
      const tip=m.locked||hints[m.id]||methods[m.id]||m.label
      return button('orderChoice:'+key+':'+m.id,m.label,isOn(m.id===value)+' title="'+esc(tip)+'"'+
        (m.locked?' aria-disabled="true" aria-label="'+m.label+'，'+esc(m.locked)+'"':''),'orderChoice')
    }).join('')+'</div>'
  }
  function aimButton(a,key){
    const u=a.selected
    if(!u)return ''
    const label=key==='goal'?'战斗目标':key==='recipient'?'额外动作目标':'主动作目标'
    const recovery=battleRecovery(a.pick,u)
    const info=(a.targets.length>1?'换目标':'唯一目标')+(recovery?.blocked?' · 禁疗中':recovery?' · '+recovery.label:'')
    const body='<span class="orderAvatar">'+portrait(u)+'</span><span><b>'+displayName(u)+'</b><small>'+info+'</small></span>'
    return a.targets.length===1?'<span class="orderTile orderAim">'+body+'</span>':
      button('battleTarget:'+key,body+icon('准星'),'aria-label="'+label+'，'+displayName(u)+'，'+info+'"','orderTile orderAim')
  }
  function options(ctx,order,key){
    const main=key==='main',a=order[key],p=a.pick
    let parts=''
    if(a.group&&a.mode!=='破阵'){
      const name=p?.label||'选择功法'
      const note=[a.weapon?.slot,a.weapon?.label,p?.fee||p?.category].filter(Boolean).join(' · ')+
        (a.group==='tech'&&!p?.id&&a.list.length>1?'<span class="pickTip"> · 可选功法</span>':'')
      const title=(a.weapons?'选择出招装备与功法，'+esc(a.weapon.label):titles[a.group])+'，'+name+' '+esc(p?.note)
      parts=button('battlePick:'+key,(p?.art()||icon('修行'))+'<span><b>'+name+'</b><small>'+note+'</small></span>'+icon('search'),
        'aria-haspopup="dialog" aria-label="'+title+'" title="'+title+'"','orderTile orderPick')
    }
    parts+=aimButton(a,main?'target':'recipient')
    if(a.part)parts+=single('part','瞄准',a.mode==='神识'?['头部']:['头部','上身','下身','足部'],a.part)
    if(a.id==='break')parts+=single('control','解除状态',order.controls,order.control)
    if(a.id==='sunder')parts+=single('slot','目标装备',a.slots.map(([slot,name])=>[slot,slot+' · '+name]),a.slot[0])+
      single('purpose','目的',['损坏','挑落'],choice.purpose)
    let note=hints[a.id]
    if(a.id==='return')note='收回'+ctx.pet.kind+'「'+ctx.pet.name+'」，保留当前伤势和状态。'
    if(a.id==='withdraw')note='退出正在维持的阵法，其他维持者仍可留在阵中。'
    if(a.id==='attack')note=p?.benefit||methods[a.mode]
    if(a.id==='attack'&&ctx.me.conditions?.some(s=>s.name==='迷惑'))note+=' 迷惑中，可能误认目标。'
    if(a.id==='assist')note=p?.benefit||note
    if(a.id==='give'&&a.selected?.阵营!==ctx.units.find(u=>u.id===ctx.me.id)?.阵营)note='正在交给敌方人物，请核对接收人。'
    if(a.group&&a.mode!=='破阵'&&!p)note='没有可以支付消耗的招式，请重新选择。'
    return '<fieldset class="orderSlot" data-action="'+key+'"><legend>'+icon(main?'战况':'飞羽')+(main?'主动作':'额外动作')+'</legend>'+
      row(key,main?'主动作':'额外动作',main?order.primaries:order.extras,a.id)+
      (a.methods?row('mode','攻击方式',a.methods,a.mode):'')+
      (parts?'<div class="orderFields">'+parts+'</div>':'')+
      '<p class="orderNote" role="status">'+(note||'')+'</p></fieldset>'
  }
  function reply(order){
    return order.asker?'<div class="fieldReply"><span>'+order.asker.name+'请求停手</span><div>'+
      button('battleReply:accept','同意',isOn(choice.reply==='accept'))+
      button('battleReply:refuse','拒绝',isOn(choice.reply==='refuse'))+'</div></div>':''
  }
  function summary(order){
    const describe=a=>[a.label,a.mode,a.weapon?.slot,a.weapon?.label,a.pick?.id?a.pick.label:'',a.selected&&displayName(a.selected),a.part].filter(Boolean).join(' · ')
    return [describe(order.main),order.extra.id==='skip'?'':describe(order.extra)].filter(Boolean).join('　')
  }
  function strategy(ctx,order){
    const goals=[['','沿用'],'自主','拖延','撤退']
    if(order.enemies.length)goals.push('击杀',...(ctx.类型==='死斗'?['俘获']:[]))
    if(order.other.length)goals.push('护卫')
    return '<details class="orderStrategy"><summary>战斗目标与托管'+icon('down')+'</summary><div>'+
      single('goal','目标',goals,choice.goal)+aimButton(order.goal,'goal')+
      single('block','格挡',[['','沿用'],'自动','优先武器一','优先武器二','禁止'],choice.block)+
      single('rounds','推进',Array.from({length:20},(_,i)=>[i+1,i?'本轮后托管 '+i+' 轮':'仅本轮']),choice.rounds)+
      '</div><small>目标持续生效，选「自主」清除。本轮后托管会自动推进行动，遇险暂停。</small></details>'
  }
  function composer(ctx,order,aim){
    if(!order)return '<p class="fieldInactive">'+(ctx.spectator?'观战中':ctx.me.meters[0]<=0?'已失去行动能力':'已离场')+'</p>'
    if(aim){
      const text=aim==='target'&&order.main.id==='assist'?'点选自己或在场队友':aim==='recipient'&&order.extra.id==='give'?'点选接收物品的人物':'点选上方的'+targetLabel(aim)+'目标'
      return '<div class="aimPrompt" role="status">'+icon('准星')+text+button('battleTarget:cancel','取消')+'</div>'
    }
    const brief=summary(order)
    return '<div class="orderFooter"><div id="roundDraft" aria-live="polite">'+(reply(order)||'<p title="'+esc(brief)+'">'+brief+'</p>')+'</div>'+
      button('battleOpen','行动','aria-haspopup="dialog"','battleFill')+'</div>'
  }
  function page(list){
    if(view.scene!=='fight')return '<div class="battleIdle">'+heading('战况',close())+
      '<p class="empty">眼下没有交战。</p>'+button('scene:fight','试阅雪谷交锋'+icon('next'),'','textLink')+'</div>'
    return '<div class="battlePage">'+content(read(list))+'</div>'
  }
  function content(ctx,aim=''){
    const order=orders(ctx)
    return field(ctx,order,aim)+'<section id="battleOrders" class="battleOrders" aria-label="本轮指令">'+
      composer(ctx,order,aim)+'</section>'
  }
  function toolbar(){
    const options=Object.entries(examples).map(([id,label])=>'<option value="'+id+'"'+
      (id===view.battle?' selected':'')+'>'+label+'</option>').join('')
    return '<div class="battleExamples"><label for="battleExample">战况样例</label>'+
      '<span class="orderSelect"><select id="battleExample" name="battleExample"><option value="" disabled>选择战例</option>'+
      options+'</select>'+icon('down')+'</span></div>'
  }
  const current=()=>read(valley.cast(view.scene,view.local))
  function refresh(ctx,focus,aim=''){
    const node=book.querySelector('.battlePage')
    node.innerHTML=content(ctx,aim)
    const target=focus&&node.querySelector(focus)
    if(target){
      target.focus({preventScroll:true})
      const reveal=aim?node.querySelector('#fieldTeams'):target
      reveal.scrollIntoView({block:'nearest',inline:'nearest'})
    }
  }
  const activeAim=()=>book.querySelector('#fieldTeams')?.dataset.aim
  let resume='',scroll=0,expandedStrategy=false
  function showOrders(focus=''){
    const ctx=current(),order=orders(ctx)
    if(!order)return
    if(desk.open){
      scroll=desk.querySelector('.actionBody').scrollTop
      expandedStrategy=desk.querySelector('details').open
    }
    const paused=order.asker&&choice.reply==='accept',command=order.draft()
    const fallback=order.asker&&!choice.reply?'先选择同意或拒绝停手。':'请先完成本轮选择。'
    desk.innerHTML='<header><h2 id="actionHeading">本轮行动</h2><span>'+ctx.me.name+'</span><small>'+icon('灵气')+num(ctx.me.meters[2])+'</small>'+
      smallButton('orderClose','close','关闭行动')+'</header>'+
      '<div class="actionBody"><div class="actionPlan">'+options(ctx,order,'main')+options(ctx,order,'extra')+strategy(ctx,order)+'</div></div>'+
      '<footer><div>'+reply(order)+'<p role="status">'+(command?esc(command):fallback)+'</p></div>'+
      button('battleFill','填入草稿',command?'':'disabled','battleFill')+'</footer>'
    if(paused){
      desk.querySelector('.actionPlan').inert=true
      for(const el of desk.querySelectorAll('fieldset'))el.disabled=true
    }
    desk.querySelector('details').open=expandedStrategy
    if(!desk.open)desk.showModal()
    const panel=desk.querySelector('.actionBody')
    panel.scrollTop=scroll
    const el=focus&&desk.querySelector('[data-key="'+focus+'"]')
    if(el){
      el.focus({preventScroll:true})
      if(panel.contains(el))el.scrollIntoView({block:'nearest'})
    }
  }
  function returnToDesk(){
    const focus=resume
    resume=''
    refresh(current(),'[data-key="battleOpen"]')
    if(focus)showOrders(focus)
  }
  function cancelTarget(){
    if(!activeAim())return false
    returnToDesk()
    return true
  }
  function navigateTargets(e){
    if(!activeAim()||!e.target.closest('.fieldUnit'))return false
    const list=[...book.querySelectorAll('.fieldUnit:enabled')]
    const i=list.indexOf(e.target)
    const next={ArrowDown:i+1,ArrowUp:i-1,ArrowRight:i+1,ArrowLeft:i-1,Home:0,End:list.length-1}
    if(!Object.hasOwn(next,e.key))return false
    list[(next[e.key]+list.length)%list.length].focus()
    e.preventDefault()
    return true
  }
  function assignTarget(ctx,key,id){
    if(choice.reply==='accept'||!targetOf(orders(ctx),key)?.targets?.some(u=>u.id===id))return
    choice[key==='goal'?'goalTarget':key]=id
    returnToDesk()
  }
  function chooseTarget(key){
    const ctx=current(),a=targetOf(orders(ctx),key)
    if(!a?.selected||a.targets.length<2)return
    resume='battleTarget:'+key
    scroll=desk.querySelector('.actionBody').scrollTop
    expandedStrategy=desk.querySelector('details').open
    desk.close()
    refresh(ctx,'.fieldUnit[aria-pressed=true]',key)
  }
  function activate(action,arg){
    if(view.scene!=='fight'||view.world!=='战况')return
    const ctx=current(),aim=activeAim()
    if(action==='battleUnit')return aim?assignTarget(ctx,aim,arg):inspectUnit(ctx,arg)
    if(action==='battleTarget')return cancelTarget()
    if(action==='battleReply'){
      choice.reply=arg
      refresh(ctx,'[data-key="battleReply:'+arg+'"]')
    }
    if(action==='battleOpen'){
      const start=arg&&battleGear(ctx.me).find(g=>g.slot===arg&&g.item.攻击动作.近身)
      if(start)choice.weapon=start.id
      scroll=0
      expandedStrategy=!!(choice.goal||choice.block||choice.rounds>1)
      showOrders()
      if(start)pickMove('main',orders(ctx).main)
    }
  }
  function updatePlan(field,value){
    const proposed={...choice,[field]:value}
    if(field==='mode'){proposed.technique='';proposed.weapon=''}
    const next=battleCommands(current(),proposed)
    const key=field==='extra'?'extra':'main',entry=next[key]
    if(field==='extra'&&entry.group||field==='main'&&value==='assist'||field==='mode'&&!entry.weapon&&entry.mode!=='破阵'){
      return pickMove(key,entry)
    }
    if(field==='main'&&entry.mode&&entry.mode!==choice.mode){
      proposed.mode=entry.mode
      proposed.technique=''
    }
    choice=proposed
    showOrders('orderChoice:'+field+':'+value)
  }
  desk.addEventListener('click',event=>{
    event.stopPropagation()
    const btn=event.target.closest('button[data-key]')
    if(!btn)return
    const [action,arg,value]=btn.dataset.key.split(':')
    if(btn.getAttribute('aria-disabled')==='true'){
      const note=btn.closest('fieldset').querySelector('.orderNote')
      note.textContent=btn.title
      note.classList.add('unavailable')
      return
    }
    if(action==='orderClose')desk.close()
    if(action==='orderChoice')updatePlan(arg,value)
    if(action==='battlePick')pickMove(arg,orders(current())[arg])
    if(action==='battleTarget')chooseTarget(arg)
    if(action==='battleReply'){
      choice.reply=arg
      showOrders(btn.dataset.key)
    }
    if(action==='battleFill'){
      const command=orders(current())?.draft()
      if(!command)return
      desk.close()
      refresh(current())
      if(fillActionDraft(command,lastDraft))lastDraft=command
    }
  })
  desk.addEventListener('change',event=>{
    const {name,value}=event.target
    if(!['part','slot','purpose','control','block','goal','rounds'].includes(name))return
    choice[name]=name==='rounds'?Number(value):value
    showOrders()
    desk.querySelector('[name="'+name+'"]')?.focus({preventScroll:true})
  })
  desk.addEventListener('close',()=>{
    if(desk.open||activeAim())return
    desk.replaceChildren()
    if(view.world==='战况'&&view.scene==='fight'&&book.querySelector('.battlePage')){
      const refocus=document.activeElement?.dataset.key==='battleOpen'
      refresh(current(),refocus?'[data-key="battleOpen"]':'')
    }
  })
  let picker=null
  function openPanel(title,meta,content,mode='picker'){
    dialog.dataset.panel=mode
    dialog.innerHTML='<header><h2 id="battleTitle">'+title+'</h2><small>'+meta+'</small>'+
      smallButton('battleClose','close','关闭')+'</header>'+content
    dialog.showModal()
  }
  const pageSize=12
  function pickMove(key,entry){
    const {list,group:groupName,mode,weapons,weapon}=entry
    if(!list?.length)return
    const rows=list.map((a,index)=>({a,index,text:[a.label,a.category,a.note,a.search].filter(Boolean).join(' ').toLocaleLowerCase()}))
    const categories=[...new Set(list.map(a=>a.category).filter(Boolean))]
    // 普攻留在首位。只排展示行，筛选、分页和回填仍用同一条功法的原索引。
    if(['tech','assist','array'].includes(groupName))rows.sort((x,y)=>y.a.level-x.a.level)
    const previous=groupName==='tech'?(choice.mode===mode?choice.technique:null):
      key==='main'?(choice.main==='assist'?choice.assist:null):choice.extra===entry.id?choice.extraId:null
    picker={rows,key,entry,previous,filter:'全部',page:0}
    const filters=categories.length>1?'<div class="battleFilters">'+['全部',...categories].map(k=>
      button('battleFilter:'+esc(k),esc(k),isOn(k==='全部'))).join('')+'</div>':''
    const gear=weapons?'<label class="battleGear">出招装备'+dropdown('battleWeapon','进攻装备',
      weapons.map(w=>[w.id,w.slot?esc(w.slot+' · '+w.label+' · '+w.motion):w.label]),weapon.id)+'</label>':''
    const pages=list.length>pageSize?'<footer class="battlePages">'+
      smallButton('battlePage:prev','prev','上一页')+
      '<label>第 <input type="number" min="1" value="1" inputmode="numeric" aria-label="跳转页码" name="battleJump"> / <span></span> 页</label>'+
      smallButton('battlePage:next','right','下一页')+'</footer>':''
    openPanel(weapons?'装备与功法':titles[groupName],mode||(key==='main'?'主动作':'额外动作'),gear+
      '<div class="battleFind"><label class="search">'+icon('search')+'<input type="search" name="battleSearch" autocomplete="off" spellcheck="false" '+
      'placeholder="搜名称、五行或效果" aria-label="搜索'+titles[groupName]+'"></label><span role="status"></span></div>'+
      filters+'<div class="battleResults'+(list.length>6?' longList':'')+'"></div>'+pages)
    filterMoves(true)
    if(matchMedia('(pointer:fine)').matches)dialog.querySelector('[name=battleSearch]').focus()
  }
  function filterMoves(locate=false){
    const {rows,filter,previous}=picker
    const words=dialog.querySelector('[name=battleSearch]').value.trim().toLocaleLowerCase().split(/\s+/)
    picker.matches=rows.filter(({a,text})=>(filter==='全部'||filter===a.category)&&words.every(w=>text.includes(w)))
    const n=picker.matches.length
    picker.pages=Math.max(1,Math.ceil(n/pageSize))
    dialog.querySelector('[role=status]').textContent='共 '+num(n)+' 项'
    const current=locate?picker.matches.findIndex(({a})=>a.id===previous):-1
    showPage(current<0?0:Math.floor(current/pageSize))
    if(current>=0)dialog.querySelector('.battleOption[aria-pressed=true]')?.scrollIntoView({block:'nearest'})
  }
  function showPage(index,focus=''){
    const {matches,previous,pages}=picker
    picker.page=Math.max(0,Math.min(pages-1,index))
    const start=picker.page*pageSize,results=dialog.querySelector('.battleResults')
    // 图标按页生成，过滤与翻页只操作当前名册，不重建战场。
    results.innerHTML=matches.slice(start,start+pageSize).map(({a,index})=>button('battleChoose:'+index,a.art()+
      '<span><b>'+a.label+'</b>'+(a.benefit?'<span class="aidEffect">'+esc(a.benefit)+'</span>':'')+
      '<small>'+[a.category,a.motion,a.note].filter(Boolean).map(esc).join(' · ')+'</small></span>'+
      (a.disabled?'<em>'+a.disabled+'</em>':a.id===previous?'<em>已选</em>':''),
      isOn(a.id===previous)+(a.disabled?' disabled':''),'battleOption')).join('')||
      '<p class="empty">未找到匹配项。换个词，或清空搜索。</p>'
    results.scrollTop=0
    const pager=dialog.querySelector('.battlePages')
    if(pager){
      const jump=pager.querySelector('input')
      jump.max=pages
      jump.value=picker.page+1
      pager.querySelector('label span').textContent=pages
      pager.querySelector('[data-key="battlePage:prev"]').disabled=!picker.page
      pager.querySelector('[data-key="battlePage:next"]').disabled=picker.page===pages-1
    }
    if(focus){
      const rows=results.querySelectorAll('button:enabled')
      const target=rows[focus==='last'?rows.length-1:0]
      ;(target||dialog.querySelector('[name=battleSearch]')).focus()
    }
  }
  dialog.addEventListener('input',event=>{
    if(event.target.name==='battleSearch'&&!event.isComposing)filterMoves()
  })
  dialog.addEventListener('change',event=>{
    if(event.target.name==='battleWeapon'){
      const weapon=picker.entry.weapons.find(w=>w.id===event.target.value)
      picker.entry.list[0].art=weapon.art
      picker.entry.list[0].motion=weapon.slot?weapon.motion:''
      showPage(picker.page)
    }
    if(event.target.name==='battleJump')showPage(Math.trunc(+event.target.value)-1)
  })
  dialog.addEventListener('keydown',event=>{
    if(!picker||event.isComposing||event.altKey||event.ctrlKey||event.metaKey)return
    if(event.target.name==='battleWeapon')return
    if(event.target.name==='battleJump'){
      if(event.key==='Enter'){event.preventDefault();showPage(Math.trunc(+event.target.value)-1,'first')}
      return
    }
    const input=dialog.querySelector('[name=battleSearch]')
    const entries=[...dialog.querySelectorAll('.battleOption:enabled')]
    if(['PageDown','PageUp'].includes(event.key)){
      event.preventDefault()
      showPage(picker.page+(event.key==='PageDown'?1:-1),'first')
      return
    }
    if(event.target===input){
      if(event.key==='ArrowDown'||event.key==='Enter'){
        event.preventDefault()
        if(event.key==='ArrowDown')entries[0]?.focus()
        else entries[0]?.click()
      }
      return
    }
    const i=entries.indexOf(event.target)
    if(i<0)return
    if(!['ArrowDown','ArrowUp','Home','End'].includes(event.key))return
    event.preventDefault()
    if(event.key==='ArrowDown'&&i===entries.length-1&&picker.page+1<picker.pages)return showPage(picker.page+1,'first')
    if(event.key==='ArrowUp'&&!i&&picker.page)return showPage(picker.page-1,'last')
    const next={ArrowDown:Math.min(entries.length-1,i+1),ArrowUp:i-1,Home:0,End:entries.length-1}
    ;(entries[next[event.key]]||input).focus()
  })
  dialog.addEventListener('close',()=>{
    if(!dialog.open){picker=null;dialog.replaceChildren()}
  })
  dialog.addEventListener('click',event=>{
    const btn=event.target.closest('button')
    if(!btn)return
    const [action,arg]=btn.dataset.key.split(':')
    if(action==='visit'){dialog.close();return}
    event.stopPropagation()
    if(action==='history'||action==='front'){
      const card=btn.closest('.turning')
      turnFace(card,action==='history',action==='history'?'front':'history',!!event.target.closest('.byline i'))
      return
    }
    if(action==='battleClose')dialog.close()
    if(action==='battleFilter'){
      picker.filter=arg
      for(const el of dialog.querySelectorAll('.battleFilters button'))el.setAttribute('aria-pressed',el===btn)
      filterMoves()
    }
    if(action==='battlePage')showPage(picker.page+(arg==='next'?1:-1))
    if(action==='battleChoose'){
      const {key,entry}=picker
      const selected=entry.list[Number(arg)]
      if(!selected||selected.disabled)return
      choice[key]=entry.id
      if(entry.group==='tech'){
        choice.mode=entry.mode
        choice.weapon=dialog.querySelector('[name=battleWeapon]')?.value||''
        choice.technique=selected.id
        if(entry.part)choice.part=entry.part
      }else if(key==='main')choice.assist=selected.id
      else choice.extraId=selected.id
      dialog.close()
      showOrders('battlePick:'+key)
      if(entry.id==='assist')chooseTarget('target')
    }
    if(action==='battleAim'){
      const id=dialog.dataset.unit
      dialog.close()
      assignTarget(current(),arg,id)
    }
  })
  return {page,toolbar,exampleId,activate,cancelTarget,navigateTargets,reset(){choice={...defaults};resume=''}}
})()
