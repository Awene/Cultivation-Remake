import { 攻击技艺 } from '../combat/rules.mjs';
import { 生成人物根基, 人物根基参数 } from './talent.mjs';
import { 初见年貌, 初见衣款 } from './presentation.mjs';
import { 生成岁月 } from './age.mjs';
import { 实力档位, 生产技艺, 初始生平, 生成资历, 反推生平, 分配实力 } from './biography.mjs';
import { 计划伙伴, 加入伙伴, 补充技艺, 随行经历, 随机伙伴职业 } from './companions.mjs';
import { 初始行装 } from './loadout.mjs';
import { 校验功法关键词 } from '../arts/generate.mjs';

// 衣样与单件预算只由宿主配置。
const 字段 = {
  姓名: { type: 'string', minLength: 1 },
  ...人物根基参数,
  同阶实力: { type:'string', enum:实力档位, description:'生平修正前的整队实力，含出战伙伴。致命仅限指定强敌。' },
  生产倾向: { type:'array', items:{ type:'string', enum:生产技艺 }, uniqueItems:true },
  战斗倾向: { type: 'array', items: { type: 'string', enum: Object.values(攻击技艺) }, uniqueItems: true },
  关键词: { type:'array', items:{ type:'string' }, description:'功法效果，如灼烧、引爆。可分配到多门，省略时自动搭配。' },
  生平: { type: 'array', items: { type: 'string' }, description:'经历短语，如家道中落、驯兽师、机关师、魂幡修士、驭鬼师、炼尸师、生产灵兽、独行。省略随机，空数组留空。' },
};
export const 人物工具定义 = { type: 'function', function: {
  name: 'generate_character',
  description: '生成新人物。技艺倾向越靠前越精通，乔装写入生平。已有角色按 ID 读取。',
  parameters: { type: 'object', properties: 字段, required: ['姓名', 'L'], additionalProperties: false },
} };

export function 生成人物(请求, 环境 = {}) {
  if (!请求 || typeof 请求.姓名 !== 'string' || !请求.姓名.trim()) throw new Error('请提供人物姓名');
  for (const key of Object.keys(请求))
    if (!Object.hasOwn(字段, key)) throw new Error('人物生成不接受字段「' + key + '」');
  const { 姓名, 同阶实力, 战斗倾向 = [], 生产倾向 = [], 生平 = [], 关键词 = [], ...参数 } = 请求;
  const 功法词 = 校验功法关键词(关键词);
  if (同阶实力 !== undefined && !实力档位.includes(同阶实力)) throw new Error('未知同阶实力');
  for (const [键,列表] of Object.entries({ 战斗倾向,生产倾向 })) {
    if (!Array.isArray(列表) || new Set(列表).size !== 列表.length ||
      列表.some(x => !字段[键].items.enum.includes(x))) throw new Error(键 + '应为不重复的对应技艺');
  }
  if (!Array.isArray(生平) || 生平.some(x => typeof x !== 'string' || !x.trim())) throw new Error('生平应为文字数组');
  let 首骰;
  const 随机 = () => {
    const n = (环境.随机 ?? Math.random)();
    if (!Number.isFinite(n) || n < 0 || n >= 1) throw new RangeError('随机源应返回 [0, 1) 之间的数');
    首骰 ??= n;
    return n;
  };
  const 经历 = 初始生平(请求.生平, 请求.L, 随机);
  const 职业 = 随机伙伴职业(请求,首骰);
  if (职业) 经历.push(职业);
  if (经历.includes('男扮女装') && 经历.includes('女扮男装')) throw new Error('请指定一种乔装方式');
  const { 已洗髓, ...根基 } = 生成人物根基(参数, { 随机, 曾经洗髓:经历.includes('曾经洗髓') });
  // 开局页已校验并重算根基。保留突破加点，在推演年龄、资历与功法之前使用玩家所选值。
  // 仅从宿主环境接收，人物生成工具的请求字段不变。
  if (环境.自选根基) {
    const {先天属性,体质,灵根}=structuredClone(环境.自选根基);
    for (const k of Object.keys(根基.先天属性)) 根基.属性[k]+=先天属性[k]-根基.先天属性[k];
    const {元阴,元阳}=根基.体质;
    Object.assign(根基,{先天属性,灵根,体质:{...体质,元阴,元阳}});
  }
  const 人物 = { 姓名, 生平:经历, ...根基 };
  const 资历 = 生成资历(人物, 补充技艺(请求,经历), 随机);
  const 计划 = 计划伙伴(人物,请求.L,资历,首骰);
  if(计划.占档) Object.assign(资历,分配实力(人物,请求.L,资历,计划.占档));
  // 随行选项不应改变空生平的瓶颈抽样和年龄。
  const { 寿元, 剩余寿命, 修炼进度, 推断, 修炼占比 } = 生成岁月({...人物,生平:经历.filter(k=>!随行经历([k]))}, 随机, 环境.初见?.凡龄);
  if (修炼占比!==undefined) 人物.日常修炼占比=修炼占比;
  if (已洗髓) 修炼进度.已洗髓 = true;
  Object.assign(人物, { 寿元, 修炼进度, 战斗倾向:资历.战斗, 生产倾向:资历.生产, 技艺:资历.技艺, 同阶实力:资历.同阶实力 });
  if (环境.初见) {
    寿元.外观年龄=初见年貌(寿元,环境.初见);
    if (环境.初见.年貌==='鹤发童颜') 人物.外貌='鹤发童颜';
    环境={...环境,初装:初见衣款(环境.初见,人物)};
  }
  const 行装 = 初始行装(人物, 资历, { ...环境, 随机 }, 功法词);
  const 伙伴搭配 = 加入伙伴(人物,行装,计划,环境.人物ID ?? 姓名);
  if (请求.生平 === undefined) 人物.生平 = 反推生平(人物, 请求.L, 推断);
  return { 人物, 剩余寿命, ...行装, 基准实力:资历.基准, 主人档:资历.主人档, 伙伴搭配, 配装档:资历.配装档 };
}
