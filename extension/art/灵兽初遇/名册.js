// 按一次遭遇内的原始顺序归类，成员仍指向各自的快照。只有摘要时不凭名字猜种族。
function encounterGroups(animals){
  const groups=new Map()
  for(const animal of animals){
    const species=animal.unit?.种族
    const key=species||animal
    if(!groups.has(key))groups.set(key,{label:species||animal.basic.name,count:0,members:[]})
    const group=groups.get(key)
    group.members.push(animal)
    group.count+=animal.unit?.数量??1
  }
  return [...groups.values()]
}

// 一个遭遇只管理自己最后追加的意向。玩家手改之后，已有文字全部保留。
function writeIntention(d,action,name){
  const text=action==='驯服'?`我想尝试驯服「${name}」。`:`我要对「${name}」发起攻击。`
  const base=d.last??d.value
  if(base.endsWith(text)){
    d.value=base
    d.last=null
    return
  }
  d.last=base
  d.value=base+(base&&!base.endsWith('\n')?'\n':'')+text
}
