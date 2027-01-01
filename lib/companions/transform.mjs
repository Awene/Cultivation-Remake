import { 大境界, 品质系数 } from '../balance/prices.mjs';
import { 生成人物根基, 天资档位 } from '../character/talent.mjs';
import { 生产技艺 } from '../character/biography.mjs';
import { 技艺基数, 技艺参考 } from '../growth/scales.mjs';
import { 读数, 层级 } from '../combat/rules.mjs';
import { 建立功法索引 } from '../combat/arts.mjs';
import { 单位集群, 取独立单位 } from '../combat/companions.mjs';
import { 展开集群, 汇总集群 } from '../combat/groups.mjs';
import { 原型库 } from './catalog.mjs';
import { 推进灵兽时间 } from './growth.mjs';

const 文本={type:'string',minLength:1};
const 字段={目标:文本,主人:文本,姓名:文本,序号:{type:'integer',minimum:1}};
export const 化形工具定义={type:'function',function:{
  name:'transform_companion', description:'把已达境界的灵兽永久化为人物。重名时指定主人，集群可选一员，姓名默认沿用原名。',
  parameters:{type:'object',properties:字段,required:['目标'],additionalProperties:false},
}};

export function 化形许可(u) {
  const Q=Object.keys(品质系数).indexOf(u.品质);
  if(Q<0 || !u.修炼进度) throw Error('化形需要有品质和修炼进度的灵兽');
  const L=层级(u.修炼进度.大境界,u.修炼进度.小境界);
  return {允许:Math.floor(L)>=6-Q,最低境界:大境界[6-Q],L,Q};
}
function 族类(原身) {
  const t=原型库.find(x=>x.类别==='灵兽' && (x.形===原身 || x.名.includes(原身)))?.形;
  if(['剑灵','器灵'].includes(t))return '物化生灵';
  if(['灵植','草木精怪'].includes(t))return '灵族';
  if(['鬼魂','魂群'].includes(t))return '冥族';
  return '妖族';
}

// 以战况中的实际实例为准。持有表和野外表在战斗结束之前还未回写伤势。
function 定位(save,{目标,主人}) {
  const state=save.战况;
  const matches=[];
  for(const [name,p] of Object.entries(save.人物??{})) {
    if(主人 && name!==主人)continue;
    const table=p.持有?.灵兽;
    if(!Object.hasOwn(table??{},目标))continue;
    const id=Object.keys(state?.出战记录??{}).find(k=>{
      const r=state.出战记录[k];
      return r.主人===name && r.类别==='灵兽' && (r.原名??k)===目标;
    });
    matches.push({table,u:table[目标],id,owner:name});
  }
  if(!主人) {
    const seen=Object.entries(state?.遭遇记录??{}).filter(([,r])=>r.类别==='灵兽' && r.名称===目标);
    const table=save.野生灵兽;
    if(Object.hasOwn(table??{},目标)) matches.push({table,u:table[目标],id:seen.find(([,r])=>r.来源==='野外')?.[0]});
    for(const [id,r] of seen)if(r.来源==='临时') {
      const group=state.集群?.[id];
      matches.push({id,u:{...r.单位,数量:group?.数量??1,资源池:{气血损失:0,灵气损失:0}}});
    }
  }
  if(matches.length!==1)throw Error(matches.length?'灵兽重名，请指定主人':'找不到灵兽 '+目标);
  return matches[0];
}

