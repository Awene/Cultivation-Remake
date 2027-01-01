import { 生成伙伴, 登记伙伴, 进化伙伴, 生成伙伴工具定义 } from '../generate.mjs';
import { 原型库 } from '../catalog.mjs';
import { 化形灵兽, 化形许可 } from '../transform.mjs';
import { 品质表 } from '../skills.mjs';
import { 读数, 层级, 主五行 } from '../../combat/rules.mjs';
import { 单位集群 } from '../../combat/companions.mjs';
import { 建立功法索引, 校验功法, 主动类型, 阵法维持费 } from '../../combat/arts.mjs';
import { 境界历程 } from '../../growth/cultivation.mjs';
import { 生成功法 } from '../../arts/generate.mjs';
import { 功法词池 } from '../../arts/effects.mjs';
import { 负面表 } from '../../effects/drawbacks.mjs';
import { 代价描述 } from '../../effects/wording.mjs';

export { 原型库, 品质表 };
export const 字段=生成伙伴工具定义.function.parameters.properties;
export const 境界项=境界历程.map(({大境界,小境界})=>[层级(大境界,小境界),大境界+(大境界==='凡人'?'':小境界)]);
export function 境界名(L,兽) {
  const name=境界项.find(([n])=>n===L)[1];
  return 兽?name:name.replace(/前期$/,'');
}
export const 词组=text=>[...new Set(text.trim().split(/[、，,；;\s]+/).filter(Boolean))];
export const 初始={
  灵兽:{编号:77,请求:{类别:'灵兽',原型:'青丘狐',L:2.2,Q:3}},
  傀儡:{编号:42,请求:{类别:'傀儡',原型:'千机剑匣',L:2,Q:3}},
};
function random(seed) {
  if (!Number.isInteger(seed) || seed<0 || seed>0xffffffff) throw Error('抽样编号须为 0 至 4294967295 的整数');
  return ()=>(seed=(Math.imul(seed,1664525)+1013904223)>>>0)/2**32;
}

// 试学用的原书只在选中时加入当前样本。和正式生成一样，技能槽引用独立的功法 ID。
export function 示例功法() {
  return [
    ['回春术','辅助','木','治疗',1], ['赤炎诀','咒法','火','灼烧',1,3], ['裂风爪','近身','金','流血',1,3],
    ['玄甲诀','护体','土','减伤',0], ['镜花引','幻术','水','迷惑',0],
    ['清泉诀','辅助','水','护盾',1], ['惊魂刺','神识','金','封灵',1,3],
  ].map(([名称,类型,五行,word,L,Q=0])=>生成功法({名称,L,Q,类型,五行,关键词:[word]},{随机:()=>0.4}).功法);
}

export function 读取功法(text) {
  const x=JSON.parse(text);
  return 校验功法(x?.成品?.功法 ?? x?.功法 ?? x);
}

export function 创建样本(请求,编号) {
  const 存档={人物:{顾青:{持有:{}}},功法库:{}};
  const r=生成伙伴(请求,{存档,随机:random(编号)});
  登记伙伴(存档,r,{主人:'顾青'});
  return 整理(存档,r,{生成入参:structuredClone(请求),抽样编号:编号,操作:[]});
}

export function 试化形(s) {
  if(!s.兽)throw Error('仅灵兽可以化形');
  const 存档=structuredClone(s.存档);
  const result=化形灵兽({主人:'顾青',目标:s.名称,姓名:s.名称==='顾青'?'顾青·化形':s.名称},
    {存档,随机:random(s.记录.抽样编号)});
  return {人物:result.人物,功法库:Object.fromEntries(result.人物.持有.功法.map(k=>[k,存档.功法库[k]]))};
}
export const 化形条件=s=>s.兽?化形许可(s.单位):null;

