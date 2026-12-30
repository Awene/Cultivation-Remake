// S5 本地试验。只让有限的数据字段进入地志和名册，不注册游戏代码、挂钩或授权。
import {projectWorld} from './workshop-world.mjs'
import {标准 as canonical} from '../inventory/generate.mjs'
import {sha256} from '../../extension/cultivation-remake/src/release-context.mjs'
import {checkReferences} from '../../extension/cultivation-remake/src/save-codec.mjs'

const digest=value=>sha256(new TextEncoder().encode(canonical(value)))
const id=/^[a-z][a-z0-9-]{0,47}$/
const keys=(o,allowed)=>{
  if (!o || Object.getPrototypeOf(o)!==Object.prototype || Object.keys(o).some(k=>!allowed.includes(k)))
    throw Error('未授权字段或数据格式')
}
function plain(x,clear=false) {
  if(typeof x!=='string'||x.length>500||(!clear&&!x.trim())||/[<>\u0000-\u001f]|\{\{|\}\}|javascript:/i.test(x))
    throw Error('必须是普通资料文本')
  return x
}
const compare=(a,b)=>a.id===b.id?0:a.id<b.id?-1:1
const sets=['places','persons','landmarks','patches','successors']
function order(packages) {
  const byId=new Map(),out=[],active=new Set()
  if(!Array.isArray(packages)||packages.length>64)throw Error('作品数异常')
  for(const p of packages) {
    keys(p,['id','version','requires',...sets])
    if(!id.test(plain(p.id))||['official','constructor','prototype'].includes(p.id)||
        !/^\d+\.\d+\.\d+$/.test(plain(p.version))||byId.has(p.id))throw Error('作品重名、保留名或版本不明')
    for(const k of ['requires',...sets])if(k in p && (!Array.isArray(p[k])||p[k].length>128))throw Error('作品列表无效')
    byId.set(p.id,p)
  }
  function visit(p) {
    if(active.has(p.id))throw Error('前置循环')
    if(out.includes(p))return
    active.add(p.id)
    const seen=new Set()
    for(const d of [...(p.requires??[])].sort(compare)) {
      keys(d,['id','version'])
      const dep=byId.get(d.id)
      if(!dep||dep.version!==d.version||seen.has(d.id))throw Error('缺少精确前置或重复声明')
      seen.add(d.id)
      visit(dep)
    }
    active.delete(p.id)
    out.push(p)
  }
  for(const p of [...packages].sort(compare))visit(p)
  return out
}

export async function resolveWorkshop(base,packages=[],choices={}) {
  const sorted=order(structuredClone(packages)),origins={},fields=new Map(),locks=[]
  const persons=new Map(),places=new Map(),landmarks=[],ids=new Set([...base.rawGraph.nodes,...base.npcCatalog].map(x=>x.id))
  const references=(p,target)=>target.startsWith(p.id+':') || p.requires?.some(d=>target.startsWith(d.id+':'))
  for(const p of sorted){
    locks.push({id:p.id,version:p.version,sha256:await digest(p)})
    for(const [type,registry,allowed] of [
      ['places',places,['id','name','from','brief']],
      ['persons',persons,['id','name','home','role','manner','summary']]
    ])for(const row of p[type]??[]){
      keys(row,allowed)
      for(const k of allowed)plain(row[k])
      if(!row.id.startsWith(p.id+':')||!id.test(row.id.slice(p.id.length+1))||ids.has(row.id))throw Error('对象身份重复或越界')
      if(['__proto__','prototype','constructor'].includes(row.name))throw Error('保留名称')
      const where=type==='persons'?row.home:row.from
      if(where.includes(':')&&!references(p,where))throw Error('未声明地点前置')
      ids.add(row.id)
      registry.set(row.id,{...row})
      origins[row.id]=p.id
    }
    for (const item of p.landmarks??[]) {
      keys(item,['id','home','name','desc','inside','order'])
      for(const k of ['id','home','name','desc'])plain(item[k])
      if(!item.id.startsWith(p.id+':')||!id.test(item.id.slice(p.id.length+1))||ids.has(item.id)||
        item.home.includes(':')&&!references(p,item.home))throw Error('地标编号或归属无效')
      const {inside=true,order=10}=item
      if(typeof inside!=='boolean'||!Number.isSafeInteger(order)||order<0)throw Error('地标可见性或顺序无效')
      ids.add(item.id)
      landmarks.push({...item,inside,order})
      origins[item.id]=p.id
    }
    function write(target,key,value) {
      const path=target+'.'+key
      const list=fields.get(path)??[]
      if (list.some(x=>x.author===p.id))throw Error('同一作品重复修改字段')
      list.push({author:p.id,target,key,value})
      fields.set(path,list)
    }
    for(const patch of p.patches??[]) {
      keys(patch,['id','manner','summary'])
      if(!persons.has(patch.id)||!references(p,patch.id))throw Error('未声明目标或目标不存在')
      for(const key of ['manner','summary'])if(Object.hasOwn(patch,key))write(patch.id,key,plain(patch[key],true))
    }
    for(const change of p.successors??[]) {
      keys(change,['id','next'])
      const old=persons.get(change.id),next=persons.get(change.next)
      if(!old||!next||!references(p,change.id)||!references(p,change.next)||old.id===next.id||
          old.name===next.name||old.role!==next.role||old.home!==next.home)throw Error('接任身份或职位不匹配')
      write(old.id,'successor',next.id)
    }
  }
  keys(choices,[...fields.keys()])
  const replaced=new Set()
  for(const [path,writes] of fields) {
    const explicit=choices[path]
    const winner=explicit?writes.find(v=>v.author===explicit):new Set(writes.map(v=>v.value)).size===1?writes[0]:null
    if(!winner)throw Error('字段冲突，请明确选择 '+path)
    const {author,target,key,value}=winner
    if(key==='successor'){
      if(replaced.has(value))throw Error('接任循环')
      replaced.add(target)
    } else persons.get(target)[key]=value
    origins[path]=author
  }
  const live=[...persons.values()].filter(x=>!replaced.has(x.id))
  const projection={persons:live,places:[...places.values()]}
  const data=projectWorld(base,projection)
  for(const {id,name,desc,home,inside} of landmarks.sort((a,b)=>a.order-b.order||compare(a,b))) {
    const node=data.loreDomains.flatMap(d=>d.nodes).find(n=>n.id===home)
    if(!node?.public)throw Error('地标缺少所属节点')
    const list=node.public.landmarks??=[]
    if(list.some(x=>x.id===id||x.name===name))throw Error('地标冲突')
    list.push({id,name,desc,visibility:inside?'inside':'outside'})
  }
  const lock={base:await digest(base),format:1,packages:locks,choices:structuredClone(choices)}
  return {data,lock,id:await digest(lock),origins,sources:sorted,...projection}
}

