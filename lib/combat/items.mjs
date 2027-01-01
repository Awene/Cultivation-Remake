import { 灵炉加成 } from '../crafting/furnace.mjs';
import { 校验功效声明 } from '../consumables/story.mjs';
import { 校验触发效果 } from './triggers.mjs';
import { 校验单效 } from './consumables.mjs';
import { 校验装备修炼词条 } from '../effects/practice.mjs';
import { 是场景词条, 合法场景值 } from '../noncombat/scenes.mjs';

// 共享模板只读。数量写回物品 ID，完整度写回装备实例 ID。
// 满强度数值。比例用小数，分数与档位用原单位，供生成、结算和预览共用。
export const 生产词条表 = {
  精工: [1,'档','提高工艺上限','调和'],
  固本: [1,'品','成功后减少降品','提纯'],
  调和: [1,'档','抵消相克造成的材料预算损失','固本'],
  提纯: [1,'档','抵消材料不足造成的预算损失','精工'],
  增产: [0.5,'%','提高配方单炉容量','熟制'],
  熟练: [0.3,'%','提高成功生产的技艺收益','传承'],
  传承: [0.5,'%','提高首次研发新配方的技艺收益','熟练'],
  驭火: [0.3,'%','提高火焰辅助分','御器'],
  御器: [0.3,'%','提高器具辅助分','驭火'],
  协作: [0.25,'%','提高灵兽和傀儡各自的辅助分','御器'],
  化杂: [0.5,'%','降低多种材料的额外难度','镇冲'],
  相生: [0.25,'%','增强正向共鸣的判定加成','化杂'],
  镇冲: [0.5,'%','降低负向共鸣的难度惩罚','化杂'],
  精研: [1.5,'分','降低自由研发难度','相生'],
  熟制: [2,'分','降低配方复刻难度','增产'],
};
export const 生产词条池 = Object.keys(生产词条表);
// 生产点与战斗效果预算独立。存档只记录词条名，按品质派生投入，禁止传入数值。
const 工具点数 = {凡:10,黄:12,玄:15,地:24,天:30};
export function 生产词条预算(品质,炉加成=0) {
  if (!Object.hasOwn(工具点数,品质)) throw Error('未知生产工具品质');
  const 总额 = 工具点数[品质]*(1+炉加成/100);
  const 条数 = 工具点数[品质] > 15 ? 2 : 1;
  return {总额,条数,每条:总额/条数};
}

function 校验工具词条({品质,生产词条}) {
  const {条数} = 生产词条预算(品质);
  if (!Array.isArray(生产词条) || 生产词条.length!==条数 ||
      new Set(生产词条).size!==条数 || !Array.from(生产词条).every(k=>生产词条池.includes(k)))
    throw Error(品质+'品工具需要'+条数+'项不同的生产词条');
}
export const 工具技艺 = ['炼器','驯兽','培育','医术','炼丹','制符'];
const 物品类型 = ['工具','典籍', '消耗品', '素材', '杂物'];
export const 穿戴部位 = ['头部', '上装', '下装', '足部', '外套', '内衣', '袜装'];
export const 装备类型 = ['武器', ...穿戴部位, '饰品'];
const 基本字段 = ['名称', '描述', '类型', '价值'];
const 品阶字段 = [...基本字段, '大境界', '品质'];
const 效果字段 = [...品阶字段, '灵炉加成', '五行精华', '消耗', '效果'];
const 字段表 = {
  工具: [...品阶字段, '子类', '生产特长', '生产词条', '灵炉加成'],
  杂物: 基本字段, 素材: [...品阶字段, '五行精华'], 典籍: [...品阶字段, '内容','完整度'],
  消耗品: [...效果字段, '形式', '副作用', '制造加成'], 饰品: [...效果字段, '子类', '器型名', '触发效果', '代价', '制造加成'],
};
const 攻防字段 = [...字段表.饰品, '攻击动作'];
const 非空文本 = v => typeof v === 'string' && v.trim().length > 0;