// 出战只取持有群的第一只，但整群都暂停成长。化形提前结束这条出战记录，
// 在拆群和判断门槛之前结清它，既不重走世界时钟，也不提前结算其他出战单位。
function 结清出战时间(save,目标,{table,u,id,owner}) {
  if(!owner || !id)return u;
  const s=save.战况,record=s.出战记录[id],秒=record.待结秒??0;
  if(!Number.isSafeInteger(秒) || 秒<0)throw Error('灵兽待结秒无效');
  if(!秒)return u;
  const body=s.人物[id];
  if(!body || ['死亡','寿尽','被俘获'].includes(s.参战[id]?.离场))throw Error('该灵兽当前无法化形');
  const 燃寿=u.寿元.寿命-body.寿元.寿命;
  const [事件]=推进灵兽时间({...save,战况:undefined},0,{[id]:record});
  if(事件?.寿尽)throw Error('寿尽的灵兽无法化形');
  const next=table[目标];
  // 战斗消耗的寿命只属于出战个体。实时伤势、状态、外装和参战配置保持不变。
  body.寿元={...next.寿元,寿命:next.寿元.寿命-燃寿};
  body.修炼进度=next.修炼进度;
  if(事件?.突破.length){
    const {人物模板:t}=单位集群('灵兽',next,'化形');
    Object.assign(body,{属性:t.属性,天然攻击:t.天然攻击,天然防御:t.天然防御,技艺:t.技艺});
    const 换招=key=>next.技能[u.技能.indexOf(key)]??key;
    for(const [k,key] of Object.entries(body.运转功法??{}))body.运转功法[k]=换招(key);
    for(const f of Object.values(s.阵法??{})){
      if(!f.维持者.includes(id) || 换招(f.功法)===f.功法)continue;
      if(f.维持者.length===1)f.功法=换招(f.功法);
      else f.维持者=f.维持者.filter(n=>n!==id);
    }
    body.持有.功法=next.技能;
  }
  return next;
}

// 阵法、嘲讽、保护和指定战斗目标使用参战 ID。先按旧 ID 一次性转换，避免集群重排时串号。
function 改名(save,ids) {
  const s=save.战况;
  const rename=k=>ids.get(k)??k;
  for(const x of Object.values(s.阵法??{}))x.维持者=x.维持者.map(rename);
  for(const e of s.环境伤害??[])if(Array.isArray(e.目标))e.目标=e.目标.map(rename);
  function adjust(p,slot) {
    if(slot?.战斗目标?.目标)slot.战斗目标.目标=rename(slot.战斗目标.目标);
    for(const status of [...p?.资源池?.战斗状态??[],...p?.资源池?.常规状态??[]])
      if(status.来源)status.来源=rename(status.来源);
  }
  for(const [n,slot] of Object.entries(s.参战))adjust(s.人物?.[n]??save.人物[n],slot);
  for(const g of Object.values(s.集群??{})){
    adjust(g.人物模板,g.参战模板);
    for(const entry of g.个体分布??[])adjust({资源池:entry},entry.参战);
  }
}
function 转成人物(单位,live,姓名,随机,save) {
  const {L,Q}=化形许可(单位);
  const 原身=单位.种族,种族=族类(原身);
  const root=生成人物根基({L,天资:天资档位[Q],种族,原身,五行倾向:单位.成长?.五行},{随机});
  const {人物:body,参战:slot}=live;
  const {类别,生产特长,...base}=body;
  const 生产类=Object.fromEntries(生产技艺.map(k=>[k,k===生产特长?Math.round(技艺基数(L)*技艺参考.专精):0]));
  const person={...root,...base,姓名,种族,原身,生平:['灵兽化形'],描述:单位.描述,
    先天属性:structuredClone(单位.成长.先天属性),
    修炼进度:{天谴:0,丹毒:0,...body.修炼进度},
    战斗倾向:body.战斗倾向??单位.特长??[],生产倾向:生产特长?[生产特长]:[],
    技艺:{...body.技艺,生产类},持有:{灵石:0,灵兽:{},傀儡:{},...body.持有},
    传承技能:[...body.持有.功法],战斗配装:{装备栏:structuredClone(slot.装备栏??{})}};
  if(单位.所在地点!=null)person.所在地点=单位.所在地点;
  if(slot.格挡策略!=null)person.战斗配装.格挡策略=slot.格挡策略;
  const index=建立功法索引({人物:{[姓名]:person},参战:{[姓名]:slot},功法库:save.功法库,状态库:save.战况?.状态库??save.状态库});
  const v=读数(person,person.战斗配装,index.get(姓名),save.物品库);
  if(!v.气血 || person.寿元.寿命<=person.寿元.年龄)throw Error('死亡或寿尽的灵兽无法化形');
  return person;
}

