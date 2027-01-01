import { localDescription } from './folio-context.mjs'
import { 操作 } from '../lib/inventory/tools.mjs'
import { 登记物品 } from '../lib/inventory/generate.mjs'
import { 附器中 } from '../lib/character/spirits.mjs'
import { chineseNumber } from './companion-actions.mjs'
import { mergeDescription } from './settlement-description.mjs'

const discard=/丢弃|扔掉|丢掉|抛弃|弃掉|扔了|(?:把|将).+丢了|销毁|毁掉|焚毁|扔进|扔入|丢进|丢入/
const rename=/改名|改称|更名|取名|命名|改叫|改作|另起名|改为|唤作|名为/
const unsure=/[?？]|假如|如果|要是|倘若|打算|准备|考虑|试图|据说|听说|假装|声称|想象|想要|是否|能否|可否|并未|没有|没能|不会|不想|不要|不能|不再|禁止|拒绝|取消|失败|未遂|险些|差点|别把|别再|[不未别没](?:扔|丢|弃|改|毁|烧|将|把)|找回|捡回|收回|说要|吗/
function clause(text,label,verb){
  for(const sentence of text.split(/[。！；\n]/)){
    if(unsure.test(sentence)||/扔向|砸向|攻向|向.+扔|用来|打中|击中|(?:扔|丢)进(?:背包|储物|纳戒)|随口|(?:开|说)玩笑/.test(sentence)) continue
    for(const line of sentence.split(/[，,]/)){
      if(line.includes(label)&&verb.test(line.replace(label,'物'))) return line
    }
  }
}
function amount(line,label,total){
  if(/所有|全部|整[叠堆批]|尽数|统统|全都/.test(line)) return total
  const m=line.replace(label,'').match(/(\d+|[零一二两三四五六七八九十百千万亿]+)\s*[枚个把柄件份瓶张本颗块粒支根套只]/)
  return m ? (/^\d/.test(m[1])?Number(m[1]):chineseNumber(m[1])) : 1
}
export function gearSlot(p,key){
  return Object.entries(p.战斗配装?.装备栏??{}).find(([,opt])=>
    (typeof opt==='string'?opt:opt?.装备ID??opt?.名称)===key)?.[0]
}
export function stockDetails(p,x){
  const gear=x.section==='装备'
  const slot=gear&&gearSlot(p,x.key)
  return {count:gear?1:x.before,description:localDescription(p,x.section,x.key)??x.def.描述,...(slot&&{slot}),
    ...(gear&&x.obj.本源ID&&{textOnly:true})}
}

// 同名物不能由模型随意挑一件。装在不同槽位时也可以按槽位区分。
function identify(p,x,entries,order,quote,verb){
  const a=clause(order,x.label,verb),b=clause(quote,x.label,verb)
  if(!a||!b) throw Error('原话和主线均须明确对应物品及已执行的动作 '+x.label)
  if(p.npc信息 ? ![a,b].every(line=>line.includes(p.姓名)) :
    !/[你我]/.test(b)&&!b.includes(p.姓名)&&!(x.alias&&b.includes(x.alias))||/让|请|命令|阻止|看着|看见|见到|替|帮|他[的把将]|她[的把将]/.test(a+b))
    throw Error('丢弃或修改的物品须属于执行动作的本人')
  const matches=[...entries.values()].filter(y=>y.def&&y.label===x.label)
  if(matches.length>1 && ![x.key,gearSlot(p,x.key)].some(k=>k&&a.includes(k)&&b.includes(k)))
    throw Error('有多件同名物品，须明确实例编号或装备槽位')
  return [a,b]
}
function checkScope(lines,x,n,count){
  if(!Number.isSafeInteger(n)||n<1||n>count||lines.some(line=>amount(line,x.label,count)!==n))
    throw Error('请核对物品数量，原话和正文须明确对应范围 '+x.label)
}
function checkDiscard(p,x,entries,order,quote,n){
  checkScope(identify(p,x,entries,order,quote,discard),x,n,stockDetails(p,x).count)
}
export const mentionsDiscard=text=>discard.test(text)

