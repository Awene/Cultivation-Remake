import { currentPublic, currentClothing, findNpc, installNpc } from './registry.mjs'
import { 境界名称 } from '../growth/breakthrough.mjs'
import { gradeFields, inlineFields, validateAndStageSettlement } from '../settlement/mvu-commit.mjs'
import { publicFields, settleGrades } from './importance.mjs'
import { ageConflict, appearanceProof, publicIntroductions } from './evidence.mjs'

const fieldNames = {...inlineFields,...gradeFields}
export const reviewSchema = {
  type:'array', description:'逐个核验本轮初见人物。仅听闻或未出场时 quote 填空字符串。fields 仅在正文有确切描述而档案块缺失时逐字摘录。',
  items:{type:'object', properties:{
    id:{type:'string'}, quote:{type:'string'}, label:{type:'string',description:'玩家已听到的称呼，逐字引自正文'},
    fields:{type:'object',properties:Object.fromEntries(Object.keys(fieldNames).map(k=>[k,{type:'string'}])),additionalProperties:false},
    discard:{type:'array',items:{type:'string',enum:Object.keys(fieldNames)},description:'档案块里不成立的字段，忽略且不写入'}
  },required:['id','quote'],additionalProperties:false}
}

function missingFields(p, lore, first) {
  const info = p.npc信息
  const fields = []
  if (!info.外貌 && !lore?.layers?.public?.appearance) fields.push('appearance')
  if (!info.着装) fields.push('clothing')
  if (!info.性格 && !lore?.layers?.public?.manner) fields.push('personality')
  if (first && !lore?.layers && !lore?.previous?.background) fields.push('background')
  return fields
}

// refs 决定本轮出场，presentNpcIds 只描述楼末。未被选用的试算不进入恢复草稿。
export function planAppearances(registry, save, plan, mvu, lores, startPanel, outfit, mood, initial=save) {
  const selected = new Map()
  const requests = new Map()
  for (const ref of plan.refs.characters ?? []) {
    const {id} = ref
    const draft = registry.contactDraft(id,save)
    const p = findNpc(save,id) ?? draft?.人物
    if (!p) throw Error('未准备人物 ' + id + '，请先调用 prepare_character，听闻则移出 refs.characters')
    const entry = registry.entries.get(id)
    const info = p.npc信息
    const name = draft?.name ?? entry.name
    const lore = lores[id] ?? entry
    const opening=initial.人物[name] ?? draft?.人物 ?? p
    const pub = currentPublic(entry,opening,lore.layers?.public) ?? {}
    const look = opening.npc信息.外貌 || pub.appearance
    const changed = look && pub.appearance && look !== pub.appearance
    // 只传常规切面。私密资料来自本轮人物实例，不让原书覆盖玩家改动。
    const {deep,close,intimate}=lore.layers ?? {}
    lores[id] = {
      name, marital:lore.marital, gender:p.性别 ?? lore.gender ?? entry.gender,
      layers:{deep,close,intimate, public:{
        ...pub, identity:p.身份 ? p.身份.join('、') || '未任职' : pub.identity || entry.summary || entry.role || '本场人物',
        appearance:look || '待按本场所见描写', manner:info.性格 || pub.manner || '按本场言行描写',
        ...((changed || !(draft || ref.fields?.includes('appearance'))) && {appearanceDetails:undefined}),
        ...(!ref.fields?.includes('clothing') && {stylePreference:undefined}),
        ...(pub.voice && !ref.fields?.includes('manner') && {voice:{style:pub.voice.style}})
      }}
    }
    const clothes = draft ? info.着装 : currentClothing(info,outfit(save,name))
    mvu.npcs[id] = {
      ...mvu.npcs[id], 外观年龄:p.寿元?.外观年龄, 可见境界:境界名称(p.修炼进度), 着装:clothes || '暂未描写',
      气色:mvu.npcs[id]?.气色 || (draft ? (draft.previous ? '沿用上轮' : '初见') : mood(save,name).mood),
      好感度:info.好感度, 道侣:info.道侣, 关系:info.关系
    }
    if (ref.fields?.includes('nsfw') && p.私密档案 && Number.isFinite(p.寿元?.年龄) && p.寿元.年龄>=18) {
      Object.assign(mvu.npcs[id],{私密档案:p.私密档案, 元阴:p.体质?.元阴, 元阳:p.体质?.元阳})
    }
    ref.fields = [...new Set([...(ref.fields || []),'appearance','manner'])]
    if (info.公开档案) plan.factsLocked.push((info.称呼 || name)+'此前公开资料（保留自述与传言的来源）'+JSON.stringify(info.公开档案))
    const fields = missingFields(p,entry,!!draft)
    if (draft && !selected.has(id)) {
      if (draft.previous) {
        plan.factsLocked.push(name+'上轮已在场，本轮接续互动，沿用已给出的外貌与称呼，不重复安排初见。'+
          (draft.previous.background ? '已知经历：'+draft.previous.background : ''))
      }
      const panelId = String(startPanel + selected.size)
      selected.set(id,{...draft,panelId,...(entry.aliases?.length&&{aliases:entry.aliases}),required:Boolean(findNpc(save,id)),fixed:entry.mode==='preset',
        supplement:!!plan.profilesToGenerate?.some(r=>r.id===id && r.fields?.some(k=>Object.hasOwn(gradeFields,k)))})
      if (fields.length) requests.set(id,{id,name,fields,panelId})
    } else if (!draft) {
      const asked = plan.profilesToGenerate?.find(x=>x.id===id)
      const allowed = fields.filter(f=>asked?.fields?.includes(f))
      if (allowed.length) requests.set(id,{id,name,fields:allowed})
    }
  }
  for (const [id,draft] of registry.drafts) {
    if (findNpc(save,id) && !selected.has(id)) throw Error(draft.name+'已参与行动，refs.characters 须包含 '+id)
  }
  for (const id of plan.scene.presentNpcIds ?? []) {
    if (!findNpc(save,id) && !selected.has(id)) throw Error('楼末人物尚未登场 ' + id)
  }
  plan.profilesToGenerate = [...requests.values()]
  return [...selected.values()]
}

