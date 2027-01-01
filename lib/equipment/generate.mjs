import { 炉炼预算率 } from '../crafting/furnace.mjs';
import { 大境界, 品质系数 } from '../balance/prices.mjs';
import { 主五行 } from '../combat/rules.mjs';
import { 物品定义 } from '../combat/items.mjs';
import { 方向, 类型表 } from '../effects/catalog.mjs';
import { 创建装备效果工具 } from '../effects/generate.mjs';
import { 确定器型, 子类模板, 词条偏好 } from './types.mjs';
import { 补全文案 } from './flavor.mjs';
import { 限定外观 } from './appearance-category.mjs';
import { 五行表, 分配精华 } from './essence.mjs';

const 品质表 = Object.keys(品质系数);
const 档位 = names => ({
  type: 'integer', minimum: 0, maximum: names.length - 1,
  description: names.map((name, i) => i + name).join('、'),
});
const 字段 = {
  L: 档位(大境界), Q: 档位(品质表),
  名称: { type: 'string', description: '指定成品名，省略自动取名。' },
  描述: { type: 'string', description: '外观、材质或来历，省略自动补写。' },
  五行: { type: 'string', enum: 五行表 },
  位置: { type: 'string', enum: 类型表, description: '指定穿戴位置，可覆盖子类默认位置。' },
  子类: { type: 'string', enum: Object.keys(子类模板), description: '幡类偏灵宠，暗器归射器。具体外形写在名称或描述中。' },
  倾向: { type: 'string', enum: 方向, description: '偏好方向，可与关键词合用，按倾向补余位。' },
  关键词: { type: 'array', items: { type: 'string' },
    description: '只填效果、组合线索或代价，如格挡、回血、火灵根、降低命中。可选一项固定场景判定，如破解阵法判定。修炼速度、排毒效率、传功效率、夺灵效率、参悟减难、参悟所得仅限饰品。饰品、内衣和袜装可选双修速度、双修分配比例。' },
  适配对象: { type: 'string', description: '玩家或人物姓名。仅提高联动权重，普通商品省略。' },
  攻击动作: { type: 'object', additionalProperties: false,
    properties: { 近身: { type: 'string' }, 御物: { type: 'string' } },
    description: '动作文本，如 {"近身":"以鞋跟踢刺"}。只启用填写的方式，{} 禁用攻击。省略时仅武器有默认动作。饰品不能攻击。' },
};

export const 装备工具定义 = {
  type: 'function',
  function: {
    name: 'generate_equipment',
    description: '生成一件装备。只填L、Q即可随机生成。按实际成品叙述，归属另行处理。',
    parameters: { type: 'object', properties: 字段, required: ['L', 'Q'], additionalProperties: false },
  },
};

function 校验请求(input) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) throw new Error('请提供装备生成参数');
  for (const key of Object.keys(input))
    if (!Object.hasOwn(字段, key)) throw new Error('装备生成不接受字段「' + key + '」');
  for (const key of ['L', 'Q']) {
    const n = input[key];
    if (!Number.isInteger(n) || n < 0 || n > 字段[key].maximum)
      throw new Error(key + ' 取整数，' + 字段[key].description);
  }
  for (const key of ['五行', '位置', '倾向', '子类']) {
    const list = 字段[key].enum;
    if (input[key] !== undefined && !list.includes(input[key])) throw new Error(key + '可选' + list.join('、'));
  }
  if (input.关键词 !== undefined && !Array.isArray(input.关键词)) throw new Error('关键词应为文字数组');
  const 文本 = x => typeof x === 'string' && x.trim().length > 0;
  for (const k of ['名称', '描述'])
    if (input[k] !== undefined && !文本(input[k])) throw new Error(k + '应为非空文本');
  const a = input.攻击动作;
  if (a !== undefined && (!a || typeof a !== 'object' || Array.isArray(a)
    || Object.entries(a).some(([k, v]) => !['近身', '御物'].includes(k) || !文本(v))))
    throw new Error('攻击动作仅接受近身、御物的动作文本或空对象');
}

