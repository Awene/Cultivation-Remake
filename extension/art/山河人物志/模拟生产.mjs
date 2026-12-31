// 把百工坊当前备料单投到独立的最小存档。只带回可供共用面板展示的回执。
import {执行生产} from '../../../extension/cultivation-remake/lib/crafting/tools.mjs'
import {生成生产工具,生产辅助,器具喂养加成} from '../../../extension/cultivation-remake/lib/crafting/production.mjs'
import {装备类型,生产词条表} from '../../../extension/cultivation-remake/lib/combat/items.mjs'
import {原装词条} from '../../../extension/cultivation-remake/lib/effects/generate.mjs'
import {负面表} from '../../../extension/cultivation-remake/lib/effects/drawbacks.mjs'
import {词条描述,代价描述} from '../../../extension/cultivation-remake/lib/effects/wording.mjs'
import {companionData} from './随行读数.mjs'
import {大境界} from '../../../extension/cultivation-remake/lib/balance/prices.mjs'
import {估值} from '../../../extension/cultivation-remake/lib/economy/value.mjs'
import {战斗词池} from '../../../extension/cultivation-remake/lib/consumables/catalog.mjs'
import {生成专用药效,丹药品质} from '../../../extension/cultivation-remake/lib/consumables/pills.mjs'

// 由成品字段找回该项的原有说明，不抽取新成品。简短读数仍用于结算卡片。
function effectText(x){
  const e=x.效果
  if(!e)return
  const pill=e.洗髓?e.洗髓.维度+'洗髓丹':
    ({增加修为:'修为丹',降低天谴:'降谴丹',突破强度:'突破加成丹',突破辅助:'突破辅助丹'})[Object.keys(e)[0]]
  if(pill){
    const rule=生成专用药效(pill,大境界.indexOf(x.大境界),丹药品质.indexOf(x.品质),x.制造加成)
    if(JSON.stringify(rule.效果)===JSON.stringify(e))return rule.说明
  }
  const s=e.施加状态
  const value=s?.数值?Math.abs(parseFloat(s.数值)):s?.层数??e.驱散?.层数??Object.values(e)[0]
  const word=战斗词池.find(t=>JSON.stringify(t.生成(value))===JSON.stringify(e))
  if(word)return word.描述(value)+'。'
}
function productNotes(x){
  const slot=x.子类==='火焰'?'火焰':'工具'
  const {明细,效果}=生产辅助(大境界.indexOf(x.大境界),x.生产特长,{[slot]:x})
  const lines=x.生产词条.map(k=>{
    const [,unit,text]=生产词条表[k]
    const n=效果[k]*(unit==='%'?100:1)
    return {name:k,text,value:n.toLocaleString('zh-CN',{maximumFractionDigits:3})+unit}
  })
  return {同境辅助:明细[slot],生产说明:lines,喂养效率:器具喂养加成(x)}
}
function simulatedProduct(save,r){
  if(!r.产物)return
  // 配方中的技能编号引用本次配方自带的功法库。不能用当前随行名册按名字查找。
  const puppet=save.配方库[r.配方ID]?.傀儡
  if(puppet){
    const u=companionData('傀儡',{def:puppet.单位,name:puppet.名称,element:puppet.单位.成长.五行,skills:puppet.功法库})
    return {...u,数量:r.实际,效果简述:'技能 · '+u.技能.map(t=>t.名称).join('、')}
  }
  const x=describe(r.产物)
  if(x.类型==='工具')Object.assign(x,productNotes(r.产物))
  if(装备类型.includes(x.类型)){
    const instance=Object.values(save.人物.试算.持有.装备).find(g=>g.物品ID===r.产物ID)
    x.完整度=r.完整度??instance?.完整度
  }
  return x
}

