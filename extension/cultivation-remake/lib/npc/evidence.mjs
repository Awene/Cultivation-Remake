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
  }
  for(const d of drafts){
    put(d.id,d.name)
    for(const a of d.aliases??[])put(d.id,a)
  }
  // 先找长名，不能把“阿青”认成“阿青娘”。
  const sorted=[...names.keys()].sort((a,b)=>b.length-a.length)
  const actors=text=>{
    const ids=new Set()
    for(const name of sorted)if(text.includes(name)){
      for(const id of names.get(name))ids.add(id)
      text=text.replaceAll(name,' ')
    }
    return ids
  }
  return {names,actors}
}

const indirect=/传闻|听说|据说|听闻|梦见|想起|回忆|提起|谈起|若是|假如|如果|尚未|没有|并未|未曾|未能|未到|没来|不在场|不曾|不会来|还没|并非|并不|不肯|[?？]/
const boundary=/[。！？；!?;\n]/
export function appearanceProof(save,drafts,text){
  const {actors,names}=namesOf(save,drafts)
  return (d,quote,label)=>{
    const start=text.indexOf(quote)
    const before=text.slice(0,start).split(boundary).at(-1)
    const tail=/[。！；!;\n]$/.test(quote)?'':text.slice(start+quote.length).split(/[。！；!;\n]/)[0]
    const part=before.split(/[，,]/).at(-1)+quote
    if(indirect.test(part)||/^[?？]/.test(tail)||/^(?:没有|并未|尚未|未曾|没来|不曾|不在)/.test(tail))return false
    const refs=actors(quote)
    if(label&&names.has(label)&&!names.get(label).has(d.id))return false
    if(refs.has(d.id)){
      const local=[d.name,...(d.aliases??[])].filter(name=>name&&quote.includes(name))
      if(!local.some(name=>names.get(name)?.size===1))return false
      const head=part.slice(0,Math.min(...local.map(name=>part.indexOf(name))))
      // “甲想请乙来”“甲提到乙”不表示乙在场。引文只截人名时仍要核对主语。
      if(/(?:请|叫|让|等候|提到|谈到|寻找|要找|明日|转告|若见|要是|假使|据传|听人说|没见到|见不到)/.test(head))return false
      if(refs.size>1&&actors(head).size&&!/(?:相遇|见到|碰到|会合|一道|一同|一起)/.test(part))return false
      return true
    }
    if(refs.size)return false
    // 蒙面、化名或身份尚未公开，允许可见原句中的唯一称呼，不准借同楼已知他人署名。
    if(label&&quote.includes(label)&&!actors(part).size&&!names.has(label))return true
    const prior=actors(before)
    return prior.size===1&&prior.has(d.id)&&text.lastIndexOf(quote)===start&&!indirect.test(before)&&
      /^(?:他|她|此人|那人|对方)/.test(quote)&&!/他们|她们|别人/.test(quote)&&!/[向对叫让问喊]|[“”「」]/.test(before)
  }
}

// 仅更新当前公开称呼。姓名键、人物 ID、旧楼和资产归属不改。转述、同名及多人歧义不自动认领。
export function publicIntroductions(save,visible,eligible,panels){
  if(!eligible?.length||!/(?:自称|自报|我叫|在下名叫)/.test(visible))return
  const {actors,names}=namesOf(save,[])
  for(const line of visible.split(boundary)){
    const match=/(?:自称|自报(?:家门|姓名|名号)(?:为|是)?|[“「](?:我叫|在下名叫))[：:“「\s]*([\p{Script=Han}]{2,4})(?=$|[，,、”」\s])/u.exec(line)
    if(!match||indirect.test(line))continue
    const speaker=line.slice(0,match.index)
    const ids=actors(speaker)
    if(ids.size!==1||/(?:让|叫|要求|请|问|假扮|冒充|否认|没有|并未|不肯|拒绝|据称|转述|[他她]人|[你我])/.test(speaker)||/[不未没]$/.test(speaker))continue
    const [id]=ids, alias=match[1]
    if(!eligible.includes(id)||/^(?:自己|一位|一个|来自|只是|路过|不知|并非|姓|名叫|是|叫|本|有|无意|愿意|可以|不|在|打算|并未|能|曾|受)/.test(alias))continue
    if(names.has(alias)&&(!names.get(alias).has(id)||names.get(alias).size>1))continue
    const p=Object.values(save.人物).find(person=>person.人物ID===id)
    p.npc信息.称呼=alias
    names.set(alias,new Set([id]))
    for(const panel of Object.values(panels))if(panel.characterId===id&&panel.kind==='return')panel.data.称呼=alias
  }
}

// 只拒绝当下外观的跨年段硬冲突。驻颜、化形和特殊年貌均沿用生成器的外观年龄。
export function ageConflict(p,description) {
  const age=p.寿元?.外观年龄
  if(typeof description!=='string'||!description||age==null||p.种族!=='人族'||p.修炼进度?.大境界!=='凡人')return false
  return description.split(/[，。；,\n]/).some(part=>{
    if(/曾经|当年|少时|少年时|小时候|年轻时|昔日|不似|不像|并非|不是|不再|易容|驻颜|返老|扮作|扮成|化形|童颜|身旁|旁边|[他她]人|女儿|儿子/.test(part))return false
    const ages=Array.from(part.matchAll(/(\d+|[零一二两三四五六七八九十百千]+)(?:来|余|多)?岁/g),m=>m[1])
    if(age>=60)return /(?:少年|少女|年轻人|青年|孩童|稚童)(?!时代|时|时期)/.test(part)||
      ages.some(n=>/^(?:[12]?\d|二?十[一二三四五六七八九]?|[一二三四五六七八九])$/.test(n))
    if(age<=30)return /老翁|老妪|年迈的老人|垂暮老人|老年人|年逾花甲/.test(part)||
      ages.some(n=>/^(?:[6-9]\d|[六七八九]十[一二三四五六七八九]?)$/.test(n))
    return false
  })
}
