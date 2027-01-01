import { 校验功法 } from '../combat/arts.mjs';
import { 有效装备 } from '../growth/cultivation.mjs';
import { 越阶 } from '../growth/scales.mjs';
import { 场景表, 合法场景值 } from './scenes.mjs';

// 中毒沿用常规状态的实际存续时间。层数决定毒伤，不放大判定减益。
const 中毒影响=new Set(['蛮力','耐力','攀爬','游泳']);

export function 读取场景辅助(save,p,场景){
  const 辅助={功法:[],装备:[],状态:[]};
  if(!Object.hasOwn(场景表,场景)) return 辅助;
  const key=场景+'判定';
  const id=p.运转功法?.心法;
  if(id && p.持有?.功法?.includes(id) && Object.hasOwn(save.功法库??{},id)){
    const 术=save.功法库[id];
    if(术.类型==='心法'&&!越阶(p.修炼进度.大境界,术.大境界)){
      const e=校验功法(术,save.状态库).特殊效果?.find(x=>x.修正===key);
      if(e) 辅助.功法.push({场景,名称:术.名称,分值:Number(e.数值)});
    }
  }
  for(const x of 有效装备(save,p)){
    if(Object.hasOwn(x.效果??{},key))
      辅助.装备.push({场景,名称:x.名称,分值:Number(x.效果[key])});
  }
  for(const x of p.资源池?.常规状态??[]){
    if(!Number.isSafeInteger(x.层数)||x.层数<1) continue;
    const v=Object.hasOwn(x.效果??{},key)?x.效果[key]:
      x.名称==='中毒'&&中毒影响.has(场景)?'-1':undefined;
    if(v===undefined) continue;
    if(!合法场景值(v,true)||(x.类型==='强化'&&v[0]!=='+'||x.类型==='弱化'&&v[0]!=='-'))
      throw Error(key+'的常规状态修正无效');
    辅助.状态.push({场景,名称:x.显示名??x.名称,分值:Number(v)});
  }
  return 辅助;
}
