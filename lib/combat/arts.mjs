import { 校验触发效果 } from './triggers.mjs';
import { 心法修炼项, 合法修炼值, 生产辅助项 } from '../effects/practice.mjs';
import { 是场景词条, 合法场景值 } from '../noncombat/scenes.mjs';
import { 越阶 } from '../growth/scales.mjs';
import { 基数, 层级, 攻击技艺, 读取消耗, 基础寿耗 } from './rules.mjs';

import { 品质系数 } from '../balance/prices.mjs';
import { 行动限制, 按量叠加 } from './status.mjs';
const 攻击项 = ['伤害', '穿透', '灵穿'];
const 模板 = {
  心法: ['修炼速度'], 身法: ['遁速'], 护体: ['减免', '灵防'],
  近身: 攻击项, 御物: 攻击项, 咒法: 攻击项, 神识: ['伤害', '灵穿'],
  阵法: ['灵气容量', '坚韧度'], 幻术: [], 辅助: [],
};
const 出招项 = ['命中', '动作消耗', '待施加层数'];
const 进攻项 = ['暴击门槛', '暴击倍率', '完整度损失', '五行克制倍率', '对阵法伤害'];
const 常驻项 = [...攻击项, ...出招项, ...进攻项, '减免', '灵防', '遁速', '闪避', ...Object.values(攻击技艺),
  '格挡判定', '受伤倍率', '干扰判定', '俘获判定', '挣脱判定', '逃跑速度', '追击速度', '精神抵抗', '攻击范围',
  '本次恢复量', '聚气回复量', '周期效果量', '偏转灵气代价', '结阵注灵量', '阵法坚韧度', '控制抵抗'];
const 非空 = s => typeof s === 'string' && s.trim().length > 0;
const 对象 = x => x !== null && typeof x === 'object' && !Array.isArray(x);
export const 主动类型 = ['近身', '御物', '咒法', '神识', '幻术', '辅助'];
export const 功法类型 = Object.keys(模板);
export const 阵法维持费 = 术 => Math.ceil(术.基础数值.灵气容量 / 10);
export const 高消耗档位 = [1.5, 2];
const 常规标价 = L => Math.max(1, Math.floor(基数(L) / 5));
const 倍率价 = (L, n) => Math.ceil(常规标价(L) * n ** 2);

// 随机档位只抽一次。功法库保存实际标价，战斗时只读。
export function 功法定价(类型, 大境界, 关键词 = [], 随机 = Math.random) {
  if (!主动类型.includes(类型)) {
    if (!Array.isArray(关键词) || 关键词.length) throw new Error('仅主动功法接受消耗关键词');
    return { 倍率: 1 };
  }
  return 主动定价(大境界, 关键词, 随机);
}

// 主动功法与一次性战斗物品按同一把尺定价。
export function 主动定价(大境界, 关键词 = [], 随机 = Math.random) {
  if (!Array.isArray(关键词) || 关键词.some(k => !['无消耗','燃寿','消耗气血','消耗灵气','高消耗'].includes(k)))
    throw new Error('未知功法消耗关键词');
  const high = 关键词.includes('高消耗');
  const costs = 关键词.filter(x => x !== '高消耗');
  if (costs.length > 1) throw new Error('功法只能选择一种消耗');
  const L = 层级(大境界), [选择] = costs;
  if (high && (!L || ['燃寿','无消耗'].includes(选择))) throw new Error('高消耗仅适用于炼气及以上的气血或灵气功法');
  if (选择 === '无消耗') return { 倍率: 0.7 };
  if (选择 === '燃寿') return { 消耗: '寿命: ' + 基础寿耗(L), 倍率: 2 };
  if (!L && 选择 === '消耗气血') throw new Error('凡人基础气血不足以支付气血消耗');
  const n = high ? 高消耗档位[Math.floor(随机() * 高消耗档位.length)] : 1;
  return { 消耗: (选择 === '消耗气血' ? '气血: ' : '灵气: ') + 倍率价(L, n), 倍率: n };
}

