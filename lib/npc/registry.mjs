import { priorLabels } from './evidence.mjs'
import { 体质读数, 重算体质 } from '../character/physique.mjs'
import { 形象参数, 初见线索 } from '../character/presentation.mjs'
import { 生成人物, 人物工具定义 } from '../character/generate.mjs'
import { hashText } from '../settlement/mvu-commit.mjs'
import { 境界名称 } from '../growth/breakthrough.mjs'
import { 时间戳 } from '../growth/clock.mjs'
import { contactEntries, contactLife } from './connections.mjs'

function tool(name, description, properties, required) {
  return {type:'function', function:{name, description, parameters:{type:'object', properties, required, additionalProperties:false}}}
}
const idField = {type:'string', minLength:1}
const previousSchema = {
  type:'object', additionalProperties:false, required:['quote','interaction'],
  description:'玩家继续接触上轮未建档的路人时与 create 同填。只摘录此人已公开的事实，未写的字段省略。',
  properties:{
    quote:{type:'string',description:'上轮正文中包含姓名或称呼的连续原文，须涵盖本次摘录'},
    interaction:{type:'string',description:'本轮玩家对该人采取行动的原话'},
    appearance:{type:'string'}, clothing:{type:'string'}, identity:{type:'string'}, background:{type:'string'}
  }
}

function previousFacts(source, name, prose, input) {
  if (!source || typeof source !== 'object' || Object.keys(source).some(k=>!Object.hasOwn(previousSchema.properties,k)))
    throw Error('上轮路人只能沿用已公开的描写，不能指定数值')
  const {quote,interaction} = source
  if (typeof quote !== 'string' || !quote.includes(name) || !prose.includes(quote))
    throw Error('请引用上轮已选正文中包含该人称呼的原句，未具名时用原称呼作姓名')
  if (typeof interaction !== 'string' || !interaction.trim() || !input.includes(interaction))
    throw Error('请摘录本轮玩家与此人的交互，若只是离开或提及则无需补档')
  const facts = {}
  for (const key of ['appearance','identity','background','clothing']) {
    const value = source[key]
    if (value === undefined || value === '') continue
    if (typeof value !== 'string' || !value.trim() || value.length>600 || /[<>]/.test(value) || !quote.includes(value))
      throw Error('上轮 '+key+' 须逐字摘录自该人物的引文')
    facts[key] = value.trim()
  }
  return facts
}

// 先前正文已写出的衣着沿用至实际配装变化，物品与数值仍由生成器决定。
export function currentClothing(info, equipment) {
  if (info.着装依据 && info.着装依据 === equipment) return info.着装
  return equipment || (info.着装依据 ? '' : info.着装)
}
export const 人物工具集 = [
  tool('search_character', '按姓名、别名、职衔、势力、常驻地或节点 ID 找候选，可单填 nodeId。查询不会触发登场。',
    {query:{type:'string'}, nodeId:idField}, []),
  tool('get_character', '按 ID 查当前分支人物。离场收益、损失和结识关系均已结算，勿重复发放或扣除。主角未必知情，初遇不自动揭露来历。', {id:idField}, ['id']),
  tool('prepare_character', '准备实际出场。已有角色填 id，只有确实全新的人物才填 create，二选一。使用返回的 id 交接。不会写入存档。',
    {id:idField, create:{...人物工具定义.function.parameters,properties:{...人物工具定义.function.parameters.properties,形象:形象参数}}, fromPrevious:previousSchema}, [])
]

export function findNpc(save, id) {
  if (!id) return
  let match
  for (const p of Object.values(save.人物)) {
    if (!p.npc信息 || p.人物ID !== id) continue
    if (match) throw Error('存档人物 ID 重复，无法唯一识别 ' + id)
    match=p
  }
  return match
}

