import {narration,positions,mentions} from './narration.mjs'
// 只用本轮可见正文核对明确的人物指代。称呼可重复，不能据此合并两个 ID。
function namesOf(save,drafts) {
  const names=new Map()
  const put=(id,label)=>{
    if(!id||!label||label==='初见之人')return
    if(!names.has(label))names.set(label,new Set())
    names.get(label).add(id)
  }
  for(const [name,p] of Object.entries(save.人物))if(p.npc信息){
    put(p.人物ID,name)
    put(p.人物ID,p.npc信息.称呼)
    for(const old of priorLabels(p.npc信息))put(p.人物ID,old)
  }
  for(const d of drafts){
    put(d.id,d.name)
    for(const a of d.aliases??[])put(d.id,a)
  }
  // 先找长名，不能把“阿青”认成“阿青娘”。
  let sorted=[]
  const occurrences=text=>{
    if(sorted.length!==names.size)sorted=[...names].sort(([a],[b])=>b.length-a.length)
    return mentions(text,sorted)
  }
  const actors=text=>new Set(occurrences(text).flatMap(m=>[...m.id]))
  return {names,actors,occurrences}
}

// 只查已公开、被新称呼替换的文字，缺省的旧档不补写，也不从人物书推定别名。
export function priorLabels(info){
  return Array.isArray(info?.曾用称呼)?info.曾用称呼.filter(x=>typeof x==='string'&&x&&x!=='初见之人'):[]
}

const reported=/传闻|听说|据说|听闻|听人说|据传|梦见|回忆|想起|提起|谈起|提到|谈到|转述|若是|假如|如果|假使|要是|明日|昨日|正要|打算|准备要/
const absent=/(?:尚未|没有|并未|未曾|未能|从未|还没|不曾|不肯|不会|未|没|不)(?:再|能|曾|亲自|真正|实际)*(?:现身|出现|露面|到|见|来|进|入|走(?!开|远|散)|赶|在场|出场|靠近|前来|赴约)|空无一人|远在|身在远方|里(?:之)?外|(?:仍|还)在远处|去世|不在场/
// 姓名可能只是领属语。“某的左眉”和“某的徒弟”必须区分，后者不能给本人作证。
export const otherSubject=/^(?:身[边旁后前侧]|旁边|眼前|面前|脚边|跟前|手下|座下|桌上|门下|背后|怀里|身畔|身边站着|背后的?那位)的?|^的(?:[堂表亲胞干外族小大小重同远近老长幼]*[兄弟姐妹父母孙姑姨舅叔侄甥婶妻妾儿女姊妹哥嫂仆徒师]|孩子|家人|亲属|家丁|随从|护卫|侍从|同伴|朋友|车夫|随从|随行|弟子|陌生人|另|一|那|身影的主人)/
const mention=/^(?:的|这|那)?(?:一幅|一张|一尊|那幅|那张)?(?:画像|肖像|遗像|脚印|足迹|名字|姓名|雕像|牌位|墓碑|题字|字迹|传记|落款|牌匾|笔迹)/
const sentence=/[。！？；!?;\n]/