// 旧成品可能免耗或单独标价，校验保留原有基础上限。
function 读档倍率(术) {
  if (!主动类型.includes(术.类型)) return 1;
  const cost = 读取消耗(术);
  if (!cost?.数量) return 1;
  if (cost.资源 === '寿命') return 2;
  const L = 层级(术.大境界);
  return 高消耗档位.find(n => 倍率价(L, n) === cost.数量) ?? 1;
}

export function 功法标尺(术, 倍率 = 读档倍率(术)) {
  const { 类型, 大境界, 品质 } = 术;
  if (!Object.hasOwn(模板, 类型)) throw new Error('未知功法类型 ' + 类型);
  if (!Object.hasOwn(品质系数, 品质)) throw new Error('未知功法品质 ' + 品质);
  const B = 基数(层级(大境界)), 系数 = 品质系数[品质] * 倍率;
  const 上限 = { 灵防: 20, 灵穿: 20, 灵气容量: B * 4, 坚韧度: 8, 攻击范围: 8,
    修炼速度: Math.max(2, B / 5), 遁速: Math.max(2, B / 5) };
  const 字段 = 模板[类型].includes('伤害') ? [...模板[类型], '攻击范围'] : 模板[类型];
  return Object.fromEntries(字段.map(k => [k, (上限[k] ?? Math.max(1, B / 5)) * 系数]));
}

// 直接在功法或物品上声明强弱与次数，实例沿用战斗读取的效果表。
export function 展开数值状态(ref) {
  if (!对象(ref)) throw new Error('强化或弱化需要参数对象');
  const { 类型, 参数, 数值, 层数 = 1, 显示名, 类别 = '战斗状态' } = ref;
  const 场景=是场景词条(参数);
  if (场景 && (类别!=='常规状态' || !合法场景值(数值,true) || (数值[0]==='+')!==(类型==='强化')))
    throw Error('场景判定只接受常规强化或弱化，点数须为对应方向的 1 或 2');
  if (!['强化', '弱化'].includes(类型) || !['战斗状态', '常规状态'].includes(类别)
      || (!场景 && ![...常驻项, '耐久', '修炼速度'].includes(参数))
      || !Number.isSafeInteger(层数) || 层数 <= 0 || (显示名 != null && !非空(显示名))
      || Object.keys(ref).some(k => !['类型', '参数', '数值', '层数', '显示名', '类别'].includes(k)))
    throw new Error('强化或弱化的参数、层数或类别无效');
  if (typeof 数值 !== 'string' || !/^[+-]\d+(?:\.\d+)?%?$/.test(数值) || !Number.isFinite(parseFloat(数值))
      || (参数 === '动作消耗' && !数值.endsWith('%')) || (参数 === '暴击门槛' && !/^[+-]\d+$/.test(数值)))
    throw new Error('强化或弱化的数值无效');
  return { 类别, 类型, 显示名: 显示名 ?? 类型 + 参数, 层数, 效果: { [参数]: 数值 } };
}

function 检查阵法效果(e) {
  const { 触发, 目标, ...data } = e;
  const keys = Object.keys(data);
  if (触发==='阵法自身' && 目标==='本阵' && keys.length===1 && Number.isFinite(e.聚灵) && e.聚灵>0 && e.聚灵<=100) return;
  const positive = n => Number.isSafeInteger(n) && n > 0;
  if (触发 === '阵法光环' && ['友方','敌方'].includes(目标) && keys.length === 2
    && 常驻项.includes(e.修正) && typeof e.数值 === 'string' && /^[+-]\d+(?:\.\d+)?%?$/.test(e.数值)
    && (e.修正 !== '动作消耗' || e.数值.endsWith('%'))
    && (e.修正 !== '暴击门槛' || /^[+-]\d+$/.test(e.数值))) return;
  if (触发 === '阵法自身' && 目标 === '本阵' && keys.length === 1
    && (positive(e.坚韧度) || (Number.isFinite(e.反伤) && e.反伤 > 0 && e.反伤 <= 100))) return;
  if (触发 === '阵法轮初') {
    if (目标 === '敌方') {
      if (keys.length === 1 && ['伤害','削减灵气','引爆灼烧'].includes(keys[0]) && positive(data[keys[0]])) return;
      const name = e.施加状态;
      if (keys.length === 2 && positive(e.层数) && name !== '嘲讽'
        && (按量叠加(name) || 行动限制.includes(name) || ['致残','禁疗'].includes(name))) return;
    }
    if (目标 === '友方' && keys.length === 1 && ['恢复气血','恢复灵气','获得护盾','获得蓄力','驱散'].includes(keys[0]))
      return void 校验触发效果([{ ...data, 触发:'轮末' }]);
  }
  throw new Error('阵法效果或目标无效');
}

