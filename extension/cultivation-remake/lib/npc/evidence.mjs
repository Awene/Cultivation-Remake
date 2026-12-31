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
  const actors=text=>{
    if(sorted.length!==names.size)sorted=[...names.keys()].sort((a,b)=>b.length-a.length)
    const ids=new Set()
    for(const name of sorted)if(text.includes(name)){
      for(const id of names.get(name))ids.add(id)
      text=text.replaceAll(name,' ')
    }
    return ids
  }
  return {names,actors}
}

// 只查已公开、被新称呼替换的文字，缺省的旧档不补写，也不从人物书推定别名。
export function priorLabels(info){
  return Array.isArray(info?.曾用称呼)?info.曾用称呼.filter(x=>typeof x==='string'&&x&&x!=='初见之人'):[]
}

const reported=/传闻|听说|据说|听闻|听人说|据传|梦见|回忆|想起|提起|谈起|提到|谈到|转述|若是|假如|如果|假使|要是|明日|昨日|正要|打算|准备要/
const absent=/(?:尚未|没有|并未|未曾|未能|从未|还没|不曾|不肯|不会|未|没|不)(?:再|能|曾|亲自|真正|实际)*(?:现身|出现|露面|到|见|来|进|入|走|赶|在场|出场|靠近|前来|赴约)|空无一人|远在|身在远方|里(?:之)?外|(?:仍|还)在远处|去世|不在场/
const otherSubject=/^(?:的|身[边旁后]的?|旁边的?)(?:儿子|女儿|孩子|孙|父|母|兄|弟|姐|妹|徒|家人|亲属|侍从|同伴|师|朋友|陌生人|另|一|那|身影的主人)/
const mention=/^(?:的|这|那)?(?:一幅|一张|一尊|那幅|那张)?(?:画像|肖像|名字|姓名|雕像|牌位|墓碑|题字|字迹|传记|落款|牌匾|笔迹)/
const sentence=/[。！？；!?;\n]/
const speech=/“[^”\n]*”|「[^」\n]*」|『[^』\n]*』|"[^"\n]*"|‘[^’\n]*’/g
// 遮去话语和题字，维持偏移，使引文即使裁掉了左右引号也能按原文位置核验。
const narration=text=>text.replace(speech,x=>' '.repeat(x.length))

export function appearanceProof(save,drafts,text){
  const {actors,names}=namesOf(save,drafts)
  const main=narration(text),claims=new Map()
  return (d,quote,label)=>{
    const start=text.indexOf(quote)
    if(start<0||label&&names.has(label)&&!names.get(label).has(d.id))return false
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
    const before=main.slice(0,at).split(sentence).at(-1)
    const head=before.split(/[，,]/).at(-1)
    const tail=main.slice(at+(token?.length??0)).split(/[。！；!;\n，,]/)[0].trim()
    // 否定和疑问只约束同一分句的登场动作。拒绝坐下、没有带伞或台词提问不否定本人到场。
    if(reported.test(head)||absent.test(head+tail)||/[?？]/.test(tail)||
        /请|叫|让|等候|寻找|要找|转告|盼望|画像|念着|叫着|写着|刻着/.test(head)||
        otherSubject.test(tail)||mention.test(tail))return false
    if(!token){
      const prior=actors(before)
      return prior.size===1&&prior.has(d.id)&&text.lastIndexOf(quote)===start&&!reported.test(before)&&
        /^(?:他|她|此人|那人|对方)/.test(scoped)&&!/他们|她们|别人/.test(scoped)&&!/[向对叫让问喊]/.test(before)
    }
    if(actors(head).size&&!/(?:相遇|见到|碰到|会合|一道|一同|一起|结伴|同行)/.test(head+tail))return false
    if(masked)claims.set(label,d.id)
    return true
  }
}

