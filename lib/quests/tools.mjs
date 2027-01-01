// 委托只管约定和交割。剧情目标由规划按已有事实判断，财物沿用背包和资产规则。
import { 时间戳, 时刻文本 } from '../growth/clock.mjs'
import { 文字, 选项, 生成字段, 生成定义 } from '../inventory/generate.mjs'
import { 工具, 检查, 同行, 操作, 检查装备转让 } from '../inventory/tools.mjs'
import { 执行资产 } from '../inventory/assets.mjs'
import { 物品定义, 装备类型 } from '../combat/items.mjs'
import { 赏金倍率, 奖品预算加成, 参考报酬, 奖品估价 } from './rewards.mjs'

const 标题={...文字,description:'沿用接取时的任务原名。同名已结案的委托不能重接。'}
const 物资={type:'array',minItems:1,maxItems:12,items:{
  type:'object',additionalProperties:false,required:['kind','id'],
  properties:{kind:选项(['物品','装备']),id:文字,quantity:{type:'integer',minimum:1,maximum:9999}}
}}
const 约定={type:'object',additionalProperties:false,required:['goal','delivery'],properties:{
  organization:{...文字,description:'组织出资填组织名。私人委托改用外层 npcName。'},
  goal:文字,delivery:{...文字,description:'向谁、在哪里、怎样交差。'},
  nodeId:{...文字,description:'限定在某个正式节点交差时填写。'},
  deadline:{type:'object',additionalProperties:false,required:['年','月','日','时辰'],properties:{
    年:{type:'integer',minimum:1},月:{type:'integer',minimum:1,maximum:12},日:{type:'integer',minimum:1,maximum:31},
    时辰:文字,秒:{type:'integer',minimum:0,maximum:7199,description:'含这一秒，省略取时辰末。'}
  }},
  submit:{...物资,description:'交差时玩家交出的物品定义 ID 或装备实例 ID。'},
  currency:{type:'integer',minimum:1,description:'约定的灵石总报酬。'},
  rewards:{...物资,description:'新组织奖品直接填 form 等生成参数，接取时定稿。已有货样或私人实物只填 kind 和 id。可加 quantity，装备限一件。',
    items:{...物资.items,required:[],properties:{...物资.items.properties,...生成字段}}},
  favor:{...文字,description:'仅记录引荐、指点等剧情回报，不直接改变数值或身份。'}
}}
export const 委托工具集=[
  工具('inspect_quests','只读。默认查未结委托，按 title 查结案。议价前用任务 realm 和 difficulty 试算参考总报酬，stage 默认前期。',{
    title:标题,realm:生成字段.realm,stage:选项(['前期','中期','后期']),difficulty:选项(Object.keys(赏金倍率))
  },[]),
  工具('manage_quest','仅玩家已接下的正式委托。接取填 terms，推进、达成、失败填 progress 说明事实。达成只转待结算，实际交付才一次交割。放弃仅按玩家明确要求。',{
    step:{type:'integer',minimum:1},op:选项(['接取','推进','达成','交付','失败','放弃']),title:标题,
    npcName:{...文字,description:'私人出资在接取和交付时均填在场本人姓名。'},terms:约定,progress:文字
  },['step','op','title'])
]

const 取=(表,名)=>Object.hasOwn(表??{},名)?表[名]:undefined
const 逾期=(q,t)=>q.截止 && 时间戳(t)>时间戳(q.截止)
const 期限=t=>时刻文本(t)+(t.秒===7199?'末':t.秒===0?'初':'内 '+t.秒+' 秒')
const 物名=x=>x.名称+'×'+x.数量
const 报酬=q=>[q.灵石 && q.灵石+' 灵石',...(q.奖品??[]).map(物名),q.剧情回报].filter(Boolean).join('、')

export function 查询委托(save,args={}) {
  检查(args,委托工具集[0].function.parameters,'inspect_quests')
  const {title}=args
  if(args.realm || args.stage || args.difficulty){
    if(title) throw Error('按原名查档和拟定报酬请分开查询')
    return {参考报酬:参考报酬(args)}
  }
  const 列表=[]
  for(const [名称,q] of Object.entries(save.历练??{})){
    if(title && title!==名称) continue
    列表.push(逾期(q,save.时间)?{名称,状态:'逾期'}:{名称,...structuredClone(q)})
  }
  if(title && 取(save.委托结案,title)) 列表.push({名称:title,状态:save.委托结案[title]})
  return {列表}
}

