import { 穿戴部位, 读取物品, 读取装备, 扣除一件 } from './items.mjs';
import { 越阶 } from '../growth/scales.mjs';

const 武器槽 = ['武器一', '武器二'];
const 饰品槽 = ['饰品一', '饰品二'];
const 槽位 = [...穿戴部位, ...武器槽, ...饰品槽];

// 完整度只写在正式装备上。临时和素材武器使用完整精华。
export function 实际精华(装备) {
  if (!装备) return {};
  const I = 装备.完整度 ?? 100;
  if (I === 100) return 装备.五行精华;
  const 万分比 = 10000 - (100 - I) ** 2;
  return Object.fromEntries(Object.entries(装备.五行精华).map(([k, v]) => [k, Math.round(v * 万分比 / 10000)]));
}

export function 完整度损失(伤害, 承力, 倍率 = 1) {
  if (承力 == null || 伤害 <= 承力) return 0;
  return Math.min(100, Math.max(1, Math.round(100 * 倍率 * ((伤害 - 承力) / 伤害) ** 2)));
}

export function 完整度状态(I) {
  if (I === 100) return '完好';
  if (I >= 80) return '轻损';
  if (I >= 50) return '破损';
  if (I >= 20) return '严重破损';
  return I > 0 ? '濒毁' : '损坏';
}

// 只接受实际装备的物品。指定槽精确匹配，身体部位按最外层优先。
export function 定位装备(配装, 指令, 部位) {
  const { 目标装备, 目标位置 } = 指令;
  if ((目标装备 !== undefined) === (目标位置 !== undefined)) return;
  if (目标装备 !== undefined) return 配装.按槽.get(配装.已装备.get(目标装备));
  if (typeof 目标位置 !== 'string') return;
  if (Object.hasOwn(部位, 目标位置)) {
    return 部位[目标位置].map(k => 配装.按槽.get(k)).find(Boolean);
  }
  return 配装.按槽.get(目标位置);
}

// 只提交真实被穿透的那一层。预览、未命中和格挡失败均不调用。
export function 损伤装备(持有, 装备栏, 项, 损失, 挑落 = false) {
  const { 槽, 名称, 装备 } = 项;
  const 记录 = { 防具: 名称, 位置: 槽 };
  if (装备.来源 === '临时' || 装备.来源 === '素材') {
    if (装备.来源 === '素材') {
      const 名 = 装备.素材ID ?? 装备.素材名 ?? 名称;
      扣除一件(持有.物品, 名);
      记录.消耗素材 = 名;
    }
    delete 持有.装备[名称];
    delete 装备栏[槽];
    return { ...记录, 状态: '消失', 卸下: true };
  }
  const 原完整度 = 装备.完整度 ?? 100;
  const 完整度 = Math.max(0, 原完整度 - 损失);
  持有.装备[名称].完整度 = 完整度;
  const 卸下 = 完整度 === 0 || 挑落;
  if (卸下) delete 装备栏[槽];
  return { ...记录, 原完整度, 完整度, 损失: 原完整度 - 完整度, 状态: 完整度状态(完整度), 卸下 };
}

