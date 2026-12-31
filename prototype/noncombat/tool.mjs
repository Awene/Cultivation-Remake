import { equippedRelic, isInvisible, useGu, heldRelic } from '../inventory/relics.mjs';
import { 写入技艺 } from '../growth/proficiency.mjs';
import { 场景表, 技艺表, 技艺分组, 难度表, 规则, 比分, 结算判定 } from './check.mjs';
import { 大境界 } from '../balance/prices.mjs';
import { 五维 } from '../growth/scales.mjs';
import { 人物气血上限 } from '../combat/rules.mjs';
import { 读取场景辅助 } from './assist.mjs';
import { 施用难度 } from '../consumables/story.mjs';
import { 品质表 } from '../companions/skills.mjs';
import { 转移归属 } from '../combat/companions.mjs';

const 选项=值=>({type:'string',enum:值});
const 字段={
  step:{type:'integer',minimum:1},
  actorName:{type:'string',minLength:1,description:'主动方，省略为玩家。'},
  scene:选项([...Object.keys(场景表),'属性判定','技艺判定']),
  attribute:选项(五维),skill:选项(技艺表),
  targetName:{type:'string',minLength:1,description:'在场防守方、诊断救治的病人，或驯服、辨识妖兽时本地野生灵兽的名称。填写后不指定境界。指名辨识可填静态难度，缺省寻常。'},
  effectName:{type:'string',minLength:1,description:'仅对人救治时填已发作的叙述状态显示名。'},
  realm:选项(大境界),stage:选项(['前期','中期','后期']),difficulty:选项(Object.keys(难度表))
};
export const 非战斗工具={type:'function',function:{
  name:'noncombat_check',
  description:'非战斗中实际尝试且成败未定时判一次。优先固定场景，仅属性判定填 attribute，仅技艺判定填 skill。对人只填 targetName，静态障碍填 realm、stage（凡人省略）、difficulty。程序自动计入双方心法、装备、状态的场景词条及胜者实践，不调整难度抵扣加成。',
  parameters:{type:'object',additionalProperties:false,required:['step','scene'],properties:字段}
}};

function 参判人(save,姓名,玩家,在场,场景,判据){
  const p=Object.hasOwn(save.人物,姓名)&&save.人物[姓名];
  if(!p || (姓名!==玩家 && (!p.npc信息 || !在场.includes(p.人物ID))))
    throw Error('只允许玩家和在场 NPC 参与判定');
  if(p.寿元.年龄>=p.寿元.寿命 || p.资源池.气血损失>=人物气血上限(p))
    throw Error('死亡或寿尽的人物无法参与判定');
  const k=判据.技艺;
  const 永久=k && p.技艺?.[技艺分组(k)]?.[k];
  if(k && (!Number.isSafeInteger(永久)||永久<0)) throw Error('人物缺少有效的'+k+'熟练度');
  // 从存档读基础资料。预览页的辅助分值不能由规划模型提交。
  return {修炼进度:p.修炼进度,属性:p.属性,技艺:k?{[技艺分组(k)]:{[k]:永久}}:{},
    技艺余量:p.技艺余量,辅助:读取场景辅助(save,p,场景)};
}

export function 非战斗结算(input,玩家,args,在场=[],施用加难=0){
  return 结算(input,玩家,args,在场,施用加难);
}

export function 施用问心蛊(input,玩家,{step,targetName},在场){
  if(!heldRelic(input,玩家,'gu')||!targetName||targetName===玩家)throw Error('问心蛊已用或未指定另一位在场修士');
  const out=结算(input,玩家,{step,targetName,scene:'下毒'},在场,施用难度.天,true);
  const id=input.人物[targetName].人物ID,itemId=useGu(out.save,玩家,id);
  const 摘要=玩家+'对'+targetName+'施用问心蛊，必中。'+targetName+'永久听命于玩家，仍有自己的意志。';
  return {save:out.save,elapsedSeconds:0,变化:{},战外使用:{名称:'问心蛊',itemId,剩余:0,摘要,
    明细:['问心蛊 −1，剩余 0',...out.非战斗.明细],判定:out.非战斗,灵宝:{op:'施蛊',source:itemId,对象ID:id,人物:玩家}}};
}

