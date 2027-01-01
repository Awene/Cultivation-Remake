import { 境界历程, 境界标尺, 突破增寿 } from './cultivation.mjs'
import { 大境界 } from '../balance/prices.mjs'
import { 人物气血上限, 读数 } from '../combat/rules.mjs'
import { 建立功法索引 } from '../combat/arts.mjs'
import { 读取物品, 扣除一件 } from '../combat/items.mjs'
import { 是突破丹药 } from '../combat/consumables.mjs'
import { 辅助用途, 意境技艺, 化神三考, 化神质量, 心魔质量 } from './trials.mjs'
import { 大境难度, 道基质量, 金丹质量, 质量奖励 } from './major.mjs'
import { 重算体质 } from '../character/physique.mjs'
import { 发放点数, 分配预览 } from './attributes.mjs'

const 用丹参数 = {
  pillId:{type:'string',minLength:1,description:'一枚加成丹的物品 ID。多种加成丹不能叠加，未选则省略。'},
  gatePillId:{type:'string',minLength:1,description:'正式筑基必填本人一枚筑基级筑基丹 ID，判定成功或失败均消耗。'},
  assistPillId:{type:'string',minLength:1,description:'一枚目标境界辅助丹的物品 ID。仅在判定成功后消耗，分别增加筑基计分、结丹注灵，降低心魔攻分或化神三考难度。'},
  firstQiPillId:{type:'string',minLength:1,description:'仅结丹，第一轮注灵后服用的筑基级回灵丹 ID，不服省略。'},
  secondQiPillId:{type:'string',minLength:1,description:'仅结丹，第二轮注灵后服用的筑基级回灵丹 ID，不服省略。'},
  intentSkills:{type:'array',items:{type:'string',enum:意境技艺},minItems:3,maxItems:3,uniqueItems:true,
    description:'仅化神，按忆旧、偿缘、问心顺序填写三门不同技艺。玩家正式化神时必填。'}
}
export const 检查突破工具 = {type:'function',function:{
  name:'check_breakthrough',
  description:'检查引气、突破判定、质量、奖励、可用丹药与待分配点。突破丹按目标大境界匹配，三类各限一枚，小境界仅可选加成丹。只读，不耗药，不占行动序号。',
  parameters:{type:'object',additionalProperties:false,properties:用丹参数}
}}
export const 突破工具 = {type:'function',function:{
  name:'attempt_breakthrough',
  description:'明确冲关时按准备结果结算。引气只填 step。修满可冲小境界或筑基至化神，门槛丹和加成丹成败都扣，辅助丹和轮间丹仅在质量阶段扣。凡界冲炼虚及以上必败并反噬。',
  parameters:{type:'object',additionalProperties:false,required:['step'],properties:{
    step:{type:'integer',minimum:1,description:'本楼行动共用的连续序号，重试沿用原序号。'},...用丹参数
  }}
}}

// 以四灵根、悟性 10、无阻碍时恰好能从大乘中期升后期为基准。
const 灵根强度 = {单灵根:94, 双灵根:90, 三灵根:86, 四灵根:82, 五灵根:90}
const 基准难度 = 63
const 点数 = n => Math.round(n*100)/100
export function 境界名称({大境界,小境界}) {
  return 大境界==='凡人' ? 大境界 : 大境界+小境界
}
const 下一阶段 = r => 境界历程[境界历程.indexOf(境界标尺(r))+1]

// 层数只计时，同向修正取最强。
function 状态修正(list=[]) {
  let 增益=0, 减益=0
  for (const x of list) {
    const value=x.效果?.突破强度
    if (value==null || !(x.层数>0)) continue
    const m=String(value).trim().match(/^([+-]?\d+(?:\.\d+)?)%?$/)
    const n=m ? Number(m[1]) : NaN
    if (!Number.isFinite(n)) throw Error('突破强度状态数值无效')
    增益=Math.max(增益,n)
    减益=Math.min(减益,n)
  }
  return {增益,减益}
}

export function 突破参数(p,境界难度) {
  const {丹毒,天谴}=p.修炼进度
  const 灵根=p.灵根?.品阶, 悟性=p.属性?.悟性
  if (!Object.hasOwn(灵根强度,灵根)) throw Error('须先确认灵根才能突破')
  if (!Number.isSafeInteger(境界难度) || 境界难度<1 || !Number.isSafeInteger(悟性) || 悟性<0 ||
      ![丹毒,天谴].every(n=>Number.isFinite(n) && n>=0 && n<=100))
    throw Error('境界、悟性、丹毒或天谴无效')
  return {灵根,灵根强度:灵根强度[灵根],悟性修正:悟性-10,...状态修正(p.资源池?.常规状态),
    境界难度,丹毒天谴阻力:点数((丹毒+天谴)/4)}
}