export function appearanceProof(save,drafts,text){
  const {actors,names}=namesOf(save,drafts)
  const {main,ends}=narration(text),claims=new Map()
  return (d,quote,label)=>{
    if(label&&names.has(label)&&!names.get(label).has(d.id))return false
    for(const start of positions(text,quote))if(proves(d,quote,label,start))return true
    return false
  }
  function proves(d,quote,label,start){
    const scoped=main.slice(start,start+quote.length).trim()
    if(!scoped)return false
    const refs=actors(scoped)
    if(refs.size&&!refs.has(d.id))return false
    const explicit=[d.name,...(d.aliases??[])].filter(n=>n&&scoped.includes(n)&&names.get(n)?.size===1)
    if(refs.size&&!explicit.length)return false
    const masked=!refs.size&&label&&scoped.includes(label)&&!names.has(label)
    if(masked&&claims.has(label)&&claims.get(label)!==d.id)return false
    const token=masked?label:explicit.sort((a,b)=>scoped.indexOf(a)-scoped.indexOf(b))[0]
    const at=start+main.slice(start,start+quote.length).indexOf(token??scoped)
    const from=[...ends].findLast(end=>end<=at)??0
    const before=main.slice(from,at).split(sentence).at(-1)
    const head=before.split(/[，,]/).at(-1)
    const tail=main.slice(at+(token?.length??0)).split(/[。！；!;\n，,]/)[0].trim()
    // 否定和疑问只约束同一分句的登场动作。拒绝坐下、没有带伞或台词提问不否定本人到场。
    const now=/(?:此刻|眼下|这时|如今|刚刚|此时|现在)/.test(head+tail)
    const priorReport=before.slice(0,before.length-head.length)
    if((reported.test(head)&&!(now&&/(?:昨日|先前|曾经).+的$/.test(head)))||
        (/(?:传闻|传言|据说|听闻|听说|据传|倘若|假如|如果|假使|要是|若是)/.test(priorReport)&&!now)||
        absent.test(head+tail)||/[?？]/.test(tail)||
        /请|叫|让|等候|寻找|要找|转告|盼望|画像|念着|叫着|写着|刻着/.test(head)||
        otherSubject.test(tail)||mention.test(tail))return false
    if(!token){
      const prior=actors(before)
      const antecedent=before.split(/[，,]/).filter(Boolean).at(-1)??''
      const label=[d.name,...(d.aliases??[])].find(n=>n&&antecedent.includes(n))
      return prior.size===1&&prior.has(d.id)&&label!=null&&!otherSubject.test(antecedent.split(label).at(-1))&&
        !mention.test(antecedent.split(label).at(-1))&&!reported.test(before)&&
        /^(?:他|她|此人|那人|对方)/.test(scoped)&&!/他们|她们|别人/.test(scoped)&&!/[向对叫让问喊]/.test(before)
    }
    if(actors(head).size&&!/(?:相遇|见到|碰到|会合|并肩|携手|一道|一同|一起|结伴|同行)/.test(head+tail))return false
    if(masked)claims.set(label,d.id)
    return true
  }
}