// 仅试验资料的本地归档。导入先重新解析，再与候选里的锁逐项对应。
export async function reopenWorkshop(base,packages,save) {
  const state=save.作品
  if(!state?.lock)throw Error('缺少本局组合依据')
  const view=await resolveWorkshop(base,packages,state.lock.choices)
  if(view.id!==state.id || canonical(view.lock)!==canonical(state.lock))throw Error('缺少原版本或组合不匹配')
  checkReferences(save)
  return view
}

export function inspectSwitch(save,from,to) {
  const ids=new Set([...to.persons,...to.places].map(x=>x.id))
  const removed=[...from.places,...from.persons].map(x=>x.id).filter(id=>!ids.has(id))
  return {removed,evacuate:removed.includes(save.地点.节点),
    activities:(save.作品?.activities??[]).filter(a=>a.requires.some(id=>removed.includes(id))).map(a=>a.ticket),
    inventory:Object.values(save.人物).filter(p=>removed.includes(p.人物ID)).map(p=>p.人物ID)}
}

// 只切换已确认的副本。缺失作品不等同于主动停用。保留原人物及私人持有，不将它们授予接任者。
export function switchContent(save,from,to,{confirmed=false,pending=false,safeNode}={}) {
  if(!confirmed||pending||from.lock.base!==to.lock.base)throw Error('需在已确认的相同底版上切换')
  const next=structuredClone(save)
  const state=next.作品??={id:from.id,archive:{},activities:[],payments:{}}
  if(state.id!==from.id)throw Error('当前组合已变化')
  const enabled=new Set(to.persons.map(x=>x.id)),old=new Map(from.persons.map(x=>[x.id,x]))
  const locations=new Set(to.data.rawGraph.nodes.map(x=>x.id))
  for(const [name,p] of Object.entries(next.人物)){
    if(!old.has(p.人物ID)||enabled.has(p.人物ID))continue
    state.archive[p.人物ID]={name,p}
    delete next.人物[name]
    if(next.presentNpcIds)next.presentNpcIds=next.presentNpcIds.filter(id=>id!==p.人物ID)
  }
  for(const x of to.persons) {
    const saved=state.archive[x.id]
    if(saved) {
      if(Object.hasOwn(next.人物,saved.name))throw Error('旧姓名仍被占用')
      next.人物[saved.name]=saved.p
      delete state.archive[x.id]
    }
    const instance=Object.values(next.人物).find(p=>p.人物ID===x.id)
    // 模板上次提供的做派可以更新，人物已经改变的字段和明确清空不被冲掉。
    if(instance && old.has(x.id) && instance.npc信息.性格===old.get(x.id).manner)
      instance.npc信息.性格=x.manner
  }
  if(!locations.has(next.地点.节点)) {
    const safe=to.data.rawGraph.nodes.find(n=>n.id===safeNode&&!n.hidden)
    if(!safe)throw Error('无法确认同界安全落点')
    state.evacuated=next.地点
    const domain=to.data.rawGraph.domains.find(d=>d.id===safe.domainId)
    next.地点={世界:next.地点.世界,地域:domain?.code?domain.code+' · '+domain.name:safe.domain,节点:safe.id,节点名:safe.name,具体地点:safe.name}
  }
  for(const a of state.activities){
    const available=a.requires.every(id=>enabled.has(id)||locations.has(id))
    if(!available && a.status==='active')a.status='paused'
    else if(available && a.status==='paused')a.status='review'
  }
  state.id=to.id
  state.lock=structuredClone(to.lock)
  checkReferences(next)
  return next
}

// 合成行程与支付在同一份副本上提交。重试认领原凭据，不补扣船费。
export function bookCrossing(save,view,{id:ticket,actor,place,fee}) {
  if(typeof ticket!=='string'||!id.test(ticket)||Object.hasOwn(Object.prototype,ticket)||!Number.isSafeInteger(fee)||fee<0||!view.persons.some(p=>p.id===actor&&p.home===place))
    throw Error('行程无效')
  const next=structuredClone(save),s=next.作品,h=next.人物[next.玩家名??'沈青舟'].持有
  if(s?.id!==view.id)throw Error('所选组合不符')
  const prior=s.payments[ticket]
  if(prior){
    if(prior.actor!==actor||prior.place!==place||prior.fee!==fee)throw Error('凭据冲突')
    return next
  }
  if(h.灵石<fee)throw Error('灵石不足')
  h.灵石-=fee
  s.payments[ticket]={actor,place,fee}
  s.activities.push({ticket,status:'active',requires:[actor,place]})
  return next
}
