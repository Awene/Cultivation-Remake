import { 人物气血上限 } from '../combat/rules.mjs'
import { 建立功法索引 } from '../combat/arts.mjs'
import { 心法可选项, 阵法聚灵 } from '../effects/practice.mjs'
import { 打坐试算, 读取心法, 境界标尺, 灵根倍率 } from './cultivation.mjs'
import { 突破预览, 突破结算, 境界名称, 对抗, 突破参数 } from './breakthrough.mjs'
import { 推进时间, 计算时长, 战外读数 } from './clock.mjs'

export function 行动者(save,name) {
  if (save.战况) throw Error('战斗中不能修炼或切换心法')
  const p=save.人物?.[name], r=p?.修炼进度
  if (!r || !p.资源池 || !p.寿元 || ![r.修炼进度,r.丹毒,r.天谴].every(n=>Number.isFinite(n) && n>=0 && n<=100))
    throw Error('人物或修炼进度无效')
  if (![p.寿元.年龄,p.寿元.寿命,p.资源池.气血损失,p.资源池.灵气损失].every(n=>Number.isSafeInteger(n) && n>=0))
    throw Error('人物寿元或资源池无效')
  if (!(p.寿元.年龄<p.寿元.寿命 && p.资源池.气血损失<人物气血上限(p))) throw Error('人物已经死亡或寿尽')
  return p
}

export function 可用心法(save,name) {
  const p=save.人物[name]
  const arts=建立功法索引({...save,参战:{[name]:{}}}).get(name)
  return [...arts].filter(([,a])=>a.类型==='心法').map(([id,a])=>({
    id,名称:a.名称,当前:p.运转功法?.心法===id,五行:a.五行,修炼速度:a.基础数值.修炼速度,
    修炼词条:(a.特殊效果??[]).filter(e=>心法可选项.includes(e.修正)).map(e=>e.修正+e.数值)
  }))
}

export function 可用聚灵阵(save,name) {
  const arts=建立功法索引({...save,参战:{[name]:{}}}).get(name)
  return [...arts].flatMap(([id,a])=>{
    const 聚灵=阵法聚灵(a)
    return 聚灵 ? [{id,名称:a.名称,聚灵}] : []
  })
}

export function 切换心法(input,name,args) {
  if (!Number.isSafeInteger(args?.step) || args.step<1 || typeof args.artId!=='string' || !args.artId.trim() ||
      Object.keys(args).some(k=>k!=='step' && k!=='artId')) throw Error('切换心法只接受行动序号和已学心法 ID')
  const save=structuredClone(input), p=行动者(save,name)
  const 新=可用心法(save,name).find(x=>x.id===args.artId)
  if (!新) throw Error('请指定本人已学且境界允许的心法')
  const 旧=p.运转功法?.心法
  p.运转功法={...p.运转功法,心法:新.id}
  const {契合,倍率}=读取心法(p,save.功法库,境界标尺(p.修炼进度))
  return {save,elapsedSeconds:0,变化:{},心法:{原心法:save.功法库[旧]?.名称??'未运转',
    当前心法:新.名称,心法ID:新.id,契合,倍率,修炼词条:新.修炼词条}}
}

// 只允许引气和本境内的晋升。大突破、选药和凡界反噬从不经过此入口。
export function 自动突破(save,name,记录,经过秒数=0,已失败=false) {
  const r=save.人物[name].修炼进度
  if (r.大境界!=='凡人' && (r.小境界==='后期' || r.修炼进度<100)) return save
  const preview=突破预览(save,name)
  if (!preview.可尝试 || (已失败 && !preview.达标)) return save
  const out=突破结算(save,name,{step:1})
  记录.push({...out.突破,经过秒数})
  return out.save
}

// 供丹药、双修等工具在算出实际收益后调用。没有允许模型指定修为数值的工具。
export function 修为入账(input,name,收益) {
  if (!Number.isFinite(收益) || 收益<0) throw Error('修为收益须为非负数')
  let save=structuredClone(input)
  const p=行动者(save,name), 记录=[]
  const result=实际入账=>({save,实际入账,未入账:收益-实际入账,自动突破:记录,
    修炼进度:save.人物[name].修炼进度.修炼进度,当前境界:境界名称(save.人物[name].修炼进度)})
  if (!收益) return result(0)
  if (p.修炼进度.大境界==='凡人') {
    if (!Object.hasOwn(灵根倍率,p.灵根?.品阶)) return result(0)
    save=自动突破(save,name,记录)
    if (save.人物[name].修炼进度.大境界==='凡人') throw Error('引气入体条件不足')
  }
  const r=save.人物[name].修炼进度, 增量=Math.min(收益,100-r.修炼进度)
  r.修炼进度+=增量
  if (增量>0) save=自动突破(save,name,记录)
  return result(增量)
}

