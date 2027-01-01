// 只在已核验的末楼候选副本上计算。对外的 plan 不含人物、持有或档案副本。
import { hashText } from '../lib/settlement/mvu-commit.mjs'
import { 战外读数 } from '../lib/growth/clock.mjs'
import { slotId } from './folio.mjs'
import { checkReferences } from './save-codec.mjs'

const kinds={item:'物品',equip:'装备',puppet:'傀儡',beast:'灵兽',npc:'人物'}
const has=(o,k)=>Object.hasOwn(o??{},k)
const validId=x=>typeof x==='string' && x.trim()===x && x!=='' && !(x in Object.prototype) && x!=='prototype'
const positive=n=>Number.isSafeInteger(n)&&n>0
const fail=message=>{throw Error(message)}
const entries=o=>Object.entries(o??{})

function normalize(t){
  if(!t || typeof t!=='object' || Array.isArray(t) || typeof t.kind!=='string' || !has(kinds,t.kind) ||
     !validId(t.id) || Object.keys(t).some(k=>!['kind','ownerId','id','quantity','all'].includes(k)))
    fail('请按人物 ID 或持有实例重新选择。')
  const {kind,id,ownerId}=t
  if(kind==='npc'){
    if(id==='player')fail('不能删除主角。')
    if(ownerId!==undefined&&ownerId!=='player'&&ownerId!==id)fail('人物与所属对象不符。')
  }else if(ownerId!=='player')fail('只能删除主角本人持有的物品、装备和伙伴。')
  if(kind==='item'){
    if(t.all===true&&!has(t,'quantity'))return {kind,ownerId,id,all:true}
    if(positive(t.quantity)&&(!has(t,'all')||t.all===false))return {kind,ownerId,id,quantity:t.quantity}
    fail('普通物品请指定正整数数量或明确整组删除。')
  }
  if(has(t,'quantity')||has(t,'all'))fail('人物、装备和伙伴按实例删除，请勿填写数量。')
  return {kind,ownerId:ownerId??'player',id}
}

// 委托按出资人 ID、交物实例或货样约定，不能靠同名、同称号猜人。
function checkQuests(save,t,name,remaining){
  for(const [title,q] of entries(save.历练)){
    const linked=t.kind==='npc'
      ? q.人物ID===t.id||(!q.人物ID&&q.委托方===name)
      : q.交物?.some(x=>x.类别===kinds[t.kind]&&x.编号===t.id&&remaining<x.数量)
    if(linked)fail('未结委托「'+title+'」仍需这项人物或交物，请先处理委托。')
  }
}

function removePerson(save,t,row,defs){
  const {id}=t,hero=save.玩家名??'沈青舟'
  const found=entries(save.人物).filter(([,p])=>p.人物ID===id)
  if(found.length!==1 || found[0][0]===hero || !found[0][1].npc信息)fail('人物已变化，或不能删除主角。')
  const [key,p]=found[0],info=p.npc信息
  row.name=info.称呼||(id==='npc_enemy_li'?'绿衫修士':p.姓名??key)
  checkQuests(save,t,key)
  if(save.天地灵宝?.受蛊人===id)fail('问心蛊已结契，不能删除受蛊人。')
  if(p.本源ID||p.离体本源||Object.values(p.持有.装备).some(x=>x.本源ID))
    fail('人物仍有器灵本源绑定，不能安全删除。')
  if(info.同行 || info.同行中 || save.在途 && save.presentNpcIds?.includes(id) ||
     [save.同行,save.在途?.同行,save.同行人物].some(x=>x&&references(x,id)))
    fail('人物正在同行，请先结束同行。')
  const away=info.离场?.状态==='离场'?info.离场:null,task=away?.优先事务
  if(task&&!(away.累计秒?.[task.活动]>=task.时长秒))fail('人物仍有未完成的离场事务，请待约定时间结束。')
  if(save.联络?.在途?.人物ID===id || away?.联络?.约期日 && !away.联络.已履约)
    fail('人物仍有在途联络或待履行的约定。')
  if(save.presentNpcIds?.includes(id)){
    save.presentNpcIds=save.presentNpcIds.filter(x=>x!==id)
    row.unbind.push('移出在场名单')
  }
  if(save.联络?.上轮)save.联络.上轮=save.联络.上轮.filter(x=>x.人物ID!==id)
  for(const other of Object.values(save.人物)){
    const n=other.npc信息
    if(n?.离场结识?.some(x=>x.id===id)){
      n.离场结识=n.离场结识.filter(x=>x.id!==id)
      row.unbind.push('解除离场结识')
    }
    if(n?.结识来历?.人物ID===id)delete n.结识来历
    for(const x of n?.离场?.遭遇?.最近??[])if(x.人物ID===id)delete x.人物ID
  }
  for(const k of Object.keys(p.持有.物品))defs.物品库.add(k)
  for(const x of Object.values(p.持有.装备))defs.物品库.add(x.物品ID)
  for(const k of p.持有.功法)defs.功法库.add(k)
  for(const table of [p.持有.傀儡,p.持有.灵兽])
    for(const u of Object.values(table??{}))for(const k of u.技能??[])defs.功法库.add(k)
  delete save.人物[key]
  // 名册由本局维护。只记录模式，不记录已删姓名、ID、生死或人物模板。
  if((!save.玩家名||save.开局.雪谷同行)&&['npc_fj_04_002','npc_enemy_li'].includes(id))
    save.人物表模式='本局'
  row.risks.push('人物当前资料、随身持有和现行关系一并删除。旧正文和剧情记忆保留，重遇时可能与历史不一致。')
}

