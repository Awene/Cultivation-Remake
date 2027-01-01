import { 大境界, 品质系数 } from '../balance/prices.mjs';
import { 生成消耗品 } from '../consumables/generate.mjs';
import { 形式表 } from '../consumables/catalog.mjs';
import { 叙述字段, 叙述参数 } from '../consumables/story.mjs';
import { 筑基丹关键词, 筑基丹, 筑基丹ID } from '../consumables/foundation.mjs';
import { 生成装备成品 } from '../equipment/generate.mjs';
import { 子类模板 } from '../equipment/types.mjs';
import { 分配五行精华, 五行表 } from '../equipment/essence.mjs';
import { 素材类别, 素材文案 } from './material-names.mjs';
import { 取样 } from '../crafting/names.mjs';
import { 物品定义 } from '../combat/items.mjs';

export const 品质表=Object.keys(品质系数);
export const 文字={type:'string',minLength:1,maxLength:96};
export const 选项=values=>({type:'string',enum:values});
export const 生成字段={
  ...叙述字段,
  form:选项(['素材','装备','杂物','筑基丹',...Object.keys(形式表)]),
  realm:选项(大境界),quality:选项(品质表),element:选项(五行表),
  materialKind:{...选项(素材类别),description:'仅素材，指定来源类别，名称可留空自动拟定。'},
  name:文字,description:文字,subtype:选项(Object.keys(子类模板)),shape:文字,
  keywords:{type:'array',items:文字,minItems:1,maxItems:5,description:'装备可选一项固定场景判定，如隐匿判定。饰品可选研习效率、喂养效率等修炼词条。洗髓丹限筑基起，填一种如根骨洗髓丹，亦可用悟性、气感、机敏、神魂。只写洗髓丹则生成时抽定一项。'},
};
export const 标准=x=>JSON.stringify(x,(_,v)=>v&&typeof v==='object'&&!Array.isArray(v)
  ?Object.fromEntries(Object.keys(v).sort().map(k=>[k,v[k]])):v);
export function 登记物品(save,x){
  const 库=save.物品库;
  const key=标准(x);
  const old=Object.keys(库).find(k=>k.startsWith('物品/')&&库[k].名称===x.名称&&标准(库[k])===key);
  if(old) return old;
  let n=Object.keys(库).length+1;
  while(Object.hasOwn(库,'物品/'+n)) n++;
  const id='物品/'+n;
  库[id]=物品定义({[id]:x},id);
  return id;
}

// 额外预算由调用方的规则决定，不从模型提交的物品字段读取。
export function 生成定义(save,a,{额外百分比=0}={}){
  const 故事=叙述参数(a);
  const {form,realm,quality,element,name,description,subtype,shape,keywords}=a;
  if(form!=='素材'&&a.materialKind) throw Error('仅素材可填写 materialKind');
  if(form!=='装备'&&(subtype||shape)) throw Error('只有装备可指定器型');
  if(form==='筑基丹'){
    if(Object.keys(生成字段).some(k=>k!=='form'&&Object.hasOwn(a,k))) throw Error('筑基丹只读固定定义');
    const 库=save.物品库;
    if(Object.hasOwn(库,筑基丹ID)){
      const {价值,...old}=物品定义(库,筑基丹ID);
      const {价值:原价,...fixed}=筑基丹;
      if(标准(old)!==标准(fixed)) throw Error('固定筑基丹编号冲突');
    }else 库[筑基丹ID]=structuredClone(筑基丹);
    return 筑基丹ID;
  }
  if(name&&筑基丹关键词.includes(name)||keywords?.some(k=>筑基丹关键词.includes(k)))
    throw Error('筑基丹用固定类型，筑基丹方用 generate_recipe');
  if(form==='杂物'){
    if(!name||realm||quality||element||keywords) throw Error('杂物仅接受名称与描述，必须有名称');
    return 登记物品(save,{类型:'杂物',名称:name,描述:description??''});
  }
  if(!realm||!quality) throw Error('请指定境界与品质');
  const L=大境界.indexOf(realm),Q=品质表.indexOf(quality);
  const 随机=取样([form,realm,quality,element,subtype,shape,keywords,name]);
  if(form==='素材'){
    if(keywords) throw Error('素材无特殊词条');
    const 已用=new Set(Object.values(save.物品库).filter(x=>x.类型==='素材').map(x=>x.名称));
    const 种子=[realm,quality,a.materialKind,已用.size];
    const 行=element??五行表[Math.floor((name?随机:取样(种子))()*5)];
    const 文案=name?{名称:name,描述:'可供提炼的'+name+'。'}:素材文案({行,L,Q,类别:a.materialKind,种子,已用});
    const 五行精华=分配五行精华({L,Q,五行:行},[1,1,1,1,1],随机);
    return 登记物品(save,{类型:'素材',名称:文案.名称,描述:description??文案.描述,大境界:realm,品质:quality,五行精华});
  }
  const opts={L,Q,...(element&&{五行:element}),...(name&&{名称:name}),...(description&&{描述:description}),...(keywords&&{关键词:keywords})};
  if(form==='装备'){
    const 装备=生成装备成品({...opts,子类:subtype},{随机,描述分类:shape,额外百分比});
    return 登记物品(save,装备);
  }
  return 登记物品(save,生成消耗品({...opts,...故事,形式:form},{随机,额外百分比}).物品);
}
