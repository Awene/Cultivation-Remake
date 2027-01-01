import { 大境界 } from '../balance/prices.mjs';
import { 功法预算不足 } from '../arts/effects.mjs';
import { 人物根基参数, 生成人物根基, 天资档位 } from '../character/talent.mjs';
import { 生成岁月 } from '../character/age.mjs';
import { 生产词条池 } from '../combat/items.mjs';
import { 生产技艺 } from '../character/biography.mjs';
import { 层级, 基数, 傀儡参数, 攻击技艺 } from '../combat/rules.mjs';
import { 单位集群 } from '../combat/companions.mjs';
import { 五行表, 分配五行精华, 精华总量 } from '../equipment/essence.mjs';
import { 境界标尺 } from '../growth/cultivation.mjs';
import { 五维 } from '../growth/curves.mjs';
import { 查原型 } from './catalog.mjs';
import { 伙伴文案, 技能文案 } from './flavor.mjs';
import { 品质表, 槽数, 新技能, 学习技能, 记录技能, 重算技能 } from './skills.mjs';

const 枚举 = list => ({type:'string',enum:list});
const 文本 = {type:'string',minLength:1};
const 关键词 = {type:'array',items:文本};
const 类别表 = ['灵兽','傀儡'];
const 战斗表 = Object.values(攻击技艺);
const 体型表 = ['微型','小型','中型','大型','巨型'];
const 公共 = {
  L:{...人物根基参数.L,description:'灵兽含小境界，傀儡只填整数大境界。'},
  Q:{type:'integer',minimum:0,maximum:4,description:'凡黄玄地天依次为0至4。'},
  原型:{...文本,description:'物种或机型，如剑灵、万魂幡、炼尸、千机剑匣。'},
  名称:{...文本,description:'生成时省略则自动取名。'},描述:文本,体型:枚举(体型表),五行:枚举(五行表),
  战斗倾向:{type:'array',items:枚举(战斗表),minItems:1,maxItems:2,uniqueItems:true},
  生产词条:{...枚举(生产词条池),description:'有生产特长时自动配一项，也可点名。独立于战斗关键词。'},
  生产特长:{...枚举(生产技艺),description:'灵兽和傀儡均可选一项，不占战斗技能槽。'},
};
const 生成字段 = {类别:枚举(类别表),...公共,关键词};
const 修改项 = {
  type:'object', properties:{槽位:{type:'integer',enum:[1,2]},功法ID:文本,关键词:{...关键词,minItems:1}},
  required:['槽位'],oneOf:[{required:['功法ID']},{required:['关键词']}],additionalProperties:false,
};
const 进化字段 = {目标:文本,主人:文本,...公共,技能改造:{type:'array',items:修改项,minItems:1,maxItems:2}};
const 工具 = (name,description,properties,required)=>({type:'function',function:{
  name,description,parameters:{type:'object',properties,required,additionalProperties:false},
}});
export const 生成伙伴工具定义 = 工具('generate_companion','生成单个灵兽或傀儡。魂群共用一套行动。',生成字段,['类别','L','Q']);
export const 进化伙伴工具定义 = 工具('evolve_companion','按名称查找目标，只填变化项。灵兽用功法ID学习，指定槽位替换。按关键词改造时由程序定价。',进化字段,['目标']);