function 检查特效(术, 效果, 状态库) {
  if (!对象(效果)) throw new Error('功法特效格式无效');
  const { 触发, 修正, 数值 } = 效果;
  if (是场景词条(修正)) {
    if (术.类型!=='心法'||触发!=='运转时'||Object.keys(效果).length!==3||!合法场景值(数值))
      throw Error(修正+'仅限运转心法，须为 +1 或 +2');
    return;
  }
  if (生产辅助项.includes(修正)) {
    const 心法=术.类型==='心法'&&触发==='运转时'&&Object.keys(效果).length===3;
    const 阵法=术.类型==='阵法'&&触发==='阵法自身'&&效果.目标==='本阵'&&Object.keys(效果).length===4;
    if (!(心法||阵法)||typeof 数值!=='string'||!/^\+\d+(?:\.\d+)?%$/.test(数值)||!(parseFloat(数值)>0&&parseFloat(数值)<=100))
      throw Error('生产辅助须为运转心法或本阵的有效强度');
    return;
  }
  if (心法修炼项.includes(修正)) {
    if (术.类型 !== '心法' || 触发 !== '运转时' || Object.keys(效果).length !== 3 ||
        !合法修炼值(修正,数值))
      throw new Error(修正+'仅限运转心法，'+(修正==='参悟减难'?'须为正整数点数':'幅度不超过 50%，只有双修分配比例可为负'));
    return;
  }
  if (术.类型 === '阵法' && ['阵法轮初','阵法自身','阵法光环'].includes(触发))
    return 检查阵法效果(效果);
  const 主动 = 主动类型.includes(术.类型);
  if (触发 === '命中后' && Object.hasOwn(效果, '消耗印记')) {
    const n = 效果.消耗印记;
    if (模板[术.类型].includes('伤害') && Object.keys(效果).length === 3
        && (n === '全部' || (Number.isSafeInteger(n) && n > 0))
        && Number.isFinite(效果.每层增伤) && 效果.每层增伤 > 0) return;
    throw new Error('攻击功法消耗印记须填正整数或全部，并指定每层增伤百分比');
  }
  if (术.类型 === '辅助') {
    if (触发 !== '施术时' || Object.keys(效果).length !== 2) throw new Error('辅助功法需要施术时效果');
    if (效果.施加状态?.类型 === '强化') return void 展开数值状态(效果.施加状态);
    if (!['恢复气血','恢复灵气','获得护盾','获得蓄力','驱散'].some(k => Object.hasOwn(效果, k)))
      throw new Error('辅助效果无效');
    return 校验触发效果([{ ...效果, 触发: '轮末' }]);
  }
  if (主动 && Object.hasOwn(效果, '层数')) {
    const 名 = 效果.施加状态;
    if (Object.keys(效果).length === 3 && Number.isSafeInteger(效果.层数) && 效果.层数 > 0
        && ((触发 === '动作后' && 名 === '蓄力') || (触发 === '命中后'
          && (按量叠加(名) || 行动限制.includes(名) || ['禁疗','致残'].includes(名))))) return;
    throw new Error('功法附着状态或层数无效');
  }
  if (主动 && Object.keys(效果).length === 2) {
    if (['动作后', '命中后'].includes(触发) && 对象(效果.施加状态)) {
      展开数值状态(效果.施加状态);
      return;
    }
    if (触发 === '动作后' && 效果.施加状态 === '蓄力') return;
    if (触发 === '命中后' && 效果.清空状态 === '蓄力') return;
  }
  if ((触发 === '命中后' && 主动) || (触发 === '偏转后' && 术.类型 === '护体')) {
    const 名 = 触发 === '命中后' ? 效果.施加状态 : 效果.移除状态;
    if (!非空(名) || 名 === '蓄力' || Object.keys(效果).length !== 2 || (状态库 && !Object.hasOwn(状态库, 名)))
      throw new Error('特效引用的状态无效 ' + 名);
    return;
  }
  if (!['出招时', '运转时', '命中后', '偏转后', '动作后'].includes(触发)
      || (触发 === '出招时' && 主动 && 效果.条件)) {
    校验触发效果([效果]);
    return;
  }
  const 属性 = 主动 ? [...模板[术.类型], ...出招项, ...(术.类型 === '幻术' ? [] : 进攻项)] : 常驻项;
  if (修正 === '动作消耗' && !/^[+-]\d+(?:\.\d+)?%(?:×n)?$/.test(数值)) throw new Error('动作消耗只接受百分比');
  if (修正 === '暴击门槛' && !/^[+-]\d+(?:×n)?$/.test(数值)) throw new Error('暴击门槛只接受整数点');
  if (触发 !== (主动 ? '出招时' : '运转时') || !属性.includes(修正) || Object.keys(效果).length !== 3
    || typeof 数值 !== 'string' || !/^[+-]\d+(?:\.\d+)?%?(?:×n)?$/.test(数值))
    throw new Error(术.名称 + ' 特效触发或修正无效');
}

