import { 战外读数 } from '../growth/clock.mjs'
import { 越阶 } from '../growth/scales.mjs'
import { 校验功法, 展开数值状态 } from '../combat/arts.mjs'
import { 读取物品, 扣除一件 } from '../combat/items.mjs'
import { 是突破丹药, 校验单效, 战斗单效 } from '../combat/consumables.mjs'
import { 是修炼丹药 } from '../consumables/pills.mjs'
import { 动作费用, 修正, 恢复资源 } from '../combat/rules.mjs'
import { 可驱散 } from '../combat/effect-tools.mjs'
import { 合入状态, 整理状态, 登记潜伏 } from '../combat/status.mjs'
import { 大境界 } from '../balance/prices.mjs'
import { 施用难度, 叙述时限 } from '../consumables/story.mjs'
import { 校验触发效果 } from '../combat/triggers.mjs'
import { 非战斗结算 } from './tool.mjs'

const 文本={type:'string',minLength:1}
const 字段={step:{type:'integer',minimum:1},itemId:文本,artId:文本,
  targetName:{...文本,description:'默认本人。给在场人物使用时填姓名。'}}
export const 战外使用工具={type:'function',function:{
  name:'use_item_or_art',
  description:'战外使用玩家持有的一件消耗品 itemId 或已学辅助功法 artId，二选一。对在场他人施毒、下蛊或施加叙述主效已含下毒对察觉，只调一次。自带扣费、扣物，不计时。修炼丹和突破丹走专用工具。',
  parameters:{type:'object',additionalProperties:false,required:['step'],properties:字段}
}}

// 仅列玩家自己的已学功法，不向规划模型放出其他人物的法术、病情与库存。
export function 战外辅助功法(save,name) {
  const p=save.人物[name]
  return (p.持有.功法??[]).flatMap(artId=>{
    const a=save.功法库?.[artId]
    if(a?.类型!=='辅助'||越阶(p.修炼进度.大境界,a.大境界)||!a.特殊效果?.some(可战外施术)) return []
    return [{artId,名称:a.名称,消耗:a.消耗,代价:a.代价,效果:a.特殊效果.filter(可战外施术)}]
  })
}
const 可战外施术=e=>e.恢复气血||e.恢复灵气||e.驱散&&e.驱散.状态!=='控制'||
  e.施加状态?.类型==='强化'&&e.施加状态.类别!=='战斗状态'

function 取用(save,p,itemId,artId) {
  if(artId) {
    const a=Object.hasOwn(save.功法库??{},artId)&&save.功法库[artId]
    if (!p.持有.功法?.includes(artId)||a?.类型!=='辅助') throw Error('须指定本人已学的辅助功法')
    if (越阶(p.修炼进度.大境界,a.大境界)) throw Error('不可越阶施术')
    校验功法(a,save.状态库)
    return {来源:a,效果:a.特殊效果.filter(可战外施术)}
  }
  const x=读取物品(p.持有.物品??{},itemId,save.物品库)
  if (x?.类型!=='消耗品'||!Number.isSafeInteger(x.数量)||x.数量<1) throw Error('请指定实际持有的消耗品')
  if (是修炼丹药(x)||是突破丹药(x)) throw Error('修炼丹药和突破丹药须用专用工具')
  校验单效(x)
  const e=x.效果??{}
  if(e.施加状态?.名称==='叙述'||x.形式==='蛊虫') return {来源:x,效果:[e]}
  if (战斗单效(x)) return {来源:x,效果:可战外施术(e)||e.施加状态?.名称==='中毒'?[e]:[]}
  // 兼容旧物品库的复合丹药，如立即回血并附加回春。
  if (x.形式!=='丹药'||Object.keys(e).some(k=>!['恢复气血','恢复灵气','附加状态','驱散'].includes(k)))
    throw Error('此物品不能在战外使用')
  const 效果=[]
  for(const key of ['恢复气血','恢复灵气']) if (e[key]!=null) {
    const n=Number(e[key])
    if(!Number.isSafeInteger(n)||n<=0) throw Error('恢复量无效')
    效果.push({[key]:n})
  }
  if(e.驱散) {
    校验触发效果([{触发:'轮末',驱散:e.驱散}])
    效果.push({驱散:e.驱散})
  }
  if(e.附加状态) 效果.push({施加状态:e.附加状态})
  return {来源:x,效果}
}

