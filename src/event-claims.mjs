import {actionClauses} from './action-intent.mjs'
import {chineseNumber} from './companion-actions.mjs'

export const amount=word=>/^\d/.test(word)?Number(word):chineseNumber(word)
export const digits='(?:\\d+|[零一二两三四五六七八九十百千万]+)'
export const total=/合计|总计|共计|累计|总共|一共/
export const additional=/(?:随后|而后|后来|接着|紧接着|接下来|继而|随即|跟着|之后|又|再次|再度|另行|另一次|第二次)/

const unreal=/假使|倘使|假设|倘能|假若|若是|若能|若有|若成功|一旦|本可|本能|要想|盼望|有望|有朝一日|预计|预期|打算|计划|上次|此前|曾经|从前|能否|会不会|本该|以为|想象|万一|准备|提议|邀约|约好|原定|将要|届时|可能会|还要|本想|传闻|相传|据传|谣传|下回|上一场|上场曾|上回|上一轮|本可以/
const speech=/说道|问道|声称|自称|谎称|扬言|吹嘘|假称|宣称|听说|据说|传言|告诫|假如|倘若|如果|要是|假设|举例|设想|猜测/
const quotes=/“[^”]*”|「[^」]*」|『[^』]*』|"[^"\n]*"|‘[^’]*’/g

// 正文与整批本轮事件分别建立一次游标。对白、假设和计划不消耗回执。
// 不拼接不同事件的文字；话语范围到本句为止，事件之间只传递已核对的步骤。
export function* claimGroups(text){
  for(const sentence of String(text??'').replace(quotes,' ').split(/[。！!；;\n]/)){
    let quoted=false,lines=[]
    for(const {text:part,mode} of actionClauses(sentence,{observed:true})){
      const s=part.replace(/\s/g,'')
      if(!s)continue
      if(/^(?:但|然而|实际上|事实上|此刻|眼下|这次|本轮|最终|结果却|现在)/.test(s))quoted=false
      if(speech.test(s)||unreal.test(s))quoted=true
      if(quoted||mode==='reported'||mode==='conditional'||mode==='cancel'||/[?？]/.test(s)){
        if(lines.length)yield lines
        lines=[]
        continue
      }
      lines.push(s)
    }
    if(lines.length)yield lines
  }
}

export function claimLines(text){
  return [...claimGroups(text)].flat()
}

export function eventTexts(memory){
  return [...(memory?.newEvents??[]),...(memory?.updatedEvents??[])].map(x=>x.summary).filter(Boolean)
}

export function conflict(reason){
  throw Object.assign(Error(reason),{code:'RECEIPT_CONFLICT'})
}
