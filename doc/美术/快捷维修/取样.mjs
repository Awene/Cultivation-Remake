import {readFileSync,writeFileSync} from 'node:fs'
import assert from 'node:assert/strict'
import {createPlanDTurnSession} from '../../../extension/cultivation-remake/src/slice-session.mjs'
import {生成伙伴,登记伙伴} from '../../../extension/cultivation-remake/lib/companions/generate.mjs'
import {生成定义} from '../../../extension/cultivation-remake/lib/inventory/generate.mjs'
import {装备入库} from '../../../extension/cultivation-remake/lib/inventory/stock.mjs'

const read=k=>JSON.parse(readFileSync(new URL('../../../extension/cultivation-remake/data/'+k+'.json',import.meta.url),'utf8'))
const data={rawGraph:read('fanjie_graph'),loreDomains:read('lore_domains'),hanPreset:read('preset_han'),hanLore:read('lore_han')}
const base=createPlanDTurnSession(data,{}).exportRecoveryDraft().stagedSave
const samples={},who='沈青舟'
for(const id of ['batch','single','member','many','intact']){
  const save=structuredClone(base),h=save.人物[who].持有
  h.灵石=982
  const args={step:1,scope:'全部'}
  if(id==='single'){
    const key=生成定义(save,{form:'装备',name:'寒渊剑',subtype:'刀剑',shape:'长剑',realm:'筑基',quality:'玄',element:'水'})
    const [equipmentId]=装备入库(save,h,key)
    h.装备[equipmentId].完整度=38
    delete args.scope
    args.equipmentId=equipmentId
  }
  if(['batch','many','member'].includes(id)){
    const u=登记伙伴(save,生成伙伴({类别:'傀儡',名称:'机关鸢',原型:'千机剑匣',L:2,Q:1},{存档:save,随机:()=>.37}),{主人:who})
    u.资源池.结构损失=3
    if(id==='member'){
      u.数量=3
      u.个体分布=[{数量:1,序号:[2],结构损失:3,灵气损失:0},{数量:2,结构损失:0,灵气损失:0}]
      delete args.scope
      Object.assign(args,{puppet:'机关鸢',member:2})
    }else if(id==='batch'){
      const coat=h.装备[who+'/上装']
      coat.完整度=63
      h.装备.备用={...coat,完整度:0}
    }else Object.values(h.装备).forEach((x,i)=>x.完整度=[80,41,29,55,12][i])
  }
  const s=createPlanDTurnSession(data,{previousStat:save,floor:3,playerInput:'修复受损的器物。'})
  const r=s.execPlannerTool('repair_items',args)
  assert.ok(r.accepted,r.error)
  const panel=s.exportRecoveryDraft().panelsById[r.panelId],bag=r.result.背包
  assert.deepEqual(panel.data.变化,[bag.摘要,...bag.明细.map(x=>x.摘要)])
  const details=bag.明细.map(x=>{
    const obj=x.装备ID?save.物品库[h.装备[x.装备ID].物品ID]:h.傀儡[x.傀儡]
    const def=Object.fromEntries(['名称','类型','类别','原型','形式','图标键','形制','五行','五行精华','品质','大境界','部位','子类','装备类型'].filter(k=>obj[k]!=null).map(k=>[k,obj[k]]))
    if(x.傀儡) Object.assign(def,{名称:x.傀儡,类别:'傀儡',原型:obj.成长?.原型,五行:obj.成长?.五行})
    return {line:x.摘要,def,slot:x.装备ID?x.槽位||'备用':undefined}
  })
  samples[id]={panel,details}
}
samples.old={panel:samples.batch.panel}
writeFileSync(new URL('样例.js',import.meta.url),'// 取样.mjs 生成。旧楼移除图鉴附件。\nwindow.RepairSamples='+JSON.stringify(samples,null,2)+'\n')
