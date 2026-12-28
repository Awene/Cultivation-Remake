import { 工具 } from '../lib/inventory/tools.mjs'
import { 取样 } from '../lib/crafting/names.mjs'
import { 进化伙伴 } from '../lib/companions/generate.mjs'
import { 品质表 } from '../lib/companions/skills.mjs'
import { 化形灵兽 } from '../lib/companions/transform.mjs'
import { 调整器灵, 附器中 } from '../lib/character/spirits.mjs'

const step={type:'integer',minimum:1}, text={type:'string',minLength:1}
export const 伙伴工具集=[
  工具('evolve_companion','仅剧情已确定进化时指定单只伙伴的目标品质。npcName 是在场主人，省略为玩家。战外使用，不改境界。',{
    step,npcName:text,target:text,kind:{type:'string',enum:['灵兽','傀儡']},quality:{type:'string',enum:品质表}
  },['step','target','kind','quality']),
  工具('transform_companion','永久化形为独立人物。target 填灵兽名，主人 npcName 默认玩家。本地野兽填 wild。集群可填从 1 起算的 index。用回执 id 交接初见。',{
    step,npcName:text,target:text,name:text,index:{type:'integer',minimum:1},wild:{type:'boolean'}
  },['step','target']),
  工具('set_artifact_spirit','npcName 填已存在或本轮已准备的物化生灵姓名。绑定时填正式装备实例 equipmentId，持有者 targetName 默认玩家。离体、归器按绑定记录自动定位。',{
    step,npcName:text,op:{type:'string',enum:['绑定','离体','归器']},targetName:text,equipmentId:text
  },['step','npcName','op'])
]
export const 伙伴行动=伙伴工具集.map(x=>x.function.name)

export function 执行伙伴(source,player,name,args,{registry,present,dead}) {
  if (source.在途) throw Error('在途不可变更伙伴')
  const save=structuredClone(source)
  const {target,npcName,kind,quality}=args
  const owner=npcName??player
  const 随机=取样([name,owner,target,kind,quality,args.index??1])
  function actor(n,spirit=false) {
    const p=Object.hasOwn(save.人物,n) && save.人物[n]
    if (!p || dead(p) || (n!==player && (!p.npc信息 || !present.includes(p.人物ID))) ||
        (!spirit && 附器中(p))) throw Error('请指定在场且存活的人物，并先准备实际出场者')
    return p
  }
  function receipt(摘要,detail,register) {
    return {save,elapsedSeconds:0,变化:{},生产:{即时:true,摘要,...detail},register}
  }
  if (name==='evolve_companion') {
    if (save.战况) throw Error('战斗结束后才可进化')
    const table=actor(owner).持有?.[kind]
    if (!Object.hasOwn(table??{},target)) throw Error('持有表中没有该伙伴')
    if (kind==='灵兽' && table[target].数量===1 && dead(table[target])) throw Error('死亡或寿尽的灵兽无法进化')
    const old=table[target].品质, Q=品质表.indexOf(quality)
    if (Q<=品质表.indexOf(old)) throw Error('目标品质应高于原品质')
    进化伙伴({目标:target,主人:owner,Q},{存档:save,随机,目标类别:kind})
    return receipt(owner+'的'+kind+'「'+target+'」由'+old+'品进化至'+quality+'品。',{目标:target,品质:quality})
  }
  if (name==='transform_companion') {
    if (args.wild) {
      if (npcName || !(save.野生灵兽?.[target]?.所在地点===save.地点.节点 ||
          Object.values(save.战况?.遭遇记录??{}).some(x=>x.类别==='灵兽' && x.名称===target)))
        throw Error('只能指定本地或当前遭遇的野生灵兽，不能指定主人')
    } else actor(owner)
    const result=化形灵兽({目标:target,主人:args.wild?undefined:owner,姓名:args.name,序号:args.index},{存档:save,随机})
    const {姓名,参战,最低境界}=result
    const {id,register}=registry.transformed(save,姓名)
    return receipt('灵兽「'+target+'」已永久化形为'+姓名+'，此后以独立人物行动。',{id,姓名,参战,最低境界},register)
  }
  const stored=save.人物[npcName]
  // 死亡只终止器灵的行动。归还本源时仍须验证原持有者，不复活亡者。
  const spirit=args.op==='归器' && stored?.离体本源 && dead(stored) ? stored : actor(npcName,true)
  const bind=args.op==='绑定'
  if (!bind && (args.equipmentId || args.targetName)) throw Error('只有绑定才指定装备与持有者')
  const result=调整器灵({器灵:npcName,操作:args.op,...(bind && {持有者:args.targetName??player,装备ID:args.equipmentId})},{存档:save})
  // 原主死亡也须归还原件，不能改送在场的其他人。
  if (args.op!=='归器' || !dead(save.人物[result.持有者]) || dead(spirit)) actor(result.持有者)
  return receipt(npcName+'已'+args.op+'，本体为'+result.持有者+'的「'+result.装备ID+'」。',{id:spirit.人物ID,...result})
}
