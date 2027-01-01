import { 加时, 时间戳, 时刻文本 } from '../growth/clock.mjs'
import { queryContact } from './contact.mjs'
import { timeBudget } from './time-budget.mjs'
import { gatherPeriod } from './livelihood.mjs'

const day=86400
const channels={
  神识传音:/神识传音|传音入密/,
  万里传音符: /(?<!十万里)(?:传音符|传讯符)/, 十万里传音符:/十万里传[音讯]符/,
  配对传讯玉简: /配对|成对|一对|各执|一人一枚/, 青鸟信驿:/青鸟信驿|青鸟驿/,
  亲访:/亲自|拜访|登门|赴约|来找|会合|相见|碰面|赶来|寻你/
}
export const contactSchema={
  type:'object',additionalProperties:false,required:['channel','quote'],
  description:'仅分别时明确约好且可用的渠道。须能互相感知、有符和印记、持有配对玉简、办妥驿递或明确赴约。没有约定就省略。',
  properties:{
    channel:{type:'string',enum:Object.keys(channels)},
    quote:{type:'string',description:'主线连续原句，包含实际约定、渠道、异地地名及已明确的天数。'},
    nodeId:{type:'string',description:'约定投递节点。默认分别处，不填猜测的去向。'},
    localLi:{type:'number',minimum:0,description:'只允许引文明示的同节点间距，单位里。'},
    days:{type:'integer',minimum:1,maximum:36500,description:'仅明确约好几日后发出回信或本人到访时填。普通联系方式省略。'}
  }
}

function numeral(n){
  const digits='零一二三四五六七八九'
  if(!Number.isInteger(n) || n>99999999) return ''
  if(n<10) return digits[n]
  const [unit,value]=[['万',10000],['千',1000],['百',100],['十',10]].find(([,v])=>n>=v)
  const rest=n%value
  return (n<20?'':numeral(Math.floor(n/value)))+unit+
    (rest?(rest<value/10?'零':'')+(rest>=10 && rest<20?'一':'')+numeral(rest):'')
}
function quotedNumber(quote,n,unit) {
  const x=quote.replace(/两/g,'二').replace(/,/g,'')
  return [String(n),numeral(n)].some(v=>v && new RegExp('(?<![0-9.零一二三四五六七八九十百千万])'+v.replace('.','\\.')+'\\s*'+unit).test(x))
}

// 只把已经核实的联系条件存入这段离场记录。已知收取处和人物实时位置是两件事。
export function departureContact(p,location,task,raw,world,evidence) {
  if(raw===undefined) return {task}
  const {channel,quote,nodeId=location?.节点,localLi,days}=raw??{}
  if(!location?.节点 || location.世界!=='凡界' || typeof channel!=='string' || !Object.hasOwn(channels,channel) ||
      Object.keys(raw).some(k=>!Object.hasOwn(contactSchema.properties,k)) ||
      !evidence(quote) || !channels[channel].test(quote) ||
      /未配对|没有配对|不能传讯|无法传讯|灵讯隔绝|封讯|拒绝赴约/.test(quote) ||
      (channel==='配对传讯玉简' && !/玉简/.test(quote)) ||
      (channel==='神识传音' && !/能感知|可感知|感应得到|互相感应/.test(quote)))
    throw Error('联络约定须有对应渠道和本轮分别时的主线原句，不能用切镜或人物关系代替')
  if(days!==undefined && (!Number.isInteger(days) || days<1 || days>36500 || !quotedNumber(quote,days,'[日天](?:之)?后')))
    throw Error('约定天数须有主线原句，未定日期请省略 days')
  if(localLi!==undefined && (!Number.isFinite(localLi) || localLi<0 || !quotedNumber(quote,localLi,'里')))
    throw Error('同地间距须有明确里数')
  const visit=channel==='亲访',post=channel==='青鸟信驿'
  const same=nodeId===location.节点
  const q=queryContact(world,{fromNodeId:location.节点,toNodeId:nodeId,realm:p.修炼进度.大境界,
    purpose:visit?'本人到场':'口信',paired:channel==='配对传讯玉简',localLi},{via:channel})
  if(!same && !quote.includes(q.目标)) throw Error('异地收取处须有约定的公开地点名称')
  if(!visit && !post && q.建议!==channel) throw Error('约定渠道超距、间距未知或在此地不可用，不能替换为更高级符信')
  if(task?.活动==='赶路' && !visit) throw Error('行踪未定时不能用出发点试算传讯')
  const seconds=visit ? q.本人赶路.耗时秒??day : post ? (q.驿路估计日数??1)*day : q.耗时秒
  if(visit){
    if(!days || q.建议!=='亲自赶来' || (task && (task.活动!=='赶路'||task.时长秒<seconds)))
      throw Error('亲访须有明确约期、可通行路线且不与离场事务冲突')
    if(!same) task??={活动:'赶路',时长秒:seconds,依据:quote.trim()}
  }
  const link={渠道:channel,节点:nodeId,耗时秒:seconds,依据:quote.trim(),
    ...(same && !post && visit && {具体地点:location.具体地点}),...(days && {约期日:days})}
  return {task,link}
}