export function 对抗(m,药力=0) {
  const 强度=点数(m.灵根强度+m.悟性修正+m.增益+m.减益+药力)
  const 难度=点数(m.境界难度+m.丹毒天谴阻力)
  const 差额=点数(强度-难度)
  return {强度,难度,差额,达标:差额>=0,还差:Math.max(0,-差额)}
}

export function 对抗说明({引气入体,灵根,强度,难度,差额,还差,凡界反噬}) {
  if (凡界反噬) return '凡界无法承载此次突破，强冲必败。损寿 '+凡界反噬.损寿+' 年，气血损失 '+凡界反噬.损血+' 点'+(凡界反噬.寿尽?'，寿尽':'')
  if (引气入体) return '已确认'+灵根+'，引气入体必成'
  const 结果=还差 ? '还差 '+还差+' 点' : 差额 ? '超出 '+差额+' 点' : '恰好达标'
  return '强度 '+强度+'，难度 '+难度+'，'+结果
}

// 只信任本人实际持有的正式物品 ID 与主效。物品名称、描述和 DS 给出的数值不参与判断。
function 突破丹药(save,p,目标,{pillId,gatePillId,assistPillId},修正) {
  const 物品=p.持有?.物品 ?? {}, 库=save.物品库 ?? {}, 可用丹药=[], 门槛丹药=[], 辅助丹药=[]
  const 可用门槛=!修正 && 目标==='筑基', 可用辅助=!修正 && Object.hasOwn(辅助用途,目标)
  if (gatePillId!==undefined && !可用门槛) throw Error('本次突破不接受门槛丹')
  if (assistPillId!==undefined && !可用辅助) throw Error('本次突破不接受突破辅助丹')
  for (const id of [pillId,gatePillId,assistPillId]) {
    if (id && Object.hasOwn(物品,id) && 物品[id]>0 && Object.hasOwn(库,id) && 是突破丹药(库[id]) && 库[id].大境界!==目标)
      throw Error('丹药境界不符，本次只能用'+目标+'期突破丹药')
  }
  for (const [id,n] of Object.entries(物品)) {
    if (!Number.isSafeInteger(n) || n<1 || !Object.hasOwn(库,id) || !是突破丹药(库[id]) || 库[id].大境界!==目标) continue
    const item=读取物品(物品,id,库)
    const {突破门槛,突破辅助,突破强度}=item.效果
    if (突破门槛) {
      if (可用门槛 && 突破门槛===目标) 门槛丹药.push({gatePillId:id,名称:item.名称,数量:n})
    } else if (突破辅助) {
      if (可用辅助) 辅助丹药.push({assistPillId:id,名称:item.名称,数量:n,突破辅助,用途:辅助用途[目标]})
    } else {
      const 丹={pillId:id,名称:item.名称,数量:n,突破强度}
      if (修正) 丹.服用后=对抗(修正,突破强度)
      可用丹药.push(丹)
    }
  }
  可用丹药.sort((a,b)=>b.突破强度-a.突破强度)
  const 用丹={可用丹药}
  if (可用门槛) 用丹.门槛丹药=门槛丹药
  if (可用辅助) 用丹.辅助丹药=辅助丹药.sort((a,b)=>b.突破辅助-a.突破辅助)
  if (pillId!==undefined) {
    用丹.选用加成丹=可用丹药.find(x=>x.pillId===pillId)
    if (!用丹.选用加成丹) throw Error('未持有指定的突破加成丹，请先检查突破准备')
  }
  if (gatePillId!==undefined) {
    用丹.选用门槛丹=门槛丹药.find(x=>x.gatePillId===gatePillId)
    if (!用丹.选用门槛丹) throw Error('未持有指定的筑基门槛丹，请先检查突破准备')
  }
  if (assistPillId!==undefined) {
    用丹.选用辅助丹=辅助丹药.find(x=>x.assistPillId===assistPillId)
    if (!用丹.选用辅助丹) throw Error('未持有指定的突破辅助丹，请先检查突破准备')
  }
  return 用丹
}

