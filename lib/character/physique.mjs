import { 大境界, 预算, 报价, 兑换 } from '../balance/prices.mjs';
import { 模板 } from '../effects/catalog.mjs';

// 仅取人体能直接结算的常驻词条。编号后只配题名用字。
// 首项定意象，副项只为两字短名选修饰语。
const 题名 = {
  P01:'破军 摧锋 斩岳 横戈 白虹 苍龙破阵 天罡伏魔 破军七杀',
  P07:'逐电 奔雷 长风 乘云 缩地 九天罡风 紫电流光 御风踏月',
  P08:'洞微 烛照 观澜 照影 天眼 星罗法眼 照夜明瞳 破妄金睛',
  P09:'流风 惊鸿 飞絮 无影 游烟 踏雪无痕 水月分光 浮光掠影',
  P18:'惊雷 裂霄 鸣霆 崩云 震岳 九霄雷鸣 龙吟虎啸 迅雷裂空',
  P19:'金刚 磐石 玉骨 玄甲 镇岳 铜筋铁骨 龙象镇岳 琉璃玉骨',
  P25:'明心 澄神 静照 空明 无垢 冰心照雪 七窍玲珑 清净琉璃',
  P29:'归元 周天 回澜 绵息 回元 绵延不息 百脉归一 九转回元',
  P43:'纳气 聚霞 通玄 清泉 玉髓 百川归海 先天一炁 五气朝元',
  P45:'和合 并蒂 鸾凤 连理 同心 阴阳交泰 龙凤和鸣 日月同辉',
  P46:'采真 盈月 藏精 含章 守一 抱元守真 玄牝藏真 玉壶凝露',
  P52:'知微 见悟 慧心 通明 知新 闻一知十 入微通玄 七窍通明',
  P47:'吞星 噬元 摄灵 吸星 归墟 鲸吞沧海 玄渊纳川 饕餮吞天',
};
const 修饰 = {
  P01:'天罡', P07:'九霄', P08:'太微', P09:'无相', P18:'紫电', P19:'玄天',
  P25:'太清', P29:'混元', P43:'先天', P45:'两仪', P46:'太阴', P47:'太虚', P52:'洞真',
};
const 词池 = 模板.filter(t => t.触发 === '常驻' && Object.hasOwn(题名,t.编号));
const 档位 = ['凡体', '灵体', '道体', '仙体'];
// 沿用炼气命中 +1 占凡品总预算的比例，固定追加 50%。按当前大境界兑换，
// 避免按当境命中价反推预算抵消成长，也不在上次的效果值上累乘。
const 基准 = 预算({境界:'炼气', 品质:'凡'});
const 单条占比 = 报价(基准,'P08',1) / 基准.总额;
const 分境词表 = new Map(大境界.map(境界 => {
  const b = 预算({境界, 品质:'凡', 额外百分比:50});
  const 表 = 词池.map(t => {
    const item = {};
    t.写入(item, 兑换(b,t.编号,b.总额 * 单条占比).数值);
    const [[字段,数值]] = Object.entries(item.效果);
    return Object.freeze({编号:t.编号, 名称:t.名称, 字段, 数值});
  });
  return [境界,Object.freeze(表)];
}));

export function 体质词条(境界) {
  const 表 = 分境词表.get(境界);
  if (!表) throw Error('未知体质境界');
  return 表;
}

// 仅更新持有的数值词条。名称、顺序、叙述效果及元阴元阳均随原身保留。
export function 重算体质(体质,境界) {
  if (!体质?.效果) return;
  const 变化 = {};
  const 表 = 体质词条(境界);
  for (const 字段 of Object.keys(体质.效果)) {
    const 词 = 表.find(t => t.字段 === 字段);
    if (!词 || 词.数值 === 体质.效果[字段]) continue;
    变化[字段] = [体质.效果[字段],词.数值];
    体质.效果[字段] = 词.数值;
  }
  if (Object.keys(变化).length) return 变化;
}

export const 体质参数 = {
  type:'object', additionalProperties:false, required:['品阶'],
  description:'凡体、灵体、道体、仙体依次有 0、1、2、3 条常驻效果，强度随大境界调整。按剧情选填名称和关键词，余位随机。',
  properties:{
    品阶:{type:'string',enum:档位},
    名称:{type:'string',minLength:1,maxLength:16},
    关键词:{type:'array',uniqueItems:true,maxItems:3,items:{type:'string',enum:词池.map(t=>t.名称)}},
  },
};

export function 生成体质(方案, 随机 = Math.random, 境界 = '炼气') {
  if (!方案 || typeof 方案 !== 'object' || Array.isArray(方案) ||
      Object.keys(方案).some(k=>!Object.hasOwn(体质参数.properties,k)))
    throw Error('体质只接受品阶、名称和关键词');
  const {品阶,名称,关键词=[]} = 方案;
  const 数量 = 档位.indexOf(品阶);
  if (数量 < 0) throw Error('请指定体质品阶');
  if (名称 !== undefined && (typeof 名称 !== 'string' || !/^[\p{Script=Han}·]{1,16}$/u.test(名称) || !/\p{Script=Han}/u.test(名称)))
    throw Error('体质名称限 1～16 个汉字，可含间隔号');
  if (!Array.isArray(关键词) || 关键词.length > 数量 || new Set(关键词).size !== 关键词.length)
    throw Error(品阶+'最多指定 '+数量+' 个不同体质关键词');
  const 抽取 = 列表=>{
    const r = 随机();
    if (!Number.isFinite(r) || r<0 || r>=1) throw Error('体质随机源须返回 [0,1) 内的数');
    return 列表.splice(Math.floor(r*列表.length),1)[0];
  };
  const 剩余 = [...体质词条(境界)];
  const 选中 = Array.from(关键词,k=>{
    const i = 剩余.findIndex(t=>t.名称===k);
    if (i<0) throw Error('请从体质常驻词条中选择关键词');
    return 剩余.splice(i,1)[0];
  });
  while (选中.length < 数量) 选中.push(抽取(剩余));
  function 拟名(){
    if (!数量) return '凡骨';
    const 根 = 抽取(题名[选中[0].编号].split(' '));
    if (根.length===2 && 数量>1) {
      const 前 = 修饰[选中[数量-1].编号];
      if (![...前].some(c=>根.includes(c))) return 前+根+品阶;
    }
    return 根+品阶;
  }
  const 体质 = {品阶,名称:名称 ?? 拟名()};
  if (数量) 体质.效果 = Object.fromEntries(选中.map(t => [t.字段,t.数值]));
  return 体质;
}

// 只给规划与回执看。元阴元阳保留在人物档中。
export function 体质读数({品阶,名称,效果}) {
  return {品阶,名称,...(效果 && {效果:{...效果}})};
}

function 体质标题({名称,品阶}) {
  return 名称.endsWith(品阶) ? 名称 : 名称+'（'+品阶+'）';
}

export function 体质说明({品阶,名称,效果}) {
  const 标题 = 体质标题({名称,品阶});
  return [标题,...Object.entries(效果??{}).map(([k,v])=>k+v)].join(' · ');
}

export function 体质表现({名称,品阶,效果}) {
  const 变化 = Object.entries(效果??{}).map(([k,v])=>k+(v.startsWith('-')?'降低':'提高'));
  return [体质标题({名称,品阶}),...变化].join('，');
}
