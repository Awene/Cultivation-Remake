import {otherSubject,priorLabels} from '../npc/evidence.mjs'
import {mentions,narration,positions} from '../npc/narration.mjs'
// 只复核本轮要扩展的知情范围。已结算历史仍按原来的事件增量重放。
const signal=/接头暗号|暗号|口令|密语|接头语/
const cacheLocation=/^([^，。；]{2,30}?)(暗藏|藏着|藏有|埋着|埋有|放着|放有)([^，。；]{2,24})[。]?$/
const transfer=/告诉|告知|转告|转述|透露|传达|传给|传音|说给|说出|说了|说明|告了|道出|复述|交代|讲明|讲给|坦白|说|道(?=[“：:「])/
const uncertain=/尚未|并未|未曾|未能|没有|没能|不曾|不会|不想|不肯|不愿|不准|不要|不可|不许|不再|不能|别再|拒绝|阻止|差点|险些|准备|打算|正要|想要|将要|如果|假如|假设|倘若|听说|据说|传闻|回忆|曾经|上回|上次|以为|假装|谎称|谎话|假话|故意说错|骗|改口|说谎|只说了?一|一部分|半句|一半|片段|残缺|[?？]/
const incomplete=/(?:[前后头末]面?[一二两三四五六七八九十几\d]+个?字|一半|片段|部分|咽回|咽了回)/
const partial=/[未没不别勿](?:曾|再|想|敢|愿|会|肯|要|准|许|曾经)?(?:把|将|向|给|对|说|讲|告|转|道|传|提|透露|复述)/
function signalValue(event) {
  for(const source of [event.quote,event.summary]){
    const m=/(?:接头暗号|暗号|口令|密语|接头语)(?:约定为|定为|改为|就是|是|为|叫|[:：]|(?=[「“『"]))[\s「“『"]*([\p{Script=Han}A-Za-z0-9]{2,18})(?=[。”」』"，！？、\s；]|$)/u.exec(source??'')
    if(m)return m[1]
  }
}
const fact=s=>String(s??'').replace(/[\s。，、,；！“”「」『』"：:]/g,'')
function refersTo(event,text,events,sender){
  const value=signalValue(event)
  if(value){
    const stated=signalValue({quote:text})
    if(stated)return stated===value&&!/(?:假设|如果|假如|否认|是否)(?:原来的?)?(?:暗号|口令|密语)|(?:吗|么)[？?]/.test(text.split(/[，。]/)[0])
    if(text.includes(value))return !/(?:不是|并非|否认|不可能是|绝非|假设)$/.test(text.split(value)[0])
    // 存在两条可能的口令时，单说“原来的口令”不能指定任意一条。
    // 没有说出原文时，只接受作为传达宾语的完整暗号。提及其存在或谈论片段不等于送达。
    const object=/(?:把|将)(?:原来的?|原先的?|原|那条|这条|完整的?)?(?:接头暗号|暗号|口令|密语|接头语)(?=(?:完整地?|全部|如实|亲口|悄悄|低声|轻声|全都)*(?:说|告诉|转|告知|透露|传|交代|复述))|(?:原来的?|原先的?|原|那条|这条|完整的?)?(?:接头暗号|暗号|口令|密语|接头语)(?:了|一遍)?[。！]?$/
    return object.test(text)&&!/(?:假|另一个|另一条|别的|不同的|新的|新|有个|有)(?:暗号|口令|密语)|(?:暗号|口令|密语)(?:的|有|共|改|只|几|长|需|很|不|尚|还)/.test(text)&&
      !events.some(e=>e.id!==event.id&&e.type==='秘密'&&e.status!=='corrected'&&
        e.knownBy?.includes(sender)&&signalValue(e)&&signalValue(e)!==value)
  }
  // 关键词用于找到候选事件。知道地点和知道“某物藏在某地”是两件事。
  const source=fact(event.summary)
  if(source&&fact(text).includes(source)){
    const [prefix,suffix]=fact(text).split(source)
    // 明确反驳此说只能证明讨论过。没有肯定传达完整事实的依据。
    if(/^(?:这|的)?(?:传言|说法|消息|传闻)(?:是假的|纯属谣言|是虚构的|并非事实|并不属实)/.test(suffix))return false
    return !/(?:不是|否认|假如|若是|并非|假设|谣言|并未|不曾)$/.test(prefix)
  }
  // 单一藏物事实可交换地点和物件的语序，但两端、动作与地点限定都要完整。
  // 多项秘密不会因只说了其中一件就共享整条记录。
  const location=cacheLocation.exec(event.summary??'')
  if(location){
    const [,place,verb,object]=location
    const action=verb.includes('藏')?'藏':verb[0]
    const clause=text.split(/[，。；！？]/)
    for(const line of clause){
      const at=line.indexOf(object)
      if(at<0||/(?:不是|并非|不曾|拒绝|没有|如果|假如|假设|难道|是否|听说)/.test(line))continue
      const rest=line.slice(at+object.length).replace(/^(?:被|就|已|暗|秘|曾)*/,'')
      if(rest.startsWith(action+'在'+place)||rest.startsWith(action+'于'+place))return true
    }
  }
  const anchors=(event.keywords??[]).filter(k=>typeof k==='string'&&k.length>=2&&text.includes(k)&&
    !/^(秘密|约定|见闻|旧事|主角|传音|神识|消息)$/.test(k))
  const unique=k=>!events.some(e=>e.id!==event.id&&e.status!=='corrected'&&e.knownBy?.includes(sender)&&
    (e.keywords?.includes(k)||e.summary?.includes(k)))
  if(event.type!=='秘密')return anchors.some(unique)
  // “把某物的藏处告诉他”是完整转告位置的指代。仅提到某物或某地不扩大整条旧事。
  if(/[；;]|[，。](?=\S)|另外|以及|同时/.test(event.summary??''))return false
  if(!/(?:藏|位于|埋在|放在|存放|所在|位置|下落)/.test(source))return false
  const compact=fact(text)
  return anchors.some(k=>{
    if(!unique(k)||!source.includes(k))return false
    const after=source.slice(source.indexOf(k)+k.length)
    if(!/^(?:被|就|已|暗|秘|曾)*(?:藏|位于|埋|放在|存放|所在|的?位置|的?下落)/.test(after))return false
    const pos=compact.indexOf(k)
    const rest=compact.slice(pos+k.length)
    return /(?:将|把)$/.test(compact.slice(0,pos))&&
      /^的?(?:位置|所在|藏处|藏身之处|下落|藏匿地点|具体地点)(?:一五一十|原原本本|如实|全部|完整地?)?(?:告|说|转|传|透露|道)/.test(rest)
  })
}

function identities(save){
  const names=new Map()
  function put(label,id){
    if(!label||label==='初见之人'||!id)return
    names.set(label,names.has(label)&&names.get(label)!==id?null:id)
  }
  for(const label of ['你','我','主角',save.玩家名])put(label,'player')
  for(const [name,p] of Object.entries(save.人物)){
    if(!p.npc信息)continue
    put(name,p.人物ID)
    put(p.npc信息.称呼,p.人物ID)
    for(const label of priorLabels(p.npc信息))put(label,p.人物ID)
  }
  return [...names].sort(([a],[b])=>b.length-a.length)
}

// 撤回和重新授权也要绑定内容。同一收件人的另一件秘密不能借用这次决定。
function topic(event,line){
  const value=signalValue(event)
  if(value)return signal.test(line)||line.includes(value)
  const text=fact(line),summary=fact(event.summary)
  if(summary&&text.includes(summary))return true
  const object=cacheLocation.exec(event.summary??'')?.[3]
  return !!(object&&text.includes(object)||event.keywords?.some(k=>
    typeof k==='string'&&k.length>=2&&summary.includes(k)&&text.includes(k)&&!/^(?:秘密|旧事|传音|主角|消息)$/.test(k)))
}

// 只有传达者是玩家，才核对玩家是否明确撤回这次传达。其他知情者仍可自主行动。
function withheld(input,names,recipient,event,events){
  const source=String(input??'')
  const {main,ends}=narration(source)
  // 问话中的转告对象只存在于引语里。不能把征询意见解释为已向该人发话。
  const boundaries=new Set([...ends, ...[...main.matchAll(/[。！？；，,;!?\n]/g)].map(m=>m.index+1),main.length])
  const value=signalValue(event)
  let stop=false,lastWasMessage=false,offset=0,authorized=false,previousTargets=[]
  for(const end of [...boundaries].sort((a,b)=>a-b)){
    const raw=main.slice(offset,end)
    const spoken=source.slice(offset,end)
    const asked=/(?:询问|问|请示).*[：:]\s*$/.test(raw)&&
      (signal.test(source.slice(offset,end))||transfer.test(source.slice(offset,end)))
    offset=end
    const part=raw.replace(/[。！？；，,;!?\n]$/,'').trim()
    if(!part||/听说|据说|回忆|上次|传闻/.test(part))continue
    const persons=mentions(part,names)
    if(persons[0]?.at===0&&persons[0].id!=='player')continue
    const named=persons.filter(p=>p.id!=='player')
    const relevant=!named.length||named.some(p=>p.id===recipient)
    const same=topic(event,spoken)
    if(!same&&event.type==='秘密'&&(signal.test(spoken)||events.some(e=>e.id!==event.id&&
      e.type==='秘密'&&e.status==='active'&&e.knownBy?.includes('player')&&topic(e,spoken)))){
      lastWasMessage=false
      continue
    }
    if(asked){if(!authorized||relevant)stop=true;continue}
    // 等等、算了等省略宾语时只作用于最近的动作。明确撤回传达则以宾语为准。
    const cancel=/(?:撤回|撤销|取消|收回|作罢|算了|暂缓|改主意)(.*)$/.exec(part)
    if(cancel){
      const what=cancel[1]
      const targets=named.length?named:previousTargets
      if((!targets.length||targets.some(p=>p.id===recipient))&&
         (transfer.test(what)||signal.test(what)||lastWasMessage&&/^(?:刚才的?|这次的?|上一次的?)?(?:决定|行动|此事|那件事|了)?$/.test(what)))stop=true
      continue
    }
    if(/不说话|一言不发|沉默|闭口不言|什么也不说|守口如瓶|不作声|默不作声|绝口不提/.test(part)){
      stop=true
      continue
    }
    if(/^(?:我)?(?:等等|等一下|且慢|稍等)$/.test(part))continue
    lastWasMessage=transfer.test(part)||signal.test(part)||/泄露|透露/.test(part)
    if(!lastWasMessage)continue
    previousTargets=named
    if(!relevant){
      if(!authorized&&!uncertain.test(part)&&!partial.test(part)&&
        (/(?:只|仅|唯独|单独)(?:把|将|向|对|告诉|转告|给|让)/.test(part)||
          named.some(p=>/(?:传给|交代|告知|告诉|转告|向|给|对)$/.test(part.slice(0,p.at)))))stop=true
      continue
    }
    // 明确说的是另一条口令，不拿同一收件人的另一笔传达给本事件授权。
    const said=value&&signalValue({quote:spoken})
    if(said&&said!==value){
      if(!authorized||/改为|改口|改成|换成/.test(part))stop=true
      continue
    }
    // 引语内部的“你”不会重定向受众，但本人对该人说的拒绝仍是拒绝。
    const refusal=transfer.test(part)&&/[“「『‘"]\s*(?:我|在下|本人)?(?:绝|也|并|决|暂时|暂|还是|目前|现在)*(?:不|不会|不能|不愿|不想|不打算|拒绝|没法|无意)(?:再|把|将|向|对|给|让|要|会|能|想|准备|你|您|任何人)*(?:告诉|透露|告知|转告|泄露|传达|说出|提及|分享|暗号|口令|秘密)/.test(spoken)
    if(refusal||uncertain.test(part)||partial.test(part)||signal.test(part)&&incomplete.test(part)||
      /不说|不许|不讲|别说|不泄露|不要|别告诉|不透露|保密|不得外传|是否|考虑|想过/.test(part))stop=true
    else if(transfer.test(part)&&named.some(p=>p.id===recipient)){
      // 改口可用原话或明确指代。之后闲谈、另说一句话均不能撤销先前的拒绝。
      if(stop&&!same&&!/这件事|那件事|这条消息|那个秘密|这条秘密|原话|如实相告/.test(spoken))continue
      authorized=true
      stop=false
    }
  }
  return stop
}

// 仅同一传达动作可构成证据。外层叙述决定发信人和收信人，对白只能补足内容。
// 从可见正文定位引文，不能先剪下引语再把其中的“你”当成现实中的传达者。
function* disclosures(text,scan,start,end){
  const {main:mask,ends}=scan
  const boundaries=/[，,。；;！!？?\n]/g
  let offset=0
  const cuts=[...mask.matchAll(boundaries),...[...ends].map(index=>({index,0:''})),{index:text.length,0:''}]
  for(const cut of cuts.sort((a,b)=>a.index-b.index||a[0].length-b[0].length)){
    const left=Math.max(start,offset),right=Math.min(end,cut.index)
    if(right>left){
      const context=mask.slice(offset,cut.index+cut[0].length)
      const direct=mask.slice(left,right)
      // 前后省略的是修饰语或内容时不可借半句推断已经传达。
      if(!uncertain.test(context)&&!partial.test(context)&&
         !/^\s*(?:若|倘|假使|万一)|想(?:把|将|向|对|告诉|转告)|试图|意欲|本想|考虑|拟于|明晚|明日|届时|虚构|戏文|信中写|信里写/.test(context)&&
         !incomplete.test(context)){
        yield {line:direct,content:text.slice(left,right)}
      }
    }
    offset=cut.index+cut[0].length
    if(offset>=end)break
  }
}

// 说话者、动词和受众都来自同一段外层叙述。不能用内层引语的“你”替换传达对象。
function* messages(visible,scan,names,start,end){
  for(const {line,content} of disclosures(visible,scan,start,end)){
    const people=mentions(line,names)
    const from=people[0]
    if(!from?.id||otherSubject.test(line.slice(from.end)))continue
    if(/(?:请|叫|让|要求|命令|转述|听闻|听到|转告)$/.test(line.slice(0,from.at)))continue
    const verb=transfer.exec(line.slice(from.end))
    if(!verb)continue
    verb.index+=from.end
    const recipient=people.find(p=>p.id!==from.id)
    if(!recipient?.id)continue
    // “把原话告诉了某人”与“向某人转述”。有人在旁、听到名字、受人要求转述均不算送达。
    const intro=line.slice(from.end,Math.min(recipient.at,verb.index))
    const group=[recipient]
    for(const next of people.slice(people.indexOf(recipient)+1)){
      if(!next.id||!/^(?:和|与|、|及|还有)$/.test(line.slice(group.at(-1).end,next.at)))break
      group.push(next)
    }
    if(people.some(p=>p.at>from.at&&p.at<verb.index&&p.id!==from.id&&!group.includes(p)))continue
    if(/(?:叫|请|让|命令|要求|提醒|想让|嘱咐)/.test(intro))continue
    if(recipient.at>verb.index){
      const gap=line.slice(verb.index+verb[0].length,recipient.at)
      if(!/^(?:了|给|过|与|于|向|到|给了)?$/.test(gap))continue
    }else if(!/(?:向|对|给|与|同|跟)$/.test(intro))continue
    const tail=line.slice(group.at(-1).end)
    if(otherSubject.test(tail)||/^(?:的|一旁|不许|不要|别|提醒|让|请|叫|问)/.test(tail))continue
    for(const p of group)yield {sender:from.id,receiver:p.id,content}
  }
}

function conveyed(visible,quote,event,events,names,receiver,playerInput){
  if(typeof quote!=='string'||!quote||!visible.includes(quote))return false
  const scan=narration(visible)
  for(const at of positions(visible,quote))for(const msg of messages(visible,scan,names,at,at+quote.length)){
    if(receiver!==msg.receiver||!event.knownBy?.includes(msg.sender))continue
    if(msg.sender==='player'&&withheld(playerInput,names,receiver,event,events))continue
    if(refersTo(event,msg.content,events,msg.sender))return true
  }
  return false
}

// 正文中的矛盾不随核验重试而消失。只检查玩家本人说出的既有秘密，
// 不根据“未提交记忆”推定没说过，也不限制其他原知情者的自主言行。
export function verifySpokenDisclosures(archive,save,visible,input){
  if(!input||!visible||!transfer.test(visible))return
  const events=archive?.events??[]
  const secrets=events.filter(e=>e.type==='秘密'&&e.status==='active'&&e.knownBy?.includes('player'))
  if(!secrets.length)return
  const names=identities(save),scan=narration(visible)
  for(const {sender,receiver,content} of messages(visible,scan,names,0,visible.length)){
    if(sender!=='player')continue
    if(secrets.some(e=>refersTo(e,content,events,sender)&&withheld(input,names,receiver,e,events)))
      throw Object.assign(Error('正文中主角向未获授权的收件人披露了旧秘密。请核对本轮拒绝、改口或指定受众，删除记忆操作不能纠正正文。'),{code:'RECEIPT_CONFLICT'})
  }
}

export function verifyDisclosures(archive,memoryDelta,save,visible,playerInput){
  const updates=memoryDelta?.updatedEvents?.filter(e=>e.addKnownBy?.length)
  const events=archive?.events??[]
  // 部分公开的内容可另记一件见闻，不能把完整旧秘密复制给新受众来绕过原事件的授权。
  for(const prior of events){
    if(prior.type!=='秘密'||prior.status!=='active'||!prior.summary||signalValue(prior))continue
    const secret=fact(prior.summary)
    if(!secret)continue
    const authorized=new Set([...(prior.knownBy??[]),...(updates?.find(e=>e.id===prior.id)?.addKnownBy??[])])
    for(const e of memoryDelta?.newEvents??[]){
      if(e.knownBy?.some(id=>!authorized.has(id))&&[e.summary,e.quote,...(e.keywords??[])].some(v=>fact(v).includes(secret)))
        throw Error('不能将完整旧秘密另记给未获知者。须先用原事件的 addKnownBy 和本轮传达原句确认知情，异地还须实际送达。')
    }
  }
  if(!updates?.length)return
  const names=identities(save)
  for(const update of updates){
    const original=events.find(e=>e.id===update.id)
    if(!original||original.status==='corrected'||update.status==='corrected'||
      update.addKnownBy.some(id=>!conveyed(visible,update.quote,original,events,names,id,playerInput)))
      throw Error('addKnownBy 须引用原知情者向本人明确传达完整旧事的原句，异地须已送达。没有依据请撤去追加。')
  }
}
