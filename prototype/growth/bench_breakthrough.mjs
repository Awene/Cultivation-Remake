// node prototype/growth/bench_breakthrough.mjs
// 按境界分别取样。达标比例只描述人物分布，突破没有随机判定。
import { 大境界 } from '../balance/prices.mjs';
import { 生成人物根基 } from '../character/talent.mjs';
import { 生成人物 } from '../character/generate.mjs';
import { 突破参数, 对抗, 突破预览 } from './breakthrough.mjs';
import { 大境难度, 金丹质量, 化神质量, 心魔质量, 试算药力, 回灵药力 } from './preview/major.mjs';
import { 建立功法索引 } from '../combat/arts.mjs';
import { 读数 } from '../combat/rules.mjs';
import { 技艺基数 } from './scales.mjs';

let seed=72;
const 随机=()=>((seed=(Math.imul(1664525,seed)+1013904223)>>>0)/4294967296);
const 占比=(arr,f)=> (100*arr.filter(f).length/arr.length).toFixed(1)+'%';
const 判定表=[];
let 筑基组;
for (const [i,[目标,难度]] of Object.entries(大境难度).entries()) {
  const k=i+1;
  const 样本=Array.from({length:5000},()=>{
    const p=生成人物根基({L:k+0.4},{随机});
    p.修炼进度={...p.境界,修炼进度:100,天谴:0,丹毒:0};
    p.资源池={气血损失:0,灵气损失:0};
    p.寿元={年龄:20,寿命:100};
    return p;
  });
  if (目标==='金丹') 筑基组=样本;
  const 小境界=['前期','中期'].map(小境界=>{
    const 甲=structuredClone(样本[0]);
    甲.修炼进度.小境界=小境界;
    return 突破预览({人物:{甲}},'甲').难度;
  });
  const 强度=样本.map(p=>对抗(突破参数(p,难度)).强度);
  const 达标=(加成)=>占比(强度,x=>x+加成>=难度);
  判定表.push({当前:大境界[k],小境界:小境界.join('/'),目标,难度,无加成:达标(0),
    玄品:达标(试算药力.加成[2]),天品:达标(试算药力.加成[4])});
}
console.table(判定表);
const 天=回灵药力[4], 地=回灵药力[3];
console.log('筑基回灵丹',回灵药力);
console.table([
  ['无',0,1,天,天],['地',试算药力.金丹[3],3,天,天],['天',试算药力.金丹[4],1,天,天],
  ['天',试算药力.金丹[4],3,0,0],['天',试算药力.金丹[4],3,天,0],['天',试算药力.金丹[4],3,地,地],
  ['天',试算药力.金丹[4],3,地,天],['天',试算药力.金丹[4],3,天,天]
].map(([辅助品质,辅助,灵气浓度,一,二])=>{
  const 结果=筑基组.map(p=>金丹质量(p,辅助,[一,二],{地点:{世界:'凡界',灵气浓度},辅助品质}));
  const 旧实注=r=>Math.min(3*Math.floor(r.上限/2),r.上限+一+二);
  return {辅助品质,灵气浓度,回灵:[一,二].join('/'),旧九转:占比(结果,r=>旧实注(r)+r.辅助>=900),新九转:占比(结果,r=>r.转数===9)};
}));

seed=72;
const 元婴组=Array.from({length:2000},()=>{
  const {人物:甲,功法库,物品库}=生成人物({姓名:'甲',L:3.4},{随机});
  const 已学=建立功法索引({人物:{甲},参战:{甲:{}},功法库}).get('甲');
  return 读数(甲,甲.战斗配装,已学,物品库);
});
console.table([0,...试算药力.元婴].map(减攻=>{
  const out=元婴组.map(p=>心魔质量(p,减攻));
  return {减攻,七点:占比(out,r=>r.档===2),六点:占比(out,r=>r.档===1),
    五点:占比(out,r=>r.档===0),其中重创:占比(out,r=>r.重创)};
}));

seed=72;
const 化神组=Array.from({length:2000},()=>{
  const {人物:p}=生成人物({姓名:'甲',L:4.4},{随机});
  const 技艺=Object.entries({...p.技艺.生产类,...p.技艺.战斗类}).sort((a,b)=>b[1]-a[1]).slice(0,3).map(([k])=>k);
  return {p,技艺};
});
const 排列=[[0,1,2],[0,2,1],[1,0,2],[1,2,0],[2,0,1],[2,1,0]];
// 另以基础、兼修、专精为各自起点，三艺各取 41 个等距培养水平，穷举 68,921 组。
const 培养组=[];
const T=技艺基数(4.4),步数=40;
const 练=(百分比,i)=>Math.round(T*百分比*(步数+i)/(100*步数));
for(let i=0;i<=步数;i++) for(let j=0;j<=步数;j++) for(let k=0;k<=步数;k++)
  培养组.push({技艺:{生产类:{医术:练(5,i),炼丹:练(15,j)},战斗类:{神识:练(40,k)}}});
console.table([0,...试算药力.化神].map(降难=>{
  const out=化神组.map(({p,技艺})=>Math.max(...排列.map(order=>化神质量(p,order.map(i=>技艺[i]),降难).档)));
  return {降难,零考:占比(out,n=>n===0),一考:占比(out,n=>n===1),二考:占比(out,n=>n===2),三考:占比(out,n=>n===3),
    培养组三考:占比(培养组,p=>化神质量(p,['医术','炼丹','神识'],降难).档===3)};
}));