function 校验装备场景词条(def){
  const keys=Object.keys(def.效果??{}).filter(是场景词条);
  if(keys.length && (!装备类型.includes(def.类型)||keys.length>1||!合法场景值(def.效果[keys[0]])))
    throw Error('每件装备至多一项场景判定，须为 +1 或 +2');
}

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
  if (Object.hasOwn(def,'价值') && (!Number.isSafeInteger(def.价值)||def.价值<1)) throw Error('价值须为正整数灵石');
  if (Object.hasOwn(def,'制造加成') && (!Number.isInteger(def.制造加成) || Math.abs(def.制造加成)>50 || def.制造加成%10)) throw Error('制造加成须在 ±50% 内，按 10% 分档');
  if (Object.hasOwn(def,'灵炉加成') && def.灵炉加成!==灵炉加成) throw Error('无效的灵炉加成');
  校验功效声明(def.描述);
  if (def.类型==='杂物' && /传[音讯]符/.test(def.名称) &&
      /用过的|已(?:读|焚|听完)|残符|(?:反复|多次|重复)(?:收听|播放|听取)|可复听/.test(def.名称+def.描述))
    throw Error('临时符信阅后自焚');
  校验触发效果(def.触发效果);
  校验装备修炼词条(def);
  校验装备场景词条(def);
  if (def.类型 === '消耗品') 校验单效(def);
  校验装备代价(def);
  const allowed = 字段表[def.类型] ?? 攻防字段;
  const extra = Object.keys(def).find(k => !allowed.includes(k));
  if (extra) throw new Error(id + ' 物品定义不接受 ' + extra);
  if (def.类型 !== '杂物' && (!非空文本(def.大境界) || !非空文本(def.品质)))
    throw new Error(id + ' 缺少大境界或品质');
  if (def.形式 !== undefined && !非空文本(def.形式)) throw new Error(id + ' 形式应为非空文本');
  if (def.器型名 !== undefined && (!非空文本(def.器型名) || !非空文本(def.子类) ||
      def.器型名.length>96 || /[<>\p{Cc}]/u.test(def.器型名))) throw Error(id + ' 器型名须为单行文字，并保留器型模板');
  if (def.子类 !== undefined && !非空文本(def.子类)) throw new Error(id + ' 子类应为非空文本');
  if (def.类型 === '工具') {
    if (!['器具','火焰'].includes(def.子类) || !工具技艺.includes(def.生产特长))
      throw Error('生产工具需要子类和生产特长');
    校验工具词条(def);
    if (def.子类==='火焰' && !['炼丹','炼器'].includes(def.生产特长)) throw Error('火焰只用于炼丹或炼器');
  }
  if (def.类型 === '素材' && !['金', '木', '水', '火', '土'].every(k =>
    Number.isFinite(def.五行精华?.[k]) && def.五行精华[k] >= 0)) throw new Error(id + ' 素材五行精华不完整');
  if (def.类型==='典籍' && Object.hasOwn(def,'完整度') &&
      (!Number.isSafeInteger(def.完整度)||def.完整度<1||def.完整度>100)) throw Error('典籍完整度须为 1 至 100 的整数');
  if (def.类型 === '典籍' && def.内容 !== undefined) {
    const keys = Object.keys(def.内容 ?? {});
    if (keys.length !== 1 || !['功法ID', '配方ID','技艺'].includes(keys[0]) || !非空文本(def.内容[keys[0]]) ||
        (keys[0]==='技艺' && ![...工具技艺,'炼体','御物','咒法','阵法','幻术','神识'].includes(def.内容.技艺)))
      throw new Error(id + ' 典籍内容须指定一门技艺、一门功法或一张配方');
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
    if (entry.类型 != null && !物品类型.includes(entry.类型)) throw new Error('物品定义无效 ' + id);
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
    校验装备修炼词条(instance);
    校验装备场景词条(instance);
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
