import { 衣橱 } from '../character/wardrobe.mjs';
import { 款式范围 } from '../character/traits.mjs';
import { 外形, 穿戴外形, 特有外形 } from './appearances.mjs';
import { 子类模板 } from './types.mjs';

// 描述分类是宿主的外观约束，独立于决定数值的装备子类。
const 分类表 = new Map();
for (const [子类, 列表] of Object.entries(外形)) {
  for (const 行 of 列表) 分类表.set(行[0], { 位置:子类模板[子类].默认, 子类, 行 });
}
for (const [键, 列表] of Object.entries({ ...穿戴外形, ...特有外形 })) {
  const [位置, 子类] = 键.split('/');
  for (const 行 of 列表) 分类表.set(行[0], { 位置, 子类, 行 });
}
for (const [位置, 款式] of Object.entries(衣橱)) {
  for (const 款 of 款式) {
    if (!分类表.get(款.分类)?.衣物) 分类表.set(款.分类, { 位置, 衣物:[] });
    分类表.get(款.分类).衣物.push(款);
  }
}

export function 可穿(款, 范围) {
  return 范围 === '不限' || 款.适用 === '通用' || 款.适用 === 范围;
}

function 默认子类({ 风格, 分类 }, 位置) {
  if (位置==='饰品') return 分类==='耳坠' ? '耳饰' : '佩饰';
  if (['内衣', '袜装'].includes(位置)) return '常服';
  if (['重甲','甲裙','战靴','战盔'].includes(分类)) return '重甲';
  if (['轻甲','战裙'].includes(分类)) return '轻甲';
  return ['道门','仙逸','华贵','舞姬'].includes(风格) ? '法衣' : '常服';
}

export function 限定外观(请求, 环境, 随机) {
  const { 描述分类, 存档, 玩家名, 穿戴者 } = 环境;
  if (描述分类 === undefined) return;
  const 分类 = 描述分类 === '琴' ? '古琴' : 描述分类 === '笛子' ? '竹笛' : 描述分类 === '环' ? '飞环' : 描述分类;
  const 条目 = 分类表.get(分类);
  if (!条目) throw new Error('未知描述分类「' + 描述分类 + '」');
  const { 位置, 子类, 行, 衣物 } = 条目;
  if (请求.位置 && 请求.位置 !== 位置) throw new Error(请求.位置 + '不适用描述分类「' + 描述分类 + '」');
  if (子类 && 请求.子类 && 请求.子类 !== 子类) throw new Error(请求.子类 + '不适用描述分类「' + 描述分类 + '」');
  const 对象名 = 请求.适配对象 === '玩家' ? 玩家名 ?? '玩家' : 请求.适配对象;
  const 人物 = 穿戴者 ?? 存档?.人物?.[对象名];
  const 范围 = 环境.初装?.适用 ?? (人物 ? 款式范围(人物.体质,人物.生平) : '不限');
  if (行) {
    if (分类 === '刃跟鞋' && !['不限','女款'].includes(范围)) throw new Error('该人物没有可用的' + 分类);
    return { 位置, 子类, 行 };
  }
  let 候选 = 衣物.filter(x=>可穿(x,范围));
  if (!候选.length) throw new Error('该人物没有可用的' + 分类);
  const 计划 = 环境.衣样?.衣物[位置];
  const 风格 = 环境.衣样?.风格;
  if (计划?.可用) 候选=候选.filter(x=>计划.可用.includes(x.名称));
  if (!候选.length) throw Error('初装款式不匹配 '+分类);
  if (候选.length > 1 && 计划?.避开) 候选 = 候选.filter(x=>x.名称!==计划.避开);
  if (位置==='上装' && 候选.some(x=>x.风格===风格)) 候选 = 候选.filter(x=>x.风格===风格);
  const 权重 = x=>x.风格===风格 ? 5 : 1;
  // 试穿切换 L、Q 时沿用同一次抽样。普通批次尽量避开已展示过的单品。
  if (!计划 && 环境.近期文案) {
    const 历史 = 环境.近期文案.map(x=>x.原款);
    const 最早 = Math.min(...候选.map(x=>历史.lastIndexOf(x.名称)));
    候选 = 候选.filter(x=>历史.lastIndexOf(x.名称)===最早);
  }
  function 选款() {
    let r = (计划?.取样 ?? 随机()) * 候选.reduce((n,x)=>n+权重(x),0);
    return 候选.find(x=>(r-=权重(x))<0) ?? 候选.at(-1);
  }
  // 已指定数值模板时，把外观抽样放到数值结算之后。
  if (请求.子类) return { 位置, 选款 };
  const 款 = 选款();
  return { 位置, 子类:默认子类(款,位置), 款 };
}

export function 文案档(L,Q) {
  if (L === 0 || (L === 1 && Q < 2)) return 0;
  return L + Q >= 6 ? 2 : 1;
}
