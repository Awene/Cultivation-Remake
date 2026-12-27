import { 大境界 } from '../balance/prices.mjs'
import { 是修炼丹药, 单位丹毒, 丹药品质, 转化丹毒 } from '../consumables/pills.mjs'
import { 读取物品, 扣除一件 } from '../combat/items.mjs'
import { 灵根倍率 } from './cultivation.mjs'
import { 境界名称 } from './breakthrough.mjs'
import { 修为入账, 行动者 } from './practice.mjs'
import { 洗髓试算 } from './curves.mjs'

export const 服药工具={type:'function',function:{
  name:'take_cultivation_pill',
  description:'战外服用本人持有的修为丹、降谴丹或洗髓丹。立即生效。洗髓限同境一枚，丹药已固定维度。突破丹用 attempt_breakthrough。',
  parameters:{type:'object',additionalProperties:false,required:['step','pillId'],properties:{
    step:{type:'integer',minimum:1},pillId:{type:'string',minLength:1},
    quantity:{type:'integer',minimum:1,maximum:9999,description:'明确服用多枚同一种丹时填写。默认一枚，达到瓶颈或丹毒限制即停。洗髓丹只接受一枚。'}
  }}
}}
export function 修炼丹库存(save,name) {
  const bag=save.人物[name].持有?.物品??{}
  return Object.entries(bag).flatMap(([pillId,数量])=>{
    if (!Number.isSafeInteger(数量) || 数量<1 || !是修炼丹药(save.物品库?.[pillId])) return []
    const {名称,大境界,品质,效果}=读取物品(bag,pillId,save.物品库)
    const 丹={pillId,数量,名称,大境界,品质,效果}
    if (效果.洗髓) Object.assign(丹,检查洗髓(save.人物[name],丹))
    return [丹]
  })
}

function 检查洗髓(p,丹) {
  const r=p.修炼进度
  if (大境界.indexOf(r.大境界)<2) return {不可服用:'筑基及以上才可洗髓'}
  if (丹.大境界!==r.大境界) return {不可服用:'洗髓丹须与当前大境界一致'}
  if (r.已洗髓) return {不可服用:'本境已洗髓，五维共用一次机会'}
  const {维度,提升值}=丹.效果.洗髓
  const 试算=洗髓试算(p.属性,r.大境界,维度,提升值)
  return 试算.所得 ? {洗髓:试算} : {不可服用:维度+'已达本境洗髓上限 '+试算.上限}
}

export function 服药结算(input,name,args) {
  const {step,pillId,quantity=1}=args??{}
  if (!Number.isSafeInteger(step) || step<1 || typeof pillId!=='string' || !pillId.trim() ||
      !Number.isSafeInteger(quantity) || quantity<1 || quantity>9999 ||
      Object.keys(args).some(k=>!['step','pillId','quantity'].includes(k))) throw Error('请指定行动序号、丹药 ID 和正整数枚数')
  const p=行动者(input,name), old=p.修炼进度
  const 药=修炼丹库存(input,name).find(x=>x.pillId===pillId)
  if (!药 || 药.数量<quantity) throw Error('请使用本人持有且数量足够的修为丹、降谴丹或洗髓丹')
  if (药.效果.洗髓) {
    if (quantity!==1) throw Error('每个大境界只能服用一枚洗髓丹')
    if (药.不可服用) throw Error(药.不可服用)
    const save=structuredClone(input), 目标=save.人物[name]
    const {维度,现值,所得}=药.洗髓
    目标.属性={...目标.属性,[维度]:现值}
    目标.修炼进度.已洗髓=true
    const 剩余=扣除一件(目标.持有.物品,pillId)
    const 服药={pillId,名称:药.名称,类别:'洗髓丹',药力:药.效果.洗髓.提升值,已服:1,剩余,
      当前境界:境界名称(old),丹毒:old.丹毒,天谴:old.天谴,自动突破:[],洗髓:药.洗髓}
    return {save,elapsedSeconds:0,变化:{[维度]:所得},服药,修炼进度:old.修炼进度}
  }
  const 凡人=old.大境界==='凡人', 修为丹=药.效果.增加修为!=null
  if (凡人 && (!修为丹 || !Object.hasOwn(灵根倍率,p.灵根?.品阶))) throw Error('凡人须已确认有灵根才可服炼气修为丹')
  const 差=(凡人?1:大境界.indexOf(old.大境界))-大境界.indexOf(药.大境界)
  if (差<0 || (!修为丹 && 差!==0)) throw Error('不可越阶服用修为丹，降谴丹须与当前大境界一致')
  const 药力=修为丹 ? 药.效果.增加修为/5**差 : 药.效果.降低天谴
  const c=单位丹毒[丹药品质.indexOf(药.品质)]
  let save=structuredClone(input), 已服=0, 原因, 收益=0
  const 自动突破=[]
  // 同阶药力固定。每次只合并到下一个瓶颈，避免大批低阶丹逐枚复制存档。
  // 留出浮点误差，防止 3.3 × 3 之类的尾差多扣一枚。
  const 误差=1e-10
  while (已服<quantity) {
    const r=save.人物[name].修炼进度
    let 枚数
    if (修为丹) {
      if (r.修炼进度>=100) {原因='修为已满';break}
      if (r.丹毒>=100) {原因='丹毒已满';break}
      const 上限=(100-r.丹毒)/c, 可吸收=Math.min(100-r.修炼进度,上限)
      枚数=Math.min(quantity-已服,Math.max(1,Math.ceil((可吸收-误差)/药力)))
      const n=枚数*药力+误差>=可吸收?可吸收:枚数*药力
      if (!(n>0 && r.修炼进度+n>r.修炼进度)) {原因='无可吸收的药力';break}
      // 丹毒先入账，自动小突破按本阶段服用后的阻力判定。
      r.丹毒=n===上限?100:Math.min(100,r.丹毒+n*c)
      const out=修为入账(save,name,n)
      save=out.save
      收益+=out.实际入账
      自动突破.push(...out.自动突破)
    } else {
      if (!r.天谴) {原因='天谴已清';break}
      const 空间=(100-r.丹毒)/转化丹毒
      const 可用=空间+误差>=r.天谴 ? Math.max(1,Math.ceil((r.天谴-误差)/药力)) : Math.floor((空间+误差)/药力)
      枚数=Math.min(quantity-已服,可用)
      if (!枚数) {原因='丹毒空间不足';break}
      const n=枚数*药力+误差>=r.天谴?r.天谴:枚数*药力
      r.天谴-=n
      r.丹毒=Math.min(100,r.丹毒+n*转化丹毒)
    }
    for (let i=0;i<枚数;i++) 扣除一件(save.人物[name].持有.物品,pillId)
    已服+=枚数
    const now=save.人物[name].修炼进度
    if (修为丹 && now.修炼进度===100) {
      原因=now.小境界==='后期'?'修为已满，等待大境界突破':'修为已满，未能自动晋升'
      break
    }
  }
  if (!已服) throw Error(原因)
  const now=save.人物[name].修炼进度
  const 服药={pillId,名称:药.名称,类别:修为丹?'修为丹':'降谴丹',药力,已服,剩余:药.数量-已服,
    当前境界:境界名称(now),丹毒:now.丹毒,天谴:now.天谴,自动突破}
  const 变化={修为:收益,丹毒:now.丹毒-old.丹毒,天谴:now.天谴-old.天谴,寿命:save.人物[name].寿元.寿命-p.寿元.寿命}
  return {save,elapsedSeconds:0,变化,服药,修炼进度:now.修炼进度,reason:原因}
}
