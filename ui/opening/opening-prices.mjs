import { 大境界 } from '../../lib/balance/prices.mjs';
import { 品质表 } from '../../lib/economy/value.mjs';

// 配装标尺按 2 件武器、7 件衣甲、2 件饰品，另配心法、身法、护体与两门招式。
export const degree=[
  ['仙缘汇聚','缘','天命眷顾',120,'混沌灵根、仙体，玄品全装与五门玄品功法，余 16 点。'],
  ['小道悠游','逸','轻松体验',70,'单灵根、道体，黄品全装与五门黄品功法，余 4 点。'],
  ['寻常修行','常','标准体验',40,'三灵根、灵体，凡品全装与五门凡品功法。'],
  ['砺心问道','砺','挑战体验',25,'双灵根、灵体，五门凡品功法，余 6 点选装备。'],
  ['逆天改命','逆','极限体验',10,'一件凡品武器、两门凡品功法，余 3 点选根基。'],
  ['鸿濛归零','空','白手起家',0,'不取额外资粮，白手入道。']
];
// 每份至少 1 点。读档用这个上限限制数量，最终合计由建档按所选难度校验。
export const maxPoints=Math.max(...degree.map(row=>row[3]));

// 只计开局的选择成本。生成器自行分配词条，交易系统独立核算灵石市价。
// 按凡、黄、玄、地、天排列，传本与直接掌握同价。
const standard=[2,3,5,8,12],weapon=[3,4,6,9,14],supply=[1,1,2,4,7],companion=[5,7,10,15,22];
export function openingCost(kind,x,level){
  const realm=大境界.indexOf(x.大境界??x.修炼进度?.大境界),q=品质表.indexOf(x.品质);
  const gap=Math.floor(level)-realm;
  if(realm<0||q<0||!Number.isInteger(gap)||gap<0)throw Error('请选择不高于开局境界的品阶。');
  const scale=kind==='灵兽'||kind==='傀儡'?companion:
    kind==='装备'&&x.类型==='武器'?weapon:
    kind==='配方'||(kind==='物品'&&x.类型!=='工具')?supply:standard;
  // 低一大境界减半，向上取整。境界内的前、中、后期同价。
  return Math.ceil(scale[q]/2**gap);
}
