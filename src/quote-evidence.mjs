import {appearanceProof} from '../lib/npc/evidence.mjs'

// 只复原排版差异，保留所有字、数字、句读和词间空格。索引指回主线原文，不拼接片段。
const forms={'“':'"','”':'"','「':'"','」':'"','‘':"'",'’':"'",'，':',','：':':','！':'!','？':'?','；':';'}
function indexOfText(text){
  const offsets=[]
  let flat=''
  for(let i=0;i<text.length;i++){
    const c=text[i]
    if(/\s/.test(c)){
      if(/[A-Za-z\d]/.test(flat.at(-1)??'') && /[A-Za-z\d]/.test(text.slice(i+1,i+2))){
        offsets.push(i)
        flat+=' '
      }
      continue
    }
    flat+=forms[c]??c
    offsets.push(i)
  }
  return {flat,offsets}
}

export function alignEvidence(input,prose){
  const repairs=[]
  if(input.verdict==='HARD_CONFLICT')return {proposal:input,repairs}
  let index
  function literal(value,path,max){
    if(typeof value!=='string'||value.length>max||/[<>]/.test(value)||prose.includes(value.trim()))return value
    const {flat:key}=indexOfText(value)
    if((key.match(/[\p{L}\d]/gu)??[]).length<4)return value
    const {flat,offsets}=index??=indexOfText(prose.replace(/<[^>]*>/g,x=>'<'.repeat(x.length)))
    const i=flat.indexOf(key)
    if(i<0 || flat.indexOf(key,i+1)>=0)return value
    const exact=prose.slice(offsets[i],offsets[i+key.length-1]+1)
    if(exact.length>max || /[<>]|\n\s*\n/.test(exact))return value
    repairs.push('[原文排版还原] '+path)
    return exact
  }
  const proposal=structuredClone(input)
  for(const [i,r] of (proposal.appearanceReviews??[]).entries()){
    const path='appearanceReviews['+i+']'
    r.quote=literal(r.quote,path+'.quote',600)
    for(const key of Object.keys(r.fields??{}))r.fields[key]=literal(r.fields[key],path+'.fields.'+key,600)
  }
  for(const [i,e] of (proposal.memoryOps?.addEvents??[]).entries())
    if(e.quote)e.quote=literal(e.quote,'memoryOps.addEvents['+i+'].quote',300)
  return {proposal,repairs}
}

// 与初见核验共用完整上下文。不能先截断引号，再把对白里的姓名当成叙述证据。
function appearanceHint(d,drafts,prose,proposal,save){
  const note='核对 '+d.id+' 是否亲自登场。quote 逐字摘录本人动作或说话时的叙述，不能只引对白。'
  if(!save)return note
  const visible=prose.replace(/<panel\b[^>]*>/gi,'')
  const proves=appearanceProof(save,drafts,visible)
  const lines=prose.replace(/<[^>]*>/g,'\n').match(/[^。！？\n]+[。！？]?/g)?.map(s=>s.trim()).filter(s=>s.length>=2&&s.length<=100)??[]
  const hints=[]
  // 同一处介绍常提到多人。一次指出本次回包中各自缺少的证据，避免逐人耗尽重提次数。
  for(const person of [d,...drafts.filter(p=>p!==d)]){
    const review=proposal?.appearanceReviews?.find(r=>r.id===person.id)
    if(person!==d&&(!review?.quote?.trim()||proves(person,review.quote.trim(),review.label?.trim())))continue
    const line=lines.find(s=>s.includes(person.name)&&proves(person,s,review?.label?.trim()))
    if(line)hints.push(person.id+' '+JSON.stringify(line))
    if(hints.length===3)break
  }
  return note+(hints.length?' 以下原句仅供逐人核对，未登场仍填空引文。'+hints.join('；'):'')
}

// 原句候选仅回给核验者，须自行核对是否确有登场。不替其选人、补档、增添知情者。
export function evidenceHint(errors,drafts,requests,prose,proposal,prior=[],save,eligible){
  const first=errors?.[0]
  if(!first)return
  const main=firstHint(first,drafts,requests,prose,proposal,prior,save)
  if(!proposal||!['appearanceReviews','memoryOps.milestones'].includes(first.path))return main
  // 处理上游退回时一并提醒可独立判断的后续项。不替模型撤销进出动作或改普通事件。
  const hints=[main]
  if(eligible&&first.path!=='memoryOps.milestones'){
    const invalid=(proposal.memoryOps?.milestones??[]).flatMap((m,i)=>eligible.includes(m.npcId)?[]:['milestones['+i+']'])
    if(invalid.length)hints.push(invalid.join('、')+' 的人物本轮无精选资格，删除对应项，保留普通事件。')
  }
  const fresh=new Set(drafts.map(d=>d.id))
  const repeated=(proposal.presenceReviews??[]).flatMap((r,i)=>
    r.status==='在场'&&fresh.has(r.id)?['presenceReviews['+i+']']:[])
  if(repeated.length)hints.push(repeated.join('、')+' 若只表示初见后留场，请省略。确有进出须引本人动作。')
  return hints.filter(Boolean).join(' ')||undefined
}

function firstHint(first,drafts,requests,prose,proposal,prior,save){
  if(first.path==='presenceReviews' && /在场变动|在场引文/.test(first.reason)){
    const rows=proposal?.presenceReviews??[]
    const same=rows.filter(r=>r.status==='在场'&&(prior.includes(r.id)||
      drafts.some(d=>d.id===r.id && proposal?.appearanceReviews?.some(x=>x.id===d.id&&x.quote?.trim()))))
    if(same.length)return (same.length===rows.length?'如仍同场，重提时填 "presenceReviews":[]。':
      '如仍同场，删除重复在场项 '+same.map(r=>r.id).join('、')+'。')+'不影响人物的其余核验。'
    return '若无实际进出动作，省略对应项。进出时截取同一分句中姓名在前、动作在后的原句，分别引用离开和走来，不用传音作证。'
  }
  if(first.path==='memoryOps.milestones')
    return '未达精选条件只保留原事件，省略对应 milestones。'
  if(first.path==='appearanceReviews'){
    const d=drafts.find(d=>first.reason.endsWith(' '+d.id)||first.reason.includes(' '+d.id+'.'))??(drafts.length===1?drafts[0]:undefined)
    if(!d)return
    const fields=requests.find(x=>x.id===d.id)?.fields??[]
    if(/补录|丢弃|定稿/.test(first.reason)){
      const row=proposal?.appearanceReviews?.find(r=>r.id===d.id)
      const invalid=Object.keys(row?.fields??{}).filter(k=>!fields.includes(k)||!prose.includes(row.fields[k]))
      const paths=invalid.map(k=>'fields.'+k).concat((row?.discard??[]).filter(k=>!fields.includes(k)).map(k=>'discard.'+k))
      return '请一次删去无依据的 '+(paths.join('、')||'补录项')+'，不要改写。保留原 id、quote 和有效的 discard。'
    }
    if(!/登场原句|登场引文|按 ID 核验/.test(first.reason))return
    return appearanceHint(d,drafts,prose,proposal,save)
  }
  if(first.path?.startsWith('memoryOps.addEvents') && first.path.endsWith('.quote'))
    return '只改本条 quote，原话无法逐字确认时省略 quote，保留事实摘要和知情范围。'
}