function 检查(obj,fields) {
  if (!obj || typeof obj!=='object' || Array.isArray(obj)) throw new Error('需要提供参数对象');
  for (const [k,v] of Object.entries(obj)) {
    if (!Object.hasOwn(fields,k)) throw new Error('不接受参数 '+k);
    const f=fields[k];
    if (f.type==='string' && (typeof v!=='string' || !v.trim() || v!==v.trim() || v in Object.prototype)
      || f.enum && !f.enum.includes(v) || f.type==='integer' && (!Number.isInteger(v) || v<f.minimum || v>f.maximum)
      || f.type==='array' && (!Array.isArray(v) || v.length<f.minItems || v.length>f.maxItems
        || f.uniqueItems && new Set(v).size!==v.length || f.items.enum && v.some(x=>!f.items.enum.includes(x))))
      throw new Error('无效参数 '+k);
  }
}
function 取随机(随机=Math.random) {
  return ()=>{
    const r=随机();
    if (!Number.isFinite(r) || r<0 || r>=1) throw new Error('随机数越界');
    return r;
  };
}
function 检查类别(类别,L) {
  if (!类别表.includes(类别) || L===undefined) throw new Error('请填写类别和L');
  if (类别==='傀儡' && !Number.isInteger(L)) throw new Error('傀儡只取大境界');
}
const 境界 = L => ({大境界:大境界[Math.floor(L)],小境界:L===0?'凡人':['前期','中期','后期'][Math.round(L*10)%10/2]});
const 寿限 = (L,Q)=>Math.floor(境界标尺(境界(L)).寿命 * (1+Q/4));
const 野外表 = {灵兽:'野生灵兽',傀儡:'无主傀儡'};
const 元素 = 五行表.slice(0,5);

// 每次均从初始整数权重分配，按余数补齐。两项最高并列时留出余数给其余三项。
function 缩放(原值,L,Q) {
  const sum = 元素.reduce((s,k)=>s+原值[k],0);
  if (!sum) return {...原值};
  const total=精华总量(L,Q);
  const rank=元素.map(k=>({k,n:原值[k]*total/sum})).sort((a,b)=>b.n-a.n);
  const out=Object.fromEntries(rank.map(({k,n})=>[k,Math.floor(n)]));
  let left=total-Object.values(out).reduce((s,n)=>s+n,0);
  const tied=rank[0].n===rank[1].n;
  if (tied && left>=2 && rank[0].n%1>=0.5) {
    out[rank[0].k]++; out[rank[1].k]++; left-=2;
  }
  const rest=rank.slice(tied?2:0).sort((a,b)=>b.n%1-a.n%1);
  for (let i=0;i<left;i++) out[rest[i%rest.length].k]++;
  if (!tied && out[rank[0].k]<=out[rank[1].k]) {
    out[rank[0].k]++; out[rank[1].k]--;
  }
  return out;
}

function 生成部件(u,t,L,Q,随机,重分) {
  const data=u.成长;
  const make=(key,weights)=>{
    if (重分) data.精华[key]=分配五行精华({L,Q,五行:t.五行},weights,随机);
    return 缩放(data.精华[key],L,Q);
  };
  if (t.类别==='傀儡') {
    u.五行精华=make('机体',[3,3,2,2,2]);
    u.灵气容量=基数(L)+u.五行精华.水;
  } else {
    u.天然攻击={名称:t.攻,五行精华:make('攻击',[5,1,2,4,1])};
    u.天然防御={名称:t.防,五行精华:make('防御',[1,1,3,1,5])};
  }
}

