// S7 单步离线试验。只发放固定样品，不读取工坊授权，也不改开局灵宝。
import { 登记装备 } from '../equipment/generate.mjs'
import { 操作 } from '../inventory/tools.mjs'
import { 标准 } from '../inventory/generate.mjs'
import { 读取配装 } from '../combat/equipment.mjs'
import { 非战斗结算 } from '../noncombat/tool.mjs'
import { 读取场景辅助 } from '../noncombat/assist.mjs'
import { 比分, 实践收益, 技艺分组 } from '../noncombat/check.mjs'
import { 写入技艺 } from '../growth/proficiency.mjs'

const item='sample/relic/array',instance='sample/relic/array/1'
const scene='破解阵法'

// 本试验的授权只驻留在样本会话中，不是正式持续期或跨世继承规则。
export function createRelicTrial(input,lifeId) {
  if(typeof lifeId!=='string' || !lifeId.trim())throw Error('缺少试验人生编号')
  const save=structuredClone(input)
  const who=save.玩家名??'沈青舟',owner=save.人物[who]
  const bag=owner.持有.装备
  const slot=['饰品一','饰品二'].find(k=>!owner.战斗配装?.装备栏?.[k])
  if(!slot || Object.hasOwn(bag,instance))throw Error('试验须有空饰品栏和独立装备编号')
  const issued=bag[instance]=登记装备(save.物品库,item,{装备:{
    类型:'饰品',子类:'佩饰',名称:'试阵佩',描述:'仅供离线试验的玉佩。',大境界:'凡人',品质:'凡',
    五行精华:{金:1,木:1,水:1,火:1,土:1},效果:{}
  }})
  操作(save,owner,{op:'穿戴',slot,id:instance},[])
  const def=save.物品库[item],original=标准([def,issued])
  let active=true,uses=0
  const receipts=new Map()
  function authorized(life) {
    return active && life===lifeId && save.人物[who]===owner && save.物品库[item]===def &&
      owner.持有.装备[instance]===issued && 标准([def,issued])===original &&
      读取配装(owner.持有.装备,owner.战斗配装,owner.持有.物品,save.物品库,owner.修炼进度.大境界).已装备.has(instance)
  }
  function run(life,args,commit) {
    if(typeof life!=='string' || !life.trim())throw Error('缺少试验人生编号')
    const key=标准([life,args.step])
    const prior=receipts.get(key)
    if(prior) {
      if(prior.action!==标准(args))throw Error('同一步不能替换已结算行动')
      return structuredClone(prior.result)
    }
    // 正式入口先执行合法性检查和普通试算。其他行动的试算副本永不提交。
    const ordinary=非战斗结算(save,who,args,save.presentNpcIds)
    if(args.scene!==scene || (args.actorName??who)!==who || args.targetName)
      throw Error('试验只允许主角对静态目标破解阵法')
    const score=比分(args,{...owner,辅助:读取场景辅助(save,owner,scene)},
      {修炼进度:{大境界:args.realm,小境界:args.stage},难度:args.difficulty})
    const before=ordinary.非战斗
    if(before.结果!==score.结果)throw Error('普通判定和计分不一致')
    const triggered=before.结果==='大失败' && authorized(life)
    let final=before
    if(triggered) {
      // 静态失败没有原胜者和其他副作用。只按终判计一次普通成长，不读取负差绝对值。
      const p=score.主动方,k=p.技艺
      const g={技艺:k,...实践收益(p.L,score.目标.L,args.difficulty,false,p.永久,owner.技艺余量?.[k])}
      final={结果:'成功',胜者:who,成长:g,摘要:who+'进行'+scene+'，成功。',明细:[...before.明细,
        '试阵佩将大失败改为普通成功',k+' +'+g.实得+'（'+g.原值+' → '+g.新值+'）']}
    }
    const result={step:args.step,life,rule:'sample/array/1',score,before,final,
      source:triggered?{item,instance}:null,consumption:{items:0,uses:Number(commit && triggered)},
      uses:uses+Number(commit && triggered),committed:commit,
      panel:{type:'noncombat',data:{变化:[final.摘要,...final.明细]}}}
    if(commit) {
      const g=final.成长
      if(g)写入技艺(owner,技艺分组(g.技艺),g.技艺,g.新值,g.余量)
      uses=result.uses
      receipts.set(key,{action:标准(args),result:structuredClone(result)})
    }
    return result
  }
  return {save,instance,preview:(life,args)=>run(life,args,false),commit:(life,args)=>run(life,args,true),
    revoke(){active=false}}
}
