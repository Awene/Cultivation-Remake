// 只复核本轮要扩展的知情范围。已结算历史仍按原来的事件增量重放。
const signal=/接头暗号|暗号|口令|密语|接头语/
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
function refersTo(event,text,events,sender){
  const value=signalValue(event)
  if(value){
    const stated=signalValue({quote:text})
    if(stated)return stated===value
    if(text.includes(value))return true
    // 存在两条可能的口令时，单说“原来的口令”不能指定任意一条。
    // 没有说出原文时，只接受作为传达宾语的完整暗号。提及其存在或谈论片段不等于送达。
    const object=/(?:把|将)(?:原来的?|原先的?|原|那条|这条|完整的?)?(?:接头暗号|暗号|口令|密语|接头语)(?=(?:完整地?|全部|如实|亲口|悄悄|低声|轻声|全都)*(?:说|告诉|转|告知|透露|传|交代|复述))|(?:原来的?|原先的?|原|那条|这条|完整的?)?(?:接头暗号|暗号|口令|密语|接头语)(?:了|一遍)?[。！]?$/
    return object.test(text)&&!/(?:假|另一个|另一条|别的|不同的|新的|新|有个|有)(?:暗号|口令|密语)|(?:暗号|口令|密语)(?:的|有|共|改|只|几|长|需|很|不|尚|还)/.test(text)&&
      !events.some(e=>e.id!==event.id&&e.type==='秘密'&&e.status!=='corrected'&&
        e.knownBy?.includes(sender)&&signalValue(e)&&signalValue(e)!==value)
  }
  if(event.summary&&text.includes(event.summary))return true
  const anchors=(event.keywords??[]).filter(k=>typeof k==='string'&&k.length>=2&&text.includes(k)&&
    !/^(秘密|约定|见闻|旧事|主角|传音|神识|消息)$/.test(k))
  if(anchors.some(k=>!events.some(e=>e.id!==event.id&&e.status!=='corrected'&&e.knownBy?.includes(sender)&&
      (e.keywords??[]).includes(k))))return true
  // 无关键词时仍可逐字指认原事实。完整摘录中的相同短语须比普通人名更具体。
  const source=event.summary??''
  for(let i=0;i+4<=text.length;i++){
    const word=text.slice(i,i+4)
    if(/^[\p{Script=Han}A-Za-z0-9]+$/u.test(word)&&source.includes(word))return true
  }
  return false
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
  }
  return [...names].sort(([a],[b])=>b.length-a.length)
}

// 只有传达者是玩家，才核对玩家是否明确撤回这次传达。其他知情者仍可自主行动。
function withheld(input,names,recipient){
  let stop=false
  for(const raw of String(input??'').split(/[。！？；，,;!?\n]/)){
    const part=raw.trim()
    if(!part||/听说|据说|回忆|上次|传闻/.test(part))continue
    const speaker=names.find(([n])=>part.startsWith(n))
    if(speaker&&speaker[1]!=='player')continue
    if(/^(?:我|自己)?(?:继续|依然|保持|依旧|仍然|全程|选择|决定|还是|只)?(?:不说话|一言不发|沉默|闭口不言|什么也不说|守口如瓶|不作声|默不作声|绝口不提|算了|撤回|取消|改主意|作罢)/.test(part)){
      stop=true
      continue
    }
    if(!transfer.test(part)&&!signal.test(part)&&!/泄露|透露/.test(part))continue
    const named=names.filter(([n,id])=>id!=='player'&&part.includes(n))
    if(named.length&&!named.some(([,id])=>id===recipient)){
      if(/(?:只|仅|唯独|单独)(?:把|将|向|对|告诉|转告|给|让)/.test(part))stop=true
      continue
    }
    if(uncertain.test(part)||partial.test(part)||signal.test(part)&&incomplete.test(part)||/不说|不许|不讲|别说|不泄露|不要|别告诉|不透露|保密|不得外传/.test(part))stop=true
    else if(transfer.test(part)&&named.some(([,id])=>id===recipient))stop=false
  }
  return stop
}