// 环境由宿主绑定，生成期间只读。
export function 生成装备(request, 环境 = {}) {
  校验请求(request);
  const { L, Q, 适配对象, 倾向 } = request;
  const 关键词 = request.关键词?.length ? request.关键词 : undefined;
  const 随机 = () => {
    const n = (环境.随机 ?? Math.random)();
    if (!Number.isFinite(n) || n < 0 || n >= 1) throw new Error('随机源应返回 [0, 1) 之间的数');
    return n;
  };
  const 外观 = 限定外观(request, 环境, 随机);
  const 器型 = 确定器型({ ...request, 位置:request.位置 ?? 外观?.位置, 子类:request.子类 ?? 外观?.子类, 关键词 }, 随机);
  const { 类型, 攻击动作 } = 器型;
  const 境界 = 大境界[L], 品质 = 品质表[Q];
  const 五行精华 = 环境.制造精华 ?? 分配精华(request, 器型, 随机);
  const 五行 = 主五行(五行精华);
  const 工具 = 创建装备效果工具({ ...环境, 类型, 境界, 品质, 五行, 随机,
    额外百分比:炉炼预算率(环境.额外百分比,环境.灵炉加成),
    能进攻: !!攻击动作, 词条偏好: (id, t) => 词条偏好(器型, id, t) });
  const { 装备: 词条字段, ...详情 } = 工具.生成装备效果({ 关键词, 倾向, 适配对象 });
  const 造型 = 外观?.款 ?? 外观?.选款?.();
  // 衣物文案独立取样，调整文案不改变同一人物后续装备和功法的随机序列。
  let seed = Math.floor((环境.衣样?.衣物[类型]?.取样 ?? 0) * 2 ** 32);
  const 文案随机 = 造型 && 环境.衣样 ? () => (seed=(Math.imul(seed,1664525)+1013904223)>>>0)/2**32 : 随机;
  const 装备 = {
    ...补全文案(request, 器型, 五行, 文案随机, 环境, { 款:造型, 行:外观?.行 }), ...器型, ...(环境.器型名&&{器型名:环境.器型名}), 大境界: 境界, 品质, 五行精华, ...词条字段,
    ...(环境.额外百分比 && {制造加成:环境.额外百分比}),
    ...(环境.灵炉加成 && {灵炉加成:环境.灵炉加成}),
  };
  物品定义({ 装备 }, '装备');
  return { 装备, 五行, ...详情, ...(造型 && { 原款:造型.名称, 色样:造型.色样 }) };
}

// 成品须兑现点名效果。需外部提供只描述何时触发，例如有灵兽出战，不要求装备自己召唤灵兽。
export function 生成装备成品(request, 环境) {
  const r=生成装备(request,环境);
  if(r.未匹配?.length) throw Error('无法兑现装备关键词「'+r.未匹配.join('、')+'」');
  return r.装备;
}

// 同一商店或同批掉落共享近作记录。各批次相互独立，未入库的预览不写存档。
export function 创建装备生成器(环境 = {}) {
  const 批次 = { ...环境, 近期文案: [] };
  return (request, { 描述分类 = 批次.描述分类 } = {}) => 生成装备(request, { ...批次, 描述分类 });
}

// 给 DS 的工具回执。宿主保留完整定义和试算明细，后续直接登记同一件成品。
export function 装备回执({ 装备, 五行, 词条, 未匹配, 需外部提供 }) {
  const { 名称, 描述, 类型: 位置, 子类, 大境界, 品质, 攻击动作 } = 装备;
  return {
    名称, 描述, 位置, 子类, ...(装备.器型名&&{器型名:装备.器型名}), 大境界, 品质, 五行, ...(攻击动作 && { 攻击动作 }),
    词条: 词条.map(({ 名称, 类别, 描述 }) => ({ 名称, ...(类别 && { 类别 }), 描述 })),
    ...(未匹配?.length && { 未匹配 }), ...(需外部提供.length && { 需外部提供 }),
  };
}

// 宿主确认落地后分配共享物品 ID。装备实例的 ID、归属和槽位由后续流程决定。
export function 登记装备(物品库, 物品ID, { 装备 }) {
  if (物品ID in 物品库) throw new Error('物品ID已存在 ' + 物品ID);
  const 定义 = 物品定义({ [物品ID]: 装备 }, 物品ID);
  if (!类型表.includes(定义.类型)) throw new Error('只能登记装备');
  物品库[物品ID] = structuredClone(定义);
  return { 物品ID, 来源: '正式', 完整度: 100 };
}
