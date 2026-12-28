import { 创建样本, 境界项, 字段, 随机姓名 } from '../../character/profile/model.mjs';
import { 结算战斗, 连续战斗 } from '../session.mjs';
import { 轮次种子 } from '../round.mjs';
import { 分配单位ID, 编入战况, 取独立单位 } from '../companions.mjs';
import { 校验环境伤害 } from '../environment.mjs';
import { 生成功法 } from '../../arts/generate.mjs';

export { 字段, 境界项, 随机姓名 };
export const 队名 = ['青岚','赤霄','紫微','金阙'];
export const 意愿 = ['惜命','正常','好战','死战'];
export const 示例名 = ['山门会武','双人决斗','灵兽与机关','三方混战','越阶挑战','雷池交锋','守山合阵'];
export const randomSeed=(rng=Math.random)=>Math.floor(rng()*100000000);
const pick=(list,rng)=>list[Math.floor(rng()*list.length)];
const 修士境界=字段.L.enum.filter(L=>L>0);
export function 默认境界(名单,队) {
  return (名单.find(x=>x.队===队)??名单[0])?.请求.L??2.2;
}
// 姓名与境界由预览页补齐，其余人物字段交给人物生成器按原概率抽取。
export function 随机队员(名单,队,L=默认境界(名单,队),rng=Math.random) {
  const 姓名=随机姓名(new Set(名单.map(x=>x.请求.姓名)),rng);
  return {队,请求:{姓名,L},编号:randomSeed(rng),意愿:pick(意愿,rng)};
}
export function 随机战局({类型,自动用物},rng=Math.random) {
  const 人数=pick([1,2,3],rng),L=pick(修士境界,rng);
  const 名单=[];
  for(const 队 of [0,1])for(let i=0;i<人数;i++)名单.push(随机队员(名单,队,L,rng));
  return {名单,类型,自动用物,玩家名:'',种子:randomSeed(rng),环境伤害:[]};
}
const 配置 = [
  ['沈知微','御物','水',18,'女'],['陆青衡','咒法','木',54,'男'],
  ['秦烈','炼体','火',36,'男'],['谢惊鸿','神识','金',63,'女'],
  ['闻天工','阵法','土',42,'男'],['鹿鸣','咒法','木',77,'女'],
];
export function 例局(i=0) {
  const specs = [
    [[0,1],[2,3]], [[0],[2]], [[5],[4]], [[0],[2],[3]], [[1],[2]], [[5,1],[2,4]], [[0,1],[2,4]],
  ][i];
  const 名单 = specs.flatMap((list,team)=>list.map(k=>{
    const [姓名,技艺,五行倾向,编号,性别]=配置[k];
    const 生平=[k===4?'机关师':k===5?'驯兽师':'独行'];
    const 请求={姓名,L:i===4 && k===2 ? 3 : 2.2,同阶实力:'强大',天资:'精英',战斗倾向:[技艺],
      五行倾向,元阴:性别==='女'?true:null,元阳:性别==='男'?true:null,生平};
    return {队:team,编号,请求,意愿:k===2?'好战':'正常'};
  }));
  return {名单,类型:i===0?'切磋':'死斗',玩家名:i===4?'陆青衡':'',自动用物:'仅NPC',种子:13837,
    ...(i===6 && {布阵:[
      {队:0,阵名:'青木回春阵',起始:'满灵',维持者:['沈知微','陆青衡']},
      {队:1,阵名:'金光伏魔阵',起始:'半灵待成',维持者:['闻天工']},
      {队:-1,阵名:'万毒蚀骨阵',起始:'半灵生效',维持者:[]},
    ]}),
    环境伤害:i===5?[{名称:'雷劫',大境界:'筑基',目标:'随机一人',五行:'木',剩余轮数:3}]:[]};
}
export const seedOK = n=>Number.isInteger(n) && n>=0 && n<=0xffffffff;
export const 队号 = i => '队伍'+(i+1);
// 仅供开发预览。测试用同一功法 ID 授给选中的维持者，不改人物生成器。
export const 试阵 = {
  青木回春阵:['木','减伤','恢复气血'], 金光伏魔阵:['金','伤害','削弱命中'],
  万毒蚀骨阵:['水','中毒','伤害'], 玄岩护山阵:['土','获得护盾','减免'], 烈火反震阵:['火','伤害','反伤'],
};
export const 阵态 = ['满灵','半灵生效','半灵待成','只传授'];
// 凡阶预算不足以购买持续伤害或回复，试阵改用同五行的低成本效果。
const 凡阶试阵={
  木:['减伤','闪避'], 金:['削弱命中','闪避'], 水:['削弱命中','减速'],
  土:['减伤','格挡判定'], 火:['反伤','命中'],
};
function 开局布阵(config,存档,开战,units) {
  const used = new Set();
  for (const {队,阵名,起始,维持者} of config.布阵??[]) {
    const members=config.名单.filter(x=>x.队===队);
    if (used.has(队) || (!members.length && 队!==-1) || !Object.hasOwn(试阵,阵名)
      || !阵态.includes(起始) || !Array.isArray(维持者) || new Set(维持者).size!==维持者.length
      || 维持者.some(id=>!members.some(m=>m.请求.姓名===id))) throw Error('请检查开局阵法与维持者');
    used.add(队);
    if (!维持者.length && ['只传授','半灵待成'].includes(起始)) throw Error('待成阵或只传授需要选择维持者');
    const [五行,...关键词]=试阵[阵名];
    const L=Math.floor(Math.min(...(维持者.length ? 维持者.map(id=>units.get(id).v.L)
      : (members.length?members:config.名单).map(x=>x.请求.L))));
    const art=生成功法({类型:'阵法',名称:L?阵名:'凡阶·'+阵名,L,Q:3,五行,关键词:L?关键词:凡阶试阵[五行]},
      {随机:()=>L===0 || (L===1 && 五行==='水') ? 0.1 : 0.5}).功法;
    const 阵营=队===-1?'无主':队号(队), 功法='试阵/'+阵营;
    if(Object.hasOwn(存档.功法库,功法))throw Error('试阵功法 ID 冲突');
    存档.功法库[功法]=art;
    for(const id of 维持者) 存档.人物[id].持有.功法.push(功法);
    if(起始==='只传授')continue;
    const cap=art.基础数值.灵气容量;
    (开战.阵法??={})['阵/'+阵营]={功法,阵营,维持者:[...维持者],已结阵:起始!=='半灵待成',
      灵气:起始==='满灵'?cap:Math.ceil(cap/2)};
  }
}
function 场上阵法(来源,战报=[]) {
  return Object.fromEntries(Object.entries(来源?.阵法??{}).map(([id,x])=>[id,{...x,
    状态:!x.已结阵?'结阵中':战报.some(e=>e.阵法ID===id && e.结成)?'下轮生效':'运转中'}]));
}
export const HP = x => x?.气血 ?? x?.结构 ?? 0;
export const maxHP = x => x?.气血上限 ?? x?.结构上限 ?? 0;
export function 新战局(input) {
  const config=structuredClone(input);
  const {名单,玩家名,类型,自动用物,种子,环境伤害=[]}=config;
  if (!Array.isArray(名单) || !名单.length) throw Error('请添加参战人物');
  if (!seedOK(种子) || !['切磋','死斗'].includes(类型) || !['仅NPC','关闭','全部'].includes(自动用物))
    throw Error('请检查战斗类型、用物权限和种子');
  const 存档={人物:{},物品库:{},功法库:{}}, 开战={类型,参战:{}};
  if (环境伤害.length) {
    环境伤害.forEach(校验环境伤害);
    开战.环境伤害=环境伤害;
  }
  const units=new Map(), 轮后={};
  function add(id,p,v,meta) {
    units.set(id,{id,p,v,...meta});
    const life=p.类别==='傀儡'?{结构:v.气血,结构上限:v.气血上限,完整度:v.完整度}:
      {气血:v.气血,气血上限:v.气血上限,寿命:p.寿元.寿命};
    轮后[id]={...life,L:v.L,灵气:v.灵气,灵气上限:v.灵气上限,遁速:v.遁速,状态:[],蓄力:0};
  }
  for(const [index,row] of 名单.entries()) {
    const {请求,编号,队,意愿:战斗意愿}=row, id=请求?.姓名;
    if(typeof id!=='string'||!id.trim()||id!==id.trim()||id.length>32||/[\x00-\x1f/@#]/.test(id)||id in 存档.人物)
      throw Error('姓名为空、重复或含有保留字符，请修改后重试');
    if(!意愿.includes(战斗意愿)||!Number.isInteger(队)||!队名[队])throw Error('队伍或战斗意愿有误');
    const sample=创建样本(请求,编号);
    const {p,战斗:v,结果}=sample;
    if(row.气血!==undefined || row.灵气!==undefined) {
      for (const [key,min] of [['气血',1],['灵气',0]]) {
        const n=row[key];
        if(n===undefined)continue;
        if(!Number.isInteger(n)||n<min||n>100)throw Error(key+'比例无效');
        const max=v[key+'上限'];
        v[key]=Math.max(min,Math.round(max*n/100));
        p.资源池[key+'损失']=max-v[key];
      }
    }
    if(row.余寿!==undefined) {
      if(!Number.isSafeInteger(row.余寿)||row.余寿<1)throw Error('余寿至少为一年');
      p.寿元.寿命=p.寿元.年龄+row.余寿;
    }
    存档.人物[id]=p;
    for (const k of ['物品库','功法库']) {
      if (Object.keys(结果[k]).some(key=>Object.hasOwn(存档[k],key))) throw Error('资源 ID 重复，请调整姓名');
      Object.assign(存档[k],结果[k]);
    }
    开战.参战[id]={阵营:队号(队),战斗意愿};
    add(id,p,v,{index,队,sample});
  }
  if(玩家名 && !units.has(玩家名)) throw Error('指定的玩家未参战');
  const reserved={参战:{...开战.参战}};
  for(const [主人,u] of [...units]){
    if(!u.p.出战配置)continue;
    const {类别,名称}=u.p.出战配置;
    const {单位}=取独立单位(类别,u.p.持有[类别][名称]);
    const id=分配单位ID(reserved,名称,主人,单位.数量);
    reserved.参战[id]={};
    const p=编入战况({}, {名称,类别,单位,阵营:队号(u.队),单位ID:id}).人物[id];
    const pet=u.sample.伙伴.find(x=>x.名称===名称);
    add(id,p,pet.v,{队:u.队,主人,pet});
  }
  开局布阵(config,存档,开战,units);
  const 初始={存档,轮后,阵法:场上阵法(开战),顺序:[...units.keys()].sort((a,b)=>轮后[b].遁速-轮后[a].遁速),战报:[],决策:[],秒:0,待回应:null};
  初始.阵法索引=初始.阵法;
  return {config,units,开战,frames:[初始]};
}

export function 查看局面(game,i) {
  const f=game.frames[i], state=f.存档.战况;
  return [...game.units.values()].map(meta=>{
    const {id}=meta;
    const x=f.轮后[id], p=f.存档.人物[id]??state?.人物[id]??meta.p;
    return {...meta,p,x,离场:x?.离场,slot:state?.参战[id]??p.战斗配装??{},装备栏:state?.参战[id]?.装备栏??p.战斗配装?.装备栏??{},
      灵气上限:x?.灵气上限??meta.v.灵气上限,在场:!!x&&!x.离场,
      状态:[...p.资源池.战斗状态??[],...p.资源池.常规状态??[]]};
  });
}
export function 推演(game,{指令={},连续=false,事件,确认换伤=false}={}) {
  const {config,frames,开战}=game, last=frames.at(-1);
  if (last.结局) throw Error('战斗已结束');
  const teams=[...new Set(查看局面(game,frames.length-1).filter(x=>x.在场).map(x=>队号(x.队)))];
  if(teams.length<2) throw Error('至少需要两支有人的队伍');
  const ask=last.待回应;
  if(ask&&!['接受','拒绝','中断','停战'].includes(事件))throw Error('请先回应求饶');
  if(!ask&&['接受','拒绝'].includes(事件)) throw Error('当前没有求饶请求');
  const 战斗事件=事件==='接受'?{类型:'求饶',...ask,接受方:teams.filter(k=>k!==ask.求饶方)}:
    事件==='停战'?{类型:'停战',同意阵营:teams}:事件==='中断'?{类型:'剧情中断',原因:'演练中止'}:undefined;
  if (事件==='拒绝') {
    last.待回应=null; last.拒绝=true;
    return {拒绝:true};
  }
  const opts={开战:frames.length===1?开战:undefined,自动战斗:true,记录决策:true,
    自动用物:config.自动用物,玩家名:config.玩家名||undefined,玩家声明以伤换伤:确认换伤,战斗事件};
  const moves=战斗事件?{}:structuredClone(指令);
  let result, reason;
  if(连续 && !战斗事件) {
    const r=连续战斗(last.存档,moves,{...opts,种子:config.种子,轮数:1});
    if(!r.逐轮.length) return {暂停:r.停止原因};
    result={...r.逐轮[0],存档:r.存档};
    if(r.停止原因!=='达到轮数')reason=r.停止原因;
  } else {
    result=结算战斗(last.存档,moves,{...opts,种子:轮次种子(last.秒,config.种子)});
  }
  const frame={...result,秒:last.秒+result.耗时秒,待回应:result.交涉,暂停:reason,
    操作:{指令:moves,连续,事件,确认换伤}};
  frame.阵法=场上阵法(frame.存档.战况,frame.战报);
  // 终局会移除战况。战报仍需要本轮被破、撤走或刚结成便消失的阵法。
  frame.阵法索引={...last.阵法,...frame.阵法};
  for(const e of frame.战报)if(e.事件==='结阵' && e.阵法ID && !frame.阵法索引[e.阵法ID])
    frame.阵法索引[e.阵法ID]={功法:e.功法,维持者:e.维持者,阵营:队号(game.units.get(e.行动者).队)};
  frames.push(frame);
  return frame;
}
export function 导出局(game) {
  return {格式:'本格修仙/战斗推演-1',配置:game.config,记录:game.frames.slice(1).map(f=>({
    ...f.操作,拒绝:f.拒绝,秒:f.秒,战报:f.战报,决策:f.决策,轮后:f.轮后,结局:f.结局,技艺成长:f.技艺成长,
  }))};
}
export function 复盘(file) {
  if(file?.格式!=='本格修仙/战斗推演-1'||!Array.isArray(file.记录))throw Error('请选择本页导出的战局 JSON');
  const game=新战局(file.配置);
  for (const op of file.记录) {
    const r=推演(game,op);
    if(!r.轮后||JSON.stringify(r.轮后)!==JSON.stringify(op.轮后))throw Error('复盘在第 '+game.frames.length+' 步出现差异，请检查版本与配置');
    if(op.拒绝)推演(game,{事件:'拒绝'});
  }
  return game;
}
