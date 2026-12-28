import { 生成伙伴,登记伙伴 } from '../../generate.mjs'
import { 品质表 } from '../../skills.mjs'
import { 转移归属 } from '../../../combat/companions.mjs'
import { 比分,判定 } from '../../../noncombat/check.mjs'
import { 技艺基数,技艺参考 } from '../../../growth/scales.mjs'
import { 大境界 } from '../../../balance/prices.mjs'

export const 参照={未学:0,...技艺参考}
export const 场景={scene:'驯服妖兽'}
export const 加难方案={'按血脉加分':[0,1,2,3,4],'天品加五分':[0,1,2,3,5],'只看境界和神魂':[0,0,0,0,0]}
export const 阶段=大境界.slice(1).flatMap((大,i)=>['前期','中期','后期'].map((小,j)=>({
  标签:大+小,L:i+1+j/5,修炼进度:{大境界:大,小境界:小}
})))

// 更换修士或加难方案时，同一行始终是同一批个体。高境界的配招较慢，分批让出界面。
export async function 样本(L,进度){
  let seed=20261228
  const 随机=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/2**32}
  const rows=[]
  for(const [Q,品质] of 品质表.entries()){
    const 个体=[]
    for(let i=0;i<200;i++){
      if(进度 && i%25===0 && !await 进度(200*Q+i)) return
      个体.push(生成伙伴({类别:'灵兽',L,Q},{随机}))
    }
    个体.sort((a,b)=>a.单位.属性.神魂-b.单位.属性.神魂)
    rows.push({品质,Q,个体})
  }
  return rows
}
export function 修士(阶段,神魂,水平){
  return {修炼进度:阶段.修炼进度,属性:{神魂},技艺:{生产类:{
    驯兽:Math.round(技艺基数(阶段.L)*参照[水平])}},持有:{灵兽:{}}}
}
export function 对照(兽群,主人,加难){
  return 兽群.map(({个体,Q})=>个体.map(({单位})=>
    比分(场景,主人,{...单位,额外难度:加难[Q]}).差值>=0).filter(Boolean).length)
}
// 试算只用临时副本，保留原兽的功法、修炼进度、伤势和唯一归属。
export function 试收服(主人,兽,加难){
  const r=判定(场景,主人,{...兽.单位,额外难度:加难})
  const save={人物:{修士:structuredClone(主人)}}
  登记伙伴(save,兽,{所在地点:'试算场'})
  const after=r.胜者==='主动方'?转移归属(save,{类别:'灵兽',名称:兽.名称,新主:'修士'}):save
  return {判定:r,归属:after.人物.修士.持有.灵兽[兽.名称]?'随行':'野外',试算存档:after}
}
