// 只让模型指定发生变化的片段。其余文字（包括标点）由程序原样接回。
export const replaceSchema={type:'string',minLength:1,maxLength:320,
  description:'仅替换已有特征时填写旧档中唯一、连续的一处原文。新增特征省略。'}
export const npcDescriptions=['外貌','着装','性格']
export const npcReplaceSchema={type:'object',additionalProperties:false,minProperties:1,
  properties:Object.fromEntries(npcDescriptions.map(k=>[k,replaceSchema]))}

// 模型返回完整档案时，只取其中唯一变化的分句。其余分句和分隔符都要与旧档一致。
function revisedClause(current,next){
  const parts=s=>s.split(/([，、。；！？\n])/)
  const before=parts(current),after=parts(next)
  if(before.length!==after.length||before.filter((v,i)=>i%2===0&&v).length<2) return
  const changes=before.flatMap((v,i)=>v===after[i]?[]:[i])
  if(changes.length===1&&changes[0]%2===0) return before[changes[0]]||undefined
}

export function mergeDescription(old,text,replace,quote,{npc=false,prove}={}){
  const current=old??''
  if(typeof text!=='string'||!text.trim()||/[<>]/.test(text)) throw Error('新描述须为非空纯文字')
  let next=text.trim(), prefix='', suffix=''
  if(!replace&&current&&!next.startsWith(current)) replace=revisedClause(current,next)
  if(replace!==undefined){
    const i=current.indexOf(replace)
    if(!replace.trim()||i<0||current.lastIndexOf(replace)!==i)
      throw Error('replace 须为旧档中唯一的一处原文')
    if(/[，、。；！？\n].+/.test(replace)) throw Error('每次只替换发生变化的一处特征，勿覆盖其他句子')
    prefix=current.slice(0,i)
    suffix=current.slice(i+replace.length)
    // 也接收已经拼回原文的结果，只核验中间的新增部分。
    if(next.startsWith(prefix)&&next.endsWith(suffix)&&next.length>prefix.length+suffix.length)
      next=next.slice(prefix.length,next.length-suffix.length)
  }else if(current){
    if(current.includes(next)) return current
    if(next.startsWith(current)) next=next.slice(current.length).replace(/^[，。；\s]+/,'')
    // 兼容旧 npcUpdates 的单一短特征更新，如「长眉」变为「眉毛剃净」。
    const single=npc && current.length<=3 && !/[，。；、\s]/.test(current) && /剃去|剃光|剪去|剪短|染成|变成/.test(quote) &&
      [...current].some(c=>/[眉眼眸发须髯唇瞳肤疤痣]/.test(c)&&next.includes(c)&&quote.includes(c))
    if(!single) prefix=current+(/[。！？；，\n]$/.test(current)?'':'。')
  }
  // 旧 npcUpdates 允许将叙事整理成短语，仍需能在引文中定位特征。
  const supported=quote.includes(next)||npc&&[...next.matchAll(/(?=([\p{L}\d]{2}))/gu)].some(m=>quote.includes(m[1]))
  if(!next.trim()||next.length>320||!supported||prove&&!prove(next))
    throw Error('新增或替换的描述须摘自主线原文，其他特征由程序保留')
  const result=prefix+next+suffix
  if(result.length>Math.max(2048,current.length)) throw Error('描述过长，请只摘录必要特征')
  return result
}
