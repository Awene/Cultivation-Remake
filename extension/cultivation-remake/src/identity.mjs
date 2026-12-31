import {publicIntroductions,priorLabels} from '../lib/npc/evidence.mjs'
import {mentions,narration} from '../lib/npc/narration.mjs'

// 只处理当前候选的文字出口。内部查询、人物表键和回执里的 ID 始终保留。
export function identityScope(save,drafts,input,appeared){
  const hidden=new Map(),labels=new Set(),people=Object.create(null)
  const subject=narration(String(input??'')).main
  const protect=/(?:不(?:要|许|得|准|可|能)?|勿|别|禁止|避免)(?:再|提前|直接|向我|当面)?(?:揭|露|透|提|公|说|告|报|写|点|叫|用|显示|泄)[^。；，\n]{0,12}(?:本名|真名|姓名|名字)|(?:仍|继续|保持)匿名|只用[^。；，\n]{0,20}代称/.test(subject)
  const request=subject.split(/[，。！？；,;!?\n]/).some(part=>
    !/不|未|拒绝|否认|若|如果|假设|是否|会不会|能否|打算|准备|也许|可能|考虑|想要|听说|传言|问|吗/.test(part)&&
    /(?:愿意|主动|当面|亲口|正式|决定|同意|自行)(?:当面|亲口|向我|自行)?(?:公开|透露|告知|说出|告诉|自报|报出|揭晓)[^。；，\n]{0,10}(?:姓名|本名|真名|名字)/.test(part))
  const names=new Set(appeared)
  for(const [name,p] of Object.entries(save.人物)){
    labels.add(name)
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
      hidden.set(d.name,{id:d.id,alias:'初见之人',guard:concealed})
    }
  }
  const revealing=request&&!protect?[...hidden.values()].filter(x=>names.has(x.id)):[]
  // 只对明确计划亲口自报的唯一对象开放本轮姓名。结算仍要核验公开原句。
  const selected=revealing.filter(x=>subject.includes(x.alias))
  const reveal=(selected.length?selected:revealing)
  const permitted=reveal.length===1?reveal[0]:null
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
    return result+text.slice(cursor)
  }
  function blocked(text,profiles){
    const raw=spans(text).filter(m=>m.person.guard)
    const entries=spans(JSON.stringify(profiles??[])).filter(m=>m.person.guard)
    if(!raw.length&&!entries.length)return false
    // 使用与提交时完全相同的说话人判定，模拟时只写独立的称呼副本。
    const open=new Map()
    if(!protect)publicIntroductions({人物:structuredClone(people)},text,appeared,{},(id,alias,pos)=>{
      if(hidden.get(alias)?.id===id&&!open.has(id))open.set(id,pos)
    })
    return raw.some(m=>(open.get(m.person.id)??Infinity)>m.at)||entries.some(m=>!open.has(m.person.id))
  }
  function check(text,profiles){
    if(blocked(text,profiles))throw Error('正文或公开档案提前使用了未公开姓名，请沿用已知称呼。')
  }
  // 仅用于酒馆正在显示的正文。用户起的称呼不可直接拼到格式化后的 HTML。
  // 核验仍读原文，不能把替换后的名字当作本人自报的证据。
  function preview(text){
    if(!hidden.size||!text)return text
    const main=text.replace(/<[^>]*>/g,'')
    if(!blocked(main,[]))return text
    let cursor=0,result=''
    for(const {at,end,person} of spans(text)){
      if(!person.guard)continue
      result+=text.slice(cursor,at)+'〔未公开姓名〕'
      cursor=end
    }
    const masked=result+text.slice(cursor)
    // 字间夹有格式标签，原串找不到完整人名时不要把残片重新拼回屏幕。
    return blocked(masked.replace(/<[^>]*>/g,''),[])?'〔正文含未公开姓名，已暂时隐藏〕':masked
  }
  return {brief,check,preview}
}
