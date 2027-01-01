import { 取灵根, 灵根品阶 } from '../lib/growth/retraining.mjs'
import { 五行表 } from '../lib/equipment/essence.mjs'
import { 人物根基参数 } from '../lib/character/talent.mjs'
import { 大境界 } from '../lib/balance/prices.mjs'
import { createNpcRegistry, findNpc, installNpc } from '../lib/npc/registry.mjs'
import { 调整器灵 } from '../lib/character/spirits.mjs'

const id={type:'string',minLength:1,description:'player 或本轮在场人物 ID'}
const label={type:'string',minLength:1,maxLength:40}
const labels={type:'array',items:label,minItems:1,uniqueItems:true}
function facts(description,properties,required) {
  const quote={type:'string',minLength:2,maxLength:320,description:'包含当事人和确定结果的连续主线原句'}
  return {type:'array',description,items:{type:'object',additionalProperties:false,
    properties:{id,quote,...properties},required:['id','quote',...required]}}
}
export const storyFactSchemas={
  rootTests:facts('仅未检测凡人首次确认。无灵根用空数组。变异须指明原属五行。',{
    elements:{type:'array',maxItems:5,uniqueItems:true,items:{type:'string',enum:五行表}},mutation:label
  },['elements']),
  identityChanges:facts('身份职务正式变更。add 与 remove 逐字摘录称谓。一人合为一项。',{add:labels,remove:labels},[]),
  spiritBirths:facts('仅正文首次诞生并命名的器灵。id 指持有者，equipmentId 指正式装备实例。L 沿用人物生成器，未写境界省略。',{
    name:label,equipmentId:{type:'string',minLength:1},L:人物根基参数.L
  },['name','equipmentId'])
}
export const storyFactInstructions=[
  '灵根、身份、器灵仅核实本轮主线已发生的事实。quote 用含本人姓名或称呼（玩家可用“你”）及结果的连续原文。推测、否定、冒称、传闻、未完成的任命不录。不得据此补算本轮行动。',
  'rootTests 仅限未检测凡人。列明五行，不重复。无灵根填 []，单灵根变异另填 mutation。identityChanges 仅增删身份和职务原词，不授予任何数值、物品、权限。',
  '新器灵只有在原文明示了装备名、器灵名和诞生事实时才填 spiritBirths。已有绑定不重复提交，不能追补本轮参战或离体。'
]

function gear(save,p,prose) {
  const list=[]
  for (const [key,item] of Object.entries(p.持有?.装备??{})) {
    const name=save.物品库?.[item.物品ID]?.名称
    if (name && prose.includes(name) && !item.本源ID && (item.来源??'正式')==='正式') list.push([key,name])
  }
  return list
}
export function factContext(save,entries,prose,debuts,ids) {
  const rows=[]
  for (const id of new Set(['player',...ids])) {
    const draft=debuts.find(d=>d.id===id)
    const p=id==='player'?save.人物[save.玩家名??'沈青舟']:findNpc(save,id)??draft?.人物
    if (!p) continue
    const role=entries.get(id)?.role
    const equipment=gear(draft && !findNpc(save,id)?draft:save,p,prose)
    const roles=p.身份??(role?[role]:[])
    if (p.灵根?.品阶==='未检测' || roles.length || equipment.length)
      rows.push([id,p.灵根?.品阶,roles,equipment])
  }
  return rows.length ? ['可核对的原值 [人物ID,灵根,身份,正文提及的未绑定装备[实例ID,名称]] '+JSON.stringify(rows)] : []
}

function testRoot(p,{elements,mutation,quote}) {
  if (p.修炼进度.大境界!=='凡人' || p.灵根?.品阶!=='未检测') throw Error('仅能确认未检测凡人的灵根一次')
  const n=elements.length
  const tier=灵根品阶[n]
  const stated=灵根品阶.filter(k=>quote.includes(k))
  if (!quote.includes('灵根') || stated.some(k=>k!==tier) || /尚未检测|未测出|无法确认|并非|并无定论|不确定/.test(quote))
    throw Error('灵根结果与引文不符或尚未确认')
  const none=/无灵根|没有(?:任何)?灵根|并无灵根|毫无灵根/.test(quote)
  if (n && none) throw Error('原文确认无灵根')
  if (n && /(?:没有|并无|不是|未有|不具备|测不出|未检出|绝无)[^。！？，]{0,10}灵根/.test(quote))
    throw Error('不能把否定的灵根当作检测结果')
  if (!n) {
    if (mutation || !none) throw Error('原句须明确无灵根')
    return {品阶:tier,五行:['无']}
  }
  if (mutation!==undefined && (n!==1 || !validLabel(mutation,quote))) throw Error('仅单灵根可记原文中的变异名')
  const named=quote.match(/((?:混沌|[金木水火土])(?:[、和与]?(?:混沌|[金木水火土]))*)(?:系|属性)?(?:单|双|三|四|五)?灵根/)?.[1]
  if (named && 五行表.some(x=>named.includes(x) && !elements.includes(x))) throw Error('灵根五行与原文不符')
  if (n===5 && elements.includes('混沌')) throw Error('五灵根须金木水火土俱全')
  if (!(n===5 && /五灵根|五行俱全/.test(quote)) && !elements.every(x=>quote.includes(x)))
    throw Error('灵根五行须见于原句')
  return 取灵根({品阶:tier,五行:elements,...(mutation && {变异名:mutation})})
}