export function 是轮间丹(item) {
  return item?.类型==='消耗品' && item.形式==='丹药' && item.大境界==='筑基'
    && Number.isSafeInteger(item.效果?.恢复灵气) && item.效果.恢复灵气>0
    && Object.keys(item.效果).length===1 && item.副作用==null && item.消耗==null
}

function 轮间丹(save,p,args) {
  const 包=p.持有?.物品??{}, 库=save.物品库??{}, 回灵丹=[]
  for (const [id,n] of Object.entries(包)) {
    if (!Number.isSafeInteger(n) || n<=0 || !Object.hasOwn(库,id) || !是轮间丹(库[id])) continue
    const item=读取物品(包,id,库)
    回灵丹.push({id,名称:item.名称,数量:n,恢复灵气:item.效果.恢复灵气})
  }
  const 选用回灵丹=[args.firstQiPillId,args.secondQiPillId].map((id,i)=>{
    if (id===undefined) return null
    const 丹=回灵丹.find(x=>x.id===id)
    if (!丹) throw Error('第'+(i+1)+'轮后须用本人持有的筑基级单效回灵丹，不能带副作用或额外消耗')
    if (i===1 && id===args.firstQiPillId && 丹.数量<2) throw Error('两轮选了同一种回灵丹，库存不足两枚')
    return 丹
  })
  return {回灵丹,选用回灵丹}
}

function 心魔守方(save,name) {
  const p=save.人物[name]
  const 已学=建立功法索引({...save,参战:{[name]:{}}}).get(name)
  const 人物={...p,资源池:{常规状态:[],战斗状态:[],...p.资源池}}
  return 读数(人物,p.战斗配装??{},已学,save.物品库)
}

function 三道意境(p,意境,辅助) {
  if (意境!==undefined) return 化神质量(p,意境,辅助)
  if (!p.npc信息) return
  // NPC 以最熟练的三门技艺应考，优先过更多关，同档优先通过较难的考验。
  const 技艺={...p.技艺?.战斗类,...p.技艺?.生产类}
  const 前三=意境技艺.filter(k=>Number.isSafeInteger(技艺[k])).sort((a,b)=>技艺[b]-技艺[a]).slice(0,3)
  if (前三.length<3) return
  const 组合=[[0,1,2],[0,2,1],[1,0,2],[1,2,0],[2,0,1],[2,1,0]]
  const 得分=q=>q.档*8+q.记录.reduce((s,x,i)=>s+(x.通过?2**i:0),0)
  return 组合.map(order=>化神质量(p,order.map(i=>前三[i]),辅助)).sort((a,b)=>得分(b)-得分(a))[0]
}

function 大境界准备(save,name,info,to,args) {
  const p=save.人物[name], r=p.修炼进度, 目标=to.大境界
  const 准备={...info,...突破丹药(save,p,目标,args),可尝试:false}
  if (!Object.hasOwn(辅助用途,目标)) {
    if (save.地点?.世界==='凡界' && ['炼虚','合体','大乘'].includes(目标)) {
      const 上限=人物气血上限(p), 当前=上限-p.资源池.气血损失, life=p.寿元
      const 损血=Math.min(当前-1,Math.floor(上限*0.8)), 损寿=Math.min(5,life.寿命)
      const 凡界反噬={损寿,损血,剩余气血:当前-损血,气血上限:上限,寿尽:life.年龄>=life.寿命-损寿}
      return {...准备,可尝试:r.修炼进度===100,达标:false,凡界反噬,
        原因:(r.修炼进度<100?'修炼进度未满 100%。':'')+对抗说明({凡界反噬})}
    }
    return {...准备,原因:'晋入'+目标+'须满足该境界专属条件，当前未开放'}
  }
  准备.大境突破=目标
  if (目标==='筑基') {
    准备.筑基丹数量=准备.门槛丹药.reduce((sum,x)=>sum+x.数量,0)
    if (!准备.筑基丹数量) return {...准备,成功率:0,原因:'缺少筑基丹，筑基成功率为 0%'}
  }
  if (目标==='金丹') Object.assign(准备,轮间丹(save,p,args))
  if (目标==='化神') 准备.考验=structuredClone(化神三考)
  if (r.修炼进度<100) return {...准备,原因:'修炼进度未满 100%'}
  if (!Object.hasOwn(灵根强度,p.灵根?.品阶)) return {...准备,原因:'须先确认灵根才能突破'}
  const 修正=突破参数(p,大境难度[目标])
  for (const x of 准备.可用丹药) x.服用后=对抗(修正,x.突破强度)
  const 判定阶段=准备.选用加成丹?.服用后??对抗(修正)
  Object.assign(准备,{修正,...对抗(修正),判定阶段,成功增寿:突破增寿(r,to)})
  if (目标==='筑基' && !准备.选用门槛丹) return {...准备,原因:'筑基丹已备，须用 gatePillId 指定一枚筑基丹'}
  if (判定阶段.达标) {
    const 辅助=准备.选用辅助丹?.突破辅助??0
    let 质量
    if (目标==='筑基') 质量=道基质量(p,save.地点,辅助)
    if (目标==='金丹') 质量=金丹质量(p,辅助,准备.选用回灵丹.map(x=>x?.恢复灵气??0),{
      地点:save.地点,辅助品质:准备.选用辅助丹 && save.物品库[args.assistPillId].品质
    })
    if (目标==='元婴') 质量=心魔质量(心魔守方(save,name),辅助)
    if (目标==='化神') {
      质量=三道意境(p,args.intentSkills,辅助)
      if (!质量) return {...准备,原因:'化神须按忆旧、偿缘、问心选择三门不同技艺'}
    }
    准备.质量试算=质量
    准备.奖励预览=质量奖励(r,目标,质量)
  }
  return {...准备,可尝试:true}
}

