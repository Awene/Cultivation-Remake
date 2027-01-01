// 只解释已经写出的事实。分句的时态、引述、授权由各自的上游决定。
// 有转折或另一项动作才截断；不能把“甲、乙”拆成两条互不相干的记录。
const pivot=/、?(?:而是|而非|而改|而却|而|却|但(?:是)?|反而|转而|改为|改成|改向|改对|随后|接着|然后|并且|并|又|以及|同时)|、/g
export function* assertionParts(line,begins){
  let from=0,connector=''
  for(const match of line.matchAll(pivot)){
    const at=match.index
    if(at<=from)continue
    const prefix=match[0].replace(/^、/,'')
    // “并未”、“而非”、“改对”留下限定词或介词给后一个谓语。
    const next=at+match[0].length-(/非$|改[向对]$/.test(prefix)?1:0)
    if(!begins(line.slice(next),line.slice(from,at),prefix))continue
    yield {text:line.slice(from,at),from,connector}
    from=next
    connector=prefix
  }
  if(from<line.length)yield {text:line.slice(from),from,connector}
}

// 只向前越过同一谓语的副词和已解析的宾语。“未击中对手”不能否认后面的结阵。
// 已确定的宾语由调用方替换为“某人”或“某阵”，不能用任意汉字越过其他动作。
const denial=/(?:不曾|尚未|并未|并非|不是|未曾|没有|没|未|非|不会|不再|不复|无法|不能|不可|不可能|拒绝|不要|不肯|别|不|取消|撤回|放弃)(?:被|再|曾|能|已|了|实际|真的|亲自|成功|彻底|真正|最终|当场|直接|立刻|任何|再度|[向对给朝为将把在]?(?:某人|某阵))*$/
const projected=/(?:打算|计划|准备|要求|邀请|命令|希望|想要|决定|请求|试图|即将|差点|原定|原(?:本|先)?想|欲|本想|想过|改口要|答应)(?:由|让|对|给|向|改|再|先|要|去|某人|某阵)*$/
// “没有第二次”不否定第一次。只接受紧贴动作或其宾语的次数，不能借用前一个事件的数量。
const repetition=/(?:再度|再次|又一次|重新|再|又|第(?:[二两三四五六七八九十百]+|[2-9]|[1-9]\d+)次)(?=(?:(?:[向对给朝为把将]?(?:某人|某阵))|亲自|直接|尝试|实际|成功|当场|立刻)*$)/
export function occurrence(before){
  const prefix=before.replace(repetition,'')
  return {prefix,again:prefix!==before}
}
export function outcome(before,after=''){
  if(projected.test(before)||/^(?:的(?:办法|说法|打算|计划|念头|方法|意图)|之前|以前|的话|吗)/.test(after))return 'intent'
  if(denial.test(before))return 'no'
  if(/^(?:却|但|以|以致|以至于|终告|宣告|结果|最终|仍|并)*(?:失败|失手|落空|未果|未成功|未能成功|未生效|没有成功|未命中)/.test(after))return 'failed'
  return 'yes'
}

// 正向或反向断言核对同一对象的命题。声称执行失败需要失败证据，
// 不能把没有执行、尚在蓄力或没有成功记录自动解释成一次失败。
export function agrees(claim,{yes,no=!yes,failed=false}){
  return claim==='intent'||(claim==='yes'?yes:claim==='no'?no:failed)
}