export function 试改(s,变更,编号,原书) {
  const 存档=structuredClone(s.存档);
  const 请求={...变更,目标:s.名称};
  if(原书) {
    const id='试学/'+(s.记录.操作.length+1);
    if(s.类别!=='灵兽'||请求.技能改造?.length!==1) throw Error('请选择一个灵兽技能槽');
    存档.功法库[id]=校验功法(structuredClone(原书));
    请求.技能改造=[{槽位:请求.技能改造[0].槽位,功法ID:id}];
  }
  const r=进化伙伴(请求,{存档,随机:random(编号)});
  const step={请求,编号,...(原书?{原书}:{} )};
  return 整理(存档,r,{...s.记录,操作:[...s.记录.操作,step]});
}

export function 导出样本(s) {
  const {名称,类别,单位,记录,存档}=s;
  return {...记录,名称,类别,单位,功法库:存档.功法库};
}

// 仅读取请求及随机种子回放，每步都通过正式接口校验。
export function 复现(text) {
  const {生成入参,抽样编号,操作}=JSON.parse(text);
  if(!生成入参 || !Array.isArray(操作) || 操作.length>100) throw Error('请选择本页导出的样本，最多回放 100 步');
  let s=创建样本(生成入参,抽样编号);
  for(const {请求,编号,原书} of 操作) s=试改(s,请求,编号,原书);
  return s;
}

// 用成品效果里的实际数值配合组件原文，避免界面自行计算预算或把触发代码展示给玩家。
function 强度(a,b,x) {
  if(a===b) return;
  if(typeof a==='number') return x;
  if(typeof a==='string') return Number(x.match(/\d+(?:\.\d+)?/)[0]);
  for(const k of Object.keys(a)){
    const n=强度(a[k],b[k],x[k]);
    if(n!==undefined) return n;
  }
}
function 招式(术,模板,id) {
  const pool=功法词池(术.类型);
  const 词条=模板.组件.map((名称,i)=>{
    const t=pool.find(t=>t.名称===名称);
    const n=强度(t.生成(1).效果,t.生成(2).效果,术.特殊效果[i]) ?? 1;
    return t.生成(n).描述;
  });
  let 代价;
  if(术.代价){
    const {编号}=负面表.find(t=>t.参数===术.代价.参数);
    const prefix=术.类型==='阵法'?'阵法运转期间，所有维持者':!主动类型.includes(术.类型)?'运转期间，':编号==='P19'?'施术后至下次行动结束，':'本招';
    代价=代价描述({编号,代价值:术.代价.数值}).replace('佩戴期间，',prefix);
  }
  const 耗费=术.类型==='阵法'?'每轮 '+阵法维持费(术)+' 灵气':!主动类型.includes(术.类型)?'被动运转':术.消耗?.replace(': ',' ') ?? '无消耗';
  return {id,术,词条,代价,耗费};
}

function 整理(存档,r,记录) {
  const {类别,名称,未匹配}=r, 单位=存档.人物.顾青.持有[类别][名称];
  return {记录,存档,名称,未匹配,...伙伴读数(类别,单位,存档.功法库)};
}

export function 伙伴读数(类别,单位,功法库) {
  const 兽=类别==='灵兽';
  const {人物模板,参战模板,资源池}=单位集群(类别,单位,'甲');
  const p={...人物模板,资源池:{...资源池,常规状态:[],战斗状态:[]}};
  const 已学=建立功法索引({人物:{甲:p},参战:{甲:参战模板},功法库}).get('甲');
  const v=读数(p,参战模板,已学,{});
  const 技能=单位.技能.map((id,i)=>招式(已学.get(id),单位.成长.技能[i],id));
  const 部件=(兽?[单位.天然攻击,单位.天然防御]:[{名称:'机体',五行精华:单位.五行精华}]).map(x=>({
    ...x,五行:主五行(x.五行精华),总量:Object.values(x.五行精华).reduce((a,b)=>a+b,0)
  }));
  const L=v.L,Q=品质表.indexOf(单位.品质),境界=境界名(L,兽);
  const 属性=兽?单位.属性:p.属性;
  const 数值={[兽?'气血上限':'结构上限']:v.气血上限,[兽?'灵气上限':'灵气容量']:v.灵气上限,遁速:v.遁速,
    ...(兽?{寿命:单位.寿元.寿命}:{}),...属性,...v.技艺};
  return {类别,单位,兽,L,Q,境界,属性,数值,技能,部件,v};
}