// 两边都是明确的主角丢弃句时，空的 OK 不能悄悄保留原物。只报漏项，绝不自行执行。
export function checkMissedDiscards(p,entries,order,prose,locked,removed){
  if(!discard.test(order)||!discard.test(prose)) return
  for(const x of entries.values()){
    if(!x.def||locked(x.field)) continue
    const a=clause(order,x.label,discard), b=clause(prose,x.label,discard)
    if(!a?.startsWith('我')||!b?.startsWith('你')||/让|请|叫|替|帮|看|听|说|他|她|[「“].*?[」”]说/.test(a+b)) continue
    if([...entries.values()].filter(y=>y.def&&y.label===x.label).length!==1) continue
    const {count}=stockDetails(p,x),n=amount(b,x.label,count)
    if(n===amount(a,x.label,count)&&removed.get(x.field)!==n)
      throw Error('主线已明确丢弃「'+x.label+'」，请核对 inventoryChanges 或报告冲突')
  }
}

export function applyInventory(save,p,x,row,entries,order,quote){
  if(!x.def||save.在途||附器中(p)) throw Error('请在抵达后核对持有的普通物品或正式装备')
  const gear=x.section==='装备',{count,slot}=stockDetails(p,x)
  const {op,quantity:n=1,after,replace}=row
  if(row.count!==count) throw Error('持有数量与查询不一致 '+x.label)
  if(op==='丢弃'){
    if(gear&&x.obj.本源ID) throw Error('器灵绑定的本体不能丢弃')
    if(after!==undefined||replace!==undefined) throw Error('丢弃不填文字')
    checkDiscard(p,x,entries,order,quote,n)
    if(slot) 操作(save,p,{op:'卸下',id:x.key})
    操作(save,p,{op:'丢弃',id:x.key,kind:x.section,quantity:n})
    if(n===count&&p.本局校录?.[x.section])delete p.本局校录[x.section][x.key]
    return {before:count,after:count-n}
  }
  const id=gear?x.obj.物品ID:x.key
  if(x.def.类型==='典籍'||/^(特殊|药材|典籍)\//.test(id)||
      Object.values(save.配方库??{}).some(r=>r.产物ID===id||r.材料?.includes(id))||
      Object.values(save.历练??{}).some(q=>[...q.交物??[],...q.奖品??[]].some(v=>v.物品ID===id)))
    throw Error('固定物品、典籍和配方或委托引用的物品保留原定义')
  const naming=op==='改名'
  const lines=identify(p,x,entries,order,quote,naming?rename:/./)
  checkScope(lines,x,n,count)
  const key=naming?'名称':'描述',note=localDescription(p,x.section,x.key)
  const before=naming?x.def.名称:note??x.def.描述
  if(naming&&(!after?.trim()||after!==after.trim()||after.length>40||/[<>\r\n]/.test(after)||
    replace!==undefined||!lines.every(line=>{
      const title=line.replace(x.label,'').split(rename).at(-1).replace(/^(?:字)?(?:为|作|成|叫)?[\s「“《『"]*/,'')
      return title.startsWith(after)&&(!title[after.length]||/[」”》』"\s]/.test(title[after.length]))
    })))
    throw Error('改名须在原话和主线中同时确认原名与新名')
  const text=naming?after:mergeDescription(before,after,replace,row.quote)
  if(before===text) throw Error('物品文字未发生变化')
  // 整件/整叠已有校录时，续写同一份本局描述。部分分叠继续由原登记流程分配新编号。
  if(note&&!naming&&n===count){
    p.本局校录[x.section][x.key]=text
    return {before,after:text}
  }
  // 只复制持有对象引用的定义。不得原地改写共用货样、预设种子或他人的同款物品。
  const newId=登记物品(save,{...structuredClone(x.def),[key]:text})
  if(gear) x.obj.物品ID=newId
  else{
    const bag=p.持有.物品
    if(Object.hasOwn(bag,newId)) throw Error('改动将与已有堆叠合并，请核对目标')
    操作(save,p,{op:'丢弃',kind:'物品',id:x.key,quantity:n})
    bag[newId]=n
    if(naming&&note){
      p.本局校录.物品[newId]=note
      if(n===count)delete p.本局校录.物品[x.key]
    }
  }
  return {before,after:text,物品ID:newId}
}