function 终判(input,actor,target,scene,对抗,raw,gu){
  let 来源,规则,胜者='主动方';
  if(gu){
    来源=heldRelic(input,actor,'gu');规则='问心蛊必中';
  }else if(target&&isInvisible(input,target)&&['察觉','灵识探查','追踪','识破','洞察','搜魂'].includes(scene)){
    来源=input.天地灵宝.ring.实例;规则='魔戒隐身';胜者='防守方';
  }else if(scene==='隐匿'&&equippedRelic(input,actor,'ring')){
    来源=input.天地灵宝.ring.实例;规则='魔戒隐匿';
  }else if(对抗==='隐匿'&&target&&equippedRelic(input,target,'ring')){
    来源=input.天地灵宝.ring.实例;规则='魔戒隐匿';胜者='防守方';
  }else if(isInvisible(input,actor)&&(['隐匿','潜行','敛息','反追踪'].includes(scene)||target&&对抗==='察觉')){
    来源=input.天地灵宝.ring.实例;规则='魔戒隐身';
  }else return raw;
  const 结果=raw.胜者===胜者?raw.结果:胜者==='主动方'?'成功':'失败';
  return {...raw,结果,胜者,改判:{规则,版本:1,来源,原判:raw.结果,原胜者:raw.胜者,终判:结果,胜者,消耗:gu?1:0}};
}