export function 功法代价项(类型) {
  if (!主动类型.includes(类型)) return ['伤害','遁速','命中','闪避','受伤倍率'];
  if (类型 === '辅助') return ['受伤倍率'];
  return 类型 === '幻术' ? ['命中','受伤倍率'] : ['伤害','命中','受伤倍率'];
}

export function 校验功法(术, 状态库, { 随行技能 = false } = {}) {
  if (!对象(术) || !非空(术.名称) || !非空(术.描述) || !['金', '木', '水', '火', '土', '混沌'].includes(术.五行))
    throw new Error('功法基本信息不完整');
  for (const key of Object.keys(术)) {
    if (!['名称', '描述', '类型', '大境界', '品质', '五行', '消耗', '消耗蓄力', '基础数值', '特殊效果', '代价'].includes(key))
      throw new Error('未知功法字段 ' + key);
  }
  if ('消耗' in 术 && (typeof 术.消耗 !== 'string' || !/^(灵气|气血|寿命): \d+$/.test(术.消耗))) throw new Error('功法消耗无效');
  const 上限 = 功法标尺(术);
  const 基础 = 术.基础数值;
  if (!Object.keys(上限).length) {
    if ('基础数值' in 术) throw new Error(术.类型 + '省略基础数值');
  } else {
    const scope = 术.类型 === '阵法';
    if (!对象(基础) || Object.keys(基础).some(k => !Object.hasOwn(上限, k) && !(scope && k === '作用范围'))
      || (scope && '作用范围' in 基础 && (!Number.isSafeInteger(基础.作用范围) || 基础.作用范围 < 1))
      || Object.keys(上限).some(k => k !== '攻击范围' && !Object.hasOwn(基础, k)))
      throw new Error(术.名称 + ' 基础数值字段不符');
    let 占比 = 0;
    for (const [key, max] of Object.entries(上限)) {
      if (key === '攻击范围' && !Object.hasOwn(基础, key)) continue;
      const n = 基础[key];
      if (!Number.isSafeInteger(n) || n < (术.类型 === '阵法' ? 1 : 0)) throw new Error('无效基础数值 ' + key);
      占比 += n / max;
    }
    if (!占比 || 占比 > 1 + 1e-9) throw new Error(术.名称 + ' 基础数值预算无效');
  }
  const 特效 = 术.特殊效果 ?? [];
  if (Array.isArray(特效) && 特效.filter(e => e?.消耗印记).length > 1) throw new Error('每招只能消耗一次印记');
  if (术.类型 === '辅助' && !特效.length) throw new Error('辅助功法缺少效果');
  const 上限条数 = ['地', '天'].includes(术.品质) ? 2 : 1;
  if (术.代价 !== undefined) {
    const allowed = 功法代价项(术.类型);
    if (!allowed.includes(术.代价?.参数) || !Number.isFinite(术.代价.数值) || 术.代价.数值 <= 0
      || 特效.length < (随行技能 ? 2 : 上限条数 + 1)) throw new Error('功法代价或补偿词条无效');
  }
  if (!Array.isArray(特效) || 特效.length > 上限条数 + (术.代价 ? 1 : 0)) throw new Error('功法特效数量无效');
  if (特效.filter(e=>生产辅助项.includes(e?.修正)).length>1) throw Error('每门功法至多一项生产辅助');
  if (特效.filter(e=>是场景词条(e?.修正)).length>1) throw Error('每门心法至多一项场景判定');
  for (const e of 特效) 检查特效(术, e, 状态库);
  const scales = 特效.some(e => e.数值?.endsWith('×n'));
  if (scales !== Object.hasOwn(术, '消耗蓄力')) throw new Error('消耗蓄力须与按层数修正的 ×n 特效配套');
  if (scales && (!模板[术.类型].includes('伤害') || (术.消耗蓄力 !== '全部'
      && (!Number.isSafeInteger(术.消耗蓄力) || 术.消耗蓄力 < 1))))
    throw new Error('仅攻击功法可消耗蓄力，填正整数或全部');
  return 术;
}

