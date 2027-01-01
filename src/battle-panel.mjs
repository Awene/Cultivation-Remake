// 回放只取本段开始时的读数和已经在轮报中出现的单位、招式。轮末、判定及实扣沿用原文。
import {人物气血上限} from '../lib/combat/rules.mjs'
import {单位集群} from '../lib/combat/companions.mjs'

function plea(x){
  if(!x?.求饶者)return
  const {求饶者,求饶方,求饶范围}=x
  return {求饶者,求饶方,求饶范围}
}
function reading(body,pool=body.资源池){
  const max=body.结构上限??人物气血上限(body)
  return {hp:Math.max(0,max-(pool.气血损失??0)),max}
}

export function battleReplay(before,state,participants,res,args,hpSummary){
  const teams=[],allies=[],images=new Map(),formations=[]
  const reports=res.逐轮.flatMap(round=>round.战报??[])
  const used=new Map()
  for(const e of reports){
    if(!used.has(e.行动者))used.set(e.行动者,[])
    used.get(e.行动者).push(e.文本||'')
  }
  function remember(actor,def,kind,name=def?.名称){
    if(!name||!used.get(actor)?.some(line=>line.includes(name)))return
    const {名称,类型,形式,子类,品质,五行,五行精华}=def
    const item={kind,名称,类型,形式,子类,品质,五行,五行精华}
    if(images.has(name)&&JSON.stringify(item)!==JSON.stringify(images.get(name)))images.set(name,null)
    else images.set(name,item)
  }
  function unitInfo(name,kind,u){
    for(const key of u?.技能??[])remember(name,before.功法库[key],'功法')
    return {kind,rank:u?.品质,element:u?.成长?.五行,prototypeName:u?.成长?.原型||u?.种族}
  }
  const deployed=new Set()
  for(const {name,id,离场} of participants){
    const team=state.参战[name].阵营
    const base={name,team,离场}
    if(id.startsWith('unit:')){
      const body=state.人物[name],slot=state.出战记录?.[name]
      const wild=state.遭遇记录?.[name]
      const kind=slot?.类别||wild?.类别||body.类别
      const u=slot?before.人物[slot.主人]?.持有?.[kind]?.[slot.原名??name]:before.野生灵兽?.[wild?.名称??name]
      // 野生个体公开品阶与种族。未辨识不从生成记录透露五行。
      const visible=slot?unitInfo(name,kind,u):{kind,rank:u?.品质,prototypeName:u?.种族}
      const member={...base,...reading(body),...visible}
      if(slot?.主人)allies.push({...member,owner:slot.主人})
      else teams.push(member)
      deployed.add(name)
      continue
    }
    const p=before.人物[name],h=p.持有
    const {curHp:hp,maxHp:max}=hpSummary(before,name)
    const face=id==='player'?{hero:true,race:p.种族||'人族'}:id==='npc_enemy_li'?{enemy:true}:id==='npc_fj_04_002'?{race:'人族'}:{}
    teams.push({...base,...face,hp,max,sex:p.性别??(p.体质?.元阴!=null&&p.体质?.元阳==null?'女':'男')})
    for(const key of h.功法??[])remember(name,before.功法库[key],'功法')
    for(const key of Object.keys(h.物品??{}))remember(name,before.物品库[key],'物品')
    for(const item of Object.values(h.装备??{})){
      const weapon=before.物品库[item.物品ID]
      for(const action of Object.values(weapon?.攻击动作??{}))remember(name,weapon,'装备',action)
    }
  }
  for(const {name:owner,team} of teams){
    const p=before.人物[owner],slot=p?.出战配置
    if(!slot)continue
    const {类别:kind,名称:name}=slot
    const u=p.持有[kind]?.[name]
    if(!u||u.数量!==1||deployed.has(name)||!reports.some(e=>e.行动者===owner&&e.放出===name))continue
    const group=单位集群(kind,u,team)
    allies.push({name,team,owner,...reading(group.人物模板,group.资源池),...unitInfo(name,kind,u)})
    deployed.add(name)
  }
  for(const [id,f] of Object.entries(state.阵法??{})){
    const art=before.功法库[f.功法]
    if(!art)continue
    formations.push({id,name:art.名称,team:f.阵营,owners:f.维持者,kind:'阵法',rank:art.品质,element:art.五行,
      mp:f.灵气,max:art.基础数值.灵气容量,active:f.已结阵,toughness:art.基础数值.坚韧度})
  }
  const {结束原因,胜方,求饶方}=res.结局??{}
  return {battleType:state.类型,spectator:!participants.some(p=>p.id==='player'),teams,allies,formations,
    images:Object.fromEntries(images),stopReason:res.停止原因,ended:!!res.结局,
    ending:res.结局?{结束原因,胜方,求饶方}:null,event:args.event,
    previousPending:plea(state.待回应),pending:plea(res.交涉)}
}