// 先确定所有槽位的实际效果，再抽取文案，避免名称、重名次数影响战斗数值。
function 配招(u,t,L,Q,原库,随机,{替换=[],重算=false,换形=false,关键词=[],自动突破=false}={}) {
  const 新招=[], 模板=u.成长.技能, old=u.技能.map(id=>原库[id]);
  if (old.some(x=>!x)) throw new Error('技能引用的功法缺失');
  let 余词 = 关键词;
  const 未匹配 = [];
  for (let i=0;i<槽数(Q);i++) {
    const change=替换.find(x=>x.槽位===i+1);
    if (old[i] && !change && !重算) {
      if (换形) 新招.push({i,术:structuredClone(old[i]),文案:'换形'});
      continue;
    }
    const 其他 = old.filter((_,j)=>i!==j);
    let result;
    if (change?.功法ID) {
      if (t.类别!=='灵兽') throw new Error('傀儡通过关键词改装技能');
      result=学习技能(原库[change.功法ID],L,Q,其他);
    } else if (!old[i] || change) {
      const keys=change?.关键词 ?? 余词;
      result=新技能(t,L,Q,i+1,keys,其他,随机);
      if (change) 未匹配.push(...result.未匹配);
      else 余词=result.未匹配;
    } else {
      const 原模板=模板[i] ?? 记录技能(old[i]);
      try {
        result={模板:原模板,功法:重算技能(old[i],原模板,L,Q)};
      } catch(e) {
        // 少数固定组合因整数定价无法升阶。保留这一槽原招，下次大境界再尝试，不阻塞时钟。
        if(自动突破 && e instanceof 功法预算不足) continue;
        throw e;
      }
    }
    const 文案=change?.功法ID?'学习':(!old[i]||change)?'新招':换形?'换形':'成长';
    新招.push({i,术:result.功法,文案});
    模板[i]=result.模板;
    old[i]=result.功法;
  }
  return {新招,未匹配:[...new Set([...余词,...未匹配])]};
}

function 编入技能(name,u,t,原库,随机,{新招,未匹配}) {
  const 新库={};
  const 已有=u.技能.map(id=>原库[id]);
  const 近招=Object.values(原库).slice(-32);
  for (const {i,术,文案} of 新招) {
    if (文案!=='成长') {
      const 文字=技能文案(t,术,随机,[...已有,...近招]);
      if (文案==='新招') 术.名称=文字.名称;
      术.描述=文字.描述;
    }
    const base='伙伴/'+name+'/'+(i+1);
    let id=base;
    for (let n=2;Object.hasOwn(原库,id) || Object.hasOwn(新库,id);n++) id=base+'/'+n;
    u.技能[i]=id;
    已有[i]=新库[id]=术;
  }
  return {功法库:新库,未匹配};
}

export function 生成伙伴(请求,环境={}) {
  检查(请求,生成字段);
  const {类别,L,Q,生产特长,关键词=[]}=请求;
  检查类别(类别,L);
  if (Q===undefined) throw new Error('请填写Q');
  const 随机=取随机(环境.随机);
  const t=查原型(类别,请求.原型,随机);
  if (请求.战斗倾向 || 请求.五行 && 请求.五行!==t.五行) delete t.关键词;
  t.五行=请求.五行 ?? t.五行;
  t.技艺=请求.战斗倾向 ?? t.技艺;
  const 单位={
    数量:1,...(请求.生产词条 && {生产词条:请求.生产词条}),...(生产特长 && {生产特长}),品质:品质表[Q],体型:请求.体型 ?? t.体型,
    技能:[],成长:{原型:t.种族,五行:t.五行,精华:{},技能:[]},
    资源池:{[类别==='灵兽'?'气血损失':'结构损失']:0,灵气损失:0},
  };
  if (类别==='灵兽') {
    const 根基=生成人物根基({L,天资:天资档位[Q]},{随机});
    单位.成长.先天属性=根基.先天属性;
    const {寿元,修炼进度}=生成岁月(根基,随机);
    寿元.寿命=寿限(L,Q);
    Object.assign(单位,{种族:t.种族,特长:[...t.技艺],寿元,属性:根基.属性,
      修炼进度:{...境界(L),修炼进度:修炼进度.修炼进度}});
  } else {
    单位.大境界=大境界[L];
    单位.成长.战斗倾向=[...t.技艺];
  }
  生成部件(单位,t,L,Q,随机,true);
  const 原库=环境.存档?.功法库 ?? {};
  const 计划=配招(单位,t,Math.floor(L),Q,原库,随机,{关键词});
  const 文案=伙伴文案(t,L,Q,随机,环境.存档);
  const 名称=请求.名称 ?? 文案.名称;
  单位.描述=请求.描述 ?? 文案.描述;
  const 结果=编入技能(名称,单位,t,原库,随机,计划);
  // 放在战斗技能与外观之后抽取，手填生产词条不改变同编号的战斗结果。
  if (生产特长 && !单位.生产词条) 单位.生产词条=生产词条池[Math.floor(随机()*生产词条池.length)];
  单位集群(类别,单位,'预览');
  return {名称,类别,单位,...结果};
}

