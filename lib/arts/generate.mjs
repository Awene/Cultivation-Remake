import { 大境界, 品质系数, 预算, 熟练度倍率 } from '../balance/prices.mjs';
import { 主动类型, 功法类型, 功法定价, 功法标尺, 功法代价项, 校验功法 } from '../combat/arts.mjs';
import { 方向, 规范词, 提取灵根 } from '../effects/catalog.mjs';
import { 分离代价 } from '../effects/drawbacks.mjs';
import { 读取联动 } from '../effects/profile.mjs';
import { 补全功法文案 } from './flavor.mjs';
import { 生产辅助项 } from '../effects/practice.mjs';
import { 功法词池, 匹配, 抽取, 生成特效 } from './effects.mjs';
import { 是场景词条 } from '../noncombat/scenes.mjs';

const 品质表 = Object.keys(品质系数);
const 五行表 = ['金','木','水','火','土','混沌'];
export const 费用词 = ['消耗灵气','消耗气血','无消耗','燃寿','高消耗'];
const 档位 = list => ({ type: 'integer', minimum: 0, maximum: list.length - 1, description: list.map((x,i) => i+x).join('、') });
const 字段 = {
  L: 档位(大境界), Q: 档位(品质表),
  类型: { type: 'string', enum: 功法类型 }, 五行: { type: 'string', enum: 五行表 },
  倾向: { type: 'string', enum: 方向 },
  关键词: { type: 'array', items: { type: 'string' },
    description: '效果、条件或代价，如增伤、火灵根、降低命中。心法可选排毒效率、修炼速度、双修速度、双修分配比例、双修让利、夺灵效率、传功效率、参悟减难、参悟所得、研习效率、喂养效率或一项固定场景判定，如察觉判定。阵法可选聚灵。心法、阵法可选炼丹辅助、炼器辅助、制符辅助或医术辅助。简朴偏数值。主动默认耗灵气，可选消耗气血、燃寿、无消耗。高消耗限灵气、气血。' },
  适配对象: { type: 'string', description: '玩家或人物姓名，偏好擅长的技艺和已有联动。' },
  名称: { type: 'string' }, 描述: { type: 'string' },
};
export const 功法工具定义 = { type: 'function', function: {
  name: 'generate_art', description: '生成一门功法。只需L和Q，强度由程序结算。按成品叙述，学习另行处理。',
  parameters: { type: 'object', properties: 字段, required: ['L','Q'], additionalProperties: false },
} };

function 校验请求(input) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) throw new Error('请提供功法生成参数');
  for (const [k,v] of Object.entries(input)) {
    if (!Object.hasOwn(字段,k)) throw new Error('不接受功法参数「' + k + '」');
    const f = 字段[k];
    if (f.type === 'string' && (typeof v !== 'string' || !v.trim() || (f.enum && !f.enum.includes(v))))
      throw new Error('无效的功法参数 ' + k);
  }
  for (const k of ['L','Q']) if (!Number.isInteger(input[k]) || input[k] < 0 || input[k] > 字段[k].maximum)
    throw new Error(k + ' 取整数，' + 字段[k].description);
  return 校验功法关键词(input.关键词 ?? []);
}

export function 校验功法关键词(keys) {
  if (!Array.isArray(keys) || keys.some(k => typeof k !== 'string' || !k.trim() || /[0-9%％]/.test(k)))
    throw new Error('关键词只填写文字，强度由程序计算');
  return [...new Set(keys.map(规范功法词))];
}

export function 规范功法词(k) {
  const name = k.trim();
  if (['治疗','回复气血','恢复气血'].includes(name)) return '恢复气血';
  if (['回复灵气','恢复灵气'].includes(name)) return '恢复灵气';
  return 规范词(name);
}