export function profileInstructions(drafts, requests, grades) {
  return [
    ...drafts.filter(d=>!requests.some(r=>r.id===d.id)).map(d=>
      d.name+'实际亮相后单独插入一次 <panel id="'+d.panelId+'"/>（'+d.人物.npc信息.重要性+'）。'),
    ...grades.returns.map(r=>'重逢 '+r.id+' 实际再次出场时插入 <panel id="'+r.panelId+'"/>（折叠旧档）。'),
    ...(grades.orders.length ? ['管理指令只用于整理档案。'] : []),
    ...requests.map(r=>{
      const c=grades.changes.find(c=>c.profileId===r.id)
      const when=c?.direct?'初见时，只写已成立的关系'
        :!c?'实际出场时':c.source==='玩家'?(c.offstage?'仅在末尾整理已公开资料':'按玩家指定补录')
        :c.source==='本轮'?'在「'+c.evidence+'」成立后补录'
        :'出场时接续已确认的关系补录'
      const markup=r.fields.length?'<character_profile id="'+(r.characterId ?? r.id)+'"'+(r.panelId?' panelId="'+r.panelId+'"':'')+'>'+
        r.fields.map(f=>'<'+f+'>简短'+fieldNames[f]+'</'+f+'>').join('')+'</character_profile>':'<panel id="'+r.panelId+'"/>'
      return r.name+'（'+(r.grade || '旧档')+'）'+when+'，就地插入 '+markup
    }),
    ...(requests.length?['每份档案连同面板写一次。只补已公开的细节，未知项省略，自述和传言注明来源。']:[]),
    ...(drafts.length ? ['仅为实际出场者补档。临时路人写在正文即可。'] : [])
  ]
}

export function reviewInstructions(drafts, requests) {
  if (!drafts.length) return []
  return [
    '## 待核验初见人物。逐人提交 appearanceReviews。quote 摘录正文中亲自登场的短句，听闻、回忆、未登场填空字符串。不能用档案块或面板作证。',
    '外观年龄只约束年貌，不得据此推断实龄。外貌、着装与已定外形、实装矛盾须丢弃，正文硬冲突报 HARD_CONFLICT。',
    '核实档案块确与正文一致，无依据的字段放入 discard。遗漏或偏差用 fields 摘录正文原词修正。只可补列出的字段，缺少依据留空。称呼 label 用正文已公开称呼。确认后才可用其姓名和 ID 更新关系或记忆。',
    ...drafts.map(d=>'- '+d.name+' ['+d.id+'] '+(d.previous?'上轮路人，本轮须有实际交互。':'')+(d.required?'已参与行动，正文缺席应报告 HARD_CONFLICT。':'')+
      '可补 '+(requests.find(r=>r.id===d.id)?.fields.join('、') || '无')+'，已定衣着 '+d.人物.npc信息.着装+
      (d.人物.寿元?.外观年龄!=null?'，外观约'+d.人物.寿元.外观年龄+'岁':'')+
      (d.人物.npc信息.外貌 ? '，已定外貌 '+d.人物.npc信息.外貌 : ''))
  ]
}

