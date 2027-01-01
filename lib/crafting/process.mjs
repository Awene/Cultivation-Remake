import { 大境界 } from '../balance/prices.mjs';
import { 精华总量 } from '../equipment/essence.mjs';
import { 估值, 品质表 } from '../economy/value.mjs';
import { 元素, 存素材, 扣素材 } from '../inventory/materials.mjs';
import { 推进时间 } from '../growth/clock.mjs';
import { 研发判定, 成品精华 } from './production.mjs';

// 每次从本份素材的剩余杂质转移四成，末尾不足一点也能炼净。
export function 加工方案(x,分析,{element,name}){
  const {成功,表现}=研发判定(分析);
  let {L,Q}=分析;
  if(!成功){
    if(Q>0) Q--;
    else if(L>0) L--;
  }
  const v={...x.五行精华};
  const 原量=元素.reduce((s,k)=>s+v[k],0);
  if(element){
    for(const k of 元素) if(k!==element&&v[k]>0){
      const n=Math.max(1,Math.round(v[k]*0.4));
      v[k]-=n;
      v[element]+=n;
    }
  }
  // 成功只移分布。降档后只按新品阶封顶，不再叠加损失率，不补足先前缺少的精华。
  const 总量=L===分析.L&&Q===分析.Q?原量:Math.min(原量,精华总量(L,Q));
  const 五行精华=总量===原量?v:成品精华([{权重:1,比例:[...'木火土金水'].map(k=>v[k])}],总量);
  const 产物={类型:'素材',名称:name??x.名称,描述:name&&name!==x.名称?'加工所得的'+name+'。':x.描述,
    大境界:大境界[L],品质:品质表[Q],五行精华};
  if(x.价值!=null) 产物.价值=成功?x.价值:Math.min(x.价值,估值(产物).单价);
  return {成功,表现,产物};
}

export function 加工素材(input,who,a,x,分析){
  if(!a.element&&(!a.name||a.name===x.名称)) throw Error('请指定五行倾向或新的产物名称');
  const {成功,表现,产物}=加工方案(x,分析,a);
  if(产物.名称===x.名称&&元素.every(k=>k===a.element||!x.五行精华[k]))
    throw Error('已是纯属性，无需再次提纯');
  const out=推进时间(input,who,7200);
  if(out.reason){
    out.生产={摘要:'加工中断，原料保留',实际:0,消耗:0};
    return out;
  }
  const h=out.save.人物[who].持有;
  扣素材(h,x.物品ID,1);
  const 产物ID=存素材(out.save,h,产物);
  const 结果=成功?'成功':分析.L||分析.Q?'失败，降档':'失败，已至最低档';
  out.生产={摘要:'加工「'+x.名称+'」'+结果+'，得到'+产物.大境界+产物.品质+'品「'+产物.名称+'」一份',
    ...(分析.术法辅助&&{术法辅助:分析.术法辅助}),成功,表现,技艺:'炼器',实际:1,消耗:1,材料:[x.物品ID],产物,产物ID,首次研发:false};
  return out;
}
