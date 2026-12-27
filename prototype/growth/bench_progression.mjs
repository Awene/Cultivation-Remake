// 固定种子、同一批人连续冲四关。隔离品质收益，省略修满耗时和洗髓，不推算世界人口。
import { 生成人物根基 } from '../character/talent.mjs'
import { 突破结算 } from './breakthrough.mjs'
import { 分配结算 } from './attributes.mjs'
import { 五维 } from './curves.mjs'
import { 技艺基数 } from './scales.mjs'
import { 参考药力, 回灵药力 } from './major.mjs'

let seed=72
const 随机=()=>((seed=(Math.imul(1664525,seed)+1013904223)>>>0)/4294967296)
const 样本=Array.from({length:2000},()=>生成人物根基({L:1.4},{随机}))
const 总点=p=>五维.reduce((s,k)=>s+p[k],0)
const 四关=['筑基','金丹','元婴','化神']
const 制丹=(大境界,品质,效果)=>({名称:'样品',描述:'',类型:'消耗品',形式:'丹药',大境界,品质,效果})
function 运行(原型,药级,浓度) {
  const T=技艺基数(3.4), U=技艺基数(4.4)
  const p={...structuredClone(原型),持有:{物品:{gate:1},装备:{}},寿元:{年龄:25,寿命:130},
    技艺:{战斗类:{幻术:Math.round(T*0.15),神识:Math.round(T*0.15)},生产类:{医术:Math.round(U*0.05),炼丹:Math.round(U*0.15)}},
    修炼进度:{...原型.境界,修炼进度:100,丹毒:0,天谴:0},资源池:{气血损失:0,灵气损失:0,常规状态:[],战斗状态:[]}}
  let save={人物:{甲:p},物品库:{gate:制丹('筑基','凡',{突破门槛:'筑基'})},地点:{世界:'凡界',灵气浓度:浓度}}
  const 品质=['凡','黄','玄','地','天'][药级]
  for (const 目标 of 四关) {
    const 人=save.人物.甲
    Object.assign(人.修炼进度,{小境界:'后期',修炼进度:100})
    const args={step:1,pillId:'bonus'}
    const 放药=(id,def,n=1)=>{ save.物品库[id]=def; 人.持有.物品[id]=n }
    放药('bonus',制丹(目标,'天',{突破强度:12}))
    if (目标==='筑基') args.gatePillId='gate'
    if (目标==='化神') {
      人.技艺.战斗类.神识=Math.round(U*0.4)
      args.intentSkills=['医术','炼丹','神识']
    }
    if (品质) {
      放药('aid',制丹(目标,品质,{突破辅助:参考药力[目标][药级]}))
      args.assistPillId='aid'
      if (目标==='金丹') {
        放药('qi',制丹('筑基',品质,{恢复灵气:回灵药力[药级]}),2)
        args.firstQiPillId=args.secondQiPillId='qi'
      }
    }
    const out=突破结算(save,'甲',args)
    if (!out.突破.成功) return null
    const points=Object.fromEntries(五维.map(k=>[k,1]))
    for (const k of [...五维].sort((a,b)=>人.属性[a]-人.属性[b]).slice(0,out.save.人物.甲.待分配-5)) points[k]++
    save=分配结算(out.save,'甲',{step:2,points}).save
  }
  const 初值=总点(原型.先天属性),终值=总点(save.人物.甲.属性)
  return {增量:终值-初值,原预算:初值+20,终值}
}
console.table([['无辅助与回灵',-1,1],['玄品',2,1],['天品',4,3]].map(([配置,品,浓度])=>{
  const res=样本.map(p=>运行(p,品,浓度)).filter(Boolean)
  const 平均=k=>res.reduce((s,x)=>s+x[k],0)/res.length
  const vals=res.map(x=>x.增量).sort((a,b)=>a-b)
  return {配置,浓度,到达化神:res.length,平均增加:平均('增量').toFixed(2),中位:vals[Math.floor(res.length/2)],最高:vals.at(-1),
    原总点:平均('原预算').toFixed(2),现总点:平均('终值').toFixed(2),总点增幅:((平均('终值')/平均('原预算')-1)*100).toFixed(2)+'%'}
}))