function 加状态(save,list,ref,from) {
  const 数值=ref?.类型==='强化'||ref?.类型==='弱化'
  const 名称=数值?ref.类型:typeof ref==='string'?ref:ref.名称
  const def=数值?展开数值状态({类别:'常规状态',...ref}):
    save.状态库?.[名称]??(名称==='中毒'?{类别:'常规状态'}:null)
  if(def?.类别!=='常规状态') throw Error('战外不能施加战斗专属状态或忽略其代价')
  const {类别,...data}=def
  const entry={效果:{},...structuredClone(data),名称,来源:from,层数:ref.层数??def.层数??1}
  整理状态(entry,名称)
  if(合入状态(list,entry,new Set())) return entry.显示名??名称
}

function 解除(list,spec) {
  let n=0
  for (const x of list) if (可驱散(x,spec)) {
    const k=spec.层数==='全部'?x.层数:Math.min(x.层数,spec.层数)
    x.层数-=k
    n+=k
  }
  return n
}

export function 战外使用结算(input,who,args,在场=[]) {
  if(input.战况) throw Error('战斗中请通过战斗行动使用物品或功法')
  const {step,itemId,artId,targetName=who}=args
  if(!Number.isSafeInteger(step)||step<1||!!itemId===!!artId||
    Object.entries(args).some(([k,v])=>!Object.hasOwn(字段,k)||k!=='step'&&(typeof v!=='string'||!v.trim())))
    throw Error('请提供 step 和唯一的 itemId 或 artId，可选 targetName')
  const patient=Object.hasOwn(input.人物,targetName)&&input.人物[targetName]
  const 自用=who===targetName
  if(!patient||!自用&&(!patient.npc信息||!在场.includes(patient.人物ID))) throw Error('仅限本人和在场 NPC')
  const {来源,效果}=取用(input,input.人物[who],itemId,artId)
  if (!效果.length) throw Error('没有可在战外生效的效果')
  const ref=来源.效果?.施加状态
  const 叙述=ref?.名称==='叙述',蛊=来源.形式==='蛊虫'
  const 下毒=蛊||叙述&&(!自用||来源.形式==='毒物')||效果.some(e=>e.施加状态==='中毒'||e.施加状态?.名称==='中毒')
  if (下毒&&自用) throw Error('隐蔽下毒须指定另一名在场人物')
  if (叙述&&ref.持续==='永久'&&越阶(来源.大境界,patient.修炼进度.大境界))
    throw Error('永久效果要求物品大境界不低于目标，未扣物')
  // 同一次尝试只作一次判定。库存、代价、胜者成长和中毒随同一个候选提交。
  const check=下毒?非战斗结算(input,who,{step,scene:'下毒',targetName},在场,叙述?施用难度[来源.品质]:0):null
  const save=check?.save??structuredClone(input),p=save.人物[who],q=save.人物[targetName]
  const actor=战外读数(save,who)(),read=战外读数(save,targetName)
  if(!actor.气血||!read().气血||[p,q].some(x=>x.寿元.年龄>=x.寿元.寿命)) throw Error('死亡或寿尽后不能施用或接受治疗')
  const cost=动作费用(actor,[来源])
  if (cost.气血>=actor.气血||cost.灵气>actor.灵气||cost.寿命>=p.寿元.寿命-p.寿元.年龄) throw Error('气血、灵气或余寿不足')
  const pool=p.资源池,target=q.资源池
  const 状态=pool.常规状态??=[]
  if(cost.灵气&&状态.some(x=>x.名称==='封灵')||artId&&状态.some(x=>x.名称==='沉默')) throw Error('当前状态禁止施用')
  target.常规状态??=[]
  // 先按付款前的缺口检查，避免自用回灵诀只补回本次施法费用。
  if(效果.every(e=>e.恢复气血||e.恢复灵气)) {
    const 禁疗=target.常规状态.some(x=>x.名称==='禁疗')
    if(!效果.some(e=>(e.恢复气血&&target.气血损失&&!禁疗)||(e.恢复灵气&&target.灵气损失)))
      throw Error(禁疗&&效果.some(e=>e.恢复气血)?'当前禁疗，未扣费':'无可恢复的气血或灵气，未扣费')
  }
  const 剩余=itemId?扣除一件(p.持有.物品,itemId):undefined
  pool.气血损失+=cost.气血
  pool.灵气损失+=cost.灵气
  p.寿元.寿命-=cost.寿命
  const 名称=来源.名称??itemId,明细=[],生效=[]
  if(itemId) 明细.push(名称+' −1，剩余 '+剩余)
  for(const [k,n] of Object.entries(cost)) if(n) 明细.push('消耗'+k+' '+n)
  if(来源.副作用) {
    加状态(save,状态,来源.副作用,who)
    明细.push('自身副作用 · '+来源.副作用.名称+' +'+来源.副作用.层数+' 层')
  }
  if(artId && 来源.特殊效果.length>效果.length) 明细.push('仅战斗生效的附带效果已略过')
  const 落空=下毒&&check.非战斗.胜者!==who
  if(!落空) for(const e of 效果) {
    if(e.驱散) {
      const n=解除(target.常规状态,e.驱散)
      target.常规状态=target.常规状态.filter(x=>x.层数>0)
      if(n) 生效.push(自用?'驱散 '+n+' 层':'驱散生效')
    } else if(叙述||蛊||e.施加状态?.延时) {
      const entry={名称:ref.名称,来源:who,物品层级:大境界.indexOf(来源.大境界),效果:{},层数:ref.层数}
      if(叙述) Object.assign(entry,{显示名:名称,叙述:ref.叙述,品质:来源.品质,
        层数:叙述时限[ref.持续]||1,...(ref.持续==='永久'&&{永久:true})})
      整理状态(entry,entry.名称)
      if(ref.延时){
        登记潜伏(target,entry,ref.延时)
        生效.push((ref.延时===7200?'一时辰':'一日')+'后发作，当前无外显征兆')
      }else if(合入状态(target.常规状态,entry,new Set())){
        生效.push('施加'+(entry.显示名??entry.名称)+(叙述?'（'+ref.持续+'）':''))
      }
    } else if(e.施加状态) {
      const name=加状态(save,target.常规状态,e.施加状态,who)
      if(name) 生效.push('施加'+name)
    } else {
      const key=e.恢复气血?'气血':'灵气'
      if(key==='气血'&&target.常规状态.some(x=>x.名称==='禁疗')) continue
      const n=恢复资源(target,key,修正(e['恢复'+key],'本次恢复量',read().修正源))
      if(n) {
        生效.push(key+'恢复')
        if(自用) 明细.push(key+' +'+n)
      }
    }
  }
  if(!落空&&!生效.length) throw Error('无可恢复、驱散或施加的效果，未扣费')
  if(artId&&来源.代价) {
    加状态(save,pool.常规状态,{类型:'弱化',参数:'受伤倍率',数值:'+'+来源.代价.数值+'%',显示名:'反噬易伤'},who)
    明细.push('自身反噬易伤')
  }
  if(check) 明细.push(...check.非战斗.明细)
  const 变化={},after=战外读数(save,who)()
  for(const k of ['气血','灵气']) if(after[k]!==actor[k]) {
    变化[k]=after[k]-actor[k]
    明细.push('当前'+k+' '+after[k]+'/'+after[k+'上限'])
  }
  if(cost.寿命) 变化.寿命=-cost.寿命
  const 摘要=who+'对'+(自用?'自己':targetName)+(artId?'施展':'使用')+'「'+名称+'」，'+
    (check?(蛊?'下蛊':'下毒')+check.非战斗.结果+'，':'')+(落空?'主效未生效':生效.join('、'))+'。'
  return {save,elapsedSeconds:0,变化,战外使用:{摘要,明细,名称,目标:targetName,费用:cost,
    ...(itemId?{itemId,剩余}:{artId}),...(check&&{判定:check.非战斗})}}
}
