import { 大境界, 品质系数, 预算, 兑换, 报价 } from '../balance/prices.mjs';
import { 炉炼预算率 } from '../crafting/furnace.mjs';
import { 主动定价, 高消耗档位 } from '../combat/arts.mjs';
import { 主五行, 读取消耗 } from '../combat/rules.mjs';
import { 物品定义 } from '../combat/items.mjs';
import { 五行表, 分配五行精华 } from '../equipment/essence.mjs';
import { 方向 } from '../effects/catalog.mjs';
import { 消耗品名 } from './names.mjs';
import { 战斗词池, 形式表 } from './catalog.mjs';
import { 延时表, 叙述字段, 校验叙述 } from './story.mjs';
import { 筑基丹 } from './foundation.mjs';
import { 修炼药类, 生成专用药效 } from './pills.mjs';
import { 五维 } from '../growth/scales.mjs';

const 品质表 = Object.keys(品质系数);
const 费用词 = ['消耗灵气','消耗气血','燃寿','无消耗','高消耗'];
const 代价表 = { 中毒:'A03毒', 流血:'A03血', 灼烧:'A03火', 蚀灵:'A03蚀' };
const 档 = list => ({type:'integer', minimum:0, maximum:list.length - 1, description:list.join('、')});
const 字段 = {
  叙述:叙述字段.storyEffect,持续:叙述字段.storyDuration,
  L:档(大境界), Q:档(品质表), 形式:{type:'string',enum:Object.keys(形式表)},
  五行:{type:'string',enum:五行表}, 倾向:{type:'string',enum:方向},
  关键词:{type:'array',items:{type:'string'},description:'只填一种主效。筑基丹只可读取固定的筑基凡品。其他丹药可指定修为丹、降谴丹、根骨洗髓丹等五维洗髓丹、突破加成丹或突破辅助丹。战斗主效如回血、伤害、眩晕、逃跑，可选消耗或自身中毒等代价。'},
  名称:{type:'string'}, 描述:{type:'string'},
};
export const 消耗品工具定义 = { type:'function', function:{
  name:'generate_consumable', description:'生成单效消耗品。中毒或自由叙述可追加迟发（一时辰）、潜伏（一日）中的一项。使用目标另选，数值由程序计算。',
  parameters:{ type:'object', required:['L','Q'], properties:字段, additionalProperties:false },
} };

function 解析(input) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) throw new Error('需要消耗品参数');
  for (const [k,v] of Object.entries(input)) {
    if (!Object.hasOwn(字段,k)) throw new Error('不接受消耗品参数「' + k + '」');
    const f = 字段[k];
    if (f.type === 'string' && (typeof v !== 'string' || !v.trim() || (f.enum && !f.enum.includes(v))))
      throw new Error('无效的' + k);
  }
  for (const k of ['L','Q']) if (!Number.isInteger(input[k]) || input[k] < 0 || input[k] > 字段[k].maximum)
    throw new Error(k + ' 应为 0 至 ' + 字段[k].maximum + ' 的整数');
  const keys = input.关键词 ?? [];
  if (!Array.isArray(keys) || keys.some(k => typeof k !== 'string' || !k.trim() || /[0-9%％]/.test(k)))
    throw new Error('关键词只填文字，强度由程序计算');
  const 费用 = [];
  let 主效, 代价, 延时, 负面 = false;
  for (const key of new Set(keys.map(k => k.trim()))) {
    if (Object.hasOwn(延时表,key)) {
      if (延时) throw Error('迟发与潜伏只能选择一项');
      延时=延时表[key]; continue;
    }
    if (费用词.includes(key)) { 费用.push(key); continue; }
    if (key === '负面') { 负面 = true; continue; }
    const side = key.match(/^(?:自身|自受|副作用)(中毒|流血|灼烧|蚀灵)$/u)?.[1];
    if (side) {
      if (代价 && 代价 !== side) throw new Error('最多一个使用者代价');
      代价 = side;
      负面 = true;
      continue;
    }
    const t = 修炼药类.find(x=>x.名称===key || x.别名.includes(key))
      ?? 战斗词池.find(x => x.名称 === key) ?? 战斗词池.find(x => x.别名.includes(key));
    if (!t) throw new Error('未收录的战斗效果「' + key + '」');
    if (主效 && 主效 !== t) throw new Error('消耗品只接受一个主效果');
    主效 = t;
  }
  if (费用.filter(x => x !== '高消耗').length > 1) throw new Error('只能选择一种使用费用');
  if (input.名称?.endsWith('洗髓丹')) {
    const 指定=修炼药类.find(x=>x.维度 && input.名称.endsWith(x.名称));
    if (主效 && 主效.名称!=='洗髓丹' && (!主效.维度 || (指定 && 主效!==指定)))
      throw Error('洗髓丹名称与主效不一致');
    主效=指定 ?? 主效 ?? 修炼药类.find(x=>x.名称==='洗髓丹');
  }
  if (input.持续 && !input.叙述) throw Error('只有叙述主效可以指定持续时间');
  if (input.叙述) {
    if (主效 || 负面 || 费用.some(k=>k!=='无消耗') || input.倾向)
      throw Error('叙述主效不能搭配另一主效、代价或战斗倾向');
  } else {
    if (!主效 && 延时) 主效=战斗词池.find(t=>t.名称==='中毒');
    if (延时 && 主效.名称!=='中毒') throw Error('延时仅用于中毒或叙述主效');
    if (主效&&input.形式==='蛊虫'&&!['中毒','蚀灵','禁疗'].includes(主效.名称)) throw Error('蛊虫可选中毒、蚀灵、禁疗或叙述');
  }
  return { 费用, 主效, 代价, 负面, 延时 };
}

