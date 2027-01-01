import {directAccounts,identities} from '../lib/memory/disclosure.mjs'
import {mentions,narration} from '../lib/npc/narration.mjs'

// 面板定位已发生的动作。拍的见闻名单是上限，属于手段的事实可有更窄的受众。
// 调用方提供回执中的当事人、事实标识。没有可校验的限定就不推定秘密。
export function factAudience({save,player,plan},{panel,parties,labels}){
  if(!panel||!plan)return
  const beat=plan.beats?.find(b=>b.panelId===panel)
  if(!beat)return
  const names=identities(save,player)
  const excluded=new Set()
  for(const hint of [...(plan.visibilityGuards??[]),...(plan.writingFuel?.doNotInvent??[])]){
    if(typeof hint!=='string')continue
    for(const line of hint.split(/[。；\n]/)){
      if(!labels.some(t=>line.includes(t)))continue
      for(const {id,at,end} of mentions(line,names)){
        if(!id||parties.includes(id))continue
        const before=line.slice(0,at),after=line.slice(end)
        if(/^(?:并|仍|也)?(?:不|未|无从|无法|不能)(?:会|可|自动|直接)?(?:知|得知|看破|认出)/.test(after)||
          /不(?:会|应|可|能)?(?:自动|直接)?(?:让|使|为|被)$/.test(before)&&/^(?:所)?(?:知|得知|看破|认出)/.test(after))
          excluded.add(id)
      }
    }
  }
  if(!Array.isArray(beat.observableBy)&&!excluded.size)return
  const witnesses=beat.observableBy?.filter(id=>!excluded.has(id))
  return {panel,labels,witnesses,excluded:[...excluded]}
}

const clean=s=>s.replace(/[\s，,。！；、“”「」：:]/g,'')
const uncertain=/猜测|怀疑|猜想|似乎|仿佛|或许|难道|是否|莫非|[?？]/
const facts=e=>[e.summary,e.quote,e.note,...(e.keywords??[])].filter(Boolean)
const audience=(scope,id)=>scope.witnesses?scope.witnesses.includes(id):!scope.excluded.includes(id)

// 后续行动没有新面板。只从当前父链中明确记下同一事实的原事件取受众，
// 不把本楼的参与者、目击范围、关键词或尚未经核验的增知当成授权。
function previousWitnesses(scope,{archive,save}){
  const known=new Set()
  let found=false
  for(const event of archive?.events??[]){
    if(event.status==='corrected'||!Array.isArray(event.knownBy))continue
    const linked=event.participants?.includes(scope.subject)
    if(![event.summary,event.quote,event.note].some(value=>value&&
      clauses(value).some(part=>scope.identifies(part,save,linked))))continue
    found=true
    for(const id of event.knownBy)known.add(id)
  }
  if(found)return [...known]
}

// 推测只影响本分句。不能拿旁人的猜想掩盖前面已写明的私因。
const clauses=value=>value.split(/[，,。；;\n]/).filter(s=>s&&!uncertain.test(s))

function inheritedClaims(entry,scope){
  const body=[entry.summary,entry.quote,entry.note].filter(Boolean)
  // 摘要内的原词沿用该句语气。关键词若另带了摘要未提及的手段，仍需单独核验。
  const extra=(entry.keywords??[]).filter(k=>!body.some(s=>s.includes(k)))
  return [...body,...extra].flatMap(clauses).filter(scope.contains)
}

export function audienceHint(scope){
  if(!scope)return []
  const limit=scope.witnesses?'限 '+(scope.witnesses.join('、')||'读者'):
    '不含 '+scope.excluded.join('、')
  return ['面板 '+scope.panel+' 可见后果与'+scope.labels.join('、')+'分条记，后者直接知情'+limit+'。另行明说只给实际听者。']
}

// knownBy 作用于整条记忆，包括引语、关键词与更新附注。传达凭正文实际收件人和内容，
// 只听到了动作结果或另一件事不能获得私因。允许退回重提，不静默删改人物和事件。
function conveys(account,claim,equivalent){
  const {content,sender}=account
  const {quotes}=narration(content)
  const spoken=quotes.size?[...quotes].map(([a,b])=>content.slice(a+1,b-1)):[content]
  return spoken.some(s=>!uncertain.test(s)&&!/(?:并未|没有|并非|若是|假如|如果|听说)/.test(s)&&
    (clean(s).includes(clean(claim))||equivalent?.(claim,s,sender)))
}
export function checkFactAudience(scope,{save,memory,text,input,archive},equivalent){
  if(!scope||!memory)return
  const entries=[...(memory.newEvents??[]),...(memory.milestones??[]).map(x=>({summary:x.text,knownBy:[x.npcId]}))]
  for(const update of memory.updatedEvents??[]){
    if(update.status==='corrected')continue
    const prior=archive?.events?.find(e=>e.id===update.id)
    if(scope.subject&&prior&&update.addKnownBy?.length)entries.push({...prior,knownBy:update.addKnownBy})
    if(update.note)entries.push({note:update.note,knownBy:[...(prior?.knownBy??[]),...(update.addKnownBy??[])]})
  }
  let accounts
  for(const entry of entries){
    const claims=scope.subject?inheritedClaims(entry,scope):
      facts(entry).flatMap(s=>s.split(/[。；\n]/)).filter(s=>
        !uncertain.test(s)&&scope.labels.some(label=>s.includes(label)))
    if(!claims.length)continue
    if(scope.subject&&!scope.witnesses){
      const witnesses=previousWitnesses(scope,{archive,save})
      if(!witnesses)return
      scope={...scope,witnesses}
    }
    const outside=entry.knownBy?.filter(id=>!audience(scope,id))
    if(!outside?.length)continue
    accounts??=directAccounts(save,text??'',input,{type:'见闻',summary:scope.labels.join('、'),keywords:scope.labels})
    for(const id of outside){
      const delivered=accounts.filter(a=>a.receiver===id&&audience(scope,a.sender)&&!uncertain.test(a.content))
      if(claims.every(c=>delivered.some(a=>conveys(a,c,equivalent))))continue
      const source=scope.subject?'旧事件':'面板 '+scope.panel+' '
      throw Error(source+'的手段与可见结果知情范围不同。请拆分记忆，旁观者只记所见，涉及'+scope.labels.join('、')+'的私因仅给直接知情人或实际听到该事实者。')
    }
  }
}
