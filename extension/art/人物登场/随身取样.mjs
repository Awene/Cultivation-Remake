// 在此目录执行 node 随身取样.mjs。只生成独立试阅文件。
import {writeFileSync} from 'node:fs'
import {runInNewContext} from 'node:vm'
import {读数} from '../../../prototype/combat/rules.mjs'
import {source,apprentice} from './取样.mjs'

const {rows,belongings,slots,arts,icons}=runInNewContext(source+`;({
  rows:valley.sample('walk',false,true),belongings:npcSample.belongings,
  slots:valley.equipment,arts:artCatalog.records,icons:folio.art.icons
})`)

// 原人物志的完整或部分样例。林小满用离线拜师场景的同一份候选，示例中没有转移物品或更换配装。
function medicineShop(state){
  const p=state.人物.林小满
  const {持有,战斗配装,运转功法,灵根,体质,寿元,属性,修炼进度}=p
  const {气血,气血上限,灵气,灵气上限}=读数({...p,运转功法:{}},{装备栏:{}},new Map(),{})
  const record={持有,战斗配装,运转功法,物品库:{},功法库:{},
    详情:{灵根,体质,寿元,属性,修炼进度,气血,气血上限,灵气,灵气上限,私密档案:p.私密档案}}
  for(const {物品ID:id} of Object.values(持有.装备)){
    const {效果={},...x}=state.物品库[id]
    record.物品库[id]={...x,位置:x.类型,词条:Object.entries(效果).map(([名称,v])=>({名称,描述:名称+' '+v+'。'}))}
  }
  for(const id in 持有.物品){
    const {效果,...x}=state.物品库[id]
    record.物品库[id]={...x,说明:Object.entries(效果||{}).map(([k,v])=>k+' '+v+'。').join('')}
  }
  for(const id of 持有.功法){
    const {特殊效果=[],...a}=state.功法库[id]
    const 词条=特殊效果.map(t=>{
      if(t.修正)return t.触发+'，'+t.修正+' '+t.数值+'。'
      if(t.消耗印记==='全部')return t.触发+'消耗全部印记，每层增伤 '+t.每层增伤+'%。'
      throw Error('未处理的林小满样例词条 '+id)
    })
    record.功法库[id]={...a,词条}
  }
  return belongings({id:'lin',rank:修炼进度.大境界+修炼进度.小境界,race:p.种族},record,slots,arts,false)
}
const people=rows.filter(x=>['ji','han','xu','zhou'].includes(x.id))
people.push(medicineShop(apprentice.finalSave))
// 只导出这几页读到的展示值。身份、衣着、旧档仍从登场片段取得。
const fields=['id','rank','race','gear','spares','purse','bag','moves','entourage','meters','practice',
  'age','stats','root','rootGrade','variant','body','grade','effects','bodyDesc','essence','anatomy']
const display=Object.fromEntries(people.map(p=>[p.id,Object.fromEntries(fields.map(k=>[k,p[k]]))]))
const signs=Object.fromEntries(['囊','book','prev','next'].map(k=>[k,icons[k]]))
writeFileSync(new URL('随身样例.js',import.meta.url),
  '// 由随身取样.mjs 从人物志与同楼拜师的离线样本生成。\n'+
  'const belongingsDemo='+JSON.stringify(display,null,2)+'\nObject.assign(folio.art.icons,'+JSON.stringify(signs)+')\n')
