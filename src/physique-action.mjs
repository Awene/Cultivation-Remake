import { currentPublic } from '../lib/npc/registry.mjs'
import { 工具 } from '../lib/inventory/tools.mjs'
import { 附器中 } from '../lib/character/spirits.mjs'
import { 体质参数, 体质读数, 生成体质 } from '../lib/character/physique.mjs'
import { 取样 } from '../lib/crafting/names.mjs'

export const 体质工具=工具('generate_physique','机缘已落实时替换体质，默认玩家。新人物的初始体质在 prepare_character 的 create.体质 中指定。',{
  step:{type:'integer',minimum:1},
  npcName:{type:'string',minLength:1,description:'在场人物姓名'},
  体质:体质参数
},['step','体质'])

export function 变更体质(source,player,args,{present,dead,seed,registry}) {
  if (source.战况 || source.在途) throw Error('请在战斗或行程结束后变更体质')
  const name=args.npcName??player
  const p=Object.hasOwn(source.人物,name) && source.人物[name]
  if (!p?.体质 || (args.npcName!==undefined && (!p.npc信息 || !present.includes(p.人物ID))) || dead(p) || 附器中(p))
    throw Error('请指定在场且存活的独立人物')
  const next=生成体质(args.体质,取样(['体质',seed,p.人物ID??name]),p.修炼进度.大境界)
  const {元阴,元阳}=p.体质
  const save=structuredClone(source)
  const person=save.人物[name]
  person.体质={...next,元阴,元阳}
  const entry=registry.entries.get(p.人物ID)
  if (entry?.preset && p.npc信息?.外貌===currentPublic(entry,p)?.appearance)
    person.npc信息.外貌=currentPublic(entry,person)?.appearance ?? ''
  return {save,elapsedSeconds:0,变化:{},体质变更:{
    人物:name,原体质:体质读数(p.体质),新体质:next
  }}
}
