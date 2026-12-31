// 对照 lib/combat/tools.mjs 的指令与 round.mjs 的 attack / castSupport。
// 试阅只组织草稿，出招装备和功法分开选取。费用为标价，真实支付与改令由引擎处理。
// 只展示当轮缺口，不预扣资源或把标称恢复量算作实回。
function battleRecovery(pick,u){
  const key=pick?.recovery
  if(!key||!u)return null
  if(key==='气血'&&u.conditions?.some(s=>s.name==='禁疗'))return {blocked:true}
  const pair=key==='气血'?u.meters?.slice(0,2):u.meters?.slice(2,4)
  if(!Number.isFinite(pair?.[0])||!Number.isFinite(pair[1])||pair[1]<=0)return null
  const loss=Math.max(0,pair[1]-pair[0])
  return {loss,label:loss?'缺'+key+' '+num(loss):key+'已满'}
}
// 槽位用于说明穿在哪里，真正指定出招时用实例 ID。穿戴件默认只能点名，不能代替未选择的武器。
function battleGear(me){
  const slots=me.战斗配装?.装备栏
  return me.gear.flatMap(([slot,name,,,integrity,item])=>{
    const binding=slots?.[slot]
    const id=slots?(typeof binding==='string'?binding:binding?.装备ID??binding?.名称):item?.id
    if(!id||!name||!item?.攻击动作||integrity===0||slot.startsWith('饰品')||
      binding?.进攻设置==='禁止使用'||(item.id&&id!==item.id)||(item.大境界&&study.rankLock(me,item)))return []
    const held=slot==='武器一'||slot==='武器二'
    const auto=(binding?.进攻设置??(held?'自动使用':'指定使用'))==='自动使用'
    return [{id,slot,held,auto,label:name,raw:item.名称||name,item,integrity,art:()=>RemakeIcons.icon(item,{kind:'装备'})}]
  })
}
function battleCommands(ctx,choice){
  const {me,held,units,pet,阵法,类型}=ctx
  const own=units.find(u=>u.id===me.id)
  if(!own||own.离场||me.meters[0]<=0)return null
  const quote=name=>'「'+name+'」'
  const unit=t=>quote(t.rawName??t.name)
  const active=units.filter(u=>!u.离场&&u.meters?.[0]!==0)
  const enemies=active.filter(u=>u.阵营!==own.阵营)
  const friends=active.filter(u=>u.阵营===own.阵营)
  const fields=阵法.filter(f=>f.阵营!==own.阵营&&f.active!==false)
  const inArray=阵法.find(f=>f.active!==false&&f.owners.includes(me.id))
  const arts={近身:[],御物:[],咒术:[],神识:[],幻术:[],辅助:[],阵法:[],演出:[]}
  const charge=me.conditions?.find(s=>s.name==='蓄力')?.layers||0
  // 主动辅助按施术时的效果辨认，不从题名推测疗效，也不把触发式回血当作可选招式。
  function supportEffect(e){
    if(e.驱散){
      const {状态,等级,层数}=e.驱散
      return (状态==='控制'?'解除控制':等级+'驱散')+(层数==='全部'?'全部层数':' '+num(层数)+' 层')
    }
    for(const k of ['恢复气血','恢复灵气','获得护盾','获得蓄力']){
      if(e[k])return k+' '+num(e[k])+(k==='获得蓄力'?' 层':'')
    }
  }
  for(const [,name,,,a] of me.moves){
    if(!a)continue
    const story=a.类型==='幻术'&&!a.特殊效果?.length
    const kind=story?'演出':a.类型==='咒法'?'咒术':a.类型
    if(!Object.hasOwn(arts,kind)||study.rankLock(me,a))continue
    const [pool,cost]=a.消耗?.split(': ')??[]
    const insufficient=pool==='灵气'&&+cost>me.meters[2]||pool==='气血'&&+cost>=me.meters[0]
    const disabled=insufficient?'资源不足':a.消耗蓄力>charge?'蓄力不足':''
    const fee=study.fee(a)
    const detail=[a.品质&&a.品质+'品',a.大境界,fee,a.消耗蓄力?'耗蓄力 '+a.消耗蓄力:''].filter(Boolean)
    const effects=a.特殊效果||[]
    const benefit=kind==='辅助'?effects.map(supportEffect).filter(Boolean).join(' · '):
      story?'叙事幻术':kind==='幻术'?effects.filter(e=>e.触发==='命中后'&&typeof e.施加状态==='string').map(e=>e.施加状态+' '+e.层数+' 层').join(' · '):''
    const recovery=kind!=='辅助'?'':effects.some(e=>e.恢复气血)?'气血':effects.some(e=>e.恢复灵气)?'灵气':''
    const alias=recovery==='气血'?'回血 加血 治疗':recovery==='灵气'?'回灵':''
    arts[kind].push({id:a.id,label:name,raw:a.名称||name,story,category:story?'叙事幻术':a.五行,level:study.realmIndex(a.大境界),note:detail.join(' · '),
      benefit,recovery,search:[a.类型,a.描述,benefit,alias,...(a.词条||[])].filter(Boolean).join(' '),disabled,fee,
      art:()=>RemakeIcons.icon(a,{kind:'功法'})})
  }
  const usable=(list,id)=>list.find(a=>a.id===id&&!a.disabled)||list.find(a=>!a.disabled)
  const equipment={近身:[],御物:[]}
  for(const g of battleGear(me)){
    for(const mode of ['近身','御物']){
      const motion=g.item.攻击动作[mode]
      if(motion?.trim())equipment[mode].push({...g,motion})
    }
  }
  equipment.近身.push({id:'徒手',label:'徒手',motion:'徒手近身',art:()=>icon('战况')})
  // 与 advance_battle 的两栏枚举一一对应。托管表示省略这一栏，与显式跳过分开。
  const states=new Set(me.conditions?.map(s=>s.name))
  const controls=['失能','眩晕','冻结','沉默','封灵','嘲讽','缴械','疯狂','迷惑','恐惧'].filter(k=>states.has(k))
  const frozen=states.has('眩晕')||states.has('冻结')
  const intent=(id,label,targets,say,locked='')=>({id,label,targets,say,locked:locked||(targets&&!targets.length?'没有可选目标':'')})
  const equipmentSlots=u=>u.slots||u.gear?.filter(g=>g[1]&&g[4]>0).map(g=>[g[0],g[1]])||[]
  const attack=(id,label)=>{
    const methods=['近身','御物','咒术','神识','幻术','破阵'].map(m=>{
      let locked=''
      if(m==='破阵')locked=id!=='attack'?'仅普通攻击可破阵':fields.length?'':'敌方没有在场阵法'
      else if(id==='sunder'&&['幻术','神识'].includes(m))locked='破甲限近身、御物或咒术'
      else if(id==='trade'&&m==='幻术')locked='以伤换伤须选择伤害招式'
      else if(m==='御物'&&!equipment.御物.length)locked='没有能御物出招的装备'
      else if(!equipment[m]&&!arts[m].length)locked='未学可用于战斗的'+m+'功法'
      else if(m==='咒术'&&states.has('沉默'))locked='沉默中，须先挣脱'
      else if(m==='御物'&&states.has('缴械'))locked='缴械中，只可徒手近身'
      return {id:m,label:m,locked}
    })
    const mode=methods.find(m=>!m.locked&&m.id===choice.mode)?.id||'近身'
    const disarmed=states.has('缴械')&&mode==='近身'
    const weapons=disarmed?equipment.近身.slice(-1):equipment[mode]
    const weapon=weapons&&(weapons.find(w=>w.id===choice.weapon)||weapons.find(w=>w.auto)||
      weapons.find(w=>w.id==='徒手')||weapons[0])
    const list=disarmed?[]:arts[mode]?.slice()||[]
    if(weapon)list.unshift({id:'',label:'普通攻击',level:Infinity,motion:weapon.slot?weapon.motion:'',note:'不附加功法',art:weapon.art})
    const pick=usable(list,choice.technique)
    const part=id==='precise'?(mode==='神识'?'头部':choice.part):''
    const targets=id==='sunder'?enemies.filter(u=>equipmentSlots(u).length):
      mode==='破阵'?fields:id==='attack'&&mode!=='幻术'?enemies.concat(fields):enemies
    const slots=id==='sunder'?equipmentSlots(targets.find(u=>u.id===choice.target)||targets[0]||{}):[]
    const slot=slots.find(s=>s[0]===choice.slot)||slots[0]
    function say(t){
      if(mode==='破阵')return '破除'+unit(t)
      let grip=''
      if(weapon?.id==='徒手')grip='徒手'
      else if(weapon){
        const name=quote(weapon.raw)
        if(weapon.held){
          const duplicate=weapons.some(w=>w.id!==weapon.id&&w.raw===weapon.raw)
          grip=(mode==='御物'?'御使':'手持')+name+(duplicate?'（'+weapon.slot+'）':'')
        }else{
          grip=(mode==='御物'?'御使':'用')+weapon.slot+'装备'+name+'（'+weapon.motion+'）'
        }
      }
      const gear=grip+(grip&&weapon.id!=='徒手'?'，':'')
      const method=pick?.id?'以'+mode+'功法'+quote(pick.raw):mode==='御物'?'':mode
      const goal=(t.mana?'阵法':'')+unit(t)+(part?'的'+part:'')
      if(slot)return gear+method+'破甲，尝试'+choice.purpose+goal+'的'+slot[0]+quote(slot[1])
      if(id==='trade'){
        const move=pick?.id?'施展'+mode+'功法'+quote(pick.raw):mode==='御物'?'攻击':'近身攻击'
        return '与'+unit(t)+'以伤换伤，'+gear+move
      }
      const purpose=id==='hold'?'留手，':''
      return purpose+gear+method+(part?'精准攻击':'攻击')+goal
    }
    const locked=id==='sunder'&&!slots.length?'没有可定位的敌方装备':''
    return {...intent(id,label,targets,say,locked),methods,mode,part,slots,slot,weapons,weapon,list,pick,group:'tech'}
  }
  const assist=usable(arts.辅助,choice.assist)
  const help=assist?.recovery==='气血'?friends.filter(t=>t.kind!=='傀儡'):friends
  const other=friends.filter(u=>u.id!==me.id)
  const control=controls.includes(choice.control)?choice.control:controls[0]
  const primaries=[attack('attack','攻击'),attack('precise','精准'),attack('hold','留手'),attack('sunder','破甲'),
    intent('disturb','干扰',enemies,t=>'干扰'+unit(t)),
    intent('capture','俘获',enemies,t=>'尝试俘获'+unit(t),类型==='死斗'?'':'切磋不能俘获'),
    intent('guard','保护',other,t=>'保护'+unit(t),''),
    {...intent('assist','辅助',help,t=>'对'+unit(t)+'施展辅助功法'+quote(assist.raw),arts.辅助.length?'':'没有可用的辅助功法'),
      group:'assist',list:arts.辅助,pick:assist},
    intent('break','挣脱',null,()=>'尝试挣脱'+quote(control),controls.length?'':'当前没有可挣脱的控制'),
    attack('trade','以伤换伤'),
    intent('auto','托管',null,()=>'将主动作交给托管'),intent('skip','跳过',null,()=>'跳过主动作')]
  const extras=[]
  function addGroup(id,label,list,targets,describe,empty){
    const pick=usable(list,choice.extraId)
    extras.push({...intent(id,label,targets?.(pick),t=>describe(pick,t),list.length?'':empty),group:id,list,pick})
  }
  const goods=[],cargo=[]
  for(const [i,item] of me.bag.entries()){
    const [kind,name,n,,rank,,ref,effect]=item
    if(!n)continue
    const note=[ref?.五行||ref?.element,rank,'余 '+n+' 份',effect].filter(Boolean).join(' · ')
    const entry={id:'item/'+i,label:name,category:kind,note,art:()=>goodsArt(item)}
    cargo.push(entry)
    const e=ref?.效果||{}
    if(!effect&&!Object.keys(e).length||e.施加状态?.名称==='叙述'||e.突破强度||e.突破门槛||e.修炼速度)continue
    if(!['丹药','符箓','消耗品'].includes(kind)&&ref?.类型!=='消耗品')continue
    const state=e.施加状态?.名称
    goods.push({...entry,damage:e.直接伤害,offensive:e.直接伤害||state&&state!=='霸体',
      heal:e.恢复气血,repair:e.修复结构})
  }
  for(const [slot,name,,,,art] of me.gear)if(name) cargo.push({id:'gear/'+slot,label:name,category:'装备',
    note:slot+' · 已穿戴，传递时卸下',art:()=>RemakeIcons.icon(art||{名称:name},{kind:'装备'})})
  for(const [i,g] of (me.spares||[]).entries())cargo.push({id:'spare/'+i,label:esc(g.名称),category:'装备',
    note:'备用 · '+g.位置,art:()=>RemakeIcons.icon(g,{kind:'装备'})})
  // 无命中特效的幻术按「使用」演出，不混入攻击方式。
  goods.push(...arts.演出)
  addGroup('item','使用',goods,g=>{
    if(g?.story)return null
    if(g?.repair)return active.filter(t=>t.kind==='傀儡'&&t.meters?.[0]<t.meters?.[1])
    const pool=g?.offensive?enemies.concat(friends):friends.concat(enemies)
    return g?.heal?pool.filter(t=>t.kind!=='傀儡'):g?.damage?pool.concat(fields):pool
  },(g,t)=>g.story?'施展幻术'+quote(g.raw):'对'+(t.id===me.id?'自己':unit(t))+'使用'+(g.category==='符箓'?'一张':'一份')+quote(g.label),'没有可在战斗中使用的物品或叙事幻术')
  addGroup('give','传递',cargo,()=>other.concat(enemies).filter(u=>!u.kind&&!u.主人),
    (g,t)=>'将一件'+(g.category==='装备'?'装备':'物品')+quote(g.label)+'传递给'+unit(t),'没有可传递的物品或装备')
  extras.push(intent('gather','聚气',null,()=>'聚气'))
  const partners=[]
  for(const u of held){
    if(u.类别===pet?.kind&&u.name===pet.name||u.health<=0)continue
    const raw=u.id==='su:灵兽:413'?register.current(me.id).data.companion.name:u.名称
    partners.push({id:u.id,label:u.name,raw,category:u.类别,configured:u.出战,
      note:[u.原型,u.rank,u.五行,u.品质&&u.品质+'品',u.数量>1?'共 '+num(u.数量)+(u.类别==='傀儡'?' 具':' 只'):''].filter(Boolean).join(' · '),
      art:()=>escort.thumbnail(u)})
  }
  addGroup('deploy','放出',partners,null,u=>{
    const name=u.category+quote(u.raw)
    return (u.configured?'放出':'指定出战并放出')+name
  },'没有其他可出战的灵兽或傀儡')
  extras.push(intent('return','收回',null,()=>'收回'+pet.kind+unit(pet),pet?'':'没有出战中的伙伴'))
  const available=arts.阵法.filter(a=>!inArray||a.raw===inArray.name&&inArray.mana[0]<inArray.mana[1])
  addGroup('array','结阵',available,null,a=>(inArray?'为阵法补充灵气':阵法.some(f=>f.阵营===own.阵营&&f.name===a.raw)?'加入合阵':'结成')+quote(a.raw),
    inArray?'已经维持其他阵法或阵法灵气已满':'尚未学会阵法')
  extras.push(intent('withdraw','撤阵',null,()=>'退出'+unit(inArray),inArray?'':'未维持阵法'),
    intent('leave','逃跑',null,()=>'尝试逃跑',states.has('疯狂')&&!states.has('恐惧')?'疯狂中不能主动逃跑':''),
    intent('auto','托管',null,()=>'交给托管'),intent('skip','跳过',null,()=>'跳过'))
  for(const a of primaries){
    if(frozen&&a.id!=='skip')a.locked='眩晕或冻结，本轮跳过行动'
    else if(states.has('失能')&&a.id!=='break')a.locked='失能时须先挣脱'
  }
  for(const a of extras){
    if(frozen&&a.id!=='skip')a.locked='眩晕或冻结，本轮跳过行动'
    else if(states.has('恐惧')&&a.id!=='leave')a.locked='恐惧时强制逃跑'
  }
  function select(list,key,target){
    const a=list.find(entry=>entry.id===choice[key]&&!entry.locked)||list.find(entry=>!entry.locked)
    // 先沿用手选对象。首次从攻击切到恢复时优先指向确有缺口的友方。
    const selected=a.targets?.find(t=>t.id===choice[target])||
      (a.pick?.recovery&&a.targets?.find(t=>battleRecovery(a.pick,t)?.loss>0))||a.targets?.[0]
    return {...a,selected}
  }
  const main=select(primaries,'main','target'),extra=select(extras,'extra','recipient')
  const asker=ctx.units.find(u=>u.id===ctx.待回应?.求饶者)
  const goalTargets=choice.goal==='护卫'?other:['击杀','俘获'].includes(choice.goal)?enemies:null
  const goalTarget=goalTargets?.find(t=>t.id===choice.goalTarget)||goalTargets?.[0]
  const goal={targets:goalTargets,selected:goalTarget}
  function draft(){
    if(asker&&!choice.reply)return ''
    if(asker&&choice.reply==='accept')return '我同意'+unit(asker)+'的停手请求。'
    if([main,extra,goal].some(a=>a.targets&&!a.selected||a.group&&!a.pick&&a.mode!=='破阵'))return ''
    const strategy=(choice.goal?'战斗目标改为'+choice.goal+(goalTarget?unit(goalTarget):'')+'。':'')+
      (choice.block?'本轮格挡策略为'+choice.block+'。':'')
    const follow=choice.rounds>1?'此后托管 '+(choice.rounds-1)+' 轮，遇险停下。':''
    return (asker?'我拒绝'+unit(asker)+'的停手请求。':'')+strategy+
      '本轮我'+main.say(main.selected)+'，额外动作'+extra.say(extra.selected)+'。'+follow
  }
  return {primaries,extras,main,extra,asker,controls,control,goal,other,enemies,draft}
}