// 输入各项整数百分比，只将结算后的数值写入库。
export function 生成功法({ 分配, 关键词 = [], ...术 }, 状态库) {
  if (术.消耗 !== undefined) {
    if (关键词.length) throw new Error('功法只能选择一种消耗');
    if (!主动类型.includes(术.类型)) throw new Error('运转功法和阵法不标动作消耗');
    if (typeof 术.消耗 !== 'string' || !/^(灵气|气血|寿命): [1-9]\d*$/.test(术.消耗))
      throw new Error('功法标价须为正整数，免费请指定无消耗');
  }
  const price = 术.消耗 ? { 倍率: 读档倍率(术) } : 功法定价(术.类型, 术.大境界, 关键词);
  if (price.消耗) 术.消耗 = price.消耗;
  const 上限 = 功法标尺(术, price.倍率);
  const 字段 = Object.keys(上限);
  if ('基础数值' in 术) throw new Error('生成时请填写分配比例');
  if (!字段.length) {
    if (分配 !== undefined) throw new Error(术.类型 + '省略分配');
  } else {
    const 比例 = 分配 ?? (字段.length === 1 ? { [字段[0]]: 100 } : undefined);
    if (!对象(比例) || Object.entries(比例).some(([k, v]) => !Object.hasOwn(上限, k) || !Number.isInteger(v) || v < 0)
      || Object.values(比例).reduce((a, b) => a + b, 0) !== 100) throw new Error('分配须符合功法类型，合计 100');
    术.基础数值 = Object.fromEntries(字段.map(k => [k, Math.floor(上限[k] * (比例[k] ?? 0) / 100)]));
    if (术.基础数值.攻击范围 === 0) {
      if (比例.攻击范围) throw new Error('攻击范围取整后为零，请提高分配比例');
      delete 术.基础数值.攻击范围;
    }
    if (!Object.values(术.基础数值).some(Boolean)) throw new Error('分配取整后全为零，请集中投入');
  }
  return 校验功法(术, 状态库);
}

// 同一 ID 每轮只校验一次，人物的消耗与施法状态留在各自的记录里。
export function 建立功法索引({ 功法库 = {}, 状态库 = {}, 人物, 参战 }) {
  const 定义 = new Map(), 索引 = new Map();
  for (const 名 of Object.keys(参战)) {
    const 已学 = new Map();
    const 列表 = 人物[名]?.持有?.功法 ?? [];
    if (!Array.isArray(列表)) throw new Error(名 + ' 的功法应为 ID 数组');
    for (const id of 列表) {
      if (!非空(id) || !Object.hasOwn(功法库, id)) throw new Error('功法库缺少 ' + id);
      if (越阶(人物[名].修炼进度?.大境界, 功法库[id]?.大境界)) continue;
      const 随行技能 = ['灵兽','傀儡'].includes(人物[名]?.类别) || !!人物[名]?.传承技能?.includes(id);
      if (!定义.has(id) || (!随行技能 && 功法库[id].代价)) 定义.set(id, 校验功法(功法库[id], 状态库, { 随行技能 }));
      已学.set(id, 定义.get(id));
    }
    索引.set(名, 已学);
  }
  return 索引;
}
