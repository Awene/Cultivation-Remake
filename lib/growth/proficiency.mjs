// 一次已完成的学习或有效实践。资格、成败、耗时和去重由各玩法决定。
import { 大境界 } from '../balance/prices.mjs';
import { 技艺基数 } from './scales.mjs';
import { 读完收益 } from './curves.mjs';

// 自练、传授按时长走 training.mjs。这里的单次系数按有效技艺基数的比例填写。战斗为单场、研发为首次成功，范围内的具体取值留给调用方。
export const 成长途径 = {
  典籍参悟: {系数:0.10, 实践:false},
  非战斗实践: {系数:0.001, 实践:true},
  战斗实践: {系数:0.01, 范围:[0.005,0.02], 实践:true},
  生产实践: {系数:0.001, 实践:true},
  首次研发: {系数:0.03, 范围:[0.02,0.05], 实践:true}
};
// 同一人同一场的各门实践共用上限，按各门与不同来源的实际次数分摊。
export function 战斗份额(总次数,次数){
  if(!Number.isSafeInteger(总次数)||!Number.isSafeInteger(次数)||次数<1||次数>总次数)
    throw RangeError('本门次数须为正整数，且不超过个人全场实践次数');
  const [每次,上限]=成长途径.战斗实践.范围;
  return {系数:Math.min(上限,每次*总次数),倍率:次数/总次数};
}

export const 典籍倍率 = {凡:1,黄:1.25,玄:1.5,地:2,天:2.5};
const 合法层级 = new Set(大境界.flatMap((_,i)=>i?[i,i+.2,i+.4]:[0]));

export const 熟练度效率 = (来源基数,原值)=>来源基数/(来源基数+原值);

export function 技艺成长({人物L,来源L,原值,余量=0,途径,系数,品质,悟性=10,倍率=1,完整度=100}){
  if(!合法层级.has(人物L)||!合法层级.has(来源L)) throw RangeError('人物或来源境界无效');
  if(!Number.isSafeInteger(原值)||原值<0||!Number.isFinite(余量)||余量<0||余量>=1)
    throw RangeError('永久熟练度或技艺余量无效');
  if(typeof 途径!=='string'||!Object.hasOwn(成长途径,途径)) throw RangeError('未知成长途径');
  if(!Number.isSafeInteger(完整度)||完整度<1||完整度>100||途径!=='典籍参悟'&&完整度!==100) throw RangeError('典籍完整度无效');
  const 规则=成长途径[途径];
  const 比例=系数===undefined?规则.系数:系数;
  const [低,高]=规则.范围??[规则.系数,规则.系数];
  if(!Number.isFinite(比例)||比例<低||比例>高||!Number.isFinite(倍率)||倍率<0)
    throw RangeError('成长系数或倍率无效');
  const 来源基数=技艺基数(来源L), 有效基数=技艺基数(Math.min(人物L,来源L));
  const 效率=熟练度效率(来源基数,原值);
  let 理论=有效基数*比例*倍率;
  if(途径==='典籍参悟'){
    if(typeof 品质!=='string'||!Object.hasOwn(典籍倍率,品质)) throw RangeError('典籍品质无效');
    // 同阶凡品、悟性 10 时，读完实得以 10% 为准。复用既有读书曲线及逐本取整。
    const 基准=读完收益(10,0).获取比例;
    const 书值=Math.round(有效基数*比例*典籍倍率[品质]/基准);
    理论=读完收益(悟性,书值).所得*倍率*(完整度/100)**2;
  }else if(品质!==undefined) throw RangeError('只有典籍使用典籍品质');

  // 实践的小数按人物和技艺累积。知识类逐次四舍五入，保留此前实践余量。
  const 本次=规则.实践?理论*效率:Math.round(理论*效率);
  let 实得=本次,新余量=余量;
  if(规则.实践 && 本次>0){
    const 整点=Math.floor(本次);
    const 尾数=余量+(本次-整点);
    // 例如连续十次 0.1 点，消除浮点误差造成的延迟入账。
    const 进位=Math.floor(尾数+Number.EPSILON*4);
    实得=整点+进位;
    新余量=Math.max(0,尾数-进位);
  }
  const 新值=原值+实得;
  if(!Number.isSafeInteger(新值)) throw RangeError('永久熟练度超出整数精度');
  return {原值,新值,来源基数,有效基数,理论,效率,本次,实得,余量:新余量};
}

// 只在已提交的行动副本中调用。整册读书只更新整数，其他实践和研习共用余量。
export function 写入技艺(p,分组,技艺,新值,余量){
  if(!Number.isSafeInteger(新值)||新值<0) throw RangeError('永久熟练度无效');
  if(余量!==undefined){
    if(!Number.isFinite(余量)||余量<0||余量>=1) throw RangeError('技艺余量无效');
    if(余量) (p.技艺余量??={})[技艺]=余量;
    else if(p.技艺余量) delete p.技艺余量[技艺];
  }
  p.技艺[分组][技艺]=新值;
}