const incidentKinds={
  损寿:['求助',5],负伤:['报平安',4],耽搁:['告知延误',4],新仇敌:['提醒避险',4],
  耗物:['求助',3],耗灵:['报平安',3],收徒:['报喜',2],交友:['分享近况',1]
}
// 用离场时钟自己的工时曲线找完成时刻，不能把养伤和绕路也算入工作。
function reached(r,key,amount,since) {
  if(!(r.累计秒?.[key]>=amount)) return Infinity
  const start=时间戳(r.离场时间)
  let a=since>start?since-start:0,b=时间戳(r.结算至)-start
  if(a>0 && timeBudget(r,a)[key]>=amount) return -Infinity
  while(a<b){
    const mid=a+Math.floor((b-a)/2)
    if(timeBudget(r,mid)[key]>=amount) b=mid
    else a=mid+1
  }
  return start+a
}

function motive(p,r,begin,now) {
  const rows=[]
  function add(at,what,why,rank){
    if(at>begin && at<=now && now-at<=30*day) rows.push({at,what,why,rank})
  }
  for(const x of r.遭遇?.最近??[]){
    const kind=incidentKinds[x.类型]
    if(kind) add(时间戳(x.时间),kind[0],x.事由,kind[1])
  }
  for(const x of r.收益?.突破??[]) add(时间戳(x.时间),'报喜','已突破至'+x.至,3)
  const task=r.优先事务,material=r.收益?.素材
  if(task && task.活动!=='赶路') {
    add(reached(r,task.活动,task.时长秒,begin),'邀约',task.活动+'的预定时段结束，可以询问是否有空一叙。',2)
  }
  if(material?.数量 && p.持有?.物品?.[material.物品ID]>0) {
    const first=r.起算秒.采集游历+gatherPeriod(material.单价,p.修炼进度.大境界)
    add(reached(r,'采集游历',first,begin),'主动相助','已采到'+material.名称+'，可询问是否需要。尚未送出。',2)
  }
  return rows.sort((a,b)=>b.rank-a.rank || b.at-a.at)[0]
}

function canReach(save,x){
  return !save.在途 && save.地点?.世界==='凡界' && x.节点===save.地点.节点 &&
    (!x.具体地点 || x.具体地点===save.地点.具体地点)
}
function note(p,r,link,when,what,why,promised=false){
  return {人物ID:p.人物ID,分别:r.离场时间,渠道:link.渠道,节点:link.节点,
    ...(link.具体地点 && {具体地点:link.具体地点}),动机:what,事由:why,送抵:when,...(promised && {履约:true})}
}
const sameAbsence=(msg,r)=>r?.状态==='离场' && 时间戳(msg.分别)===时间戳(r.离场时间)