// 人物书中旧体质的外显特征只适用于原身，不能把这些特征直接移植给新体质。
export function currentPublic(entry,p,pub=entry?.layers?.public) {
  const before=entry?.preset?.人物.体质?.名称, now=p?.体质?.名称
  if (!pub || !before || !now || before===now) return pub
  const result={...pub,identity:pub.identity?.replaceAll(before,now)}
  for (const k of ['appearance','appearanceDetails','stylePreference']) {
    if (pub[k]?.includes(before)) result[k]=pub[k].split(/(?<=[。！？])/u).filter(s=>!s.includes(before)).join('')
  }
  return result
}

// 人物书只提供初值。只补缺键，保留玩家清空的文字、null 和已经修改的分支。
export function initPrivateProfile(p,entry) {
  const source=entry?.layers?.nsfw
  if (!source || !p?.人物ID || entry.id!==p.人物ID) return
  function fill(target,key,value) {
    if (!Object.hasOwn(target,key)) {
      target[key]=structuredClone(value)
      return
    }
    const current=target[key]
    if (!current || typeof current!=='object' || Array.isArray(current) ||
        !value || typeof value!=='object' || Array.isArray(value)) return
    for (const [k,v] of Object.entries(value)) fill(current,k,v)
  }
  fill(p,'私密档案',source)
}

function identify(entry,p,物品库,outfit) {
  const {name,id}=entry
  const pub = entry.layers?.public
  p.人物ID = id
  initPrivateProfile(p,entry)
  p.待分配 ??= 0
  p.npc信息 = {
    外貌:pub?.appearance || p.外貌 || '', 着装:outfit({人物:{[name]:p},物品库},name),
    性格:pub?.manner || '', 好感度:0, 道侣:false, 关系:'初见',
    重要性:entry.importance ?? '普通人物', 重要性锁定:false
  }
}

// 用人物 ID 固定本次候选的生成结果。预设从不经过生成器。
function materialize(entry, seed, outfit) {
  const {name, id, mode} = entry
  let bundle
  if (mode === 'preset') {
    if (entry.preset?.人物?.姓名 !== name) throw Error('缺失或错配的定稿预设 ' + id)
    bundle = structuredClone(entry.preset)
    // 定稿锁定词条种类和顺序。只在登场副本内折算当前大境界的强度。
    重算体质(bundle.人物.体质,bundle.人物.修炼进度.大境界)
    for (const key of ['物品','功法']) {
      for (const [ref, override] of Object.entries(bundle.签名覆写?.[key] ?? {})) {
        const def = bundle[key+'库'][ref]
        if (!def) throw Error('签名覆写未找到定义 ' + ref)
        for (const field of ['名称','描述']) if (override[field]) def[field] = override[field]
      }
    }
  } else {
    let state = parseInt(hashText(seed + '/' + id).slice(-8),16)
    bundle = 生成人物(entry.args,{人物ID:id,初见:entry.初见, 随机:() => (state=(Math.imul(state,1664525)+1013904223)>>>0)/2**32})
  }
  const {人物:p,物品库,功法库} = bundle
  identify(entry,p,物品库,outfit)
  const prior = entry.previous
  if (prior) {
    if (prior.appearance) p.npc信息.外貌 = prior.appearance
    if (prior.identity) p.身份 = [...new Set([...(p.身份 ?? []),prior.identity])]
    if (prior.background) p.生平 = [...new Set([...(p.生平 ?? []),prior.background])]
    if (prior.clothing) {
      p.npc信息.着装依据 = p.npc信息.着装
      p.npc信息.着装 = prior.clothing
    }
    p.npc信息.关系 = '初识'
  }
  return {id,name,人物:p,物品库,功法库,...(prior && {previous:prior})}
}