function removeHolding(save,t,row,defs){
  const p=save.人物[save.玩家名??'沈青舟'],{kind,id}=t
  const type=kinds[kind],table=p.持有[type]
  if(!has(table,id))fail('该持有实例不存在或已经改变。')
  const x=table[id]
  if(kind==='item'){
    if(!positive(x))fail('物品库存无效。')
    row.name=save.物品库[id]?.名称??id
    row.before=x
    row.quantity=t.all?x:t.quantity
    if(row.quantity>x)fail('删除数量超过现有库存。')
    row.after=x-row.quantity
    checkQuests(save,t,null,row.after)
    if(row.after){table[id]=row.after;return}
    defs.物品库.add(id)
  }else if(kind==='equip'){
    if(!x || (x.来源??'正式')!=='正式')fail('不能删除临时或非正式装备。')
    if(x.本源ID)fail('装备已绑定器灵本源，请先解除绑定。')
    checkQuests(save,t,null,0)
    row.name=save.物品库[x.物品ID]?.名称??id
    const slots=p.战斗配装?.装备栏
    for(const [slot,v] of entries(slots))if(slotId(v)===id){
      delete slots[slot]
      row.unbind.push('卸下'+slot)
    }
    defs.物品库.add(x.物品ID)
  }else{
    row.name=p.本局校录?.伙伴?.[type]?.[id]?.称呼??id
    if(p.出战配置?.类别===type&&p.出战配置.名称===id){
      delete p.出战配置
      row.unbind.push('解除'+type+'出战配置')
    }
    for(const k of x.技能??[])defs.功法库.add(k)
    if(x.数量>1)row.risks.push('该实例包含整个集群，删除后全部移除。')
  }
  delete table[id]
  const notes=['item','equip'].includes(kind)?p.本局校录:p.本局校录?.伙伴
  if(has(notes?.[type],id))delete notes[type][id]
}

