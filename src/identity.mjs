import {publicIntroductions,priorLabels} from '../lib/npc/evidence.mjs'
import {mentions,narration} from '../lib/npc/narration.mjs'

// 仅用于匹配。绝不将解码后的外部字符串当 HTML 输出，也不以伪造的格式标签作自报证据。
function displayed(text){
  return text.replace(/<[^<>]*>/g,'')
    .replace(/&#(x[\da-f]{1,8}|\d{1,9});?/gi,(raw,n)=>{
      const cp=n[0].toLowerCase()==='x'?Number.parseInt(n.slice(1),16):Number(n)
      return cp<=0x10ffff?String.fromCodePoint(cp):raw
    })
    .replace(/&(?:ZeroWidthSpace|Negative(?:VeryThin|Thin|Medium|Thick)Space|zwnj|zwj|shy|NoBreak);|[\u00ad\u200b-\u200f\u202a-\u202e\u2060-\u206f\ufeff]/gi,'')
    .replace(/[*_~\x60]+/g,'')
    .replace(/我姓([\p{Script=Han}]{1,2})[，,]\s*名(?:叫|为)?([\p{Script=Han}]{1,3})/gu,'我叫$1$2')
}

// 玩家直接指定的匿名相遇也要进入初见核验。只匹配唯一完整身份，不按搜索结果或模糊关键词认人。
// 返回的是本轮候选，实际安装仍须经过原来的登场引文、称呼和离场核验。
export function maskedEncounter(input,entries){
  const {main}=narration(String(input??''))
  if(!withheld(main)||/假如|如果|若是|要是|回忆|听说|听闻|据说|传闻|梦见|曾经|昨日|上回|上次|想起|打算|是否|能否|或许|可能|改口|取消|撤回|算了|并没|未能|没见|没有见|传讯|传音|并非|认错|冒充|假扮|[?？]/.test(main))return
  const parts=main.split(/[，,；;。！？!?\n]/)
  const meetings=parts.map(p=>/^(?:我|我在[^，。]{1,16}?|我又|转身|随后|又|恰好|正好)?(?:遇见|碰见|遇到|见到|碰到|偶遇)(?:了)?(?:那位|那名|一位|一名)?([\p{Script=Han}]{2,32})$/u.exec(p.trim())?.[1]).filter(Boolean)
  if(meetings.length!==1)return
  const compact=s=>s?.replace(/[·\s的]/g,'')
  const who=compact(meetings[0])
  if(!who||who.length<2)return
  const matches=[]
  for(const e of entries.values()){
    const identity=e.layers?.public?.identity?.split(/[，,。；;\n]/)[0]
    if([e.name,e.title,...(e.aliases??[]),identity].some(s=>s&&compact(s)===who))matches.push(e)
  }
  if(matches.length!==1)return
  const [entry]=matches
  const alias=/(?:只|始终|一律|全程)(?:用|以)([\p{Script=Han}]{2,12})(?:代称|称呼)/u.exec(main)?.[1]
  const conflict=alias&&[...entries.values()].some(e=>e.name===alias||e.aliases?.includes(alias))
  return {id:entry.id,alias:conflict?undefined:alias}
}

