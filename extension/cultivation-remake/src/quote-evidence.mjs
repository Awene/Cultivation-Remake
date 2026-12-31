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

// 原句候选仅回给核验者，须自行核对是否确有登场。不替其选人、补档、增添知情者。
export function evidenceHint(errors,drafts,requests,prose){
  const first=errors?.[0]
  if(!first)return
  if(first.path==='presenceReviews' && /在场变动|在场引文/.test(first.reason))
    return '原本同场、没有实际进出的角色省略该条。确有进出时逐字引用含本人和动作的完整分句。'
  if(first.path==='memoryOps.milestones')
    return '未达精选条件只保留原事件，省略对应 milestones。'
  if(first.path==='appearanceReviews'){
    const d=drafts.find(d=>first.reason.includes(d.id))??(drafts.length===1?drafts[0]:undefined)
    if(!d)return
    const fields=requests.find(x=>x.id===d.id)?.fields??[]
    if(/补录|丢弃|定稿/.test(first.reason))
      return '无原文依据时删除对应 fields 项。保留 '+d.id+' 的 id、quote，允许补录 '+(fields.join('、')||'无')+'。'
    if(!/登场原句|登场引文|按 ID 核验/.test(first.reason))return
    const line=prose.replace(/<[^>]*>/g,'\n').match(/[^。！？\n]+[。！？]?/g)?.find(s=>s.includes(d.name)&&s.length<=100)
    return '核对 '+d.id+' 是否实际出现，quote 须逐字连续摘录。'+(line?'含名句供核对 '+JSON.stringify(line.trim()):'不要拼接或转述。')
  }
  if(first.path?.startsWith('memoryOps.addEvents') && first.path.endsWith('.quote'))
    return '只改本条 quote，原话无法逐字确认时省略 quote，保留事实摘要和知情范围。'
}