export function 化形灵兽(请求,{存档,随机=Math.random}={}) {
  if(!存档 || !请求?.目标 || Object.keys(请求).some(k=>!Object.hasOwn(字段,k)))throw Error('请提供存档与灵兽目标');
  const {目标,姓名=目标,序号=1}=请求;
  for(const x of [目标,姓名,请求.主人].filter(x=>x!==undefined))
    if(typeof x!=='string' || !x.trim() || x!==x.trim() || x in Object.prototype)throw Error('名称无效');
  const save=structuredClone(存档),s=save.战况;
  save.人物??={};
  const source=定位(save,请求),{table,id,owner}=source;
  const u=结清出战时间(save,目标,source);
  const permit=化形许可(u);
  if(!permit.允许)throw Error(u.品质+'品灵兽需要达到'+permit.最低境界+'才能化形');
  if(Object.hasOwn(save.人物,姓名) || Object.hasOwn(s?.集群??{},姓名) || Object.hasOwn(s?.阵法??{},姓名)
    || (姓名!==id && (Object.hasOwn(s?.参战??{},姓名)||Object.hasOwn(s?.人物??{},姓名))) || 姓名.includes('#'))
    throw Error('化形姓名已占用或含保留字符，请指定姓名');
  const group=s?.集群?.[id];
  if(id && !group && 序号!==1)throw Error('本次出战的是第一只灵兽');
  const {单位,余群}=取独立单位('灵兽',u,序号);
  const ids=new Map();
  let live;
  if(group){
    const members=展开集群(group);
    if(group.数量!==u.数量 || !members[序号-1])throw Error('灵兽集群与战况不符');
    [live]=members.splice(序号-1,1);
    ids.set(id+'#'+序号,姓名);
    for(let i=序号+1;i<=group.数量;i++)ids.set(id+'#'+i,id+'#'+(i-1));
    if(members.length){
      s.集群[id]=汇总集群(members,true);
      const record=s.遭遇记录?.[id];
      if(record)(record.单位??record).数量=members.length;
    }else delete s.集群[id];
  }else if(id) {
    live={人物:s.人物[id],参战:s.参战[id]};
    ids.set(id,姓名);
  }else [live]=展开集群(单位集群('灵兽',单位,'化形'));
  if(!live.人物 || !live.参战 || ['死亡','寿尽','被俘获'].includes(live.参战.离场))throw Error('该灵兽当前无法化形');
  if(!id && 单位.资源池.常规状态)live.人物.资源池.常规状态=单位.资源池.常规状态;
  const person=转成人物(单位,live,姓名,随机,save);
  save.人物[姓名]=person;
  if(table){
    if(余群)table[目标]=余群;
    else delete table[目标];
  }
  const p=save.人物[owner];
  if(!余群 && p?.出战配置?.类别==='灵兽' && p.出战配置.名称===目标)delete p.出战配置;
  if(id){
    if(!group || !余群){
      delete s.出战记录?.[id];
      delete s.遭遇记录?.[id];
      delete s.人物?.[id];
      delete s.参战[id];
      if(owner && s.参战[owner]?.当前出战===id)delete s.参战[owner].当前出战;
    }
    if(live.参战.离场!=='收回'){
      delete live.参战.集群;
      delete live.参战.计入集火;
      s.参战[姓名]=live.参战;
    }else person.资源池.战斗状态=[];
    改名(save,ids);
  }
  存档.人物=save.人物;
  if(save.功法库)存档.功法库=save.功法库;
  if(save.野生灵兽)存档.野生灵兽=save.野生灵兽;
  if(s)存档.战况=s;
  return {姓名,人物:person,原主人:owner,参战:!!s?.参战[姓名],最低境界:permit.最低境界};
}
