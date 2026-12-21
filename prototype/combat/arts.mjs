import { 基数, 层级, 攻击技艺 } from './rules.mjs';

const 品质表 = ['凡', '黄', '玄', '地', '天'];
const 攻击项 = ['伤害', '穿透', '灵穿'];
const 模板 = {
  心法: ['修炼速度'], 身法: ['遁速'], 护体: ['减免', '灵防'],
  近身: 攻击项, 御物: 攻击项, 咒法: 攻击项, 神识: ['伤害', '灵穿'],
  阵法: ['灵气容量', '坚韧度'], 幻术: [],
};
const 常驻项 = [...攻击项, '减免', '灵防', '遁速', '命中', '闪避', ...Object.values(攻击技艺)];
const 非空 = s => typeof s === 'string' && s.trim().length > 0;
const 对象 = x => x !== null && typeof x === 'object' && !Array.isArray(x);

// 试算标尺。全额投入某一项时的上限，灵防、灵穿按百分点，坚韧度按对抗分。
function 标尺({ 类型, 大境界, 品质 }) {
  if (!Object.hasOwn(模板, 类型)) throw new Error('未知功法类型 ' + 类型);
  const q = 品质表.indexOf(品质);
  if (q < 0) throw new Error('未知功法品质 ' + 品质);
  const B = 基数(层级(大境界));
  const 上限 = { 灵防: 20, 灵穿: 20, 灵气容量: B * 4, 坚韧度: 8, 攻击范围: 8 };
  const 字段 = 模板[类型].includes('伤害') ? [...模板[类型], '攻击范围'] : 模板[类型];
  return Object.fromEntries(字段.map(k => [k, (上限[k] ?? Math.max(1, B / 5)) * (1 + q / 4)]));
}

function 检查特效(术, 效果, 状态库) {
  if (!对象(效果)) throw new Error('功法特效格式无效');
  const { 触发, 修正, 数值 } = 效果;
  const 主动 = ['近身', '御物', '咒法', '神识', '幻术'].includes(术.类型);
  if (主动 && Object.keys(效果).length === 2) {
    if (触发 === '动作后' && 效果.施加状态 === '蓄力') return;
    if (触发 === '命中后' && 效果.清空状态 === '蓄力') return;
  }
  if ((触发 === '命中后' && 主动) || (触发 === '偏转后' && 术.类型 === '护体')) {
    const 名 = 触发 === '命中后' ? 效果.施加状态 : 效果.移除状态;
    if (!非空(名) || 名 === '蓄力' || Object.keys(效果).length !== 2 || (状态库 && !Object.hasOwn(状态库, 名)))
      throw new Error('特效引用的状态无效 ' + 名);
    return;
  }
  const 属性 = 主动 ? [...模板[术.类型], '命中'] : 常驻项;
  if (触发 !== (主动 ? '出招时' : '运转时') || !属性.includes(修正) || Object.keys(效果).length !== 3
    || typeof 数值 !== 'string' || !/^[+-]\d+(?:\.\d+)?%?(?:×n)?$/.test(数值))
    throw new Error(术.名称 + ' 特效触发或修正无效');
}

export function 校验功法(术, 状态库) {
  if (!对象(术) || !非空(术.名称) || !非空(术.描述) || !['金', '木', '水', '火', '土', '混沌'].includes(术.五行))
    throw new Error('功法基本信息不完整');
  for (const key of Object.keys(术)) {
    if (!['名称', '描述', '类型', '大境界', '品质', '五行', '消耗', '消耗蓄力', '基础数值', '特殊效果'].includes(key))
      throw new Error('未知功法字段 ' + key);
  }
  if ('消耗' in 术 && (typeof 术.消耗 !== 'string' || !/^(灵气|气血|寿命): \d+$/.test(术.消耗))) throw new Error('功法消耗无效');
  const 上限 = 标尺(术);
  const 基础 = 术.基础数值;
  if (术.类型 === '幻术') {
    if ('基础数值' in 术) throw new Error('幻术省略基础数值');
  } else {
    if (!对象(基础) || Object.keys(基础).some(k => !Object.hasOwn(上限, k))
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
  if (!Array.isArray(特效) || 特效.length > (['地', '天'].includes(术.品质) ? 2 : 1)) throw new Error('功法特效数量无效');
  for (const e of 特效) 检查特效(术, e, 状态库);
  const scales = 特效.some(e => e.数值?.endsWith('×n'));
  if (scales !== Object.hasOwn(术, '消耗蓄力')) throw new Error('消耗蓄力须与按层数修正的 ×n 特效配套');
  if (scales && (!模板[术.类型].includes('伤害') || (术.消耗蓄力 !== '全部'
      && (!Number.isSafeInteger(术.消耗蓄力) || 术.消耗蓄力 < 1))))
    throw new Error('仅攻击功法可消耗蓄力，填正整数或全部');
  return 术;
}

// 输入各项整数百分比，只将结算后的数值写入库。
export function 生成功法({ 分配, ...术 }, 状态库) {
  const 上限 = 标尺(术);
  const 字段 = Object.keys(上限);
  if ('基础数值' in 术) throw new Error('生成时请填写分配比例');
  if (!字段.length) {
    if (分配 !== undefined) throw new Error('幻术省略分配');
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
      if (!定义.has(id)) 定义.set(id, 校验功法(功法库[id], 状态库));
      已学.set(id, 定义.get(id));
    }
    const 阵 = 参战[名].阵法;
    if (阵) {
      const 术 = 已学.get(阵.功法);
      if (术?.类型 !== '阵法' || typeof 阵.已结阵 !== 'boolean' || !Number.isSafeInteger(阵.灵气) || 阵.灵气 <= 0
        || 阵.灵气 > 术.基础数值.灵气容量 || (!阵.已结阵 && 阵.灵气 === 术.基础数值.灵气容量))
        throw new Error(名 + ' 阵法或剩余灵气无效');
    }
    索引.set(名, 已学);
  }
  return 索引;
}
