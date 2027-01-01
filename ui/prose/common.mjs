export function node(tag,cls,text){
  const n=document.createElement(tag)
  if(cls)n.className=cls
  if(text!=null)n.textContent=text
  return n
}

// 17 仅在发点的当次结果提示一次。NPC 自动分配行另有各维度的明细，保持原样。
export function pointNotice(row){
  if(typeof row!=='string')return row
  const match=row.match(/^五维 \+(\d+)，待分配共 (\d+) 点$/)
  if(match)return '五维 +'+match[1]+'，五维点数待分配 '+match[2]+' 点'
  return row
}