// 攻击动作是装备能力，使用偏好属于配装。两者都允许时才能出招。
export function 读取配装(背包, { 装备栏 = {}, 格挡策略 = '自动' }, 物品 = {}, 物品库 = {}, 当前境界) {
  if (!['自动', '优先武器一', '优先武器二', '禁止'].includes(格挡策略))
    throw new Error('未知格挡策略 ' + 格挡策略);
  for (const k of Object.keys(装备栏)) if (!槽位.includes(k)) throw new Error('未知装备槽 ' + k);
  const 已装备 = new Map(), 按槽 = new Map(), 占用素材 = new Map(), 战斗装备 = [], 进攻 = [], 格挡 = [], 饰品 = [], 越阶槽 = [];
  for (const 槽 of 槽位) {
    const 选项 = 装备栏[槽];
    if (选项 == null) continue;
    const 名称 = typeof 选项 === 'string' ? 选项 : 选项.装备ID ?? 选项.名称;
    if (typeof 名称 !== 'string' || !Object.hasOwn(背包, 名称)) throw new Error('未持有装备 ' + 名称);
    if (已装备.has(名称)) throw new Error('重复装备 ' + 名称);
    const 装备 = 读取装备(背包[名称], 物品库);
    if (越阶(当前境界, 装备.大境界)) {
      越阶槽.push(槽);
      continue;
    }
    if (装备.来源 !== undefined && !['正式', '临时', '素材'].includes(装备.来源))
      throw new Error(名称 + ' 装备来源无效');
    if (装备.完整度 !== undefined && (!Number.isInteger(装备.完整度) || 装备.完整度 < 0 || 装备.完整度 > 100
      || ['临时', '素材'].includes(装备.来源))) throw new Error(名称 + ' 完整度无效');
    if (装备.完整度 === 0) throw new Error(名称 + ' 已损坏，请先维修');
    const 类型 = 武器槽.includes(槽) ? '武器' : 饰品槽.includes(槽) ? '饰品' : 槽;
    if (装备.类型 !== 类型) throw new Error('装备栏不匹配 ' + 槽 + ' / ' + 名称);
    if (!['金', '木', '水', '火', '土'].every(k => Number.isFinite(装备.五行精华?.[k]) && 装备.五行精华[k] >= 0))
      throw new Error(名称 + ' 五行精华不完整');
    已装备.set(名称, 槽);
    const 项 = { 槽, 名称, 装备 };
    按槽.set(槽, 项);
    if (装备.来源 === '素材') {
      const 名 = 装备.素材ID ?? 装备.素材名 ?? 名称;
      if (!占用素材.has(名)) 占用素材.set(名, []);
      const 数量 = 占用素材.get(名).push(项);
      const material = 读取物品(物品, 名, 物品库);
      if (material?.类型 !== '素材' || !Number.isSafeInteger(material.数量) || material.数量 < 数量)
        throw new Error('装备所需素材不足 ' + 名);
    }
    if (类型 === '饰品') {
      if (typeof 选项 !== 'string') throw new Error('饰品只填装备ID');
      饰品.push(装备);
      continue;
    }
    const 进攻设置 = 选项.进攻设置 ?? (类型 === '武器' ? '自动使用' : '指定使用');
    if (!['自动使用', '指定使用', '禁止使用'].includes(进攻设置)) throw new Error(名称 + ' 进攻设置无效');
    if (选项.参与防守 !== undefined && typeof 选项.参与防守 !== 'boolean') throw new Error(名称 + ' 参与防守应为布尔值');
    const 动作 = 装备.攻击动作;
    if (动作 !== undefined && (!动作 || typeof 动作 !== 'object' || Array.isArray(动作)
      || Object.entries(动作).some(([k, v]) => !['近身', '御物'].includes(k) || typeof v !== 'string' || !v.trim())))
      throw new Error(名称 + ' 攻击动作无效');
    战斗装备.push(装备);
    if (动作 && 进攻设置 !== '禁止使用') 进攻.push({ ...项, 进攻设置 });
    if (类型 === '武器' && (选项.参与防守 ?? true)) 格挡.push(项);
  }
  return { 已装备, 按槽, 占用素材, 战斗装备, 进攻, 格挡, 饰品, 格挡策略, 越阶槽 };
}

// 指定 null 主动徒手。只有省略装备时才从符合当前出招方式的自动候选中抽取。
export function 选择进攻装备(配装, 方式, 指定, pick) {
  if (指定 === null) return;
  const 匹配 = 配装.进攻.filter(x => x.装备.攻击动作[方式]);
  if (指定 !== undefined) return 匹配.find(x => x.名称 === 指定);
  const 候选 = 匹配.filter(x => x.进攻设置 === '自动使用');
  return 候选.length > 1 ? pick(候选) : 候选[0];
}