// DS 判断是否真正出场，程序校验引文存在、ID 与字段授权。每次重试从同一基线重新合并。
export function settleAppearances(proposal, context, {drafts, requests, prose, grades}) {
  if (proposal.verdict === 'HARD_CONFLICT') return validateAndStageSettlement(proposal,context)
  const reviews = proposal.appearanceReviews ?? []
  const fail = reason => ({ok:false,errors:[{path:'appearanceReviews',reason}]})
  if (!Array.isArray(reviews) || reviews.length !== drafts.length ||
      drafts.some(d=>!reviews.some(r=>r?.id===d.id))) return fail('每位初见人物按 ID 核验一次，未出场填空引文')
  const stagedSave = structuredClone(context.stagedSave)
  const visible = prose.replace(/<panel\b[^>]*>/gi,'')
  const profiles = structuredClone(context.extractedProfiles)
  const panels = {}
  const omitted = new Set()
  const provesAppearance=appearanceProof(stagedSave,drafts,visible)
  for (const d of drafts) {
    const review = reviews.find(r=>r.id===d.id)
    if (typeof review.quote !== 'string') return fail('须提供登场引文 ' + d.id)
    const quote = review.quote.trim()
    if (!quote && d.required) return fail(d.name+'已有行动结果，若正文未登场须报告 HARD_CONFLICT')
    if (!quote) { omitted.add(d.id); continue }
    if (quote.length < 2 || !visible.includes(quote)) return fail('找不到登场原句 ' + d.id)
    if (review.label != null && typeof review.label !== 'string') return fail('称呼须为文字')
    if (!provesAppearance(d,quote,review.label?.trim())) return fail('登场引文须能指认本人，请引用含其姓名或公开称呼的原句 '+d.id)
    const request = requests.find(r=>r.id===d.id)
    const profile = profiles.find(p=>p.id===d.id) ?? {id:d.id}
    if (!Array.isArray(review.discard ?? [])) return fail('discard 须为字段列表')
    for (const key of review.discard ?? []) {
      if (!request?.fields.includes(key)) return fail('不能丢弃已定稿的字段 ' + d.id + '.' + key)
      delete profile[fieldNames[key]]
    }
    for (const [key,v] of Object.entries(review.fields ?? {})) {
      if (!request?.fields.includes(key) || typeof v !== 'string' || !v.trim() || v.length>600 || /[<>]/.test(v))
        return fail('补录必须逐字摘录正文且属于许可字段 ' + d.id + '.' + key)
      // 核验有时原样回传档案块。仅跳过同一个人物已保留的相同字段，不把档案当作正文证据。
      if (profile[fieldNames[key]]===v.trim()) continue
      if (!visible.includes(v)) return fail('补录只可逐字摘录正文，无正文依据请省略 fields 中的 ' + d.id + '.' + key)
      profile[fieldNames[key]] = v.trim()
    }
    if (ageConflict(d.人物,profile.外貌))
      return fail('档案与已定年貌不符，核对本人或丢弃外貌字段 '+d.id)
    if (Object.keys(profile).length>1 && !profiles.includes(profile)) profiles.push(profile)
    if (!d.required) {
      try { installNpc(stagedSave,d) } catch (e) { return fail(e.message) }
    }
    const label = review.label?.trim() || (quote.includes(d.name) ? d.name : '初见之人')
    if (review.label?.trim() && (label.length>32 || !visible.includes(label))) return fail('称呼须来自正文 ' + d.id)
    const info = d.人物.npc信息
    const data = {称呼:label}
    // 玩家还不知其身份时，不把预设书的整段外貌与往事提前公开。
    if (profile.外貌 || (info.外貌 && label === d.name)) data.外貌 = info.外貌 || profile.外貌
    if (info.着装 || profile.着装) data.着装 = info.着装 || profile.着装
    const stored=findNpc(stagedSave,d.id).npc信息
    stored.称呼=label
    if(label!==d.name)stored.姓名已公开=false
    if (info.外貌 && !data.外貌) stored.隐藏预设外貌=true
    const direct=grades.changes.find(c=>c.direct && c.id===d.id)
    Object.assign(data,publicFields(profile,stored,direct?.extra))
    panels[d.panelId] = {id:d.panelId,characterId:d.id,type:'character',grade:stored.重要性,data,...(d.previous && {continued:true})}
  }
  try {
    settleGrades(grades,{save:stagedSave,proposal,visible,prose,profiles,panels,omitted,requests})
  } catch(e) { return {ok:false,errors:[{path:'promotionReviews',reason:e.message}]} }
  for (const [i,u] of (Array.isArray(proposal.npcUpdates) ? proposal.npcUpdates : []).entries()) {
    const name = String(u?.name || '').trim()
    const path = 'npcUpdates['+i+']'
    const target=stagedSave.人物[name]
    const id=target?.人物ID
    if (target?.npc信息 && context.interactions) {
      const {present,contacted,dead}=context.interactions
      const quoted=typeof u.quote==='string' && u.quote.trim().length>=2 && visible.includes(u.quote.trim())
      // 重逢可以由主线出场面板或在场核验确认，后续 settlePresence 仍会逐条核实原句。
      const met=present.has(id) || drafts.some(d=>d.id===id && !omitted.has(id))
      const returned=grades.returns.some(r=>r.id===id && panels[r.panelId]?.kind==='return') ||
        proposal.presenceReviews?.some(r=>r.id===id && !r.atStart && r.quote && visible.includes(r.quote.trim()))
      if (dead(target)) {
        if (!met || !quoted)
          return {ok:false,errors:[{path,reason:'已故人物仅允许记录本轮在场时发生的生前事实，须附正文原句'}]}
      } else if (!met && !returned && !(contacted.has(id) && quoted)) {
        return {ok:false,errors:[{path,reason:'缺席人物没有本轮实际互动，已送达的通信须附原句'}]}
      }
    }
    if (grades.orders.some(o=>o.id===stagedSave.人物[name]?.人物ID) &&
      (u.affinityDelta || Object.keys(u.fields ?? {}).length) &&
      (typeof u.quote!=='string' || u.quote.trim().length<2 || !visible.includes(u.quote.trim())))
      return {ok:false,errors:[{path,reason:'调级指令不构成剧情，另有实际变动须提供本轮正文引文'}]}
    if (Object.hasOwn(stagedSave.人物,name) && !stagedSave.人物[name].npc信息)
      return {ok:false,errors:[{path,reason:'玩家不能写入 NPC 档案'}]}
    if (!['外貌','性格','着装'].some(k=>u?.fields?.[k] != null)) continue
    if (drafts.some(d=>d.name===name))
      return {ok:false,errors:[{path,reason:'初见描写仅可由档案块或核验摘录补缺 ' + name}]}
    if (target && ageConflict(target,u.fields.外貌))
      return {ok:false,errors:[{path,reason:'更新外貌与已定年貌冲突，请核对实际生效的外形变化'}]}
    if (typeof u.quote !== 'string' || u.quote.trim().length<2 || !visible.includes(u.quote.trim()))
      return {ok:false,errors:[{path,reason:'更新旧档须在 quote 附上正文中发生变化的原句'}]}
  }
  publicIntroductions(stagedSave,visible,context.appearedNpcIds,panels,undefined,context.answerTarget)
  const extractedProfiles = profiles.filter(p=>!omitted.has(p.id) && Object.keys(p).length>1)
  const check = validateAndStageSettlement(proposal,{...context,stagedSave,extractedProfiles,visibleProse:prose})
  if (check.ok && context.interactions && check.memoryDelta) {
    const {present,contacted}=context.interactions
    const met=new Set(['player',...present,...drafts.filter(d=>!omitted.has(d.id)).map(d=>d.id),
      ...grades.returns.filter(r=>panels[r.panelId]?.kind==='return').map(r=>r.id),
      ...(Array.isArray(proposal.presenceReviews)?proposal.presenceReviews.filter(r=>r&&!r.atStart).map(r=>r.id):[])])
    for(const r of proposal.presenceReviews??[]) if(r?.atStart)met.delete(r.id)
    const {newEvents=[],updatedEvents=[]}=check.memoryDelta
    for (const e of [...newEvents.filter(e=>e.type==='秘密'),...updatedEvents]){
      const people=e.addKnownBy??e.knownBy??[]
      for(const id of people) if(!met.has(id)&&!(contacted.has(id)&&e.quote))
        return {ok:false,errors:[{path:'memoryOps.knownBy',reason:'未在场且无已送达通信引文，不得让异地人物知情 '+id}]}
    }
  }
  if (check.ok) Object.assign(check,{characterPanels:panels,extractedProfiles})
  return check
}