// 仅从当面叙述或本人说出的第一人称自报中取名。写在信中、替人宣读和引用第三人不改称呼。
// 支持直接报姓名、姓和名分开说，以及向玩家亲口说明本名。引述里的自称不作为本人作证。
const selfName=/(?:自称|自报(?:家门|姓名|名号)(?:为|是)?|[“「『"](我叫|在下名叫|我姓)(?:([\p{Script=Han}]{1,2})[，,]\s*名(?:叫|为)?)?|亲口(?:告诉|告知)(?:你|我)[，,]?\s*(?:他|她|自己)(?:的)?本名(?:叫|是))[：:“「『"\s]*([\p{Script=Han}]{1,4})(?=$|[，,、。”」』"！；？;!?\s])/gu

// 连续两句允许用代词接回刚才的说话人。略称必须在本场唯一，不能用本名倒推指代。
function precedingSpeaker(prefix,speaker,actors,save,eligible){
  if(!/^(?:她|他)(?!们|人|的|身旁|身边)/.test(speaker.trim())||actors(speaker).size)return
  const pieces=prefix.split(sentence)
  pieces.pop()
  const prior=pieces.at(-1)?.trim()
  if(!prior||reported.test(prior)||reciting.test(prior)||/[：:“「『"]|另一|旁人|闻言|听见/.test(prior))return
  const candidates=new Set()
  for(const p of Object.values(save.人物)){
    if(!eligible.includes(p.人物ID)||!p.npc信息)continue
    const s=p.npc信息.称呼
    if(!s)continue
    const label=prior.startsWith(s)?s:s.length>=4&&prior.startsWith(s.slice(-2))?s.slice(-2):''
    if(!label||!/^(?:停下|转过|抬|轻|微|点|笑|看|低|开口|走|放下|摘下|收起|颔首|站|拱手|向你|对你)/.test(prior.slice(label.length)))continue
    if(otherSubject.test(prior.slice(label.length)))continue
    candidates.add(p.人物ID)
  }
  if(candidates.size!==1)return
  const [id]=candidates
  if([...actors(prior)].some(x=>x!==id))return
  return id
}
const reciting=/听到|听见|听着|目睹|听过|看见|看着|标明|念(?:道|着|出|了|信|稿|诗|书|词|课文|台词)|朗念|读|诵|复述|例句|台词|照着|纸上|笔下|信上|写|抄|刻|传来|有人|话未出口|没说出口|未及开口/
// 独立一段的自报。只回看上次对话结束后的连续镜头，不能拿报出的姓名反推人选。
// 必须从本场唯一的已知称呼起，沿同一人的动作接到开口。切人、引述、转场即断。
function dialogueSpeaker(visible,at,end,actors,save,eligible){
  const start=Math.max(0,at-320)
  const before=visible.slice(start,at)
  if(!/[。！？!?]\s*$/.test(before))return
  const lines=before.split(/[。！？!?；;\n]/).slice(start?1:0).map(t=>t.trim()).filter(Boolean).slice(-6)
  const i=lines.findLastIndex(t=>actors(t).size)
  if(i<0)return
  const lead=lines[i],ids=actors(lead)
  if(ids.size!==1)return
  const [id]=ids
  if(!eligible.includes(id))return
  const label=Object.values(save.人物).find(p=>p.人物ID===id)?.npc信息?.称呼
  if(!label||!lead.startsWith(label)||otherSubject.test(lead.slice(label.length)))return
  const chain=[lead.slice(label.length),...lines.slice(i+1)]
  const text=chain.join('。')
  if(reported.test(text)||/[“”「」『』"：:]|旁人|他人|另一|别人|一旁的|同伴|背后|身[旁边后]|弟子|徒弟|少年|少女|孩子|来人|有人|来客|众人|传音|传讯|转身离|离开|拒绝|不肯|沉默不语|假扮|冒充|演练|排练|自言自语/.test(text)||
     reciting.test(text.replace(/听见(?:了)?(?:问话|问询|询问|声音|动静|声响)|立刻|片刻|此刻/g,'')))return
  const reply=/^(?:听见|闻言|听罢|听完|停下|抬|点|颔首|笑|轻|微|低|看|放下|摘|解|伸手|整理|转过|开口|答|对你|向你)/
  if(!reply.test(chain[0]))return
  const pronouns=new Set()
  for(const part of chain.slice(1)){
    const m=/^([他她])/.exec(part)
    if(m)pronouns.add(m[1])
    if(/[他她](?:人|们|的(?:同伴|徒弟|妹妹|兄弟|姐姐|弟弟))|接话|抢答|插嘴|打断|冒充/.test(part))return
    // 允许动作后的服饰、面容描写，不越过未知人物的插话或动作。
    if(!/^(?:[他她](?:的)?(?:伸|抬|点|微|轻|笑|低|取|摘|解|开口|放|转|垂|看|缓|随|用|眼|目光|动作|手|肤色|脸|面|发)|[^，。]{0,8}(?:面巾|面纱|帷帽|斗笠|面具|衣袖|衣摆|布面|发丝|长发))/.test(part))return
  }
  if(pronouns.size>1)return
  // 对话之后的发言归属也不能指向另一人。
  const after=visible.slice(end).split(/[。！？；\n]/)[0].trim()
  const voice=/^([他她])(?:的)?(?:声|嗓|道|说|答|回答|开口)/.exec(after)
  if(voice&&pronouns.size&&!pronouns.has(voice[1]))return
  if(after&&!voice&&/说|答|道|声音|叫|喊|开口|传来/.test(after))return
  const cue=text.split(/[，。]/).at(-1)
  if(!voice&&(/[未没不]|拒绝/.test(cue)||!/(?:开口|回答|答道|说道|出声|报上|报出|启唇)$/.test(cue)))return
  return id
}

// 限定在连续三个部分：前句用已有称呼认人，玩家当面向同一个人问名，
// 紧邻的下一段只有该人开口。答词不参与找人，不能跨越插话或换景。
function addressedReply(visible,question,lead,target,actors,player){
  if(!target||target.requested||!question)return
  const {at,end}=question
  const words=visible.slice(at+1,end-1).trim()
  if(!/^(?:(?:(?:上回|上次|方才)?(?:还没|未曾|尚未)请教|请问|敢问|冒昧问一句)[，,]?\s*)?(?:你|您)?(?:叫什么(?:名字)?|怎么称呼|如何称呼|尊姓大名|姓甚名谁|芳名)[？?]$/.test(words))return
  const from=Math.max(0,at-240)
  const lines=visible.slice(from,at).split(sentence).slice(from?1:0).map(s=>s.trim()).filter(Boolean)
  const intro=lines.at(-1),prior=lines.at(-2)
  if(!intro)return
  // 玩家具名提问，答话人也以已有称呼重新出现。目光的宾语只能是刚才的
  // 发问人，不能将第三者、转述或插话当作同一人的动作延续。
  const named=lead.startsWith(target.alias)&&intro.startsWith(player)&&target.pronoun
  let offset=1
  if(named){
    const action=intro.slice(player.length)
    if(actors(intro).size||reported.test(action)||reciting.test(action))return
    const gesture=/^(?:(?:合上|收起|放下)[^，,：:你我他她]{1,14}[，,])?(?:抬起双手|抬手)?(?:朝|向|对)([他她])(?:拱了拱手?|拱手|抱拳|作揖)(?:问道?)?[：:]$/.exec(action)
    const speakers=actors(lead)
    if(gesture?.[1]!==target.pronoun||speakers.size!==1||!speakers.has(target.id))return
    offset=target.alias.length
  }else{
    if(!prior)return
    const asking=/^(?:走近了?[，,]\s*)?[你我](?:(?:停下脚步|停住脚步|站定)[，,]\s*)?(?:抬手)?(?:(?:向|朝|对)([她他])(?:拱了拱手?|拱手|抱拳|作揖|行礼)?(?:问道?|询问)?|问([她他]))[：:]$/.exec(intro)
    if(!asking)return
    const role=asking[1]||asking[2]
    if(role!==lead[0]||target.pronoun&&target.pronoun!==role)return
    const {id,alias}=target
    // 限定判断句中的中心名词或动作句的主语，不把称呼的领属、旁人或转述当先行词。
    const same=s=>s===alias||alias.length>=4&&s===alias.slice(-2)
    const label=/^(?:[她他]便|[她他]|那人)?正是(?:(?:上回|上次|先前|此前|方才)?(?:在[^，,。！？：:“”「」]{1,14})?(?:见过|遇见|遇到|碰见|见到)的)?(?:那位|那名)?([\p{Script=Han}]{2,12})$/u.exec(prior)?.[1]
    const action=prior.match(/^([\p{Script=Han}]{2,12}?)(?:走近|走来|停下脚步|停住脚步|站定|抬头|点头|颔首)了?$/u)?.[1]
    if(!same(label??action)||/^[她他]/.test(prior)&&prior[0]!==role)return
    if(reported.test(prior)||reciting.test(prior)||[...actors(prior)].some(other=>other!==id))return
    if(actors(lead).size)return
  }
  if(!/[：:]$/.test(lead))return
  const clauses=lead.slice(offset,-1).replace(/^闻言[，,]?\s*/,'').split(/[，,]/).map(s=>s.trim())
  // 音色可以修饰已明确的开口动作，单凭“传来声音”不认定为此人说话。
  if(/^(?:声音|声线|嗓音)[温润清亮柔和平静冷淡沉低缓轻悦脆朗哑]{1,6}$/.test(clauses.at(-1)))clauses.pop()
  const speech=clauses.pop()
  if(!/^(?:隔着(?:面巾|面纱|斗笠|面具))?(?:只|便|才|轻轻|缓缓)?(?:[轻低小柔沉]声)?(?:开口(?:道|说)?|回答|答道|回道|道|说|应道|答|说道)$/.test(speech))return
  const gaze=s=>named&&s.startsWith('目光在'+player)&&/^(?:脸上|面上|身上)(?:落|停)了?(?:一瞬|片刻)$/.test(s.slice(3+player.length))
  if(!clauses.every(s=>replyMotion.test(s)||s==='停住脚步'||named&&(s==='略一停顿'||gaze(s))))return
  return target.id
}

// 裸姓名本身不是证据。只接受紧邻的当面询名和单人答话，先认问答双方，最后才比对本名。
// 不拿玩家意图、规划安排或答案反推说话人，也不据此创建新别名。
const replyMotion=/^(?:闻言|停下(?:步子|脚步)|点(?:了点)?头|颔首|抬(?:起)?头|垂眸|一笑|略一迟疑|(?:隔着(?:面巾|面纱|斗笠))?(?:(?:朝|向)[你我]看|看了?[你我])了?(?:片刻|[一二两三几](?:眼|息|瞬))|(?:也|仍)?(?:没有|未)(?:揭开|摘下|取下|掀起)(?:面巾|面纱|斗笠)|(?:也|仍)?(?:没有|没|未)多说(?:什么|别的)?)$/
function nameAnswers(save,visible,eligible,quotes,actors,target){
  const answers=new Map()
  const labels=new Map(),people=new Map()
  for(const [key,p] of Object.entries(save.人物)){
    const id=p.人物ID,info=p.npc信息
    if(!info||!eligible.includes(id))continue
    people.set(id,key)
    for(const s of [info.称呼,...priorLabels(info)]){
      if(!s||s==='初见之人')continue
      for(const label of s.length>=4?[s,s.slice(-2)]:[s]){
        if(!labels.has(label))labels.set(label,new Set())
        labels.get(label).add(id)
      }
    }
  }
  if(!people.size)return answers
  const roles=[...labels.keys()].sort((a,b)=>b.length-a.length)
  const single=people.size===1?people.keys().next().value:undefined
  function person(label){
    const ids=labels.get(label)
    if(ids)return ids.size===1?ids.values().next().value:undefined
    return /^[她他]?$/.test(label)?single:undefined
  }
  function directAnswer(question,lead){
    // 限制问句的宾语，避免“她师父叫什么”或关于第三人的问话替本人作证。
    const query=/^[你我](?:在[^，,。！？]{1,12}站定[，,])?(?:开口|轻声|低声|当面|直接)?(?:向(.{1,12}?))?(?:询问|问道|问起|问)(.{0,12}?)(?:怎么称呼|如何称呼|叫什么(?:名字)?|姓名|名字|本名|芳名|尊姓大名|姓甚名谁)$/u.exec(question)
    if(!query)return
    const object=query[2].replace(/(?:敢问|请问|你|您|的)$/,'')
    if(query[1]&&object)return
    const asked=query[1]||object
    const id=person(asked)
    if(!id)return
    const role=roles.find(k=>lead.startsWith(k))??lead.match(/^[她他]/)?.[0]
    if(!role)return
    if(/^[她他]$/.test(role)){
      if(/^[她他]$/.test(asked)&&role!==asked)return
    }else if(person(role)!==id)return
    const tail=lead.slice(role.length)
    if(otherSubject.test(tail)||actors(tail).size||reported.test(tail))return
    const clauses=tail.split(/[，,]/).map(s=>s.trim())
    // 只跨同一个人的短动作，不穿过另一个发话人、引用、意向或否定。
    if(!/^(?:只|才|便|随即|随后|轻轻|缓缓|向你|对你|向我|对我)*(?:[低轻小柔沉]声)?(?:开口)?(?:道|说|说道|回答|答道|答|回道|应道|报上本名|报出姓名)[：:]$/.test(clauses.pop()))return
    if(!clauses.every(s=>replyMotion.test(s)))return
    return id
  }
  let previous
  for(const [at,end] of quotes){
    const prior=previous
    previous={at,end}
    const answer=/^\s*(?:我叫|在下名叫)?([\p{Script=Han}]{2,4})[。！.!]?\s*$/u.exec(visible.slice(at+1,end-1))
    if(!answer)continue
    const preceding=visible.slice(Math.max(at-220,prior?.end??0),at).trimEnd()
    const start=Math.max(preceding.lastIndexOf('。'),preceding.lastIndexOf('？'),preceding.lastIndexOf('?'))
    const lead=preceding.slice(start+1).trim()
    if(!lead||lead.length>100||/[；;！!\n]/.test(lead))continue
    let question
    if(start!==-1)question=preceding.slice(0,start).trim().split(sentence).at(-1)?.trim()
    else if(prior){
      const asked=visible.slice(prior.at+1,prior.end-1).trim()
      const intro=visible.slice(Math.max(0,prior.at-100),prior.at).trim().split(sentence).at(-1)?.trim()
      if(!/[：:]$/.test(intro)||!/[？?]$/.test(asked))continue
      question=intro.slice(0,-1)+asked.slice(0,-1)
    }
    if(!question||question.length>80)continue
    const linked=start===-1&&addressedReply(visible,prior,lead,target,actors,save.玩家名??'沈青舟')
    const id=linked||directAnswer(question,lead)
    if(!id)continue
    const after=visible.slice(end,end+96).trimStart().split(sentence)[0]
    if(linked&&reciting.test(after))continue
    if(/抢答|插话|代答|替.{0,12}(?:答|报|说)|声音.{0,10}(?:传来|来自)|说话的|(?:别人|旁人|另[一有]).{0,6}(?:说|答|道)/.test(after)||
       /(?:说|回答|答道|应道|开口)/.test(after)&&[...actors(after)].some(other=>other!==id))continue
    const alias=answer[1]
    if(people.get(id)===alias)answers.set(at,{id,alias,pos:at+1+answer[0].lastIndexOf(alias)})
  }
  return answers
}

// 独立答语采用后置发话提示。必须先有问向本人的上一段话，随后镜头中的
// 具名主语、连续动作和引号后的代词全部一致。回答里的名字不用于找人。
function attributedAddress(visible,at,end,quotes,actors,target,playerNames){
  if(!target?.requested||!end)return
  const {id,alias,pronoun,requested}=target
  const answer=visible.slice(at+1,end-1)
  if(answer!==requested)return
  const voice=visible.slice(end).trimStart().split(sentence)[0]
  if(!voice.startsWith(pronoun)||!/^(?:说道|说|答道|回答道)$/.test(voice.slice(1)))return
  const prior=[...quotes].findLast(([i])=>i<at)
  if(!prior||!/怎么称呼你[？?]$/.test(visible.slice(prior[0]+1,prior[1]-1)))return
  const ask=visible.slice(0,prior[0]).trim().split(sentence).at(-1)
  if(!/^[你我]/.test(ask)||!ask.endsWith(alias+'：')||!/[，,]问/.test(ask)||reported.test(ask)||reciting.test(ask))return
  const text=visible.slice(prior[1],at).trim()
  const lines=text.split(sentence).map(s=>s.trim()).filter(Boolean)
  if(text.length>150||lines.length!==2||!lines[0].startsWith(alias)||!lines[1].startsWith(pronoun))return
  const ids=actors(text)
  if(ids.size!==1||!ids.has(id)||otherSubject.test(lines[0].slice(alias.length))||otherSubject.test(lines[1].slice(1)))return
  const chain=text.slice(alias.length).replace(/(?:朝|向|对)[我你](?:这边)?看/g,'看')
  if([...playerNames].some(n=>chain.includes(n))||reported.test(chain)||reciting.test(chain)||/[你我：:“”「」]|旁人|别人|同伴|弟子|师父|来人|另一|插嘴|抢答|接话|代答|说|传音/.test(chain))return
  if(!/^(?:把|抬|放|点|收|停|垂|转)/.test(lines[1].slice(1)))return
  return id
}

// “我对身边的甲说”只出现一个 NPC，也只能证明甲被提到。先找主语位置，
// 再核对到开口为止有无换人。玩家是受话人时（“甲向我说”）仍允许甲自报。
function namedSpeaker(cue,occurrences,playerNames){
  const who=occurrences(cue).at(-1)
  if(!who||[...playerNames].some(name=>name.length>=who.label.length&&cue.startsWith(name,who.at)))return false
  const before=cue.slice(0,who.at).split(/[，,]/).at(-1).trim()
  if(before&&!/^(?:这时|此时|这时候|随后|接着|只见|却见|那位|那名|一旁的|身旁的|旁边的|对面的|身边的)+$/.test(before))return false
  const rest=cue.slice(who.end)
  if(otherSubject.test(rest)||/(?:听|等|由|换|轮到|示意|打断|插嘴|抢答|代答|接话)(?:了|着|到)?[他她你我]/.test(rest))return false
  const player=[...playerNames,'我','你'].map(s=>[s,true]).sort(([a],[b])=>b.length-a.length)
  for(const {at,end} of mentions(rest,player)){
    if(/在$/.test(rest.slice(0,at))&&/^(?:身边|面前|跟前|对面|身旁)/.test(rest.slice(end)))continue
    if(!/(?:向|朝|冲|对|跟|同|望|看|瞧|告诉|告知|回答|回复|回应|面向|转向|面对|看向|看了|望了|望向|看着|对着|朝着|冲着)$/.test(rest.slice(0,at)))return false
  }
  return true
}

export function publicIntroductions(save,visible,eligible,panels,onName,answerTarget){
  if(!eligible?.length||!answerTarget&&!/(?:问|自称|自报|我叫|我姓|在下名叫|亲口(?:告诉|告知))/.test(visible))return
  const {actors,names,occurrences}=namesOf(save,[])
  const player=save.玩家名??'沈青舟',label=save.人物[player]?.本局校录?.称呼
  const playerNames=new Set([player,typeof label==='string'?label.trim():''].filter(Boolean))
  const {main,quotes,ends}=narration(visible)
  // 前一段发言中的听者或说话人不能自动延续为下一段的自报者。
  const cue=main.split('')
  for(const end of ends)cue[end-1]='\n'
  const narrationOnly=cue.join('')
  const answers=(answerTarget||visible.includes('问'))?nameAnswers(save,visible,eligible,quotes,actors,answerTarget):new Map()
  const statements=new Map([...visible.matchAll(selfName)].map(m=>[m.index,m]))
  for(const at of [...new Set([...statements.keys(),...answers.keys()])].sort((a,b)=>a-b)){
    const reply=answers.get(at)
    if(reply){
      record(reply.id,reply.alias,reply.pos)
      continue
    }
    const match=statements.get(at)
    // “他自称某某”中的自称位于他人台词内，不能绑定引号外的说话人。
    if(match[1]?!quotes.has(at):main[at]!==visible[at])continue
    const prefix=narrationOnly.slice(0,at)
    const speaker=prefix.split(sentence).at(-1)
    const ids=actors(speaker)
    const previous=!ids.size&&match[1]?(speaker.trim()
      ?precedingSpeaker(prefix,speaker,actors,save,eligible)
      :dialogueSpeaker(visible,at,quotes.get(at),actors,save,eligible)??
        attributedAddress(visible,at,quotes.get(at),quotes,actors,answerTarget,playerNames)):null
    if(previous)ids.add(previous)
    if(!previous&&!namedSpeaker(speaker,occurrences,playerNames))continue
    if(ids.size!==1||reported.test(speaker)||reciting.test(speaker)||
       /(?:让|叫|要求|请|问|假扮|冒充|否认|不再|并非|不曾|没有|并未|未曾|不肯|拒绝|据称|转述|[他她]人)|[不未没]$/.test(speaker))continue
    if((match[1]==='我姓')!==!!match[2])continue
    const [id]=ids, alias=(match[2]??'')+match[3]
    if(alias.length<2||alias.length>4)continue
    const local=speaker.split(/[，,]/).at(-1).trim()
    const direct=/^(?:[他她](?:随即|便|又|才|随后)?)?(?:[向朝对][我你])?(?:亲口)?(?:自报姓名|开口(?:说|道)|说|道|说道|回答|报出姓名)[：:]?$/.test(local)
    const voice=previous&&/^(?:面纱|帘|斗笠|口罩)(?:下|后|里)传出[^，。]{0,12}声音[：:]$/.test(local)
    if(local&&!direct&&!voice&&!actors(local).has(id)&&!/^(?:随后|接着|又|便|再|才|转身|微笑|笑|抱拳|作揖|拱手|摘下|揭下|郑重|缓缓|[低轻沉柔朗高扬颤小]声|纠正|改口|答道|道|说)/.test(local))continue
    if(!eligible.includes(id)||/^(?:自己|一位|一个|来自|只是|路过|不知|并非|姓|名叫|是|叫|本|有|无意|愿意|可以|不|在|打算|并未|能|曾|受)/.test(alias))continue
    record(id,alias,at+match[0].length-match[3].length,speaker)
  }
  function record(id,alias,pos,speaker=''){
    if(playerNames.has(alias))return
    if(names.has(alias)&&(!names.get(alias).has(id)||names.get(alias).size>1))return
    const [key,p]=Object.entries(save.人物).find(([,person])=>person.人物ID===id)
    const info=p.npc信息,old=info.称呼
    if([key,old,...priorLabels(info)].some(n=>n&&speaker.includes(n)&&otherSubject.test(speaker.split(n).at(-1))))return
    onName?.(id,alias,pos)
    if(alias===key)info.姓名已公开=true
    if(alias===old)return
    const prior=new Set(priorLabels(info))
    if(old&&old!==key&&old!=='初见之人')prior.add(old)
    prior.delete(alias)
    if(prior.size)info.曾用称呼=[...prior]
    else delete info.曾用称呼
    info.称呼=alias
    names.set(alias,new Set([id]))
    for(const panel of Object.values(panels))if(panel.characterId===id&&panel.kind==='return')panel.data.称呼=alias
  }
}

// 年龄只与当前外观段比较。疤痕的来历、过去经历、扮相和旁人的年龄不属于本人的当前年貌。
const apparent=/(?:(\d+|[零一二两三四五六七八九十百千]+)(周岁|来岁|余岁|多岁|岁|有余|出头|旬))|少年|少女|年轻人|青年|孩童|稚童|弱冠|及笄|老翁|老妪|年迈的老人|垂暮老人|老年人|年逾花甲|古稀|耄耋/g
function apparentYears([word,value,unit]){
  if(!value)return /少年|少女|年轻人|青年|孩童|稚童|弱冠|及笄/.test(word)?18:70
  if(/[百千]/.test(value))return 100
  const digit=c=>'零一二三四五六七八九'.indexOf(c==='两'?'二':c)
  // “十七八岁”只取年段，不能据此回写精确年龄。
  const [tens,ones]=value.split('十')
  const n=/^\d+$/.test(value)?Number(value):ones==null?digit(tens[0]):
    10*(tens?digit(tens[0]):1)+(ones?digit(ones[0]):0)
  return unit==='旬'?n*10:n
}
export function ageConflict(p,description) {
  const age=p.寿元?.外观年龄
  if(typeof description!=='string'||!description||age==null||p.种族!=='人族'||p.修炼进度?.大境界!=='凡人')return false
  return description.split(/[，。；,\n]/).some(part=>{
    for(const m of part.matchAll(apparent)){
      const before=part.slice(0,m.index),after=part.slice(m.index+m[0].length)
      const context=before.split(/却|但|反而|如今|眼下|此刻/).at(-1)
      if(/曾经|当年|少时|少年时|小时候|年轻时|昔日|不似|不像|并非|不是|不再|没有(?:半点|丝毫)?$|身[旁后边前侧]|旁边|搀扶|扶着|牵着|背着|[他她]人|女儿|儿子/.test(context)||
         /^(?:那一?年|那时|生日|时|以前|之前|以来|留下|旧伤)/.test(after))continue
      if(/易容|驻颜|返老|扮作|扮成|化形|童颜|乔装|反串/.test(context)&&
         !/(?:不曾|没有|并非|未|没|并未)(?:易容|驻颜|扮|乔装|反串)/.test(context))continue
      const years=apparentYears(m)
      if(age>=60&&years<=34||age<=34&&years>=60||
         age>34&&age<60&&(years<16||years>=80))return true
    }
    return false
  })
}

// 只验证本次实际新增的片段。引文负责指出变化，句内上文负责辨认省略的主语。
export function provesDescription(save,id,field,text,quote,next){
  const {main,ends}=narration(text)
  const {occurrences}=namesOf(save,[])
  const compact=s=>s.replace(/[\s，,。；;！!？?]/g,'')
  const feature=compact(next)
  if(!feature)return false
  for(const start of positions(text,quote.trim())){
    const stop=start+quote.trim().length
    let left=0,subject,conditional=false
    for(const m of main.matchAll(/[，,。；;！!？?\n]|$/g)){
      const end=m.index
      const clause=main.slice(left,end)
      if([...ends].some(i=>i>left&&i<=end))subject=undefined
      const refs=occurrences(clause)
      if(refs.length){
        const first=refs[0],tail=clause.slice(first.end)
        subject=first.id.size===1&&!otherSubject.test(tail)&&!mention.test(tail)&&
          !/(?:向|对|给|请|问|见|看|望着|交给)$/.test(clause.slice(0,first.at))?[...first.id][0]:undefined
      }else if(/^(?:她们|他们|对方|旁人|那人|另一|一旁的|你|我)/.test(clause))subject=undefined
      if(/假设|假如|如果|倘若|要是|传闻|据说|听说|听闻/.test(clause))conditional=true
      if(subject===id&&!conditional&&end>start&&left<stop&&!/[?？]/.test(m[0])&&
         !/(?:没有|并未|不曾|从未|并非|不肯|不愿|未曾|尚未|还没|拒绝|打算|计划|准备|明日|想要|原本|回忆|过去|当年|可能|差点|险些)/.test(clause)){
        const fragment=compact(main.slice(Math.max(left,start),Math.min(end,stop)))
        // 除了原词，只兼容同一部位的确定性改写，例如“剃去了眉毛”与“眉毛剃净”。
        const shaved=/^(.+?)剃(?:净|光)$/.exec(feature)
        const match=fragment.includes(feature)||shaved&&/剃(?:去|光|净)/.test(fragment)&&fragment.includes(shaved[1])
        const worn=/(?:换[上成穿了]|穿[着戴了上下]|披[上着了]|戴[上着了]|系[上着了]|套[上着了]|围[上着了]|身[穿着披]|换装|着一|衣[袖襟摆]|袖口|领口|衣上)/.test(clause)
        if(match&&(field!=='着装'||worn))return true
      }
      if(end>=stop)break
      if(!/[，,]/.test(m[0])){subject=undefined;conditional=false}
      left=end+1
    }
  }
  return false
}