// 未知字段保守保留。只看本次触及、由生成器编号的候选内定义，包括表键、复合引用与展示。
function references(value,id){
  if(typeof value==='string')return value.includes(id)
  if(!value || typeof value!=='object')return false
  return entries(value).some(([k,v])=>k.includes(id)||references(v,id))
}
function prune(save,defs,panels,sourceData){
  const candidates=new Map(),generated=new Map()
  for(const [table,ids] of entries(defs))for(const id of ids){
    if(!has(save[table],id))continue
    const dynamic=table==='物品库'?/^(?:物品|制造)\/[1-9]\d*$/:/^制造\/机巧\/[1-9]\d*$/
    // 随机人物和离场结识的初装、功法使用人物生成器的独立编号。目录、预设和姓名前缀均不推断。
    const prefix=id.match(/^npc_(?:new|enc)_[a-f0-9]{16}\//)?.[0]
    if(prefix){
      if(!generated.has(prefix))generated.set(prefix,[])
      generated.get(prefix).push(id)
    }
    if(dynamic.test(id)||prefix)candidates.set(id,table)
  }
  if(!candidates.size)return
  // 批量也只遍历一遍。除候选定义自身的表键外，所有键与值都可能构成引用。
  function retain(text){
    for(const id of text.match(/(?:物品|制造(?:\/机巧)?)\/[1-9]\d*/g)??[])candidates.delete(id)
    if(generated.size)for(const prefix of text.match(/npc_(?:new|enc)_[a-f0-9]{16}\//g)??[])
      for(const id of generated.get(prefix)??[])if(text.includes(id))candidates.delete(id)
  }
  function scan(value,table){
    if(!candidates.size)return
    if(typeof value==='string')return retain(value)
    if(!value||typeof value!=='object')return
    for(const [k,v] of entries(value)){
      if(!table||candidates.get(k)!==table)retain(k)
      scan(v)
    }
  }
  for(const [field,v] of entries(save)){
    retain(field)
    scan(v,field)
  }
  scan(panels)
  // 同编号的官方资料也保留。资料包是只读输入，绝不参与清理。
  if(sourceData&&candidates.size)retain(JSON.stringify(sourceData))
  for(const [id,table] of candidates)delete save[table][id]
}

export function planFolioDelete(input,targets,{chatId,meta,sourceData,panels=[],slotToken}){
  const save=structuredClone(input),rows=[],blockers=[],seen=new Set()
  const defs={物品库:new Set(),功法库:new Set()}
  if(save.战况)blockers.push('战斗尚未结束，不能删除。')
  if(!Array.isArray(targets)||!targets.length)blockers.push('请先选择要删除的对象。')
  else for(const target of targets){
    try{
      const t=normalize(target),key=JSON.stringify([t.kind,t.id])
      if(seen.has(key))fail('同一实例不能重复选择，请合并数量。')
      seen.add(key)
      const row={...t,before:1,quantity:1,after:0,unbind:[],risks:[]}
      if(t.kind==='npc')removePerson(save,t,row,defs)
      else removeHolding(save,t,row,defs)
      row.label=row.name
      rows.push(row)
    }catch(e){blockers.push(e.message)}
  }
  const ok=!blockers.length
  if(ok){
    prune(save,defs,[panels,meta.panels,meta.memoryDelta],sourceData)
    checkReferences(save)
    if(rows.some(t=>t.kind==='equip'))战外读数(save,save.玩家名??'沈青舟')()
  }
  const unbind=rows.flatMap(r=>r.unbind.map(x=>r.name+' · '+x))
  const risks=[...new Set(rows.flatMap(r=>r.risks))]
  const planHash=ok?hashText(JSON.stringify([chatId,meta.floor,meta.swipe,meta.candidateId??slotToken,meta.revision,meta.commitVersion,meta.bindingHash,meta.statHash,rows,
    ...Object.keys(defs).map(k=>[...defs[k]].filter(id=>!has(save[k],id)))])):null
  return {plan:{ok,canDelete:ok,planHash,targets:rows,entries:rows,unbind,risks,blockers},save:ok?save:null}
}

// 旧开发档只改原有字段，不把解包时借用的模板写回。
export function projectLegacyDeletion(save,changed){
  const projected={...save,人物:{...save.人物}}
  for(const key of Object.keys(save.人物)){
    if(!has(changed.人物,key)){delete projected.人物[key];continue}
    projected.人物[key]=Object.fromEntries(Object.keys(save.人物[key]).filter(k=>has(changed.人物[key],k))
      .map(k=>[k,changed.人物[key][k]]))
  }
  for(const k of ['物品库','功法库'])projected[k]=Object.fromEntries(entries(save[k]).filter(([id])=>has(changed[k],id)))
  for(const k of ['presentNpcIds','人物表模式','联络'])if(has(changed,k))projected[k]=changed[k]
  return projected
}