// 仅从当面叙述或本人说出的第一人称自报中取名。写在信中、替人宣读和引用第三人不改称呼。
const selfName=/(?:自称|自报(?:家门|姓名|名号)(?:为|是)?|[“「『"](我叫|在下名叫))[：:“「『"\s]*([\p{Script=Han}]{2,4})(?=$|[，,、。”」』"！；？;!?\s])/gu
const reciting=/读|诵|复述|例句|台词|照着|纸上|笔下|信上|写|抄|刻|传来|有人|话未出口|没说出口|未及开口/
export function publicIntroductions(save,visible,eligible,panels){
  if(!eligible?.length||!/(?:自称|自报|我叫|在下名叫)/.test(visible))return
  const {actors,names}=namesOf(save,[])
  const main=narration(visible)
  for(const match of visible.matchAll(selfName)){
    // “他自称某某”中的自称位于他人台词内，不能绑定引号外的说话人。
    const at=match.index
    if(!match[1]&&main[at]!==visible[at])continue
    const speaker=main.slice(0,at).split(sentence).at(-1)
    const ids=actors(speaker)
    if(ids.size!==1||reported.test(speaker)||reciting.test(speaker)||
       /(?:让|叫|要求|请|问|假扮|冒充|否认|没有|并未|未曾|不肯|拒绝|据称|转述|[他她]人)|[不未没]$/.test(speaker))continue
    const [id]=ids, alias=match[2]
    const local=speaker.split(/[，,]/).at(-1).trim()
    if(local&&!actors(local).has(id)&&!/^(?:随后|接着|又|便|再|才|转身|微笑|笑|抱拳|作揖|拱手|摘下|揭下|郑重|缓缓|低声|道|说)/.test(local))continue
    if(!eligible.includes(id)||/^(?:自己|一位|一个|来自|只是|路过|不知|并非|姓|名叫|是|叫|本|有|无意|愿意|可以|不|在|打算|并未|能|曾|受)/.test(alias))continue
    if(names.has(alias)&&(!names.get(alias).has(id)||names.get(alias).size>1))continue
    const [key,p]=Object.entries(save.人物).find(([,person])=>person.人物ID===id)
    const info=p.npc信息,old=info.称呼
    if([key,old,...priorLabels(info)].some(n=>n&&speaker.includes(n)&&otherSubject.test(speaker.split(n).at(-1))))continue
    if(alias===old)continue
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
const apparent=/(?:\d+|[零一二两三四五六七八九十百千]+)(?:来岁|余岁|多岁|岁|有余|出头)|少年|少女|年轻人|青年|孩童|稚童|弱冠|及笄|老翁|老妪|年迈的老人|垂暮老人|老年人|年逾花甲|古稀|耄耋/g
export function ageConflict(p,description) {
  const age=p.寿元?.外观年龄
  if(typeof description!=='string'||!description||age==null||p.种族!=='人族'||p.修炼进度?.大境界!=='凡人')return false
  return description.split(/[，。；,\n]/).some(part=>{
    for(const m of part.matchAll(apparent)){
      const before=part.slice(0,m.index),after=part.slice(m.index+m[0].length)
      if(/曾经|当年|少时|少年时|小时候|年轻时|昔日|不似|不像|并非|不是|不再|没有|易容|驻颜|返老|扮作|扮成|化形|童颜|身旁|旁边|[他她]人|女儿|儿子/.test(before)||
         /^(?:那年|那时|时|以前|之前|以来|留下|旧伤)/.test(after))continue
      const value=m[0].replace(/(?:来岁|余岁|多岁|岁|有余|出头)$/,'')
      if(age>=60&&/^(?:少年|少女|年轻人|青年|孩童|稚童|弱冠|及笄|[12]?\d|二?十[一二三四五六七八九]{0,2}|[一二三四五六七八九])$/.test(value))return true
      if(age<=34&&/^(?:老翁|老妪|年迈的老人|垂暮老人|老年人|年逾花甲|古稀|耄耋|[6-9]\d|[六七八九]十[一二三四五六七八九]{0,2})$/.test(value))return true
    }
    return false
  })
}