const validLabel=(s,quote)=>s.trim()===s && !/[<>\r\n]/.test(s) && quote.includes(s)
function changeRoles(p,role,{add=[],remove=[],quote}) {
  if (add.length && /冒充|自称|假扮|假冒|伪装|谎称|将来|候选/.test(quote)) throw Error('身份尚未确认')
  const ended=/卸任|辞去|辞任|不再担任|不再是|卸下|辞退|免去|撤去|褫夺|罢免|开除|逐出|辞掉|被革|革去|除名|废去|丧失|失去|解除|退出|辞官|退任|让位|交还|交出|撤销/
  if (remove.length && !ended.test(quote)) throw Error('引文须明确身份或职务已经解除')
  for (const s of add) {
    const lead=quote.slice(0,quote.lastIndexOf(s)).split(/[，。！？、]/).at(-1)
    if (ended.test(lead) || /不是|没有|不曾|未获|不得|无法|未任/.test(lead)) throw Error('引文没有确认授予该身份')
  }
  const roles=new Set(p.身份??(role?[role]:[]))
  if (!(add.length+remove.length) || ![...add,...remove].every(s=>validLabel(s,quote)))
    throw Error('身份变动须逐项提供原文中的称谓')
  for (const s of remove) if (!roles.delete(s)) throw Error('未持有该身份 '+s)
  for (const s of add) {
    if (roles.has(s) || remove.includes(s)) throw Error('身份重复或相互矛盾 '+s)
    roles.add(s)
  }
  p.身份=[...roles]
}

// 只在完整核验后的提交副本上执行。重试使用同一生成种子，不污染第一步的候选人物或战斗。
export function settleStoryFacts(save,proposal,{prose,entries,catalog,seed,dead,outfit}) {
  const here=new Set([...save.presentNpcIds,...(proposal.presenceReviews??[]).filter(r=>r.status==='离场' && !r.atStart).map(r=>r.id)])
  const seen=new Set()
  function person(key,row) {
    const {id,quote}=row
    const p=id==='player'?save.人物[save.玩家名??'沈青舟']:here.has(id) && findNpc(save,id)
    if (!p || dead(p)) throw Error('请核对存活且在场的人物 ID '+id)
    const name=id==='player'?(save.玩家名??'沈青舟'):entries.get(id)?.name??p.姓名
    const aliases=id==='player'?[name,'你','我']:[name,p.npc信息.称呼]
    if (!quote.trim() || /[<>]/.test(quote) || !prose.includes(quote) || !aliases.some(n=>n && quote.includes(n)))
      throw Error('须引用本轮主线中含当事人的连续原文 '+id)
    // 引文只取后半句也不能把明显的假设或否定当作结果。
    const start=prose.indexOf(quote)
    const lead=prose.slice(Math.max(0,start-160),start).split(/[。！？\n]/).at(-1)
    if (/如果|假如|要是|倘若|或许|可能会|希望|并未|还未|尚未|未曾|没能|传闻|听说|据说|似乎|并非|未能|尚无|是不是|是否|不曾|(?:没有|不会|未|不可能)(?:诞生|生出|成为|测出|觉醒)|[?？]/.test(lead+quote))
      throw Error('请只录入正文中已经确认的事实')
    if (key!=='spiritBirths' && seen.has(key+id)) throw Error('同一人物每类事实只填一次')
    seen.add(key+id)
    return {p,name}
  }
  for (const row of proposal.rootTests??[]) {
    const {p}=person('rootTests',row)
    p.灵根=testRoot(p,row)
  }
  for (const row of proposal.identityChanges??[]) {
    const {p}=person('identityChanges',row)
    changeRoles(p,entries.get(row.id)?.role,row)
  }
  if (!proposal.spiritBirths?.length) return
  const registry=createNpcRegistry({catalog,save,seed,dead,outfit})
  for (const row of proposal.spiritBirths) {
    const {p,name:holder}=person('spiritBirths',row)
    const {name,equipmentId,L=1,quote}=row
    const mentioned=gear(save,p,quote)
    const item=mentioned.find(([k])=>k===equipmentId)
    if (!validLabel(name,quote) || !item || mentioned.filter(([,n])=>n===item[1]).length!==1 ||
        (row.id!=='player' && !save.presentNpcIds.includes(row.id)) ||
        !/器灵|剑灵|刀灵|化灵|生灵智/.test(quote) || !/诞生|初生|生出|孕育|凝成|化灵|苏醒|觉醒|唤醒|生灵智/.test(quote))
      throw Error('请核对器灵诞生原文、名称和未绑定的正式装备实例')
    if (L!==1 && !quote.includes(大境界[Math.floor(L)])) throw Error('器灵境界须有原文依据，不明时省略 L')
    const {id}=registry.execute('prepare_character',{create:{姓名:name,L,种族:'物化生灵',原身:'器灵',生平:[]}},save)
    const draft=registry.drafts.get(id)
    if (!draft || Object.hasOwn(save.人物,name)) throw Error('器灵必须是新人物')
    installNpc(save,draft)
    调整器灵({器灵:name,操作:'绑定',持有者:holder,装备ID:equipmentId},{存档:save})
    save.人物[name].npc信息.称呼=name
    save.presentNpcIds.push(id)
  }
}