// 每段的修速和状态固定。用正式公式找首次达标的整秒，避免以天或年为步长多扣时间。
function 打坐分段(save,name,limit,env,只排毒,排尽即停,重试难度) {
  const p=save.人物[name], old=p.修炼进度
  const 试算=秒=>打坐试算(save,{人物:name,时长秒:秒},env)
  const 达到节点=r=>{
    if (排尽即停 && r.修炼进度.丹毒===0) return true
    if (!只排毒 && r.修炼进度.修炼进度===100) return true
    if (重试难度 && r.排毒>0) {
      const m=突破参数({...p,修炼进度:r.修炼进度},重试难度)
      return 对抗(m).达标
    }
    return false
  }
  let span=limit, r=试算(span)
  const stop=达到节点(r)
  if (stop) {
    let lo=1
    while (lo<span) {
      const mid=lo+Math.floor((span-lo)/2)
      if (达到节点(试算(mid))) span=mid
      else lo=mid+1
    }
    r=试算(span)
  }
  if (只排毒) r.修炼进度.修炼进度=old.修炼进度
  p.修炼进度=r.修炼进度
  // 突破状态可能早于丹毒达标消失，须在时钟扣掉状态后再判一次。
  const 到期=重试难度 && p.资源池.常规状态.some(x=>x.层数<=span && x.效果?.突破强度!=null)
  return {span,stop:stop || 到期}
}

export function 打坐结算(input,name,args,env={}) {
  const mode=args?.mode??'train'
  if (!args || (args.step!==undefined && (!Number.isSafeInteger(args.step) || args.step<1)) ||
      Object.keys(args).some(k=>!['step','duration','mode','formationId'].includes(k)) ||
      !['train','untilDetox','detox'].includes(mode) || args.mode===null) throw Error('打坐参数或模式不匹配')
  const seconds=计算时长(input.时间,args)
  const 初始=行动者(input,name), old=初始.修炼进度
  const 阵法=args.formationId===undefined ? undefined : 可用聚灵阵(input,name).find(x=>x.id===args.formationId)
  if (args.formationId!==undefined && !阵法) throw Error('须选择本人已学且境界允许的聚灵阵')
  env={...env,聚灵:阵法?.聚灵}
  const 记录=[], 状态结束=[], 变化={}
  let save=input, elapsedSeconds=0, reason, 只排毒=mode==='detox', 已失败=false, 累计修为=0
  const 排尽即停=mode!=='train'
  if (排尽即停 && !old.丹毒) throw Error('当前无丹毒需要排出')
  if (old.大境界==='凡人') {
    if (只排毒 || !Object.hasOwn(灵根倍率,初始.灵根?.品阶)) throw Error('凡人须先确认有灵根才能修炼')
    save=自动突破(save,name,记录)
    if (save===input || !打坐试算(save,{人物:name,时长秒:1},env).年进度) throw Error('当前无修为收益，未引气入体')
  }
  while (true) {
    let r=save.人物[name].修炼进度, 重试难度
    if (r.修炼进度===100) {
      save=自动突破(save,name,记录,elapsedSeconds,已失败)
      r=save.人物[name].修炼进度
      if (r.修炼进度===100) {
        const preview=突破预览(save,name)
        if (!排尽即停 || !r.丹毒 || elapsedSeconds===seconds) {
          reason=r.小境界==='后期' ? (preview.目标境界?'修为已满，等待大境界突破':preview.原因)
            : preview.原因??'小境界突破失败，保留满修为'
          break
        }
        只排毒=true
        已失败=true
        if (r.小境界!=='后期' && preview.可尝试) 重试难度=preview.修正.境界难度
      }
    }
    if (elapsedSeconds===seconds || (排尽即停 && !r.丹毒)) break
    const out=推进时间(save,name,seconds-elapsedSeconds,
      (s,limit)=>打坐分段(s,name,limit,env,只排毒,排尽即停,重试难度))
    save=out.save
    elapsedSeconds+=out.elapsedSeconds
    累计修为+=save.人物[name].修炼进度.修炼进度-r.修炼进度
    if(out.变化.灵兽) (变化.灵兽??=[]).push(...out.变化.灵兽)
    状态结束.push(...out.变化.状态结束??[])
    if (out.reason) {reason=out.reason;break}
  }
  if (save===input) save=structuredClone(input)
  const p=save.人物[name], now=p.修炼进度
  // 跨越境界时资源上限会变化，不能只累加各段回春或受伤。
  const before=战外读数(input,name)(), after=战外读数(save,name)()
  for (const k of ['气血','灵气']) if (after[k]!==before[k]) 变化[k]=after[k]-before[k]
  if (状态结束.length) 变化.状态结束=状态结束
  for (const key of ['年龄','寿命']) if (p.寿元[key]!==初始.寿元[key]) 变化[key]=p.寿元[key]-初始.寿元[key]
  变化.修为=累计修为
  变化.丹毒=now.丹毒-old.丹毒
  const 修炼={模式:mode,计划秒数:seconds,原境界:境界名称(old),当前境界:境界名称(now),阵法,
    自动突破:记录,丹毒:now.丹毒,排毒完成:排尽即停 && now.丹毒===0}
  const out={save,elapsedSeconds,变化,reason,修炼,修炼进度:now.修炼进度}
  if (now.修炼进度===100 && !['寿尽','气血耗尽'].includes(reason)) out.突破预览=突破预览(save,name)
  if (elapsedSeconds>=86400) delete save.天气
  return out
}