// 引气入体不比较强度。小境界的顶层数值始终按未服药展示，选药后看选用加成丹.服用后。
export function 突破预览(save,name,args={}) {
  if (!args || typeof args!=='object' || Array.isArray(args) || Object.keys(args).some(k=>!Object.hasOwn(用丹参数,k)))
    throw Error('准备检查只接受选药与意境参数，轮间回灵丹分别填 firstQiPillId、secondQiPillId')
  for (const [key,id] of Object.entries(args)) {
    if (key==='intentSkills') continue
    if (typeof id!=='string' || !id.trim()) throw Error(key+' 只能指定一枚丹药的物品 ID')
  }
  const p=save.人物?.[name], r=p?.修炼进度
  if (!r || !Number.isFinite(r.修炼进度) || r.修炼进度<0 || r.修炼进度>100)
    throw Error('缺少人物或修炼进度无效')
  const from=境界标尺(r), to=下一阶段(from)
  if (Object.hasOwn(args,'intentSkills') && !(from.大境界==='元婴' && to?.大境界==='化神'))
    throw Error('仅化神接受三道意境')
  if ((args.firstQiPillId!==undefined || args.secondQiPillId!==undefined) &&
      !(from.大境界==='筑基' && to?.大境界==='金丹')) throw Error('仅结丹可用轮间回灵丹')
  const info={...分配预览(p),当前境界:境界名称(from),目标境界:to && 境界名称(to),修炼进度:r.修炼进度}
  const stop=原因=>({...info,可尝试:false,原因})
  if (save.战况) return stop('战斗中不可突破')
  if (!to) return stop('已达当前境界表上限')
  const life=p.寿元, pool=p.资源池
  if (!life || !pool || ![life.年龄,life.寿命,pool.气血损失,pool.灵气损失,p.属性?.根骨]
    .every(n=>Number.isSafeInteger(n) && n>=0)) return stop('人物寿元、资源池或根骨无效')
  if (life.年龄>=life.寿命 || pool.气血损失>=人物气血上限(p)) return stop('人物已死亡或寿尽')
  if (from.大境界==='凡人') {
    if (Object.keys(args).length) throw Error('引气入体不接受任何突破丹药')
    const 灵根=p.灵根?.品阶
    if (灵根==='无灵根') return stop('无灵根，无法引气入体')
    if (!Object.hasOwn(灵根强度,灵根)) return stop('须先检测灵根才能引气入体')
    return {...info,引气入体:true,灵根,可尝试:true,达标:true,成功率:100,成功增寿:突破增寿(from,to)}
  }
  if (r.天谴===100) return stop('天谴已满，须先降谴才能突破')
  if (to.大境界!==from.大境界) return 大境界准备(save,name,info,to,args)
  if (r.修炼进度<100) return stop('修炼进度未满 100%')
  if (!Object.hasOwn(灵根强度,p.灵根?.品阶)) return stop('须先确认灵根才能突破')
  const k=大境界.indexOf(from.大境界)
  const 修正=突破参数(p,基准难度+2*(k-1)+(from.小境界==='中期'?5:0))
  return {...info,可尝试:true,...对抗(修正),修正,...突破丹药(save,p,to.大境界,args,修正),成功增寿:突破增寿(from,to)}
}