function 存放处(存档,类别,主人) {
  if (!主人) return [存档,野外表[类别]];
  if (!Object.hasOwn(存档.人物 ?? {},主人) || !存档.人物[主人]?.持有) throw new Error('找不到主人 '+主人);
  return [存档.人物[主人].持有,类别];
}

export function 登记伙伴(存档,{名称,类别,单位,功法库},{主人,所在地点}={}) {
  if (!主人 && !所在地点) throw new Error('请指定主人或所在地点');
  const [容器,表]=存放处(存档,类别,主人);
  if (Object.hasOwn(容器[表] ?? {},名称)) throw new Error('同名单位已存在');
  if (Object.keys(功法库).some(id=>Object.hasOwn(存档.功法库 ?? {},id))) throw new Error('功法ID已占用，请基于当前存档生成');
  const 副本=structuredClone(单位);
  if (!主人) 副本.所在地点=所在地点;
  Object.assign(存档.功法库 ??= {},structuredClone(功法库));
  (容器[表] ??= {})[名称]=副本;
  return 副本;
}

function 查目标(存档,{目标,主人},目标类别) {
  const list=[];
  for (const name of 主人 ? [主人] : [undefined,...Object.keys(存档.人物 ?? {})]) {
    if (name && !存档.人物?.[name]?.持有 && !主人) continue;
    for (const 类别 of 类别表) {
      if (目标类别 && 类别!==目标类别) continue;
      const [容器,k]=存放处(存档,类别,name);
      const 表=容器[k];
      if (表 && Object.hasOwn(表,目标)) list.push({类别,表,人物:存档.人物?.[name],持有者:name});
    }
  }
  if (list.length!==1) throw new Error(list.length?'目标重名，请指定主人':'找不到目标 '+目标);
  return list[0];
}

