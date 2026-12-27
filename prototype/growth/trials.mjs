// 质量阶段只读取突破前的快照，由正式结算统一扣药并发放奖励。
import { 攻击技艺, 层级, 命中 } from '../combat/rules.mjs';
import { 生产技艺 } from '../character/biography.mjs';
import { 技艺基数, 技艺参考 } from './scales.mjs';

export const 辅助用途={筑基:'五维计分',金丹:'初始注灵',元婴:'六击攻分降低',化神:'三考难度降低百分比'};
export const 意境技艺=[...生产技艺,...Object.values(攻击技艺)];
export const 化神三考=[
  {名称:'忆旧',基准:8,奖励率:1,考题:'重临一段亲历的旧事，用所选技艺重做当时的选择。'},
  {名称:'偿缘',基准:24,奖励率:2,考题:'面对曾受的恩情或未了的约定，用另一门技艺回应。'},
  {名称:'问心',基准:64,奖励率:4,考题:'让一段最难放下的因果重新出现，以第三门技艺作出取舍。'}
];

// 只取玩家已知的过去。没有合适的事件时保留考题，正文可描写假想心境。
export function 考验记忆(事件=[],楼号=Infinity) {
  const 可取=事件.filter(e=>e.knownBy?.includes('player') && e.floor<=楼号 &&
    ['active','fulfilled','expired'].includes(e.status) && e.id && e.summary);
  const 已用=new Set(),结果=Array(3).fill(null);
  function 取(i,符合,比较) {
    const e=可取.filter(x=>!已用.has(x.id) && !已用.has(x.summary) && 符合(x)).sort(比较)[0];
    if (!e) return;
    已用.add(e.id);
    已用.add(e.summary);
    结果[i]={事件ID:e.id,楼号:e.floor,状态:e.status,摘要:e.summary};
  }
  取(1,e=>/借|约|恩|债|托|誓|诺/.test(e.type), (a,b)=>Number(b.status==='active')-Number(a.status==='active') || a.floor-b.floor);
  取(2,e=>e.importance==='高',(a,b)=>b.floor-a.floor);
  取(0,()=>true,(a,b)=>a.floor-b.floor);
  for (const i of [1,2]) if (!结果[i]) 取(i,()=>true,(a,b)=>b.floor-a.floor);
  return 结果;
}

const 化神品质=['初悟','明悟','通明','圆满'];
const 化神标尺=技艺基数(层级('元婴','后期'));
const 三考奖励=化神三考.map(x=>Math.round(化神标尺*x.奖励率/100));

// 只核对存档里的实发记录。当前熟练度可能已经练高了，不能拿来重判当初通过的考验。
export function 核对化神奖励(记录) {
  const 奖励=记录?.技艺奖励;
  if (!奖励 || typeof 奖励!=='object' || Array.isArray(奖励))
    throw Error('化神记录缺少实际技艺奖励，无法安全重算');
  const 明细=Object.entries(奖励);
  if (化神品质.indexOf(记录.品质)!==明细.length || 记录.五维点数!==5+明细.length)
    throw Error('化神品质、五维奖励与技艺奖励项数不符');
  const 未用=new Set(三考奖励);
  for(const [技艺,数值] of 明细) {
    if (!意境技艺.includes(技艺) || !未用.delete(数值)) throw Error('化神技艺奖励明细无效');
  }
  return 明细.map(([技艺,数值])=>({技艺,数值,分类:生产技艺.includes(技艺)?'生产类':'战斗类'}));
}

export function 化神质量(p,意境,辅助=0) {
  if (!Array.isArray(意境) || 意境.length!==3 || new Set(意境).size!==3 ||
      !意境.every(k=>意境技艺.includes(k))) throw Error('三道考验须依次选三门不同的战斗或生产技艺');
  if (!Number.isInteger(辅助) || 辅助<0 || 辅助>40) throw Error('化神辅助丹只能降低 0～40% 难度');
  const 标尺=化神标尺;
  const 记录=化神三考.map(({名称,基准},i)=>{
    const 技艺=意境[i],分类=生产技艺.includes(技艺)?'生产类':'战斗类';
    const 熟练度=p.技艺?.[分类]?.[技艺];
    if (!Number.isSafeInteger(熟练度) || 熟练度<0) throw Error('缺少有效的永久技艺熟练度「'+技艺+'」');
    const 难度=Math.ceil(标尺*基准*(100-辅助)/10000);
    const 通过=熟练度>=难度;
    return {名称,技艺,分类,熟练度,难度,通过,奖励:通过?三考奖励[i]:0};
  });
  const 过关=记录.filter(x=>x.通过),档=过关.length;
  const 技艺奖励=Object.fromEntries(过关.map(x=>[x.技艺,x.奖励]));
  return {标尺,辅助,记录,档,品质:化神品质[档],技艺奖励};
}

// 药力只降低幻术和神识攻分，三波均生效一次。不变更攻骰，避免触发自然 1 等特殊判定。
export function 心魔质量(守,辅助=0) {
  if (!Number.isInteger(辅助) || 辅助<0 || 辅助>5) throw Error('元婴辅助丹只能降低 0～5 点攻分');
  const L=层级('金丹','后期'), 熟练度=Math.round(技艺基数(L)*技艺参考.兼修);
  const 攻={L,神魂:12,技艺:{幻术:熟练度,神识:熟练度},修正源:[{效果:{命中:String(-辅助)}}]};
  const 记录=[];
  for (const [强度,攻骰] of [['弱',7],['中',10],['强',14]]) {
    for (const 方式 of ['幻术','神识']) {
      const {攻分,守分,结果}=命中(攻,守,方式,0,攻骰,10,undefined,undefined,()=>0.5);
      记录.push({强度,方式,原攻分:攻分+辅助,攻分,守分,命中:结果!=='未命中'});
    }
  }
  const 命中数=记录.filter(x=>x.命中).length;
  return {记录,辅助,命中数,档:命中数<2?2:命中数<4?1:0,品质:'受击 '+命中数+' / 6',重创:命中数>=5};
}