// 只解释已经结算出的数值。物品卡给短句，点开后列出全部词条、触发条件和代价。
function describe(x){
  if(!x)return
  const lines=[]
  let hint
  if(装备类型.includes(x.类型)){
    const {附加状态=[],...base}=x.效果??{}
    const entries=Object.entries(base)
    const values=[...Object.values(base),...附加状态.map(s=>s.层数)]
    for(const [i,t] of 原装词条(x).entries()){
      const trigger=x.触发效果?.[i-values.length]
      const raw=values[i]??trigger?.转耗?.比例??trigger?.施加状态?.数值??trigger?.数值??trigger?.[t.操作]
      const n=typeof raw==='string'?Math.abs(parseFloat(raw)):raw
      lines.push(Number.isFinite(n)?词条描述(t,n,x.类型):t.名称)
      hint??=entries.length?entries[0].join(' '):t.名称
    }
    x={...x,位置:x.类型}
    if(x.代价){
      const debt=负面表.find(t=>t.参数===x.代价.参数)
      if(debt)lines.push(代价描述({编号:debt.编号,代价值:x.代价.数值}))
    }
  }else if(x.类型==='消耗品'){
    for(const [k,v] of Object.entries(x.效果??{})){
      if(k==='施加状态')lines.push(v.参数?v.参数+' '+v.数值:v.名称+' '+v.层数+' 层')
      else if(k==='驱散')lines.push(v.层数==='全部'?'强驱散 · 清除全部负面状态':
        (v.状态==='中毒'?'解毒':v.等级==='弱'?'弱驱散 · 各':'解除控制')+' '+v.层数+' 层')
      else if(k==='洗髓')lines.push(v.维度+'洗髓 +'+v.提升值)
      else lines.push(k+' '+v.toLocaleString('zh-CN'))
    }
    hint=lines[0]
    const text=effectText(x)
    if(text)lines[0]=text
    if(x.副作用)lines.push('使用者承受 '+x.副作用.层数+' 层'+x.副作用.名称+'。')
  }else if(x.生产词条){
    lines.push(x.生产特长+' · '+[x.生产词条].flat().join('、'))
  }
  return lines.length?{...x,效果简述:hint||lines[0],效果说明:lines}:x
}