function 结算(input,玩家,args,在场,施用加难,gu=false){
  if(input.战况&&!gu) throw Error('战斗中不能调用非战斗判定');
  for(const [k,v] of Object.entries(args)){
    if(!Object.hasOwn(字段,k)) throw Error('未知非战斗参数 '+k);
    if(k!=='step' && (typeof v!=='string'||!v.trim()||(字段[k].enum&&!字段[k].enum.includes(v))))
      throw Error('非战斗参数无效 '+k);
  }
  const {step,scene,actorName=玩家,targetName,realm,stage,difficulty}=args;
  if(!Number.isSafeInteger(step)||step<1) throw Error('请提供行动序号 step');
  if(!gu&&targetName&&isInvisible(input,targetName)&&['盗取','下毒','威慑','精神震慑','幻术迷惑'].includes(scene))
    throw Error('无法锁定隐身者实施该行动');
  const 主判据=规则(args);
  const 主=参判人(input,actorName,玩家,在场,scene,主判据);
  let 目标,病人,病灶;
  if(args.effectName!==undefined && !(targetName&&scene==='救治')) throw Error('只在救治指定人物时填 effectName');
  const 驯服=scene==='驯服妖兽';
  const 辨识=scene==='辨识妖兽'&&!!targetName;
  if(驯服||辨识){
    const 兽=Object.hasOwn(input.野生灵兽??{},targetName)&&input.野生灵兽[targetName];
    if(!targetName||realm||stage||(驯服&&difficulty)||!兽||!input.地点?.节点||input.在途||兽.所在地点!==input.地点.节点)
      throw Error(辨识?'须指定本地野生灵兽，辨识境界取自该兽':'驯服须用 targetName 指定本地野生灵兽，难度由程序计算');
    const Q=品质表.indexOf(兽.品质??'凡');
    if(Q<0||兽.寿元.年龄>=兽.寿元.寿命||兽.数量<1||
      兽.资源池.气血损失>=兽.数量*人物气血上限({...兽,类别:'灵兽'})) throw Error('野生灵兽已死亡或数据无效');
    目标=辨识?{修炼进度:兽.修炼进度,难度:difficulty??'寻常'}:{修炼进度:兽.修炼进度,属性:兽.属性,额外难度:Q};
  }else if(targetName && ['诊断伤势','救治'].includes(scene)){
    if(realm||stage||difficulty) throw Error('人物诊断与救治由程序定标');
    参判人(input,targetName,玩家,在场,scene,{});
    病人=input.人物[targetName].资源池;
    if(scene==='救治'){
      病灶=病人.常规状态?.find(x=>x.名称==='叙述'&&x.显示名===args.effectName);
      if(!病灶) throw Error('须用 effectName 指定已发作的叙述状态');
    }else{
      病灶=病人.潜伏?.map(x=>x.状态).sort((a,b)=>b.物品层级-a.物品层级)[0];
    }
    目标={修炼进度:病灶?{大境界:大境界[病灶.物品层级]}:input.人物[targetName].修炼进度,
      难度:'寻常',额外难度:scene==='救治'?施用难度[病灶.品质]:0};
  }else if(targetName){
    if(realm||stage||difficulty||actorName===targetName||!主判据.对抗)
      throw Error('动态对抗须选择支持对抗的场景和另一名人物，不指定静态难度或境界');
    目标=参判人(input,targetName,玩家,在场,主判据.对抗,规则({...args,scene:主判据.对抗}));
    if(scene==='下毒') 目标.额外难度=施用加难;
  }else{
    if(!realm||!difficulty||(realm==='凡人'?stage:!stage))
      throw Error('静态目标须填境界、阶段和难度，凡人省略阶段');
    目标={修炼进度:{大境界:realm,小境界:stage},难度:difficulty};
  }
  const raw=比分(args,主,目标);
  const r=结算判定(终判(input,actorName,targetName,scene,主判据.对抗,raw,gu),主,目标),g=r.成长;
  let save=structuredClone(input);
  if(驯服&&r.胜者==='主动方'){
    save.人物[actorName].持有.灵兽??={};
    save=转移归属(save,{类别:'灵兽',名称:targetName,新主:actorName});
  }
  const 胜者=r.胜者==='主动方'?actorName:r.胜者==='防守方'&&!驯服?targetName:null;
  if(g) 写入技艺(save.人物[胜者],技艺分组(g.技艺),g.技艺,g.新值,g.余量);

  // 对外仅给行动结论及玩家自己的算式和成长，NPC 的属性和熟练度保留在候选存档。
  const 行动=args.skill||args.attribute?scene+'（'+(args.skill||args.attribute)+'）':scene;
  let 摘要=actorName+(targetName?'对'+targetName:'')+'进行'+行动+'，'+r.结果+'。';
  if(驯服) 摘要+=胜者===actorName?'收服一只，出战配置不变。':'仍留在野外。';
  if(病人 && 胜者===actorName){
    if(scene==='诊断伤势'){
      const 发现=[...(病人.潜伏??[]).map(({状态:x})=>'潜伏的'+(x.显示名??x.名称)),
        ...(病人.常规状态??[]).filter(x=>['中毒','叙述','禁疗','蚀灵'].includes(x.名称)).map(x=>x.显示名??x.名称)];
      摘要+=发现.length?'查出'+发现.join('、')+'。':'未发现潜伏或已发作的毒蛊异常。';
    }else{
      save.人物[targetName].资源池.常规状态.splice(病人.常规状态.indexOf(病灶),1);
      摘要+='解除「'+病灶.显示名+'」。';
    }
  }
  const 本人=actorName===玩家?r.主动方:targetName===玩家&&!病人?r.目标:null;
  const 明细=[];
  if(驯服) 明细.push('妖兽品质加难 +'+目标.额外难度+'，总门槛 '+r.目标.合计);
  else if(目标.额外难度) 明细.push('叙述效果难度 +'+目标.额外难度);
  if(本人){
    const 词条=本人.生效词条.map(x=>x.来源+'「'+x.名称+'」'+(x.分值>0?'+':'')+x.分值);
    明细.push(玩家+' · '+本人.场景+' · '+(本人.技艺||'境界')+'分 '+本人.基础+'，'+本人.属性.join('、')+'修正 '+本人.修正+
      (词条.length?'，'+词条.join('，'):'')+'，合计 '+本人.合计);
  }
  if(!targetName||辨识) 明细.push(目标.修炼进度.大境界+(目标.修炼进度.小境界??'')+' · '+目标.难度+' '+r.目标.合计+(本人?'，差值 '+r.差值:''));
  if(r.改判)明细.push(r.改判.规则+' · 原判'+r.改判.原判+' → 终判'+r.结果);
  if(胜者===玩家 && g) 明细.push(g.技艺+' +'+g.实得+'（'+g.原值+' → '+g.新值+'）'+(g.余量?'，另有不足 1 点留至下次':''));
  return {save,elapsedSeconds:0,变化:{},非战斗:{摘要,明细,...(r.改判&&{改判:r.改判}),结果:r.结果,胜者,成长:胜者===玩家?g:null}};
}
