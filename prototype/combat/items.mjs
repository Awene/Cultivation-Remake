import { 校验触发效果 } from './triggers.mjs';
import { 校验单效 } from './consumables.mjs';

// 共享模板只读。数量写回物品 ID，完整度写回装备实例 ID。
const 物品类型 = ['典籍', '消耗品', '素材', '器物', '杂物'];
export const 穿戴部位 = ['头部', '上装', '下装', '足部', '外套', '内衣', '袜装'];
export const 装备类型 = ['武器', ...穿戴部位, '饰品'];
const 基本字段 = ['名称', '描述', '类型'];
const 品阶字段 = [...基本字段, '大境界', '品质'];
const 效果字段 = [...品阶字段, '五行精华', '消耗', '效果'];
const 字段表 = {
  杂物: 基本字段, 素材: [...品阶字段, '五行精华'], 典籍: [...品阶字段, '内容'],
  器物: [...效果字段, '形式'], 消耗品: [...效果字段, '形式', '副作用'], 饰品: [...效果字段, '子类', '触发效果', '代价'],
};
const 攻防字段 = [...字段表.饰品, '攻击动作'];
const 非空文本 = v => typeof v === 'string' && v.trim().length > 0;

export function 校验装备代价({ 类型, 代价 }) {
  if (代价 === undefined) return;
  const { 参数, 数值 } = 代价 ?? {};
  if (!代价 || Object.keys(代价).length !== 2 || !(Number.isFinite(数值) && 数值 > 0))
    throw new Error('装备只允许一项正数代价');
  if (['额外耗血', '额外耗灵'].includes(参数) && 类型 === '武器' && Number.isSafeInteger(数值)) return;
  if (['命中', '闪避'].includes(参数) && Number.isSafeInteger(数值)) return;
  if (['伤害', '遁速', '受伤倍率', '动作消耗'].includes(参数) && 数值 < 100) return;
  throw new Error('装备代价参数或强度无效');
}

export function 物品定义(库, id) {
  if (typeof id !== 'string' || !id.trim() || !Object.hasOwn(库, id))
    throw new Error('物品库缺少 ' + id);
  const def = 库[id];
  if (!非空文本(def?.名称) || typeof def.描述 !== 'string'
    || (!物品类型.includes(def.类型) && !装备类型.includes(def.类型)))
    throw new Error('物品定义无效 ' + id);
  校验触发效果(def.触发效果);
  if (def.类型 === '消耗品') 校验单效(def);
  校验装备代价(def);
  const allowed = 字段表[def.类型] ?? 攻防字段;
  const extra = Object.keys(def).find(k => !allowed.includes(k));
  if (extra) throw new Error(id + ' 物品定义不接受 ' + extra);
  if (def.类型 !== '杂物' && (!非空文本(def.大境界) || !非空文本(def.品质)))
    throw new Error(id + ' 缺少大境界或品质');
  if (def.形式 !== undefined && !非空文本(def.形式)) throw new Error(id + ' 形式应为非空文本');
  if (def.子类 !== undefined && !非空文本(def.子类)) throw new Error(id + ' 子类应为非空文本');
  if (def.类型 === '素材' && !['金', '木', '水', '火', '土'].every(k =>
    Number.isFinite(def.五行精华?.[k]) && def.五行精华[k] >= 0)) throw new Error(id + ' 素材五行精华不完整');
  if (def.类型 === '典籍' && def.内容 !== undefined) {
    const keys = Object.keys(def.内容 ?? {});
    if (keys.length !== 1 || !['功法ID', '配方ID'].includes(keys[0]) || !非空文本(def.内容[keys[0]]))
      throw new Error(id + ' 典籍内容应引用一门功法或一张配方');
  }
  return def;
}

export function 读取物品(bag, id, 库) {
  if (id == null || !Object.hasOwn(bag, id)) return;
  const entry = bag[id];
  if (typeof entry !== 'number') {
    // 早期战斗样例直接给出带数量的物品。
    if (!entry || typeof entry !== 'object') throw new Error(id + ' 库存数量无效');
    if (['丹药', '符箓'].includes(entry.类型)) return { ...entry, 类型: '消耗品', 形式: entry.类型 };
    return entry;
  }
  if (!Number.isSafeInteger(entry) || entry < 1) throw new Error(id + ' 库存数量无效');
  const def = 物品定义(库, id);
  if (!物品类型.includes(def.类型)) throw new Error(id + ' 装备须按实例持有');
  return { ...def, 数量: entry };
}

export function 扣除一件(bag, id) {
  const left = typeof bag[id] === 'number' ? --bag[id] : --bag[id].数量;
  if (!left) delete bag[id];
  return left;
}

export function 读取装备(instance, 库) {
  if (!Object.hasOwn(instance, '物品ID')) {
    校验装备代价(instance);
    return instance;
  }
  const def = 物品定义(库, instance.物品ID);
  if (!装备类型.includes(def.类型)) throw new Error(instance.物品ID + ' 未引用装备定义');
  if ((instance.来源 ?? '正式') === '正式' && !Number.isInteger(instance.完整度))
    throw new Error('正式装备缺少完整度');
  if (instance.来源 === '素材' ? !非空文本(instance.素材ID) || def.类型 !== '武器' : instance.素材ID !== undefined)
    throw new Error('素材武器需要素材ID');
  return { ...def, 来源: instance.来源, 完整度: instance.完整度, 素材ID: instance.素材ID };
}
