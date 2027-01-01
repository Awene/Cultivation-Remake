import { 大境界, 品质系数 } from '../balance/prices.mjs';
import { 生成装备成品 } from '../equipment/generate.mjs';
import { 精华总量 } from '../equipment/essence.mjs';
import { 原装词条, 重算原装效果 } from '../effects/generate.mjs';
import { 适用装备 } from '../effects/catalog.mjs';
import { 研发判定, 成品精华 } from './production.mjs';
import { 取样 } from './names.mjs';

const 品质表=Object.keys(品质系数);
export const 改铸工序=['升阶','升品','重塑','重铸','精炼','改形','修复'];

export function 改铸方案(原件,实例,a,分析){
  const 有=k=>a.operations.includes(k);
  for(const [k,v] of [['升阶',a.realm],['升品',a.quality],['重铸',a.keywords],['改形',a.shape||a.subtype||a.subtypeName||a.name||a.description||a.attacks]]){
    if(v&&!有(k)) throw Error('请勾选'+k);
    if(!v&&有(k)&&['重铸','改形'].includes(k)) throw Error(k+'需指定目标效果或外观');
  }
  const 旧L=大境界.indexOf(原件.大境界),旧Q=品质表.indexOf(原件.品质);
  const 上限=分析.材料[0].Q;
  const L=有('升阶')?(a.realm?大境界.indexOf(a.realm):分析.L):旧L;
  const Q=有('升品')?(a.quality?品质表.indexOf(a.quality):上限):旧Q;
  if(旧L<0||旧Q<0) throw Error('原件缺少有效品阶');
  if(有('升阶')&&L<=旧L || 有('升品')&&Q<=旧Q) throw Error('升阶或升品目标必须高于原件');
  if(L>分析.L) throw Error('主材境界不足，至少需要'+大境界[L]);
  if(Q>上限) throw Error('主材至少需要'+品质表[Q]+'品或更高品质的素材');
  const 附加难度=(a.operations.length-1)*0.5+Math.max(0,L-旧L-1)+Math.max(0,Q-旧Q-1);
  const 判定=研发判定({...分析,Q,锁定品质:true,基础难度:分析.基础难度+附加难度});
  if(!判定.成功) throw Error('改铸能力不足，还差 '+(-判定.表现)+' 分');
  const 物={...原件,大境界:大境界[L],品质:品质表[Q]};
  const 晋升=L!==旧L||Q!==旧Q;
  if(有('精炼')){
    if(判定.额外百分比<=(物.制造加成??0)) throw Error('本次精炼最多达到 '+判定.额外百分比+'%，无法提高当前预算');
    物.制造加成=判定.额外百分比;
  }
  if(有('重塑')||晋升){
    const 比例=[...'木火土金水'].map(k=>原件.五行精华?.[k]??0);
    if(!有('重塑')&&!比例.some(Boolean)) throw Error('原件缺少五行，请同时重塑');
    物.五行精华=成品精华(有('重塑')?分析.材料:[{比例,权重:1}],精华总量(L,Q));
  }
  const 改型=a.shape||(a.subtype&&a.subtype!==原件.子类);
  const 改动作=a.attacks!==undefined;
  const 动作=a.attacks??原件.攻击动作??{};
  if(改动作&&物.类型==='饰品'&&Object.keys(动作).length) throw Error('饰品没有攻击动作');
  const 重算=晋升||有('精炼');
  const 旧条=重算||有('重铸')||改型||改动作?原装词条(原件):[];
  if(有('重铸')||改型){
    const 关键词=a.keywords?.map(k=>k==='冰冻'?'冻结':k).sort();
    const 随机=取样([a.materialIds,L,Q,物.类型,a.subtype??物.子类,关键词]);
    const 装备=生成装备成品({L,Q,位置:物.类型,子类:a.subtype??物.子类,关键词,
      攻击动作:动作},
      {随机,制造精华:物.五行精华,额外百分比:物.制造加成??0,灵炉加成:物.灵炉加成,描述分类:a.shape});
    if(改型) for(const k of ['子类','名称','描述']) 物[k]=装备[k];
    if(有('重铸')){
      for(const k of ['效果','触发效果','代价']){
        delete 物[k];
        if(装备[k]) 物[k]=装备[k];
      }
    }
  }
  if(改动作){
    if(Object.keys(动作).length) 物.攻击动作={...动作};
    else delete 物.攻击动作;
  }
  if(!有('重铸')){
    if(旧条.some(t=>!适用装备(t,物.类型,!!物.攻击动作))) throw Error('新器型无法使用原词条，请同时重铸');
    if(重算&&旧条.length) 重算原装效果(物,旧条);
    if(有('精炼')&&!旧条.length) throw Error('没有可精炼的词条');
  }
  // 名称不改变器型模板。显式改回标准模板时移除自定称呼，未改器型则保留。
  if(a.subtypeName) 物.器型名=a.subtypeName;
  else if(a.subtype) delete 物.器型名;
  if(a.name) 物.名称=a.name;
  if(a.description) 物.描述=a.description;
  const 完整度=有('修复')?100:实例.完整度;
  return {物,完整度,表现:判定.表现,附加难度,分钟:60+15*(a.operations.length-1)};
}