const 抽 = (list, rng) => list[Math.floor(rng() * list.length)];
function 选形式({形式,L,倾向}, 主效, 费用, rng) {
  const paid = 费用.length && !费用.includes('无消耗');
  if (形式) {
    if (paid && ['丹药','灵酒','毒物','蛊虫'].includes(形式)) throw new Error('消耗灵气、气血或寿命时请选择符箓、爆珠或其他');
    return 形式;
  }
  if (paid) return 费用.includes('燃寿') ? '符箓' : 抽(['符箓','符箓','爆珠'],rng);
  if (!L) return 抽(['丹药','灵酒','毒物','爆珠'],rng);
  if (主效?.名称 === '中毒') return '毒物';
  if (['逃跑','追击','修复结构'].includes(主效?.名称)) return '符箓';
  const dir = 主效?.倾向 ?? 倾向;
  if (dir === '进攻' || dir === '控制') return 抽(['符箓','符箓','毒物','爆珠'],rng);
  if (dir) return 抽(['丹药','丹药','符箓','灵酒'],rng);
  return 抽(['丹药','丹药','符箓','符箓','灵酒','爆珠','毒物'],rng);
}

function 生成代价(b, 名称) {
  const 编号 = 代价表[名称];
  const 层数 = Math.max(1, 兑换(b, 编号, b.总额 / 2).数值);
  const 返还 = Math.min(b.总额 / 4, 报价(b, 编号, 层数) / 2);
  return { 副作用:{名称,层数}, 返还 };
}

const 对应 = { 流血:'金',中毒:'木',寒霜:'水',灼烧:'火',重压:'土' };
const 定量 = new Set(['A11','A02血','A02灵','A02修','A14','A03血','A03火','A03毒','A03蚀','A03霜','A03压','A07单']);

