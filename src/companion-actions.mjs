import { 工具 } from '../lib/inventory/tools.mjs'
import { 取样 } from '../lib/crafting/names.mjs'
import { 进化伙伴 } from '../lib/companions/generate.mjs'
import { 品质表 } from '../lib/companions/skills.mjs'
import { 化形灵兽 } from '../lib/companions/transform.mjs'
import { 调整器灵, 附器中 } from '../lib/character/spirits.mjs'
import { 取独立单位 } from '../lib/combat/companions.mjs'

const step={type:'integer',minimum:1}, text={type:'string',minLength:1}
export const removalFields={
  kind:{type:'string',enum:['灵兽','傀儡']},
  target:{...text,description:'玩家持有的伙伴全名。'},
  index:{...step,description:'集群中要移除的一个成员的序号，从 1 起算。'},
  all:{type:'boolean',description:'仅明确要求移除该整群时填 true。与 index 二选一。'}
}
export const 伙伴工具集=[
  工具('remove_companion','仅玩家明确要求时放生自己的灵兽或拆掉自己的傀儡。永久移除，不转入野外，不回收材料。单只省略 index 和 all。收回出战不使用本工具。',{
    step,...removalFields
  },['step','kind','target']),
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

export function chineseNumber(s){
  const digits='零一二三四五六七八九'
  let result=0, block=0, d=0
  for(const c of s.replaceAll('两','二')){
    const unit=({十:10,百:100,千:1000,万:10000,亿:100000000})[c]
    if(!unit){d=digits.indexOf(c);continue}
    if(unit<10000) block+=(d||1)*unit
    else {result+=(block+d)*unit;block=0}
    d=0
  }
  return result+block+d
}

// 误选工具本身不能把收回、维修或询问变成永久删除。
export function 明确移除(text,{kind,target,all,index},unit,unique=false) {
  const verb=kind==='灵兽'?/放生|放归|放走|放回|还.{0,6}自由/:/拆掉|拆除|拆解|拆毁|拆了|销毁|报废|拆成|拆第|拆一具/
  return text.split(/[。！；\n]/).some(sentence=>{
    if(/[?？]|如果|假如|要是|能否|是否|如何|会怎样|会怎么样|怎么办|吗|打算|考虑|据说|听说|开玩笑|说要/.test(sentence)) return false
    return sentence.split(/[，,]/).some(part=>{
      if(!verb.test(part)||/不要|别再|别把|别拆|别放|并未|不放|不拆|不把|不能|不会|未拆|未放|不想|不再|不准|禁止|取消|暂时|检修|维修|装回|未能|没有|拒绝/.test(part)) return false
      if(!part.includes(target) && !(unique&&[kind,unit.成长?.原型,unit.种族,'它'].some(v=>v&&part.includes(v)))) return false
      if(unit.数量===1) return true
      if(all) return /全部|整群|整组|所有|全拆|全放|都拆|都放|尽数/.test(part)
      return [...part.matchAll(/第(\d+|[一二两三四五六七八九十百千]+)/g)].some(m=>(Number(m[1])||chineseNumber(m[1]))===index)
    })
  })
}

// 只改调用方的候选副本。放生不调用转移归属，拆除不走装备回炉。
export function 移除随行(save,player,{kind,target,index,all},dead) {
  const p=save.人物[player]
  if (save.在途 || save.战况 || !p || dead(p) || 附器中(p)) throw Error('请在战外、抵达地点后由存活的主人处置随行伙伴')
  const table=p.持有?.[kind]
  if (!['灵兽','傀儡'].includes(kind) || !Object.hasOwn(table??{},target)) throw Error('玩家未持有该伙伴')
  const unit=table[target],n=unit.数量
  if (!Number.isSafeInteger(n) || n<1) throw Error('伙伴数量无效')
  if (all && index!==undefined) throw Error('整群与成员序号不能同时指定')
  if (n>1 && !all && index===undefined) throw Error('请指定成员序号，明确处置整群才可填 all')
  const rest=all?null:取独立单位(kind,unit,index).余群
  if (rest) table[target]=rest
  else {
    delete table[target]
    if (p.出战配置?.类别===kind && p.出战配置.名称===target) delete p.出战配置
  }
  const count=rest?1:n
  const range=n===1?'':rest?'第'+index+(kind==='灵兽'?'只':'具'):'整群（共'+n+(kind==='灵兽'?'只':'具')+'）'
  const 摘要=player+'已'+(kind==='灵兽'?'放生灵兽':'拆除傀儡')+'「'+target+'」'+range+'。'
  return {摘要,移除:{类别:kind,名称:target,数量:count,剩余:n-count}}
}

export function 执行伙伴(source,player,name,args,{registry,present,dead,playerInput}) {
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
  if (name==='remove_companion') {
    const list=save.人物[player].持有?.[kind]??{}
    if(Object.hasOwn(list,target)&&!明确移除(playerInput,args,list[target],Object.keys(list).length===1))
      throw Error('请先核对玩家明确处置的伙伴和范围。仅收回出战时用 set_companion')
    const {摘要,移除}=移除随行(save,player,args,dead)
    return receipt(摘要,{移除})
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