// 仅同一传达动作可构成证据。外层叙述决定发信人和收信人，对白只能补足内容。
// 从可见正文定位引文，不能先剪下引语再把其中的“你”当成现实中的传达者。
const quoted=/“[^”\n]*”|「[^」\n]*」|『[^』\n]*』|"[^"\n]*"|‘[^’\n]*’/g
function* disclosures(text,start,end){
  const mask=text.replace(quoted,s=>' '.repeat(s.length))
  const boundaries=/[，,。；;！!？?\n]/g
  let offset=0
  for(const cut of [...mask.matchAll(boundaries),{index:text.length,0:''}]){
    const left=Math.max(start,offset),right=Math.min(end,cut.index)
    if(right>left){
      const context=mask.slice(offset,cut.index+cut[0].length)
      const direct=mask.slice(left,right)
      // 前后省略的是修饰语或内容时不可借半句推断已经传达。
      if(!uncertain.test(context)&&!partial.test(context)&&
         !/想(?:把|将|向|对|告诉|转告)|试图|意欲|本想|虚构|戏文|信中写|信里写/.test(context)&&
         !incomplete.test(context)){
        yield {line:direct,content:text.slice(left,right)}
      }
    }
    offset=cut.index+1
    if(offset>=end)break
  }
}

function conveyed(visible,quote,event,events,names,receiver,playerInput){
  if(typeof quote!=='string'||!quote||!visible.includes(quote))return false
  const at=visible.indexOf(quote)
  for(const {line,content} of disclosures(visible,at,at+quote.length)){
    const people=[]
    for(let i=0;i<line.length;){
      const who=names.find(([label])=>line.startsWith(label,i))
      if(!who){i++;continue}
      people.push({id:who[1],at:i,end:i+who[0].length})
      i+=who[0].length
    }
    const from=people[0]
    if(!from||!event.knownBy?.includes(from.id))continue
    if(/(?:请|叫|让|要求|命令|转述|听闻|听到|转告)$/.test(line.slice(0,from.at)))continue
    if(from.id==='player'&&withheld(playerInput,names,receiver))continue
    const verb=transfer.exec(line.slice(from.end))
    if(!verb)continue
    verb.index+=from.end
    const recipient=people.find(p=>p.id===receiver)
    if(!recipient||recipient.at<=from.at)continue
    // “把原话告诉了某人”与“向某人转述”。有人在旁、听到名字、受人要求转述均不算送达。
    const intro=line.slice(from.end,Math.min(recipient.at,verb.index))
    if(people.some(p=>p.at>from.at&&p.at<verb.index&&p.id!==receiver&&p.id!==from.id))continue
    if(/(?:叫|请|让|命令|要求|提醒|想让|嘱咐)/.test(intro))continue
    if(recipient.at>verb.index){
      const gap=line.slice(verb.index+verb[0].length,recipient.at)
      if(!/^(?:了|给|过|与|于|向|到|给了)?$/.test(gap))continue
    }else if(!/(?:向|对|给|与|同|跟)$/.test(intro))continue
    if(/^(?:的|身[边旁后前侧]|旁边|一旁|背后|面前|身后的?)/.test(line.slice(recipient.end)))continue
    if(/^(?:不许|不要|别|提醒|让|请|叫|问)/.test(line.slice(recipient.end)))continue
    if(refersTo(event,content,events,from.id))return true
  }
  return false
}

export function verifyDisclosures(archive,memoryDelta,save,visible,playerInput){
  const updates=memoryDelta?.updatedEvents?.filter(e=>e.addKnownBy?.length)
  if(!updates?.length)return
  const events=archive?.events??[],names=identities(save)
  for(const update of updates){
    const original=events.find(e=>e.id===update.id)
    if(!original||original.status==='corrected'||update.status==='corrected'||
      update.addKnownBy.some(id=>!conveyed(visible,update.quote,original,events,names,id,playerInput)))
      throw Error('addKnownBy 须引用原知情者向本人明确传达完整旧事的原句，异地须已送达。没有依据请撤去追加。')
  }
}