// 在副本完成技能定价和参战校验后一次提交。只替换持有表条目，保留其他单位的引用。
export function 进化伙伴(请求,{存档,随机:源,自动突破=false,目标类别}={}) {
  检查(请求,进化字段);
  if (!存档 || !请求.目标) throw new Error('进化需要存档和目标');
  const {目标,名称=目标,技能改造=[]}=请求;
  const {类别,表,人物,持有者}=查目标(存档,请求,自动突破?'灵兽':目标类别);
  const records = 存档.战况;
  if (持有者 ? Object.entries(records?.出战记录 ?? {}).some(([id,r])=>
    r.主人===持有者 && r.类别===类别 && (r.原名 ?? id)===目标)
    : Object.values(records?.遭遇记录 ?? {}).some(r=>r.来源==='野外' && r.类别===类别 && r.名称===目标))
    throw new Error('目标正在战况中，战后回写后才能进化');
  if (名称!==目标 && Object.hasOwn(表,名称)) throw new Error('新名称已占用');
  const u=structuredClone(表[目标]), 兽=类别==='灵兽';
  // 同一群只在共用境界随时间变化时整体重算。改招或改血脉仍需独立个体。
  if (自动突破 && !(兽 && 请求.L!==undefined && Object.keys(请求).every(k=>['主人','目标','L'].includes(k))))
    throw new Error('自动突破只可调整灵兽境界');
  if (u.数量!==1 && !自动突破) throw new Error('请先从集群中提取单个单位');
  const 旧L=兽?层级(u.修炼进度.大境界,u.修炼进度.小境界):层级(u.大境界);
  const 旧Q=品质表.indexOf(u.品质), L=请求.L ?? 旧L, Q=请求.Q ?? 旧Q;
  检查类别(类别,L);
  if (旧Q<0 || L<旧L || Q<旧Q) throw new Error('进化需保持或提升境界与品质');
  for (const x of 技能改造) {
    检查(x,修改项.properties);
    if (!x.槽位 || x.槽位>槽数(Q) || (x.关键词!==undefined)===(x.功法ID!==undefined))
      throw new Error('指定可用槽位，功法ID与改造关键词二选一');
  }
  if (new Set(技能改造.map(x=>x.槽位)).size!==技能改造.length) throw new Error('同一槽位不能重复替换');
  const 随机=取随机(源);
  u.技能 ??= [];
  u.成长 ??= {原型:u.种族 ?? 目标,五行:'混沌',精华:兽?
    {攻击:u.天然攻击.五行精华,防御:u.天然防御.五行精华}:{机体:u.五行精华},技能:u.技能.map(id=>记录技能(存档.功法库[id]))};
  const t=查原型(类别,请求.原型 ?? u.成长.原型,随机);
  if (!请求.原型 && 兽) {
    t.种族=u.种族;
    t.攻=u.天然攻击.名称;
    t.防=u.天然防御.名称;
  }
  t.五行=请求.五行 ?? u.成长.五行;
  t.技艺=请求.战斗倾向 ?? u.特长 ?? u.成长.战斗倾向 ?? t.技艺;
  const 改行=t.五行!==u.成长.五行,换形=t.种族!==u.成长.原型;
  Object.assign(u.成长,{原型:t.种族,五行:t.五行});
  const 改阶=L!==旧L || Q!==旧Q;
  const 旧结构=兽 ? 0 : 傀儡参数(u).结构上限;
  u.品质=品质表[Q];
  u.体型=请求.体型 ?? u.体型;
  if (请求.生产词条) u.生产词条=请求.生产词条;
  if (请求.生产特长) u.生产特长=请求.生产特长;
  if (请求.描述) u.描述=请求.描述;
  if (兽) {
    u.种族=t.种族;
    u.特长=[...t.技艺];
    if (L!==旧L) Object.assign(u.修炼进度,境界(L),{修炼进度:0});
    u.寿元.寿命+=寿限(L,Q)-寿限(旧L,旧Q);
    const 增益=Q-旧Q+Math.max(1,Math.floor(L))-Math.max(1,Math.floor(旧L));
    if (增益) for (const k of 五维) u.属性[k]+=增益;
  } else {
    u.大境界=大境界[L];
    u.成长.战斗倾向=[...t.技艺];
  }
  if (改阶 || 改行 || 请求.原型) 生成部件(u,t,L,Q,随机,改行);
  if (!兽) {
    const 上限=傀儡参数(u).结构上限;
    for (const pool of [u.资源池,...u.个体分布 ?? []]) {
      pool.结构损失=pool.结构损失===旧结构?上限:Math.min(pool.结构损失,上限);
      pool.灵气损失=Math.min(pool.灵气损失,u.灵气容量);
    }
  }
  const 原库=存档.功法库 ?? {};
  const 计划=配招(u,t,Math.floor(L),Q,原库,随机,
    {替换:技能改造,换形,自动突破,重算:旧Q!==Q || Math.floor(L)!==Math.floor(旧L)});
  if (换形 && !请求.描述) u.描述=伙伴文案(t,L,Q,随机,存档).描述;
  const 新增=编入技能(名称,u,t,原库,随机,计划);
  if (请求.生产特长 && !u.生产词条) u.生产词条=生产词条池[Math.floor(随机()*生产词条池.length)];
  单位集群(类别,u,'进化校验');
  Object.assign(存档.功法库 ??= {},新增.功法库);
  if (名称!==目标) {
    delete 表[目标];
    if (人物?.出战配置?.类别===类别 && 人物.出战配置.名称===目标) 人物.出战配置.名称=名称;
  }
  表[名称]=u;
  return {名称,类别,单位:u,...新增};
}