// 在规划交接后的副本试算。先决定发往哪里，最后才核对主角能否接到。普通消息全局最多一件在途。
export function planOutreach(save,{start,plan,dead,world}) {
  const history=save.联络??{},now=时间戳(save.时间),begin=时间戳(start.time)
  const excluded=new Set([...start.present,...start.contacts,...start.battle,...(plan.scene?.presentNpcIds??[]),
    ...(plan.refs?.characters??[]).map(x=>x.id)])
  const blocked=!!save.战况 || !!save.在途 || dead(save.人物[save.玩家名??'沈青舟'])
  const ready=!history.上次 || (now-时间戳(history.上次)>=10*day && history.间隔回合>=4)
  const offers=[],pool=[],people=new Map()
  for(const [name,p] of Object.entries(save.人物)){
    const id=p.人物ID,info=p.npc信息,r=info?.离场
    if(!id || r?.状态!=='离场' || dead(p) || excluded.has(id)) continue
    const place=r.最后确认地点,link=r.联络
    if(!place?.节点 || place.世界!=='凡界' || !world.graph.nodeById.has(place.节点) ||
      world.graph.nodeById.get(place.节点).hidden || world.lore.pack.nodes[place.节点]?.hidden) continue
    const label=info.称呼||name
    people.set(id,{r,label})
    if(link?.约期日 && !link.已履约){
      const visit=link.渠道==='亲访'
      const elapsed=visit?Math.max(link.约期日*day,link.耗时秒):link.约期日*day+link.耗时秒
      const travel=visit && link.节点!==place.节点 ? reached(r,'赶路',link.耗时秒)-时间戳(r.离场时间) : 0
      if(!Number.isFinite(travel)) continue
      const when=加时(r.离场时间,Math.max(elapsed,travel))
      if(!blocked && 时间戳(when)<=now && canReach(save,link))
        offers.push({...note(p,r,link,when,visit?'如约来访':'如约回信',link.依据,true),称呼:label})
      continue
    }
    if(!ready || now<=begin || r.优先事务?.活动==='赶路' || link?.渠道==='亲访') continue
    const affinity=info.好感度??0
    const familiar=info.道侣 || affinity>=40 || (affinity>=0 && /师徒|师父|师尊|弟子|结义|挚友/.test(info.关系))
    if(!familiar) continue
    const last=info.上次主动联系 ? 时间戳(info.上次主动联系) : -Infinity
    const reason=motive(p,r,begin,now)
    if(!reason || reason.at-last<30*day || (history.上次 && reason.at-时间戳(history.上次)<10*day)) continue
    // 没有约好的通信渠道，只能亲往上次确切分别处寻访，不自动知道主角去了哪里。
    if(!link && !place.具体地点) continue
    const route=link??{渠道:'亲访',节点:place.节点,具体地点:place.具体地点,耗时秒:day}
    const when=加时(r.离场时间,reason.at-时间戳(r.离场时间)+route.耗时秒)
    const msg=note(p,r,route,when,reason.what,reason.why)
    if(时间戳(when)<=now && !canReach(save,msg)) continue
    pool.push({msg,rank:reason.rank,last,at:reason.at})
  }
  let pending=history.在途
  if(pending && (!sameAbsence(pending,people.get(pending.人物ID)?.r) ||
      now-时间戳(pending.送抵)>30*day)) pending=undefined
  if(!pending && ready && !offers.length){
    pool.sort((a,b)=>b.rank-a.rank || a.last-b.last || b.at-a.at || a.msg.人物ID.localeCompare(b.msg.人物ID))
    pending=pool[0]?.msg
  }
  if(pending && 时间戳(pending.送抵)<=now && !blocked){
    if(!offers.length && ready && canReach(save,pending))
      offers.push({...pending,称呼:people.get(pending.人物ID).label})
    pending=undefined
  }
  return {offers,pending}
}

