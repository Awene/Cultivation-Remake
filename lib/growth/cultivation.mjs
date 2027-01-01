import { 大境界 } from '../balance/prices.mjs';
import { 连续修正, 特效修正 } from '../combat/rules.mjs';
import { 读取配装 } from '../combat/equipment.mjs';
import { 修炼倍率 } from './curves.mjs';
import { 越阶 } from './scales.mjs';

export const 每年秒数 = 365 * 86400;
export const 灵根倍率 = { 五灵根: 0.2, 四灵根: 1, 三灵根: 1.8, 双灵根: 3, 单灵根: 5 };
export const 界域浓度 = { 凡界: 1, 灵界: 10, 仙界: 100, 冥界: 0.25 };

// 同一张表供打坐、突破和人物生成使用。增寿在到达该阶段时结算。
const 标尺 = [
  // 灵气需求，前中后期标准打坐年数，前中后期增寿
  [1,   [12, 16, 24],       [10, 10, 10]],
  [1.5, [12, 16, 20],       [50, 20, 20]],
  [2,   [36, 48, 60],       [100, 40, 40]],
  [4,   [96, 128, 160],     [200, 80, 80]],
  [8,   [240, 320, 400],    [400, 160, 160]],
  [16,  [600, 800, 1000],   [800, 300, 300]],
  [32,  [1500, 2000, 2500], [1500, 600, 600]],
  [64,  [3000, 4000, 5000], [3000, 1200, 1200]],
];
let 寿命 = 100;
export const 境界历程 = [{ 大境界: '凡人', 小境界: '凡人', 寿命, 增寿: 0 }];
for (const [i, [需求, 年数, 增寿]] of 标尺.entries()) {
  for (const [j, 小境界] of ['前期', '中期', '后期'].entries()) {
    寿命 += 增寿[j];
    境界历程.push({ 大境界: 大境界[i + 1], 小境界, 寿命, 增寿: 增寿[j],
      需求, 标准年数: 年数[j], 标准心法: 10 ** i });
  }
}
export function 境界标尺(境界) {
  const stage = 境界历程.find(s => s.大境界 === 境界.大境界 && s.小境界 === 境界.小境界);
  if (!stage) throw new RangeError('未知修炼境界');
  return stage;
}

export function 突破增寿(原境界, 新境界) {
  const n = 境界标尺(新境界).寿命 - 境界标尺(原境界).寿命;
  if (n < 0) throw new RangeError('突破目标不能低于原境界');
  return n;
}

// 只接收宿主已解析的浓度。地点可省略，零浓度与缺省分开处理。
export function 灵气供需(需求, 世界, { 灵气浓度, 界域基础 } = {}) {
  const 默认 = Object.hasOwn(界域浓度, 世界) ? 界域浓度[世界] : 1;
  const 浓度 = 灵气浓度 ?? 界域基础 ?? 默认;
  if (!Number.isFinite(浓度) || 浓度 < 0 || !Number.isFinite(需求) || 需求 <= 0)
    throw new RangeError('灵气浓度须非负，需求须为正数');
  const 来源 = 灵气浓度 != null ? '地点' : 界域基础 != null || Object.hasOwn(界域浓度, 世界) ? '界域' : '默认';
  const 供需比 = 浓度 / 需求;
  return { 浓度, 来源, 需求, 供需比, 倍率: 2 * (供需比 / (1 + 供需比)) };
}

export function 根基修速(灵根, 属性) {
  if (!Object.hasOwn(灵根倍率, 灵根?.品阶)) throw new Error('须先确认灵根才能修炼');
  const { 打坐, 排毒 } = 修炼倍率(属性);
  return { 灵根: 灵根倍率[灵根.品阶], 气感: 打坐, 排毒, 倍率: 灵根倍率[灵根.品阶] * 打坐 };
}

export function 读取心法(p, 库, 阶段) {
  const id = p.运转功法?.心法;
  if (id == null) return { 倍率: 0.1, 契合: null };
  const 术 = 库?.[id];
  const 速度 = 术?.基础数值?.修炼速度;
  if (!p.持有?.功法?.includes(id) || 术?.类型 !== '心法' || !Number.isFinite(速度) || 速度 <= 0)
    throw new Error('运转心法无效 ' + id);
  if (越阶(阶段.大境界, 术.大境界)) throw new Error('心法境界过高');
  const 契合 = 术.五行 === '混沌' || p.灵根.五行.includes(术.五行);
  return { id, 契合, 倍率: 速度 / 阶段.标准心法 * (契合 ? 1 : 0.5) };
}