// 读取当下条件，不依赖楼号、候选编号或随机源。正式尝试直接采用同一份预览结果。
export function 突破结算(input,name,args) {
  if (!Number.isSafeInteger(args?.step) || args.step<1 || Object.keys(args).some(k=>k!=='step' && !Object.hasOwn(用丹参数,k)))
    throw Error('突破只接受正整数 step 与合法的选药、意境参数')
  const {step,...用丹}=args
  const preview=突破预览(input,name,用丹)
  if (!preview.可尝试) throw Error(preview.原因)
  const 丹药=preview.选用加成丹
  const save=structuredClone(input), p=save.人物[name], r=p.修炼进度
  const {强度,难度,差额,还差,达标:成功}=preview.判定阶段 ?? 丹药?.服用后 ?? preview
  let 体质变化
  if (成功) {
    const to=下一阶段(r)
    if (to.大境界!==r.大境界) {
      delete r.已洗髓
      体质变化=重算体质(p.体质,to.大境界)
    }
    r.大境界=to.大境界
    r.小境界=to.小境界
    r.修炼进度=0
    if (p.境界) p.境界={大境界:to.大境界,小境界:to.小境界}
    p.寿元.寿命+=preview.成功增寿
    p.资源池.气血损失=0
    p.资源池.灵气损失=0
    delete p.资源池.恢复余量
  }
  const 突破={原境界:preview.当前境界,目标境界:preview.目标境界,当前境界:境界名称(r),
    ...(preview.凡界反噬 ? {凡界反噬:preview.凡界反噬} : preview.引气入体 ? {引气入体:true,灵根:preview.灵根} : {修正:preview.修正,强度,难度,差额,还差}),
    成功,...(体质变化 && {体质变化}),增寿:成功?preview.成功增寿:0,寿命:p.寿元.寿命}
  if (丹药) {
    const 剩余=扣除一件(p.持有.物品,丹药.pillId)
    突破.服用={pillId:丹药.pillId,名称:丹药.名称,剩余,...(!preview.凡界反噬 && {加成:丹药.突破强度,服用前强度:preview.强度})}
  }
  if (preview.凡界反噬) {
    const {损血,损寿,寿尽}=preview.凡界反噬
    p.资源池.气血损失+=损血
    p.寿元.寿命-=损寿
    突破.寿命=p.寿元.寿命
    return {save,elapsedSeconds:0,突破,修炼进度:r.修炼进度,变化:{寿命:-损寿,气血:损血?-损血:0},...(寿尽 && {reason:'寿尽'})}
  }
  const 变化=成功?{寿命:突破.增寿}:{}
  if (preview.大境突破) {
    突破.判定阶段=preview.判定阶段
    突破.用药=[]
    const 扣药=(类型,丹,id)=>{
      if (丹) 突破.用药.push({类型,名称:丹.名称,id,剩余:扣除一件(p.持有.物品,id)})
    }
    if (丹药) 突破.用药.push({类型:'加成丹',名称:丹药.名称,id:丹药.pillId,剩余:突破.服用.剩余})
    扣药('门槛丹',preview.选用门槛丹,用丹.gatePillId)
    if (成功) {
      扣药('辅助丹',preview.选用辅助丹,用丹.assistPillId)
      for (const [i,丹] of (preview.选用回灵丹??[]).entries()) 扣药('第'+(i+1)+'轮回灵丹',丹,丹?.id)
      const q=preview.质量试算, 奖励=preview.奖励预览
      突破.质量阶段=q
      const 自动分配=发放点数(p,preview.大境突破,q.品质,奖励.五维点数)
      if (奖励.技艺奖励) p.突破记录[preview.大境突破].技艺奖励={...奖励.技艺奖励}
      for (const x of q.记录??[]) if (x.通过 && x.奖励) {
        const 新值=x.熟练度+x.奖励
        if (!Number.isSafeInteger(新值)) throw Error('技艺熟练度超出范围')
        p.技艺[x.分类][x.技艺]=新值
      }
      const 气血上限=人物气血上限(p)
      const 气血=Math.max(1,Math.floor(气血上限*奖励.气血百分比/100))
      p.资源池.气血损失=气血上限-气血
      突破.结算阶段={...奖励,气血,气血上限,...分配预览(p),...(自动分配 && {自动分配})}
      if (自动分配) 变化.属性=自动分配
      else 变化.待分配=奖励.五维点数
    }
  }
  return {save,elapsedSeconds:0,突破,修炼进度:r.修炼进度,变化}
}