export function 生成消耗品(input, 环境 = {}) {
  const { 主效, 费用, 代价, 负面, 延时 } = 解析(input);
  const { L, Q, 倾向 } = input;
  const 预算率=炉炼预算率(环境.额外百分比,环境.灵炉加成);
  const rng = () => {
    const n = (环境.随机 ?? Math.random)();
    if (!(n >= 0 && n < 1) || !Number.isFinite(n)) throw new Error('随机源须返回 [0,1) 内的数');
    return n;
  };
  const 境界 = 大境界[L], 品质 = 品质表[Q];
  // 沿用原有抽样次数，避免调整名称影响人物后续的配装。已有名称直接沿用。
  const 取名=(形式,五行,五行精华,字根,选效签)=>{
    if(input.名称) return input.名称;
    const 简名=!!字根&&Q<2&&L<3;
    const 种子=[L,Q,环境.命名种子,简名?选效签??五行精华:rng(),input.叙述,input.持续??'一日',延时];
    return 消耗品名({形式,五行,字根,种子,简名,已用:环境.已用});
  };
  const 前缀=延时===7200?'一时辰后发作，':延时?'一日后发作，':'';
  if (input.叙述) {
    const 形式=input.形式??'蛊虫', form=形式表[形式];
    const 五行精华=环境.制造精华??分配五行精华({L,Q,五行:input.五行},[1,1,1,1,1],rng);
    const 五行=主五行(五行精华),持续=input.持续??'一日';
    const 物品={名称:取名(形式,五行,五行精华),描述:input.描述??抽(form.描述,rng),
      类型:'消耗品',形式,大境界:境界,品质,五行精华,效果:{施加状态:{名称:'叙述',叙述:input.叙述,持续,...(延时&&{延时})}}};
    校验叙述(物品);
    const 基础=预算({境界,品质}).总额;
    return {物品,五行,主效:'叙述',词条:[前缀+input.叙述+'（'+持续+'）'],预算:{基础,倍率:1,返还:0,总额:基础}};
  }
  if (修炼药类.includes(主效)) {
    if (input.形式 && input.形式!=='丹药' || 负面 || 费用.some(k=>k!=='无消耗') || 倾向)
      throw Error('修炼主效仅适用于丹药，不能附加战斗倾向、费用或代价');
    if(主效.名称==='筑基丹'){
      if(境界!==筑基丹.大境界||品质!==筑基丹.品质||input.五行||input.名称||input.描述||环境.制造精华)
        throw Error('筑基丹固定为筑基凡品，不能定制，炼制须用筑基丹方');
      const 物品=structuredClone(筑基丹),基础=预算({境界,品质}).总额;
      return {物品,五行:主五行(物品.五行精华),词条:[物品.描述],主效:主效.名称,预算:{基础,倍率:1,返还:0,总额:基础}};
    }
    const 药名=主效.名称==='洗髓丹'?抽(五维,rng)+'洗髓丹':主效.名称;
    const {字根,效果,说明}=生成专用药效(药名,L,Q,环境.额外百分比,环境.灵炉加成);
    const 五行精华=环境.制造精华 ?? 分配五行精华({L,Q,五行:input.五行},[1,1,1,1,1],rng);
    const 五行=主五行(五行精华);
    const 名称=取名('丹药',五行,五行精华,字根);
    const 物品={名称,描述:input.描述??抽(形式表.丹药.描述,rng),类型:'消耗品',形式:'丹药',大境界:境界,品质,五行精华,效果,
      ...(环境.额外百分比&&!效果.洗髓&&!主效.名称.startsWith('突破')&&{制造加成:环境.额外百分比})};
    const 基础=预算({境界,品质}).总额, 总额=预算({境界,品质,额外百分比:炉炼预算率(物品.制造加成,环境.灵炉加成)}).总额;
    return {物品,五行,词条:[说明],主效:药名,预算:{基础,倍率:总额/基础,返还:0,总额}};
  }
  let 形式 = 选形式(input, 主效, 费用, rng);
  // 未指定形式和费用时，优先保证能负担点名的词条，例如天品强驱散需耗灵符箓。
  if (L && 主效 && !input.形式 && !费用.length && 形式 !== '符箓') {
    const b = 预算({境界,品质});
    if (!兑换(b,主效.编号,b.总额 * 0.7,主效).可用) 形式 = '符箓';
  }
  const form = 形式表[形式];
  if (!费用.length) 费用.push(L && 形式 === '符箓' ? '消耗灵气' : '无消耗');
  const { 消耗, 倍率 } = 主动定价(境界, 费用, rng);
  const b = 预算({境界, 品质, 额外百分比:(倍率 - 1) * 100 + 倍率*预算率});
  const {副作用, 返还} = 负面 ? 生成代价(b, 代价 ?? 抽(Object.keys(代价表),rng)) : {返还:0};
  const 总额 = b.总额 + 返还;
  // 只对凡人档的绝对量保底 1。控制与驱散仍须满足各自起价。
  const buy = (t, amount) => Math.max(!L && 定量.has(t.编号) ? 1 : 0, 兑换(b,t.编号,amount,t).数值);
  const available = (主效 ? [主效] : 战斗词池).flatMap(t => {
    if (形式==='蛊虫'&&!['中毒','蚀灵','禁疗'].includes(t.名称)) return [];
    const n = buy(t, 总额);
    if (!n || (负面 && n <= buy(t,b.总额))) return [];
    const weight = (倾向 === t.倾向 ? 8 : 1) * (form.偏好.includes(t.倾向) ? 3 : 1)
      * (input.五行 && input.五行 === 对应[t.名称] ? 4 : 1);
    return [{t,n,weight}];
  });
  if (!available.length) throw new Error(负面 ? '代价无法增强这个词条，请换效果或调整品质' : '预算不足，请提高品质或调整消耗');
  const 选效签=rng();
  let roll = 选效签 * available.reduce((s,x) => s + x.weight,0);
  const {t,n} = available.find(x => (roll -= x.weight) < 0) ?? available.at(-1);
  const 五行精华 = 环境.制造精华 ?? 分配五行精华({L,Q,五行:input.五行 ?? 对应[t.名称],倾向:倾向 ?? t.倾向},[1,1,1,1,1],rng);
  const 五行 = 主五行(五行精华);
  const 名称 = 取名(形式,五行,五行精华,t.字根,选效签);
  const 描述 = input.描述 ?? 抽(form.描述,rng);
  const 物品 = { 名称, 描述, 类型:'消耗品', 形式, 大境界:境界, 品质, 五行精华,
    ...(环境.额外百分比&&{制造加成:环境.额外百分比}),
    ...(消耗 && {消耗}), 效果:t.生成(n), ...(副作用 && {副作用}) };
  if(延时) 物品.效果.施加状态.延时=延时;
  const 词条 = [前缀+t.描述(n) + '。'];
  if (副作用) 词条.push('使用者承受 ' + 副作用.层数 + ' 层' + 副作用.名称 + '。');
  return { 物品, 五行, 词条, 主效:t.名称, 预算:{ 基础:b.总额, 倍率, 返还, 总额 } };
}