// 代词短答只为已有档案提供候选人，不能由作者写出的姓名反推许可。
// 起点、交接引用和场末都不能混入第二人。场末已离开不影响当面说过的话。
function answerCandidate(save,permitted,requests,appeared,plan,{catalog,present=save.presentNpcIds??[]}={}){
  if(!permitted||!plan||appeared.length!==1)return
  const {id,alias}=permitted
  if(!alias||alias==='初见之人'||appeared[0]!==id)return
  const refs=plan.refs?.characters
  if(refs?.length!==1||refs[0].id!==id)return
  if([...present,...(plan.scene?.presentNpcIds??[])].some(other=>other!==id))return
  const matches=Object.entries(save.人物).filter(([,p])=>p.人物ID===id&&p.npc信息?.称呼===alias)
  if(matches.length!==1)return
  const [[name,p]]=matches
  const gender=p.性别??catalog?.get(id)?.gender
  const forms=requests.map(part=>part.trim().split(/愿意|主动|当面|亲口|正式|决定|同意|自行/)[0])
  const pronoun=gender==='女'?'她':gender==='男'?'他':forms.find(s=>s!==alias)
  if(forms.some(s=>s!==alias&&(!/^[她他]$/.test(s)||s!==pronoun)))return
  const planned=plan.beats?.some(b=>{
    if(b.observableBy&&(!b.observableBy.includes('player')||!b.observableBy.includes(id)))return false
    // 仅认当前拍的自报事实。姓名出现在提问、限制或转述里不能授予资格。
    return [b.summary,...(b.newFacts??[])].some(line=>typeof line==='string'&&line.split(/[。！；!;\n]/).some(s=>{
      if(!s.includes(name)||/[？?]|不肯|不愿|拒绝|听说|冒充|代替|转述|假如|如果|是否/.test(s))return false
      const before=s.slice(0,s.indexOf(name))
      const who=before.split(/[，,]/).at(-1).trim()
      const verb=/(?:当面|亲口|主动|只|简短|地)*(?:自报|报出|报上|说出|告知)(?:了)?(?:自己的)?(?:本名|真名|姓名|名字)?(?:是|为)?$/.exec(who)
      const subject=verb&&who.slice(0,verb.index)
      if(verb&&(subject===alias||subject===pronoun))return true
      // “某人的本名，且本人当面告诉了当前玩家”也明确了同一拍的双方。
      if(pronoun&&before===alias+'本名'&&s.slice(before.length+name.length)===
         '，'+pronoun+'本人当面告知了'+(save.玩家名??'沈青舟'))return true
      const owner=/^[，,]是([他她])?(?:当面|亲口)?自报的$/.exec(s.slice(before.length+name.length))
      return owner&&(!owner[1]||owner[1]===pronoun)&&before.startsWith(alias)&&
        /^(?:的)?(?:本名|真名|姓名)(?:是|为)?$/.test(before.slice(alias.length))
    }))
  })
  return planned?{id,alias,pronoun}:undefined
}

// 只在已经公开的唯一旧识、玩家写明本人要求改称、交接也记录同一自称时，
// 才允许继续检查引号后的发话归属。普通小名、旁人叫法不构成改称请求。
function addressRequest(save,input,hidden,appeared,plan,{catalog,present=save.presentNpcIds??[]}={}){
  if(appeared.length!==1||plan?.refs?.characters?.length!==1||!input?.includes('我叫'))return
  const [id]=appeared
  if(plan.refs.characters[0].id!==id||[...present,...(plan.scene?.presentNpcIds??[])].some(x=>x!==id))return
  const entry=Object.entries(save.人物).find(([,p])=>p.npc信息&&p.人物ID===id)
  if(!entry||hidden.has(entry[0]))return
  const [name,p]=entry,alias=p.npc信息.称呼??name
  const gender=p.性别??catalog?.get(id)?.gender
  const pronoun=gender==='男'?'他':gender==='女'?'她':null
  if(!pronoun||!alias||alias==='初见之人')return
  const turns=[...narration(input).quotes]
  if(turns.length!==2)return
  const [[ask,first],[at,end]]=turns
  if(input.slice(0,ask).trim()!=='我问'+alias+'：'||!/怎么称呼你[？?]$/.test(input.slice(ask+1,first-1)))return
  const lead=input.slice(first,at).trim()
  if(!lead.startsWith(alias)||!/^(?:(?:放下|收起|搁下)[^，。你我他她]{1,8}，)?(?:亲口)?对我说[：:]$/.test(lead.slice(alias.length)))return
  const requested=/^我叫([\p{Script=Han}]{2,4})[，,](?:以后|往后)就这么叫我吧[。！]$/u.exec(input.slice(at+1,end-1))?.[1]
  if(!requested||!/^[我你](?:应下|答应)了?[。！]?$/.test(input.slice(end).trim()))return
  const player=save.玩家名??'沈青舟'
  const claim=alias+'亲口告诉'+player+'，'+pronoun+'叫'
  if(plan.beats?.some(b=>b.observableBy?.includes(id)&&b.observableBy.includes('player')&&
    b.newFacts?.some(f=>typeof f==='string'&&f.startsWith(claim)&&
      f.slice(claim.length).split(/[，。]/)[0].replace(/[「」“”]/g,'')===requested&&!/不|没|未|转述|拒绝/.test(f))))
    return {id,alias,pronoun,requested:input.slice(at+1,end-1)}
}

