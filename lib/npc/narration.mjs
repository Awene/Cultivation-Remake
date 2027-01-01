// 正文、口述内容、他人引语分开定位，所有偏移保持为原文的 UTF-16 下标。
const pairs={'“':'”','「':'」','『':'』','‘':'’','"':'"'}
export function narration(text){
  const stack=[],quotes=new Map(),ends=new Set(),chars=text.split('')
  let start
  for(let i=0;i<text.length;i++){
    const c=text[i]
    if(stack.length&&stack.at(-1)===c){
      stack.pop()
      if(!stack.length){
        quotes.set(start,i+1)
        // 对白结束可以直接转入下一动作，不能借后文其他人的话补足本次传达。
        // “把口令『……』转告他”这类引号仍是同一动作的宾语。
        if(/[：:说问道喊答讲]/.test(text[start-1])||/[。！？!?]/.test(text[i-1]))ends.add(i+1)
      }
    }else if(pairs[c]){
      if(!stack.length)start=i
      stack.push(pairs[c])
    }else if(!stack.length)continue
    chars[i]=' '
  }
  return {main:chars.join(''),quotes,ends}
}

export function* positions(text,quote){
  if(!quote)return
  for(let i=text.indexOf(quote);i!==-1;i=text.indexOf(quote,i+1))yield i
}

// 名称按完整最长匹配，只用同一段正文中的出现位置推断主体。
export function mentions(text,sorted){
  const found=[]
  for(let i=0;i<text.length;){
    const who=sorted.find(([label])=>label&&text.startsWith(label,i))
    if(!who){i++;continue}
    const [label,id]=who
    found.push({id,label,at:i,end:i+label.length})
    i+=label.length
  }
  return found
}
