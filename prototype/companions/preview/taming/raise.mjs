import { 精华总量 } from '../../../equipment/essence.mjs'
import { 每年秒数 } from '../../../growth/cultivation.mjs'
import { 分析生产, 生成生产工具 } from '../../../crafting/production.mjs'
import { 加工方案 } from '../../../crafting/process.mjs'
import { 推进灵兽时间, 喂养 } from '../../growth.mjs'
import { 大境界 } from '../../../balance/prices.mjs'
import { 品质表 } from '../../skills.mjs'
import { 技艺基数, 技艺参考 } from '../../../growth/scales.mjs'

export function 试养(trial,名称,{人物L,炼器,L,Q,行,次数,年,数量,驯兽铃}){
  const save=structuredClone(trial.试算存档)
  const table=save.人物.修士.持有.灵兽
  if(!table[名称]) return
  const 初量=精华总量(L,Q)
  const 五行精华=Object.fromEntries([...'金木水火土'].map((k,i)=>[k,Math.floor(初量/5)+Number(i<初量%5)]))
  let x={名称:'五色石',类型:'素材',物品ID:'试料',大境界:大境界[L],品质:品质表[Q],五行精华}
  const 熟练度=Math.round(技艺基数(人物L)*(技艺参考[炼器]??0))
  let 失败=0,次数实=0
  for(let i=0;i<次数;i++){
    if(Object.entries(x.五行精华).every(([k,n])=>!n||k===行)) break
    const 分析=分析生产({人物L,熟练度,技艺:'炼器',素材:[x]})
    const r=加工方案(x,分析,{element:行})
    x={...r.产物,物品ID:'试料'}
    次数实++
    if(!r.成功) 失败++
  }
  const 快照=()=>structuredClone(table[名称])
  const 初始=快照()
  推进灵兽时间(save,年*每年秒数)
  const 自然=快照()
  if(驯兽铃){
    save.物品库??={};
    save.物品库.试用铃=生成生产工具({名称:'驯兽铃',描述:'试用器具',子类:'器具',大境界:save.人物.修士.修炼进度.大境界,品质:'天',生产特长:'驯兽'});
    (save.人物.修士.持有.物品??={}).试用铃=1;
  }
  let 消耗=0,喂养倍率=1
  if(自然&&数量&&!(自然.修炼进度.大境界===大境界.at(-1)&&自然.修炼进度.小境界==='后期'&&自然.修炼进度.修炼进度===100))
    ({消耗,喂养倍率}=喂养(save,'修士',名称,x,数量))
  return {初始,自然,喂后:快照(),消耗,喂养倍率,原量:初量,素材:x,失败,次数实}
}