const 无基础 = 类型 => ['幻术','辅助'].includes(类型);
const 技艺 = { 近身: '炼体', 咒法: '咒法', 御物: '御物', 神识: '神识', 幻术: '幻术', 阵法: '阵法' };
function 选择类型(input, 意图, 简朴, 费用, 环境, 随机) {
  const name = input.适配对象 === '玩家' ? 环境.玩家名 ?? '玩家' : input.适配对象;
  const skills = name && 环境.存档?.人物?.[name]?.技艺?.战斗类;
  const max = Math.max(熟练度倍率, ...Object.values(skills ?? {}));
  const 适合 = 功法类型.filter(t => (!input.类型 || t === input.类型)
    && (!费用.length || 主动类型.includes(t)) && (!简朴 || !无基础(t))
    && (!意图.指定代价 || 功法代价项(t).includes(意图.指定代价.参数)));
  if (!适合.length) throw new Error('功法类型与消耗、简朴或代价不兼容');
  const 根 = 提取灵根(意图.正面);
  const pools = 适合.map(t => ({ t, pool: 功法词池(t, 根, 意图.正面) }))
    .filter(x => !根 || x.pool.some(t => 匹配(t, 根)));
  if (!pools.length) throw new Error('该类功法没有可附灵根条件的词条');
  const scores = pools.map(({ t, pool }) => 意图.正面.filter(k => (t === '阵法' && k === '攻击范围') || pool.some(x => 匹配(x,k))).length);
  const best = Math.max(...scores);
  if (意图.正面.length && !best) throw new Error('没有匹配该关键词的功法效果');
  // 单独指定治疗等通用线索时沿用原有招式；明确阵法、擅长阵法或只有阵法能匹配时才优先布阵。
  const matched = pools.filter((_,i) => scores[i] === best);
  const ordinary = matched.filter(x=>x.t !== '阵法');
  const candidates = best && ordinary.length && !skills?.阵法 ? ordinary : matched;
  return 抽取(candidates, ({t,pool}) =>
    (1 + 4 * (skills?.[技艺[t]] ?? 0) / max) *
    (input.倾向 ? 1 + 4 * pool.filter(x => x.倾向 === input.倾向).length / pool.length : 1), 随机).t;
}

// 将基础份额按模板分配。小额预算集中在能落地的一项，余数不滚入别的预算池。
function 分派基础(术, 倍率, 占比, 随机) {
  const 标尺 = 功法标尺(术, 倍率);
  const fields = Object.keys(标尺);
  const 数值 = Object.fromEntries(fields.map(k => [k, 0]));
  if (术.类型 === '阵法') {
    for (const k of fields) 数值[k] = Math.floor(标尺[k] * 占比 / 2);
  } else {
    const options = fields.filter(k => Math.floor(标尺[k] * 占比) > 0);
    const main = options.includes('伤害') ? '伤害' : options[0];
    const rest = options.filter(k => k !== main);
    const side = rest.length && 随机() < 0.5 ? 抽取(rest, () => 1, 随机) : null;
    const split = side && 标尺[main] * 占比 >= 2 && 标尺[side] * 占比 >= 2;
    数值[main] = Math.floor(标尺[main] * 占比 * (split ? 0.5 : 1));
    if (split) 数值[side] = Math.floor(标尺[side] * 占比 / 2);
  }
  if (!数值.攻击范围) delete 数值.攻击范围;
  return 数值;
}