export function outreachInstructions({offers},save) {
  if(!offers.length) return []
  return [
    '【本轮主线末尾的来讯与来访】写完全部主线文字和面板，最后逐行照抄以下标签，替换其中的短讯。最后一条结束后只能接切镜或全文结束标记。',
    '传音、符信和玉简可写短讯。书信只写待领取的通知。来访写到候见或留言，主角的回应留给玩家。',
    ...offers.map(x=>{
      const p=Object.values(save.人物).find(p=>p.人物ID===x.人物ID)
      return JSON.stringify({称呼:x.称呼,方式:x.渠道,最早送抵:时刻文本(x.送抵),
        意图:x.动机,依据:x.事由,性格:p?.npc信息.性格,关系:p?.npc信息.关系})+
        '\n<contact id="'+x.人物ID+'">此处写40至100字纯文本短讯</contact>'
    })
  ]
}

// 主线保留可读的实际来讯，去掉协议标签。卡片或 MVU 无需再存一份信件正文。
export function takeDeliveries(text,{offers}) {
  const pos=text.search(/<contact\b/i)
  if(pos<0) return {text,delivered:[]}
  const main=text.slice(0,pos).trimEnd(),tail=text.slice(pos)
  const rows=new Map(),seen=new Set()
  const pattern=/<contact\b([^>]*)>([\s\S]*?)<\/contact\s*>\s*/iy
  while(pattern.lastIndex<tail.length){
    const match=pattern.exec(tail)
    if(!match || /<contact\b/i.test(match[2])) return {text:main,delivered:[]}
    const [,attrs,body]=match
    const id=attrs.trim().match(/^id\s*=\s*(["'])([^"']+)\1$/i)?.[2]
    const x=offers.find(o=>o.人物ID===id)
    if(!x) continue
    if(seen.has(id)) rows.delete(id)
    else if(body.trim() && body.trim()!=='此处写40至100字纯文本短讯' && body.length<=600 && !/[<>]/.test(body))
      rows.set(id,'【'+x.称呼+' · '+x.渠道+'】'+body.trim().replace(/[\r\n]+/g,' '))
    seen.add(id)
  }
  return {text:[main,...rows.values()].join('\n\n').trim(),delivered:offers.filter(x=>rows.has(x.人物ID))}
}

export function settleOutreach(save,{pending},delivered) {
  const last=save.联络,history={}
  const people=new Map(Object.values(save.人物).map(p=>[p.人物ID,p.npc信息]))
  if(last?.上次){
    history.上次=last.上次
    history.间隔回合=Math.min(4,last.间隔回合+1)
  }
  if(pending && sameAbsence(pending,people.get(pending.人物ID)?.离场)) history.在途=pending
  for(const x of delivered){
    const info=people.get(x.人物ID)
    if(!sameAbsence(x,info?.离场)) throw Error('来讯或候见不改变在场状态，请核对主线实际相见的依据')
    if(x.履约) info.离场.联络.已履约=true
    else {
      info.上次主动联系={...save.时间}
      history.上次={...save.时间}
      history.间隔回合=0
    }
    history.上轮??=[]
    history.上轮.push({人物ID:x.人物ID,称呼:x.称呼,渠道:x.渠道})
  }
  // 顶层 stat_data 合并写入。清空时显式覆盖旧对象，避免把已经送达的在途消息再次带入。
  if(last || Object.keys(history).length) save.联络=history
}

export function previousContacts(save,story){
  if(!save.联络?.上轮?.length) return []
  return ['=== 上轮实际收到的来讯或候见通知。未自动读信、同意或重逢，按玩家行动处理。 ===',
    ...save.联络.上轮.map(x=>{
      const prefix='【'+x.称呼+' · '+x.渠道+'】'
      const i=story.indexOf(prefix)
      return x.人物ID+' '+(i<0?prefix:story.slice(i,i+640).split('\n')[0])
    })]
}