// 只取当前佩戴、境界允许、未损坏的修炼装备。双修另读内衣与袜装。
export function 修炼配装(存档,p,双修=false) {
  return 有效装备(存档,p,双修?['饰品一','饰品二','内衣','袜装']:['饰品一','饰品二'])
}

// 战外专用词条共用同一套有效心法和饰品。体质、器具等来源由具体结算决定。
export function 修炼来源(存档,p) {
  const 来源=修炼配装(存档,p);
  if (p.运转功法?.心法!=null) {
    const {id}=读取心法(p,存档.功法库,境界标尺(p.修炼进度));
    来源.push(...特效修正(存档.功法库[id],'运转时'));
  }
  return 来源;
}

export function 研习倍率(存档,学员) {
  return 连续修正(1,'研习效率',[学员.体质,...修炼来源(存档,学员)]);
}

// 战外统一按持有实例和当前槽位读取，未指定槽位时遍历整套配装。
export function 有效装备(存档,p,slots=Object.keys(p.战斗配装?.装备栏??{})) {
  const 装备栏={}
  for (const 槽 of slots) {
    const opt=p.战斗配装?.装备栏?.[槽]
    const id=typeof opt==='string'?opt:opt?.装备ID??opt?.名称
    if (id && p.持有?.装备?.[id] && p.持有.装备[id].完整度!==0) 装备栏[槽]=opt
  }
  const 装配=读取配装(p.持有?.装备??{},{装备栏},p.持有?.物品,存档.物品库,p.修炼进度.大境界)
  return [...装配.按槽.values()].map(x=>x.装备)
}

export function 打坐试算(存档, { 人物, 时长秒 }, 环境 = {}) {
  if (!Number.isSafeInteger(时长秒) || 时长秒 < 0) throw new RangeError('打坐时长应为非负整数秒');
  const p = 存档.人物?.[人物];
  if (!p?.修炼进度) throw new Error('缺少人物修炼进度 ' + 人物);
  const 旧 = p.修炼进度;
  const stage = 境界标尺(旧);
  if (!stage.需求) throw new Error('凡人须先引气入体');
  if (![旧.修炼进度, 旧.丹毒].every(n => Number.isFinite(n) && n >= 0 && n <= 100))
    throw new RangeError('修炼进度与丹毒应在 0～100 之间');
  const 根基 = 根基修速(p.灵根, p.属性);
  const 心法 = 读取心法(p, 存档.功法库, stage);
  const 当地 = 灵气供需(stage.需求, 存档.地点?.世界, {
    灵气浓度:环境.灵气浓度 ?? 存档.地点?.灵气浓度, 界域基础:环境.界域基础
  });
  const 灵气 = 环境.聚灵 ? {...灵气供需(stage.需求, 存档.地点?.世界,
    {灵气浓度:当地.浓度*(1+环境.聚灵/100)}),来源:'聚灵阵',原浓度:当地.浓度} : 当地;
  const 运转 = 心法.id == null ? [] : 特效修正(存档.功法库[心法.id], '运转时');
  const 饰品 = 修炼配装(存档,p);
  const 效果 = 连续修正(1, '修炼速度', [p.体质, ...p.资源池?.常规状态 ?? [], ...运转, ...饰品]);
  const 排毒效率 = 连续修正(1, '排毒效率', [...运转,...饰品]);
  const 年进度 = 100 / stage.标准年数 * 根基.倍率 * 心法.倍率 * 灵气.倍率 * 效果;
  const 正常进度 = 年进度 * (时长秒 / 每年秒数);
  const 进度增加 = Math.min(100 - 旧.修炼进度, 正常进度);
  const 排毒 = Math.min(旧.丹毒, 正常进度 * 2 * 根基.排毒 * 排毒效率);
  return { 根基, 心法, 灵气, 效果, 排毒效率, 年进度, 正常进度, 进度增加, 排毒,
    修炼进度: { ...旧, 修炼进度: 旧.修炼进度 + 进度增加, 丹毒: 旧.丹毒 - 排毒 } };
}