export function 生成功法(request, 环境 = {}) {
  const keys = 校验请求(request);
  const 随机 = () => {
    const x = (环境.随机 ?? Math.random)();
    if (!(x >= 0 && x < 1)) throw new Error('随机数超出范围');
    return x;
  };
  const { L, Q, 倾向, 适配对象 } = request;
  const 关联 = 读取联动(适配对象, 环境);
  const 费用 = keys.filter(k => 费用词.includes(k));
  const 简朴 = keys.includes('简朴');
  const 意图 = 分离代价(keys.filter(k => !费用.includes(k) && k !== '简朴'));
  const 生产=意图.正面.filter(k=>生产辅助项.includes(k));
  if (生产.length>1 || (生产.length && request.类型 && !['心法','阵法'].includes(request.类型)))
    throw Error('生产辅助仅限心法与阵法，每门只选一项');
  const 场景=意图.正面.filter(是场景词条);
  if (场景.length>1 || (场景.length && request.类型 && request.类型!=='心法'))
    throw Error('非战斗判定词条仅限心法，每门只选一个场景');
  if (request.类型 === '阵法') 意图.正面 = [...new Set(意图.正面.map(k => ['作用范围','范围','群体'].includes(k) ? '攻击范围' : k))];
  const 类型 = 选择类型(场景.length?{...request,类型:'心法'}:request, 意图, 简朴, 费用, 环境, 随机);
  const 境界 = 大境界[L], 品质 = 品质表[Q];
  const { 消耗, 倍率 } = 功法定价(类型, 境界, 费用, 随机);
  const 五行 = request.五行 ?? 提取灵根(意图.正面)?.slice(0, -2) ?? 五行表[Math.floor(随机() * 五行表.length)];
  // 文案单独取随机序列，固定同一组生成参数时，改名改描述不影响出招数值。
  let seed = Math.floor(随机() * 2 ** 32);
  const 文案随机 = () => (seed = (Math.imul(seed,1664525)+1013904223) >>> 0) / 2 ** 32;
  const 术 = { 类型, 大境界: 境界, 品质, 五行, ...(消耗 && { 消耗 }) };
  // 残卷在成书时只压缩一次基础和特效预算，不改变施术消耗或已有功法。
  const 完整度=环境.完整度??100;
  if(!Number.isInteger(完整度)||完整度<1||完整度>100) throw Error('无效的传本完整度');
  const 预算倍率=倍率*(完整度/100);
  const b = 预算({ 境界, 品质, 额外百分比: (预算倍率 - 1) * 100 });
  let 占比 = 无基础(类型) ? 0 : 简朴 ? 0.75 : 0.5;
  if(完整度<100&&占比){
    // 先给基础预算留出最小整数点。低阶心法等仍有余钱时，可用余下预算生成词条。
    const 各项=功法标尺(术,预算倍率),标尺=Object.values(各项);
    // 能保留一点伤害时，优先保留，避免因向下取整把炼气攻击术改成只有灵穿。
    const 最低=类型==='阵法'?2/Math.min(...标尺):1/(各项.伤害>=1?各项.伤害:Math.max(...标尺));
    if(最低>1) throw Error('残本预算不足以形成可用功法');
    占比=Math.max(占比,最低);
  }
  if (占比) {
    术.基础数值 = 分派基础(术, 预算倍率, 占比, 随机);
    if(完整度<100 && (!Object.values(术.基础数值).some(n=>n>0) || 类型==='阵法'&&Object.values(术.基础数值).some(n=>n<1)))
      throw Error('残本预算不足以形成可用功法');
  }
  const 特效 = b.总额 * (1 - 占比);
  const { 字段, 返还, 已用, ...info } = 特效===0&&!意图.正面.length&&完整度<100 ?
    {字段:{},返还:0,已用:0,词条:[],效果编号:[],未匹配:[],需外部提供:[]} : 生成特效(术, { ...b, 总额: 特效 }, 意图, 倾向, 关联, 随机, 环境.同类组合, { 无灵根: 环境.无灵根 });
  const 定义 = { ...术, ...字段 };
  const 文案 = 补全功法文案(定义, request, 倍率, 文案随机, 环境);
  const 功法 = 校验功法({ ...文案, ...定义 }, 环境.存档?.状态库);
  return { 功法, ...info, 预算: { 倍率, ...(完整度<100&&{完整度}), 基础数值: b.总额 * 占比, 特效, 返还, 特效已用: 已用, 总额: b.总额 + 返还 } };
}

// 每个批次维护自己的文案记录。换文案只替换名称和描述，保留手填的字段。
export function 创建功法生成器(环境 = {}) {
  const 批次 = { ...环境, 近期文案: (环境.近期文案 ?? []).slice(-48) };
  const 生成 = (request, { 同类组合 } = {}) => 生成功法(request, { ...批次, 同类组合 });
  生成.更换文案 = (成品, 指定 = {}) => {
    // 示例、收藏或外部成品可能不在当前批次的近期记录内。
    const { 名称, 描述 } = 成品.功法;
    批次.近期文案.push({ 名称, 描述 });
    if (批次.近期文案.length > 48) 批次.近期文案.shift();
    const 文案 = 补全功法文案(成品.功法, 指定, 成品.预算.倍率, 环境.文案随机 ?? Math.random, 批次);
    return { ...成品, 功法: { ...成品.功法, ...文案 } };
  };
  return 生成;
}

export function 功法回执({ 功法, 词条, 未匹配, 需外部提供 }) {
  const { 特殊效果, 代价, ...info } = 功法;
  return { ...info, 词条: 词条.map(x => x.描述),
    ...(未匹配.length && { 未匹配 }), ...(需外部提供.length && { 需外部提供 }) };
}

export function 登记功法(功法库, id, { 功法 }) {
  if (typeof id !== 'string' || !id.trim() || id in 功法库) throw new Error('功法ID无效或已存在');
  功法库[id] = structuredClone(校验功法(功法));
  return id;
}