// 重遇时旧货可能已转给他人。相同定义直接引用，异版单列；不覆盖已转手的装备或其定义。
// 只调整新草稿内的引用，原存档、目录预设、历史事件和同名人物均不修改。
function separateDefinitions(draft,save){
  const aliases=new Map()
  for(const table of ['物品库','功法库']){
    const prior=save[table]??{}
    for(const [id,def] of Object.entries(draft[table])){
      if(!Object.hasOwn(prior,id))continue
      if(JSON.stringify(prior[id])===JSON.stringify(def)){
        delete draft[table][id]
        continue
      }
      let i=1,key
      do{key=id+'/重建'+i++}while(Object.hasOwn(prior,key)||Object.hasOwn(draft[table],key))
      aliases.set(id,key)
    }
  }
  if(!aliases.size)return draft
  const rewrite=x=>Array.isArray(x)?x.map(rewrite):x&&typeof x==='object'?
    Object.fromEntries(Object.entries(x).map(([k,v])=>[aliases.get(k)??k,rewrite(v)])):aliases.get(x)??x
  return {...draft,人物:rewrite(draft.人物),物品库:rewrite(draft.物品库),功法库:rewrite(draft.功法库)}
}

export function createNpcRegistry({catalog=[], save, seed, outfit, dead, restored=[],previousProse='',playerInput=''}) {
  const entries = new Map(catalog.map(e => [e.id,e]))
  if (entries.size!==catalog.length) throw Error('人物目录 ID 重复')
  contactEntries(save,entries)
  // 底层物品、交易、着装仍按本局姓名键取值。目录改名后，可用新名检索，不能改写旧档或认领同名人物。
  const seen = new Set()
  for (const [name,p] of Object.entries(save.人物)) {
    const id=p.人物ID
    if (!id || !p.npc信息) continue
    if (seen.has(id)) throw Error('存档人物 ID 重复，无法唯一识别 ' + id)
    seen.add(id)
    const entry=entries.get(id)
    const aliases=new Set([...(entry?.aliases??[]),...priorLabels(p.npc信息)])
    if (entry && entry.name!==name) aliases.add(entry.name)
    const label=p.npc信息.称呼
    if (label && label!==name && label!=='初见之人') aliases.add(label)
    entries.set(id,{...entry,id,name,...(entry&&entry.name!==name&&{catalogName:entry.name}),aliases:[...aliases]})
  }
  for (const p of Object.values(save.人物)) if (p.npc信息) initPrivateProfile(p,entries.get(p.人物ID))
  for (const d of restored) initPrivateProfile(d.人物,entries.get(d.id))
  const drafts = new Map(restored.map(d => [d.id,d]))
  const prepared = new Map()
  function newId(n) {
    if (typeof n!=='string' || !n || n !== n.trim() || /[<>/\r\n]/.test(n) || n in Object.prototype || n === 'prototype') throw Error('请提供合法姓名')
    const id = 'npc_new_' + hashText(seed + '/' + n)
    const known = [...entries.values()].filter(e => e.id !== id && [e.name,e.title,...(e.aliases||[])].includes(n))
    if (known.length) throw Error('已有同名或使用此别名的人物，请核对 ID ' + known.map(e=>e.id).join('、'))
    return id
  }
  // 化形沿用灵兽转出的人物根基。仅补齐首次登场所需字段，待整笔行动成功后再登记。
  function transformed(state,name) {
    const id=newId(name), entry={name,id}, p=state.人物[name]
    if (entries.has(id) || drafts.has(id)) throw Error('此人已经建档或正在准备登场')
    identify(entry,p,state.物品库,outfit)
    p.npc信息.关系='灵兽化形'
    const draft={id,name,人物:structuredClone(p),物品库:{},功法库:{}}
    return {id,register(){
      entries.set(id,entry)
      drafts.set(id,draft)
      prepared.set(name,id)
    }}
  }
  function contactDraft(id,state) {
    const draft=drafts.get(id), origin=entries.get(id)?.origin
    if (draft && origin && !findNpc(state,id)) {
      // 可能先查档，再等待多年才实际相见。首次行动和交接都按当时的游戏时间复核。
      const life=contactLife(origin.row,state.时间,时间戳)
      if (life.年龄>=life.寿命) throw Error('离场结识者已寿尽，不能登场')
      draft.人物.寿元=life
    }
    return draft
  }
  function describe(entry, state, detail) {
    const {id,name,role,title,homeNodeId,faction,mode} = entry
    const p = findNpc(state,id)
    const current = p ?? drafts.get(id)?.人物
    const life=!p && entry.origin && contactLife(entry.origin.row,state.时间,时间戳)
    return {
      id,name,...(p?.npc信息.称呼 && p.npc信息.称呼!==name && {称呼:p.npc信息.称呼}),role:current?.身份 ? current.身份.join('、') : role,title,homeNodeId,faction,mode, 已登场:Boolean(p && !drafts.has(id)),
      重要性:current?.npc信息.重要性 ?? entry.importance ?? '普通人物',
      重要性锁定:!!current?.npc信息.重要性锁定,
      ...(detail && !p && {简述:entry.summary}),
      ...(current && {境界:境界名称(current.修炼进度), 已故:dead(current), 关系:current.npc信息.关系}),
      ...(life && {已故:life.年龄>=life.寿命}),
      ...(current && detail && {外貌:current.npc信息.外貌,
        ...(current.寿元?.外观年龄!=null && {外观年龄:current.寿元.外观年龄,实际年龄:current.寿元.年龄}), 身份:current.身份 ?? (role?[role]:[]), 灵根:current.灵根,
        ...(current.体质 && {体质:体质读数(current.体质)}),
        ...(current.本源ID && {器灵状态:current.离体本源?'离体':'附器'}),
        着装:p ? currentClothing(current.npc信息,outfit(state,name)) : current.npc信息.着装,
        性格:current.npc信息.性格, 生平:current.生平, 公开档案:current.npc信息.公开档案,
        属性:current.属性, 技艺:current.技艺, 资源池:current.资源池})
    }
  }
  function execute(name, {query='',nodeId,id,create,fromPrevious}, state) {
    if (name === 'search_character') {
      const q = query.trim()
      if (!q && !nodeId) throw Error('请提供人物关键词或常驻节点 ID')
      const items = [...entries.values()].filter(e => (!e.origin || q===e.name || q===e.id || findNpc(state,e.id)) &&
        (!nodeId || e.homeNodeId === nodeId) &&
        [e.id,e.name,e.title,e.role,e.faction,e.homeNodeId,e.home,...(e.aliases||[]),...(findNpc(state,e.id)?.身份??[])].some(v=>v?.includes(q)))
      return {items:items.slice(0,20).map(e=>describe(e,state,false)),total:items.length}
    }
    if (fromPrevious !== undefined && (!create || id)) throw Error('已有角色直接按 ID 读档，不能用路人引文重写')
    if (name === 'prepare_character' && create) {
      if (id) throw Error('id 与 create 只能选一项')
      const n = create.姓名
      id = newId(n)
      const previous = fromPrevious === undefined ? null : previousFacts(fromPrevious,n,previousProse,playerInput)
      if (entries.has(id) && JSON.stringify(entries.get(id).previous ?? null) !== JSON.stringify(previous))
        throw Error('本轮已经准备过此人，请复用原 ID，不能更换引文重抽')
      if (!entries.has(id)) {
        const entry = {id,name:n,mode:'blueprint',args:structuredClone(create),previous,初见:初见线索(create,previous)}
        delete entry.args.形象
        if (previous) {
          // 省略生平原本会随机抽经历。接续路人仅允许上轮已经交代的经历影响生成。
          entry.args.生平 ??= []
          if (!Array.isArray(entry.args.生平) || entry.args.生平.some(x=>!previous.background?.includes(x)))
            throw Error('路人补档的生平须有上轮 background 原文依据，未知时省略')
        }
        if (Object.hasOwn(state.人物,n)) throw Error('姓名已占用 ' + n)
        drafts.set(id,separateDefinitions(materialize(entry,seed,outfit),state))
        entries.set(id,entry)
      }
    }
    const entry = entries.get(id)
    if (!entry) throw Error('未知人物 ID，请先 search_character')
    if (name === 'prepare_character') {
      const saved = findNpc(state,id)
      if (saved && dead(saved)) throw Error('已故人物不能重新登场')
      const link=!saved && entry.origin
      if (link && describe(entry,state,false).已故) throw Error('离场结识者已寿尽，不能登场')
      if (!saved && !drafts.has(id)) {
        if (Object.hasOwn(state.人物,entry.name) || [...drafts.values()].some(d=>d.name===entry.name))
          throw Error('姓名与其他 ID 冲突，不能覆盖已有档案')
        const draft=separateDefinitions(materialize(entry,link ? '离场结识' : seed,outfit),state)
        if (link) draft.人物.npc信息.结识来历={人物ID:link.owner,关系:link.role,时间:{...link.row.时间}}
        drafts.set(id,draft)
      }
      if (link) contactDraft(id,state)
      prepared.set(entry.name,id)
    }
    const result=describe(entry,state,true)
    // 仅按 ID 主动查档时返回最近一段，候选搜索和重逢简报均不散发私账。
    const info=name==='get_character' && findNpc(state,id)?.npc信息
    const record=info?.离场
    if (record?.收益) {
      const {状态,离场时间,结算至,收益,停留原因}=record
      result.离场结算={状态,离场时间,结算至,收益,...(停留原因 && {停留原因})}
      if (record.遭遇?.最近.length) {
        const {累计,最近,损寿回执}=record.遭遇
        result.离场结算.遭遇={累计,最近,...(损寿回执 && {损寿回执})}
      }
    }
    if (info?.离场结识) {
      result.离场结识=info.离场结识.filter(x=>x.姓名).map(x=>{
        const actual=findNpc(state,x.id)
        const life=actual?.寿元 ?? contactLife(x,state.时间,时间戳)
        return {id:x.id,姓名:x.姓名,关系:x.关系,时间:x.时间,已故:actual?dead(actual):life.年龄>=life.寿命}
      })
    }
    if (entry.origin && name==='get_character') result.结识来历={人物ID:entry.origin.owner,
      关系:entry.origin.role,事由:entry.origin.row.事由,时间:entry.origin.row.时间}
    return structuredClone(result)
  }
  // 只把本次操作实际引用的人物放入工具的试算副本。查询或行动失败时由调用方丢弃。
  function actionParticipants(args, state, present) {
    const people = new Set([args?.npcName,args?.targetName,args?.actorName,args?.fromName,args?.toName])
    for (const group of [args?.items,args?.actions]) {
      if (Array.isArray(group)) for (const x of group) people.add(x?.npcName)
    }
    let working = state
    const ids = new Set(present)
    for (const name of people) {
      const id = prepared.get(name)
      if (!id) continue
      if (!findNpc(working,id)) {
        if (working === state) working = structuredClone(state)
        installNpc(working,contactDraft(id,working))
      }
      ids.add(id)
    }
    const involved=[...people].flatMap(name=>{
      const p=working.人物[name]
      return p?.npc信息 && ids.has(p.人物ID) ? [p.人物ID] : []
    })
    return {working,ids:[...ids],involved}
  }
  return {entries,drafts,execute,actionParticipants,contactDraft,transformed}
}

// 只有核验通过的草稿才把随身物品、功法定义一起带入候选存档。
export function installNpc(save, draft) {
  if (Object.hasOwn(save.人物,draft.name) || findNpc(save,draft.id)) throw Error('重复登场 ' + draft.id)
  for (const key of ['物品库','功法库']) {
    save[key] ??= {}
    for (const [id,def] of Object.entries(draft[key])) {
      if (Object.hasOwn(save[key],id)) throw Error('已有同名定义，禁止覆盖 ' + id)
      save[key][id] = structuredClone(def)
    }
  }
  save.人物[draft.name] = structuredClone(draft.人物)
}
