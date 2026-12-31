// 寻物委托通常在拿到实物前订立。只在本轮明确交还且原约、实物、受领人唯一时，
// 把一件物品绑定到本次交割副本。价格、在场、期限、库存和结案仍由原委托工具一次核对。
const held=(save,owner,id)=>save.人物[owner]?.持有?.物品?.[id]??0
const completed=/(?:委托|任务|差事|悬赏)(?:已(?:经)?|就此|至此|正式)?(?:结束|结清|交付|结案)|照约付|当面结清/
const rejected=/不交|别交|未交|没有交|不还|改主意|放弃|反悔|取消|要是|假如|如果|拒绝|暂缓|等到|打算|准备|能否|[？?]/
const exactOne=/只把|只将|仅把|只交|仅交|那[块件枚张本把只颗]|一[块件枚张本把只颗]/

// 只取“把/将…物名交给…”中完整的定语，不能拿与物名相邻的两个字冒充独有特征。
export function designatedMark(target,name){
  const start=target.split(/把|将/).at(-1)
  if(start===target||!start.includes(name))return
  const mark=start.slice(0,start.indexOf(name))
    .replace(/^(?:这|那|一)[块件枚张本只颗]/,'')
    .replace(/^(?:刻有|刻着|印有|印着|标有|写着|带有|刻)/,'')
    .replace(/的?(?:那|这|一)[块件枚张本只颗]$/,'').replace(/的$/,'')
  if(/^[\p{L}\d]{2,12}$/u.test(mark))return mark
}

export function deliveryFor(initial,player,input,intent,present){
  if(!completed.test(intent) || rejected.test(input))return
  const targets=intent.split('，').filter(x=>/我.{0,40}(?:交给|交还|归还)/.test(x))
  if(targets.length!==1 || !exactOne.test(targets[0]))return
  const target=targets[0],recipient=target.split(/交给|交还给?|归还给?/).at(-1)
  const proposals=[]
  for(const [title,q] of Object.entries(initial.历练??{})){
    if(q.交物 || !q.人物ID || initial.人物[q.委托方]?.人物ID!==q.人物ID)continue
    const client=q.委托方,goal=q.目标+'，'+q.交付
    if(!recipient || !present.includes(q.人物ID))continue
    const named=recipient===client || recipient===initial.人物[client].npc信息?.称呼
    if(!named && (present.length!==1 || !/^(?:委托人|原主|雇主|失主|对方|店主|掌柜|老板|本人)$/.test(recipient)))continue
    if(recipient!==client && initial.人物[recipient]?.人物ID && initial.人物[recipient].人物ID!==q.人物ID)continue
    const ids=Object.keys(initial.人物[player].持有.物品??{}).filter(id=>{
      const name=initial.物品库[id]?.名称
      return name && target.includes(name) && goal.includes(name) && held(initial,player,id)>0
    })
    for(const id of ids){
      const item=initial.物品库[id]
      const mark=designatedMark(target,item.名称)
      if(held(initial,player,id)!==1 || !mark || !goal.includes(mark) || !item.描述?.includes(mark) ||
          ids.some(k=>k!==id && initial.物品库[k].描述?.includes(mark)))continue
      proposals.push({title,id,name:item.名称,client,player,clientId:q.人物ID,previous:held(initial,client,id)})
    }
  }
  if(proposals.length===1)return proposals[0]
}

export function deliveryHint(save,binding,step){
  if(!binding)return
  const {title,client,player,id,name}=binding
  const q=save.历练?.[title]
  if(!q)return save.委托结案?.[title]==='已结清'?'已结清，直接交接。':undefined
  const ready=q.状态==='待结算'
  const next={step,op:ready?'交付':'达成',title,...(ready?{npcName:client}:{progress:'已找到'+name})}
  return 'manage_quest '+JSON.stringify(next)+(ready?'':'，成功再交付给'+client)+'。'+
    (held(save,player,id)?'交付时按指定实例自动交物并付酬。':'已转交实物，仅按约付酬。')
}

export function deliveryInput(save,args,binding){
  if(!binding || args.op!=='交付' || binding.title!==args.title)return save
  const {title,client,player,id,name,clientId,previous}=binding
  const q=save.历练?.[title]
  if(!q || q.交物 || q.人物ID!==clientId || q.委托方!==client || q.状态!=='待结算')return save
  const kept=held(save,player,id),now=held(save,client,id)
  if(!kept && now===previous+1)return save
  if(kept!==1 || now!==previous || save.物品库[id]?.名称!==name)throw Error('约定交付物的持有人或定义已改变。')
  const row={类别:'物品',编号:id,物品ID:id,数量:1,名称:name}
  return {...save,历练:{...save.历练,[title]:{...q,交物:[row]}}}
}