// 只处理当前候选的文字出口。内部查询、人物表键和回执里的 ID 始终保留。
export function identityScope(save,drafts,input,appeared,plan,scene){
  const hidden=new Map(),labels=new Set(),people=Object.create(null)
  const {main:subject,ends}=narration(String(input??''))
  const protect=withheld(subject)||/(?:不(?:要|许|得|准|可|能)?|勿|别|禁止|避免)(?:再|提前|直接|向我|当面)?(?:揭|露|透|提|公|说|告|报|写|点|叫|用|显示|泄)[^。；，\n]{0,12}(?:本名|真名|姓名|名字)|(?:仍|继续|保持)匿名|只用[^。；，\n]{0,20}代称/.test(subject)
  // 引语内容已遮掉，保留对白结束处的分句边界。问话之后的本人意愿独立判断。
  const clauses=subject.split('')
  for(const end of ends)clauses[end-1]='\n'
  // 对象需是自报者本人的姓名。“告诉我自己的名字”和“说出我的名字”指向不同。
  const requests=clauses.join('').split(/[，。！？；,;!?\n]/).filter(part=>
    !/^\s*(?:我|在下|本人)|不|未|拒绝|否认|若|如果|假设|是否|会不会|能否|打算|准备|也许|可能|考虑|想要|听说|传言|问|吗/.test(part)&&
    /(?:愿意|主动|当面|亲口|正式|决定|同意|自行)(?:当面|亲口|向我|自行)?(?:公开|透露|告知|说出|告诉|自报|报出|揭晓)了?给?(?:我们?|众人|大家)?(?:(?:[他她]?自己|本人)的?)?(?:姓名|本名|真名|名字)/.test(part))
  const names=new Set(appeared)
  const player=save.玩家名??'沈青舟'
  for(const [name,p] of Object.entries(save.人物)){
    labels.add(name)
    if(name===player)people[name]={本局校录:{称呼:p.本局校录?.称呼}}
    const info=p.npc信息
    if(!info)continue
    const id=p.人物ID,alias=info.称呼
    people[name]={人物ID:id,npc信息:{...info}}
    for(const s of [alias,...priorLabels(info)])if(s)labels.add(s)
    // 旧档没有标记。已有的公开称呼与初见时隐藏的预设外貌可以提供匿名依据。
    const snow=save.开局?.雪谷同行&&id==='npc_enemy_li'&&!alias
    const known=info.姓名已公开??!(snow||info.隐藏预设外貌||alias==='初见之人')
    if(alias!==name&&!known)hidden.set(name,{id,alias:alias||(snow?'绿衫修士':'初见之人'),guard:true})
  }
  for(const d of drafts){
    labels.add(d.name)
    const concealed=protect||/(?:蒙面|掩面|戴着面纱|不知(?:道)?[^，。；]{0,6}名字|没有自报|未曾通名)/.test(subject)
    if(!d.previous&&((d.fixed||concealed)&&!subject.includes(d.name)||protect)){
      hidden.set(d.name,{id:d.id,alias:d.encounterAlias||'初见之人',guard:concealed})
    }
  }
  const revealing=requests.length&&!protect?[...hidden.values()].filter(x=>names.has(x.id)):[]
  // 只对明确计划亲口自报的唯一对象开放本轮姓名。结算仍要核验公开原句。
  const selected=revealing.filter(x=>subject.includes(x.alias))
  const reveal=(selected.length?selected:revealing)
  const permitted=reveal.length===1?reveal[0]:null
  const answerTarget=answerCandidate(save,permitted,requests,appeared,plan,scene)??
    (!protect&&!permitted?addressRequest(save,input,hidden,appeared,plan,scene):undefined)
  function spans(text){
    if(!hidden.size||![...hidden.keys()].some(key=>text.includes(key)))return []
    const sorted=[...labels].filter(s=>text.includes(s)).sort((a,b)=>b.length-a.length)
    return mentions(text,sorted.map(k=>[k,hidden.get(k)])).filter(m=>m.id)
      .map(({at,end,id:person})=>({at,end,person}))
  }
  function brief(text){
    let cursor=0,result=''
    for(const {at,end,person} of spans(text)){
      if(person===permitted)continue
      result+=text.slice(cursor,at)+person.alias
      cursor=end
    }
    const replaced=result+text.slice(cursor)
    const plain=hidden.size?displayed(replaced):replaced
    if(replaced!==plain&&spans(plain).some(m=>m.person!==permitted))return '〔含未公开姓名，已隐藏〕'
    return replaced
  }
  function blocked(text,profiles){
    const raw=spans(text).filter(m=>m.person.guard)
    const entries=spans(JSON.stringify(profiles??[])).filter(m=>m.person.guard)
    if(!raw.length&&!entries.length)return false
    // 使用与提交时完全相同的说话人判定，模拟时只写独立的称呼副本。
    const open=new Map()
    if(!protect)publicIntroductions({玩家名:player,人物:structuredClone(people)},text,appeared,{},(id,alias,pos)=>{
      if(hidden.get(alias)?.id===id&&!open.has(id))open.set(id,pos)
    },answerTarget)
    return raw.some(m=>(open.get(m.person.id)??Infinity)>m.at)||entries.some(m=>!open.has(m.person.id))
  }
  function check(text,profiles){
    if(blocked(text,profiles)||blocked(displayed(text),displayed(JSON.stringify(profiles??[]))))throw Error('正文或公开档案提前使用了未公开姓名，请沿用已知称呼。')
  }
  // 仅用于酒馆正在显示的正文。用户起的称呼不可直接拼到格式化后的 HTML。
  // 核验仍读原文，不能把替换后的名字当作本人自报的证据。
  function preview(text){
    if(!hidden.size||!text)return text
    const main=text.replace(/<[^>]*>/g,'')
    if(!blocked(main,[])&&!blocked(displayed(text),[]))return text
    let cursor=0,result=''
    for(const {at,end,person} of spans(text)){
      if(!person.guard)continue
      result+=text.slice(cursor,at)+'〔未公开姓名〕'
      cursor=end
    }
    const masked=result+text.slice(cursor)
    // 字间夹有格式标签，原串找不到完整人名时不要把残片重新拼回屏幕。
    return blocked(displayed(masked),[])?'〔正文含未公开姓名，已暂时隐藏〕':masked
  }
  return {brief,check,preview,answerTarget,protected:()=>[...hidden.values()].some(x=>x.guard)}
}

// 以句内的保密要求约束新人物。正文许可仍需本人证据，不能只凭提问放行。
function withheld(input){
  return input.split(/[，,；;。！？!?\n]/).some(part=>
    /(?:不|别|勿|禁|避免|未|没|隐去|保密)[^，。]{0,22}(?:本名|真名|姓名|名字|姓甚名谁|叫什么|通名)/.test(part)||
    /(?:只|全篇|始终|一直|一律|仍然)(?:用|以|称|叫)[^，。]{1,20}(?:称|代|叫)/.test(part))
}

// 控制台使用本候选的身份投影；只返回展示副本，原始交接、诊断和模型参数继续供内部核验。
export function publicProjection(save){
  if(!save?.人物)return x=>x
  const scope=identityScope(save,[],'',[])
  function project(x){
    if(typeof x==='string')return scope.brief(x)
    if(Array.isArray(x))return x.map(project)
    if(x&&typeof x==='object')return Object.fromEntries(Object.entries(x).map(([k,v])=>[scope.brief(k),project(v)]))
    return x
  }
  return scope.protected()?project:x=>x
}