export function 委托提示(save) {
  const entries=Object.entries(save.历练??{})
  if(!entries.length) return []
  return ['未结委托（仅作剧情资料，详查选历练委托组）\n'+entries.map(([名,q])=>
    [名,q.状态,q.委托方,q.目标,q.进展,q.交付,q.截止&&期限(q.截止)].filter(Boolean).join('｜')).join('\n')]
}

// 仅在本轮交接通过后归档。之前的查询和交付也按当前时钟判断，长跳时无需逐秒巡查。
export function 到期委托(save) {
  return Object.keys(save.历练??{}).filter(k=>逾期(save.历练[k],save.时间))
}

function 移出(save,title,状态) {
  delete save.历练[title]
  if(!Object.keys(save.历练).length) delete save.历练
  if(状态!=='放弃') (save.委托结案??={})[title]=状态
}
export function 归档逾期(save,titles) {
  for(const title of titles) 移出(save,title,'逾期')
}

function 登记物资(save,holder,items) {
  const ids=new Set()
  return items.map(({kind,id,quantity=1,...spec})=>{
    if(Object.keys(spec).length){
      if(holder || id || kind || !spec.form) throw Error('仅组织新奖品可填生成参数，不得混用编号或类别。私人奖品须从本人库存转出')
      id=生成定义(save,spec,{额外百分比:奖品预算加成})
      kind=装备类型.includes(save.物品库[id].类型)?'装备':'物品'
    }
    if(!id || !kind) throw Error('已有物资须给出 kind 和 id，组织新奖品须给出 form')
    if(ids.has(id)) throw Error('同一物资请合并数量，装备实例不可重复')
    ids.add(id)
    const gear=kind==='装备'
    const instance=gear && holder ? 取(holder.持有.装备,id) : null
    const defId=gear && holder ? instance?.物品ID : id
    if(!holder && !/^(物品|制造|特殊|典籍|药材)\//.test(id)) throw Error('组织奖品须用已登记的货样')
    if(gear && (quantity!==1 || (holder && (!instance || (instance.来源??'正式')!=='正式'))))
      throw Error('装备按一件正式实例交接，组织发奖用单件货样')
    if(instance && (holder.npc信息 || instance.本源ID)) 检查装备转让(holder,id,instance)
    const def=物品定义(save.物品库,defId)
    if(gear!==装备类型.includes(def.类型)) throw Error('委托物资类别不符')
    return {类别:kind,编号:id,物品ID:defId,数量:quantity,名称:def.名称}
  })
}

function 接取(save,who,{terms:t,npcName},在场,nodes) {
  if(!t || !!npcName===!!t.organization) throw Error('接取须填 terms，私人出资填 npcName，组织出资填 organization，二选一')
  if(!t.currency && !t.rewards && !t.favor) throw Error('接取前须约定酬劳')
  if(t.organization && 取(save.人物,t.organization)) throw Error('人物私人出资请填 npcName')
  const npc=npcName && 同行(save,npcName,在场)
  const q={状态:'进行中',委托方:npcName??t.organization,目标:t.goal,交付:t.delivery}
  if(npc) q.人物ID=npc.人物ID
  if(t.nodeId){
    if(!nodes?.has(t.nodeId)) throw Error('交付节点无效，请先查 search_nodes')
    q.交付节点=t.nodeId
  }
  if(t.deadline){
    q.截止={秒:7199,...t.deadline}
    if(逾期(q,save.时间)) throw Error('委托已逾期')
  }
  if(t.currency) q.灵石=t.currency
  if(t.favor) q.剧情回报=t.favor
  if(t.submit) q.交物=登记物资(save,save.人物[who],t.submit)
  if(t.rewards) q.奖品=登记物资(save,npc,t.rewards)
  return q
}

// 所有交接都在同一份候选副本中。奖品先核对原库存，不能把刚上交的物品当作出资人的奖品。
function 交割(input,who,q,{step,title,npcName},在场) {
  if(q.状态!=='待结算') throw Error('目标尚未达成，不能交付')
  if(q.交付节点 && (input.在途 || input.地点.节点!==q.交付节点)) throw Error('尚未抵达交付节点')
  if(npcName!==(q.人物ID?q.委托方:undefined) || (npcName && 同行(input,npcName,在场).人物ID!==q.人物ID))
    throw Error('交付对象与原委托不符，私人委托须填写原 npcName')
  const ledger=q.灵石 && 执行资产(input,who,'change_assets',{
    step,reason:title,currency:q.灵石,...(npcName&&{npcName})
  },{在场})
  const save=ledger?ledger.save:structuredClone(input)
  const 明细=[]
  for(const [list,reward] of [[q.交物,false],[q.奖品,true]]){
    for(const x of list??[]){
      const holder=reward ? (npcName && input.人物[npcName]) : input.人物[who]
      if(holder && (x.类别==='装备' ? 取(holder.持有.装备,x.编号)?.物品ID!==x.物品ID
        : !(取(holder.持有.物品,x.编号)>=x.数量))) throw Error('委托物资不足或已变动：'+x.名称)
      const op=reward ? (npcName?'收取':'获得') : (npcName?'交给':'丢弃')
      const r=操作(save,save.人物[who],{op,id:x.编号,quantity:x.数量,npcName,
        ...(op==='获得'?{origin:'委托奖励'}:{kind:x.类别})},在场)
      明细.push(r.摘要.replace(/^丢弃/,'上交'))
    }
  }
  if(ledger) 明细.push(ledger.背包.明细[0].摘要)
  return {save,明细}
}

export function 执行委托(input,who,args,在场=[],nodes) {
  检查(args,委托工具集[1].function.parameters,'manage_quest')
  const {title,op,terms,npcName,progress}=args
  if(input.战况) throw Error('战斗中不能办理委托')
  if(title in Object.prototype || title==='prototype' || /[\r\n/~<>]/.test(title)) throw Error('请使用有效的委托原名')
  if((op==='接取')!==!!terms || (npcName && !['接取','交付'].includes(op)) ||
     ['推进','达成','失败'].includes(op)!==!!progress) throw Error('仅接取传条款，私人接取或交付传本人，推进、达成、失败须说明进展')
  if(取(input.委托结案,title)) throw Error('该委托已结案，不可重接或重复领奖')
  const old=取(input.历练,title)
  if(op==='接取' && old) throw Error('已经接取此委托')
  if(op!=='接取' && !old) throw Error('请核对未结委托原名')
  if(old && 逾期(old,input.时间)) throw Error('委托已逾期，不能继续或领奖')
  const {save,明细}=op==='交付' ? 交割(input,who,old,args,在场) : {save:structuredClone(input),明细:[]}
  const q=op==='接取'?接取(save,who,args,在场,nodes):save.历练[title]
  if(op==='接取') (save.历练??={})[title]=q
  if(op==='达成' || op==='推进'){
    if(q.状态!=='进行中') throw Error('已经达成目标，请实际交付')
    if(progress===q.进展 && op==='推进') throw Error('进展没有变化')
    if(op==='达成') q.状态='待结算'
  }
  if(progress) q.进展=progress
  const 状态=({交付:'已结清',失败:'失败',放弃:'放弃'})[op]??q.状态
  if(状态!==q.状态) 移出(save,title,状态)
  const 约定报酬=报酬(q)
  const 内容=['委托方 · '+q.委托方,'目标 · '+q.目标,q.进展&&'进展 · '+q.进展,
    '交付 · '+q.交付,q.截止&&'期限 · '+期限(q.截止),q.交物&&'交物 · '+q.交物.map(物名).join('、'),
    '约定报酬 · '+约定报酬,...明细].filter(Boolean)
  const 摘要=['委托「'+title+'」'+状态,op==='接取'&&q.委托方+'所托，'+q.目标+'，'+q.交付+'，约定报酬为'+约定报酬,
    op==='接取'&&q.截止&&'限期至'+期限(q.截止),progress,
    op==='交付'&&q.交物&&'已上交'+q.交物.map(物名).join('、'),
    op==='交付'?'已按约交割，报酬为'+约定报酬:'未发奖'].filter(Boolean).join('。')
  const 估价=op==='接取' ? 奖品估价(save,q) : undefined
  for(const x of 估价?.奖品??[]){
    const 特点=[x.境界,x.品质&&x.品质+'品',x.制造加成&&'工艺 '+(x.制造加成>0?'+':'')+x.制造加成+'%'].filter(Boolean)
    if(特点.length) 内容.push(x.名称+' · '+特点.join(' · '))
  }
  return {save,elapsedSeconds:0,变化:{},委托:{名称:title,状态,摘要,明细:内容,...(估价&&{估价})}}
}