// 草稿、试算与改铸共用这一份装备意图。undefined 沿用默认，空动作明确禁用。
export function design(d){
  const change=d.method==='装备改铸'
  const a={}
  if(!change||d.ops.includes('改形')){
    for(const k of ['name','description','shape','subtype','subtypeName'])if(d[k]?.trim())a[k]=d[k].trim()
    if(d.mode==='off')a.attacks={}
    if(d.mode==='custom')a.attacks=Object.fromEntries(['近身','御物'].filter(k=>d[k]!=null).map(k=>[k,d[k].trim()]))
  }
  if(!change){
    if(d.slot)a.slot=d.slot
    if(d.bias)a.bias=d.bias
  }
  const keys=[...d.words,d.condition,d.debt].filter(Boolean)
  if(keys.length&&(!change||d.ops.includes('重铸')))a.keywords=keys
  return a
}
function request(d,materialIds){
  const a={step:1},name=d.name.trim()
  if(d.method==='素材加工'){
    a.materialId=materialIds[0]
    if(name)a.name=name
    if(d.element)a.element=d.element
    return ['process_material',a]
  }
  if(d.recipe)return ['craft_batch',{...a,recipeId:'已学',quantity:Number(d.qty)}]
  a.materialIds=materialIds
  if(d.words.length)a.keywords=[...d.words]
  if(d.method==='装备改铸'){
    a.equipmentId=d.gearId
    a.operations=[...d.ops]
    if(d.ops.includes('升阶')&&d.realm)a.realm=d.realm
    if(d.ops.includes('升品')&&d.quality)a.quality=d.quality
    Object.assign(a,design(d))
    return ['evolve_equipment',a]
  }
  a.quantity=Number(d.qty)
  a.form=d.form
  if(d.form==='装备')Object.assign(a,design(d))
  if(['器具','火焰'].includes(d.form))a.specialty=d.specialty
  return ['craft_item',a]
}
function gear(g){
  const {名称,位置,子类,大境界,品质,描述,五行精华,攻击动作,制器}=g
  if(!制器)throw Error('这件装备缺少原始词条数据，暂时无法模拟改铸。')
  return {名称,类型:位置,子类,...(g.器型名&&{器型名:g.器型名}),大境界,品质,描述,五行精华,...(攻击动作&&{攻击动作}),...制器}
}
function recipeProduct(r){
  // 已学配方只对已有成品复刻，试样未提供的效果不另行生成。
  if(r.type==='装备'&&r.产物)return structuredClone(r.产物)
  return {名称:r.product,大境界:r.realm,品质:r.quality,描述:r.text,
    ...(r.type==='装备'?{类型:r.form,...(r.subtype&&{子类:r.subtype}),...(r.器型名&&{器型名:r.器型名}),...(r.攻击动作&&{攻击动作:r.攻击动作})}:{类型:'消耗品',形式:r.type})}
}
export function simulate({actor,d,rows,original,skill,start,known}){
  const ids=rows.map(x=>'素材/'+x.name)
  const [tool,a]=request(d,ids)
  const {时间,属性,寿元}=start
  const h={装备:{},物品:{},配方:[],功法:[]}
  const person={类别:'人物',属性,寿元,修炼进度:actor.practice,技艺:actor.skills,
    资源池:{气血损失:0,灵气损失:0,常规状态:[],战斗状态:[]},持有:h,战斗配装:{装备栏:{}}}
  const items={},recipes={}
  const mats=rows.map(({name,held,item,realm,quality},i)=>{
    const v=item[6]?.五行精华
    if(!v)throw Error(name+'缺少五行精华，暂时无法模拟。')
    h.物品[ids[i]]=held
    return items[ids[i]]={类型:'素材',名称:name,描述:item[3],大境界:realm,品质:quality,
      五行精华:{金:0,木:0,水:0,火:0,土:0,...v}}
  })
  if(tool!=='process_material'){
    // 试阅行囊没有生产器具，采用主材同境的基础器具，不叠加火焰、阵法、伙伴。
    items.器具=生成生产工具({子类:'器具',生产特长:skill,大境界:mats[0].大境界,品质:'凡'})
    h.物品.器具=1
  }
  if(original){
    items.原件=gear(original)
    h.装备[original.id]={物品ID:'原件',完整度:original.完整度}
  }
  // 自由研发也需核对相同形式与用料，避免把已学组合计入首次研发奖励。
  for(const r of d.recipe?[d.recipe]:known.filter(r=>tool==='craft_item'&&r.type===a.form&&
    r.materials.length===rows.length&&r.materials.every(m=>ids.includes('素材/'+m)))){
    const id=d.recipe?'已学':'已学/'+h.配方.length
    items[id]=recipeProduct(r)
    recipes[id]={名称:r.name,来源:'普通',技艺:r.skill,形式:r.type,材料:r.materials.map(m=>'素材/'+m),产物ID:id}
    h.配方.push(id)
  }
  const save=structuredClone({时间,人物:{试算:person},物品库:items,配方库:recipes,功法库:{}})
  const {生产:r,reason,elapsedSeconds,save:after}=执行生产(save,'试算',tool,a)
  const title=d.method==='炼制'?d.recipe?'按方炼制':'自由炼制':d.method
  const result=simulatedProduct(after,r)
  if(result)result.参考价=r.估值?.单价
  const asset=original&&describe({...r.原件,完整度:original.完整度})
  if(asset)asset.参考价=估值(r.原件,{完整度:asset.完整度}).单价
  for(const m of mats)m.参考价=估值(m).单价
  return {receipt:{标题:title,经过时间:elapsedSeconds===7200?'1 时辰':elapsedSeconds/60+' 分钟',变化:[r.摘要]},
    tool,mats,paid:r.消耗,count:r.实际,planned:a.quantity??1,skill:r.技艺,reason,success:r.成功,element:a.element,
    operations:a.operations,asset,result,
    recipe:r.名称,newRecipe:r.首次登记,gain:r.技艺收益,growth:r.成长,rounds:r.完炉,aids:r.术法辅助,
    score:r.表现}
}
