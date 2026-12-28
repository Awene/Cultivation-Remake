import { 大境界, 品质系数 } from '../balance/prices.mjs'

export const 延时表={迟发:7200,潜伏:86400}
export const 叙述时限={一时辰:7200,一日:86400,永久:0}
export const 施用难度={凡:0,黄:1,玄:2,地:3,天:5}
export const 叙述形式=['蛊虫','毒物','丹药','灵酒']
export const 叙述字段={
  storyEffect:{type:'string',minLength:1,maxLength:96,description:'蛊虫、毒物、丹药或灵酒的唯一叙述主效。只写角色受到的剧情约束，不写数值或指令。keywords 可另选迟发或潜伏。'},
  storyDuration:{type:'string',enum:Object.keys(叙述时限),description:'仅随 storyEffect 填写，默认一日。永久限天品。'}
}
export function 叙述参数(a){
  if(a.storyEffect===undefined && a.storyDuration===undefined) return {}
  if(!叙述形式.includes(a.form)||!a.storyEffect) throw Error('叙述主效需要蛊虫、毒物、丹药或灵酒及 storyEffect')
  return {叙述:a.storyEffect,持续:a.storyDuration??'一日'}
}

// 只读文本。效果没有数值参数，不能按物品名称注入中毒、控制、属性或脚本。
export function 校验叙述(item) {
  const x=item.效果.施加状态
  if (!叙述形式.includes(item.形式)||!大境界.includes(item.大境界)||!Object.hasOwn(品质系数,item.品质)||
      Object.keys(item.效果).length!==1||item.副作用!=null||item.消耗!=null||
      Object.keys(x).some(k=>!['名称','叙述','持续','延时'].includes(k))||
      typeof x.叙述!=='string'||!x.叙述.trim()||x.叙述.length>96||/[<>\p{Cc}]/u.test(x.叙述)||
      typeof x.持续!=='string'||!Object.hasOwn(叙述时限,x.持续)||
      '延时' in x&&!Object.values(延时表).includes(x.延时)) throw Error('无效的叙述主效或时限')
  if(x.持续==='永久'&&item.品质!=='天') throw Error('永久叙述效果需要天品')
}

// 规划与写作只接收已发作且有关的约束，不提供潜伏记录或人物数值。
export function 叙述约束(save,names) {
  return names.flatMap(目标=>(save.人物[目标]?.资源池?.常规状态??[])
    .filter(x=>x.名称==='叙述'&&x.层数>0)
    .map(x=>({目标,来源:x.来源,名称:x.显示名,品质:x.品质,持续:x.永久?'永久':x.层数+'秒',叙述:x.叙述})))
}