// 从旧方的锁定结果复算，固定主效、延时、费用与自身代价，不再抽取或覆盖原方。
export function 重算消耗品(物) {
  const 效=物.效果, 境界=物.大境界, L=大境界.indexOf(境界), Q=品质表.indexOf(物.品质);
  if(效.突破门槛||效.施加状态?.名称==='叙述')return;
  const 药名=效.洗髓?效.洗髓.维度+'洗髓丹':
    ({增加修为:'修为丹',降低天谴:'降谴丹',突破强度:'突破加成丹',突破辅助:'突破辅助丹'})[Object.keys(效)[0]];
  if(药名){
    物.效果=生成专用药效(药名,L,Q,物.制造加成,物.灵炉加成).效果;
    return;
  }
  const t=战斗词池.find(x=>{
    const 样=x.生成(1);
    if(效.驱散)return 样.驱散?.等级===效.驱散.等级&&样.驱散.状态===效.驱散.状态;
    if(效.施加状态)return 样.施加状态&&样.施加状态.名称===效.施加状态.名称&&样.施加状态.参数===效.施加状态.参数;
    return Object.hasOwn(样,Object.keys(效)[0]);
  });
  if(!t)throw Error('旧方主效缺少可重算的词条');
  const cost=读取消耗(物);
  let 倍率=cost?.资源==='寿命'?2:cost?.数量?1:0.7;
  if(倍率===1&&L){
    const 费用=cost.资源==='气血'?'消耗气血':'消耗灵气';
    倍率=高消耗档位.find((_,i)=>主动定价(境界,[费用,'高消耗'],()=>i/高消耗档位.length).消耗===物.消耗)??1;
  }
  const b=预算({境界,品质:物.品质,额外百分比:(倍率-1)*100+倍率*炉炼预算率(物.制造加成,物.灵炉加成)});
  const 返还=物.副作用?Math.min(b.总额/4,报价(b,代价表[物.副作用.名称],物.副作用.层数)/2):0;
  const n=Math.max(!L&&定量.has(t.编号)?1:0,兑换(b,t.编号,b.总额+返还,t).数值);
  if(!n)throw Error('旧方主效超出成品预算');
  物.效果=t.生成(n);
  if(效.施加状态?.延时)物.效果.施加状态.延时=效.施加状态.延时;
}

export const 创建消耗品生成器 = (环境 = {}) => input => 生成消耗品(input, 环境);
export function 消耗品回执({物品,五行,词条}) {
  const {名称,描述,大境界,品质,形式,消耗} = 物品;
  return {名称,描述,大境界,品质,形式,五行,消耗:消耗 ?? '无',词条};
}
export function 登记消耗品(库,id,{物品}) {
  if (typeof id !== 'string' || !id.trim() || id in 库) throw new Error('物品ID无效或已存在');
  if (物品?.类型 !== '消耗品') throw new Error('需要消耗品');
  库[id] = structuredClone(物品定义({[id]:物品},id));
  return id;
}
