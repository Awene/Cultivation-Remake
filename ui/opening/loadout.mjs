import { 大境界 } from '../../lib/balance/prices.mjs';
import { 生成消耗品, 消耗品工具定义 } from '../../lib/consumables/generate.mjs';
import { 生成装备, 装备工具定义, 登记装备 } from '../../lib/equipment/generate.mjs';
import { 子类模板 } from '../../lib/equipment/types.mjs';
import { 五行表, 分配五行精华 } from '../../lib/equipment/essence.mjs';
import { 素材文案, 素材类别 } from '../../lib/inventory/material-names.mjs';
import { 穿戴部位, 生产词条池, 工具技艺, 物品定义 } from '../../lib/combat/items.mjs';
import { 生成生产工具 } from '../../lib/crafting/production.mjs';
import { 生成伙伴, 生成伙伴工具定义 } from '../../lib/companions/generate.mjs';
import { 原型库 } from '../../lib/companions/catalog.mjs';
import { 取样 } from '../../lib/crafting/names.mjs';
import { 估值, 品质表 } from '../../lib/economy/value.mjs';
import { maxPoints, openingCost } from './opening-prices.mjs';

export const kinds=['装备','物品','灵兽','傀儡','灵石'];
export const slots=['武器一','头部','上装','下装','足部','饰品一','武器二','外套','内衣','袜装','饰品二'];
export const slotType=slot=>slot.replace(/[一二]$/,'');
export const isPartner=kind=>kind==='灵兽'||kind==='傀儡';
export const nameOf=x=>x.alias||x.name;
export const amount=x=>x.kind==='灵石'?x.count*x.price:x.count;
export const stoneBags=[{cost:1,price:100},{cost:5,price:1000},{cost:10,price:5000},{cost:20,price:10000}];
export const stones=b=>b.items.reduce((sum,x)=>x.kind==='灵石'?sum+amount(x):sum,0);
export const newBasket=()=>({serial:0,items:[]});
export const suppliesCost=b=>b.items.reduce((n,x)=>n+x.cost*x.count,0);
export const stackLabel=x=>x.kind==='灵石'?x.price.toLocaleString('zh-CN')+' 枚灵石 × '+x.count+' 袋':nameOf(x)+(x.count>1?' × '+x.count:'');
export const suppliesLabel=b=>b.items.map(stackLabel).join('、')||'未携带';
export const compatible=x=>slots.filter(k=>x.kind==='装备'&&slotType(k)===x.def.类型);
export const tools=['器具','火焰'];
const equip=装备工具定义.function.parameters.properties,pet=生成伙伴工具定义.function.parameters.properties;
const forms=['丹药','符箓','素材',...tools,...消耗品工具定义.function.parameters.properties.形式.enum.filter(f=>!['丹药','符箓'].includes(f))];
export const prototypes=kind=>原型库.filter(t=>t.类别===kind).flatMap(t=>t.名);
export const subtypes=pos=>Object.keys(子类模板).filter(k=>子类模板[k].默认===(穿戴部位.includes(pos)?'上装':pos));
export function options(d,level){
  const gear=d.kind==='装备',mate=isPartner(d.kind),tool=tools.includes(d.form),mat=d.form==='素材';
  return {
    position:gear?equip.位置.enum:[],
    form:gear?['',...subtypes(d.position)]:mate||d.kind==='灵石'?[]:forms,
    realm:大境界.slice(0,Math.floor(level)+1),quality:品质表,
    element:tool?[]:['',...五行表],
    bias:tool||mat?[]:['',...(mate?pet.战斗倾向.items.enum:equip.倾向.enum)],
    size:mate?['',...pet.体型.enum]:[],
    craft:mate?['',...pet.生产特长.enum]:tool?(d.form==='火焰'?['炼丹','炼器']:工具技艺):[],
    material:mat?['',...素材类别]:[]
  };
}

const assert=ok=>{if(!ok)throw Error('资材与生成规则不符，请核对封存。')};
const uint=n=>Number.isSafeInteger(n)&&n>=0&&n<=0xffffffff;
const validName=t=>!['__proto__','constructor','prototype'].includes(t);
export function generate(d,seed,level){
  const {kind}=d;
  assert(kinds.includes(kind)&&uint(seed)&&Number.isFinite(level)&&level>=0&&level<大境界.length);
  if(kind==='灵石'){
    const bag=stoneBags.find(t=>t.cost===(d.bag===undefined?1:d.bag));
    assert(bag);
    return {kind,name:'灵石袋',seed:0,spec:{kind,bag:bag.cost},...bag,effects:[]};
  }
  const opts=options(d,level);
  const spec={kind};
  for(const [k,values] of Object.entries(opts)){
    if(!values.length)continue;
    const v=d[k]??values[0];
    assert(values.includes(v));
    spec[k]=v;
  }
  for(const [k,n] of [['name',18],['desc',96],['prototypeName',18]]){
    if(k==='prototypeName'&&!isPartner(kind))continue;
    const v=d[k]??'';
    assert(typeof v==='string'&&v.length<=n);
    if(!validName(v.trim()))throw Error('请换一个名称。');
    if(v.trim())spec[k]=v.trim();
  }
  const L=大境界.indexOf(spec.realm),Q=品质表.indexOf(spec.quality);
  const 随机=取样(['月下行囊',kind,seed]);
  const pick=arr=>arr[Math.floor(随机()*arr.length)];
  const text={...(spec.name&&{名称:spec.name}),...(spec.desc&&{描述:spec.desc})};
  const common={L,Q,...text,...(spec.element&&{五行:spec.element})};
  const bias=spec.bias?{倾向:spec.bias}:{};
  let def,effects,hint,skills,name,element;
  if(isPartner(kind)){
    const r=生成伙伴({...common,类别:kind,...(spec.prototypeName&&{原型:spec.prototypeName}),
      ...(spec.size&&{体型:spec.size}),...(spec.bias&&{战斗倾向:[spec.bias]}),
      ...(spec.craft&&{生产特长:spec.craft})},{随机});
    def=r.单位;skills=r.功法库;name=r.名称;element=def.成长.五行;
    effects=def.技能.map(id=>skills[id].名称+' · '+skills[id].描述);
    if(def.生产特长)effects.push(def.生产特长+' · '+def.生产词条);
    hint=[def.成长.原型,...def.技能.map(id=>skills[id].名称),def.生产词条].filter(Boolean).join(' · ');
  }else if(kind==='物品'&&spec.form==='素材'){
    element=spec.element||pick(五行表.slice(0,5));
    const 类别=spec.material||pick(素材类别);
    const title=素材文案({行:element,L,Q,类别,种子:seed});
    const essence=分配五行精华({L,Q,五行:element},[1,1,1,1,1],随机);
    def={类型:'素材',...title,...text,品质:spec.quality,大境界:spec.realm,五行精华:essence};
    effects=[类别+' · '+Object.entries(essence).map(([k,v])=>k+' '+v).join(' ')];
  }else if(kind==='物品'&&tools.includes(spec.form)){
    def=生成生产工具({子类:spec.form,品质:spec.quality,大境界:spec.realm,生产特长:spec.craft,生产词条:pick(生产词条池),...text});
    effects=[def.生产特长+' · '+def.生产词条.join('、')];
  }else{
    const r=kind==='装备'
      ?生成装备({...common,...bias,位置:spec.position,...(spec.form&&{子类:spec.form})},{随机})
      :生成消耗品({...common,...bias,形式:spec.form},{随机});
    def=r.装备??r.物品;element=r.五行;
    effects=r.词条.map(v=>typeof v==='string'?v:v.描述);
    if(r.装备)hint=r.词条.map(v=>v.效果||v.描述).join(' · ');
  }
  const price=估值(def,{来源:kind}).单价;
  return {kind,spec,seed,name:name??def.名称,def,skills,element,effects,hint:hint||effects.join(' · '),
    price,cost:openingCost(kind,def,level)};
}

// 同一批次可重复添入。装备逐件编号，同一物品按定义合并，伙伴同名时另取后缀。
export function destination(b,x,preferred){
  if(isPartner(x.kind))return b.items.some(i=>i.place==='出战')?'待命':'出战';
  if(x.kind!=='装备')return x.kind==='灵石'?'灵石':'行囊';
  const free=compatible(x).filter(k=>!b.items.some(i=>i.place===k));
  return free.includes(preferred)?preferred:free[0]||'行囊';
}
export function acquire(b,x,remaining,preferred){
  if(x.cost>remaining)throw Error('剩余点数不足');
  const place=destination(b,x,preferred);
  if(['物品','灵石'].includes(x.kind)){
    const stack=b.items.find(i=>i.kind===x.kind&&i.price===x.price&&JSON.stringify(i.def)===JSON.stringify(x.def));
    if(stack){stack.count++;return stack}
  }
  const row={...x,id:String(++b.serial),count:1,place};
  if(isPartner(x.kind)){
    let n=1;
    while(b.items.some(i=>isPartner(i.kind)&&nameOf(i)===nameOf(row)))row.alias=x.name+'·'+(++n);
  }
  b.items.push(row);
  return row;
}
export function move(b,x,place){
  const reserve=isPartner(x.kind)?'待命':'行囊';
  assert(isPartner(x.kind)?[reserve,'出战'].includes(place):x.kind==='装备'&&[reserve,...compatible(x)].includes(place));
  if(place!==reserve){
    const old=b.items.find(i=>i.place===place);
    if(old)old.place=reserve;
  }
  x.place=place;
}

export function supplyDefinitions(b){
  const 持有={灵石:0,装备:{},物品:{},灵兽:{},傀儡:{}};
  const result={持有,战斗配装:{装备栏:{}},出战配置:null,物品库:{},功法库:{}};
  for(const x of b.items){
    const id='开局/'+x.id;
    if(x.kind==='灵石')持有.灵石+=amount(x);
    else if(x.kind==='装备'){
      持有.装备[id]=登记装备(result.物品库,id,{装备:x.def});
      if(x.place!=='行囊')result.战斗配装.装备栏[x.place]=id;
    }else if(x.kind==='物品'){
      result.物品库[id]=物品定义({[id]:x.def},id);
      持有.物品[id]=x.count;
    }else{
      const u=structuredClone(x.def);
      u.技能=u.技能.map((k,i)=>{
        const key=id+'/技/'+(i+1);
        result.功法库[key]=structuredClone(x.skills[k]);
        return key;
      });
      持有[x.kind][nameOf(x)]=u;
      if(x.place==='出战')result.出战配置={类别:x.kind,名称:nameOf(x)};
    }
  }
  return result;
}

// 试选 7 及更早版本曾用市价换算开局点数。只在校验旧封存时复原当时的计价。
const oldUnit=L=>10**Math.floor(L);
// 试选 2 至 4 的六件货样只用于读取旧档。
function oldOffer(seed,L,batch,slot){
  const id=[seed,L,batch,slot].join('-');
  const 随机=取样(['开局资材',id]);
  const pick=xs=>xs[Math.floor(随机()*xs.length)];
  let r;
  if(slot===1){
    r=生成消耗品({L,Q:pick([1,2]),形式:'丹药',关键词:[L?pick(['恢复气血','恢复灵气']):'恢复气血']},{随机});
  }else if(slot===2){
    r=生成消耗品({L,Q:pick([1,2]),形式:L?'丹药':'灵酒',关键词:[L?'修为丹':'获得护盾']},{随机});
  }else if(slot===3){
    r=生成消耗品({L,Q:2,形式:pick(['符箓','符箓','爆珠'])},{随机});
  }else if(slot===4){
    r=生成装备({L,Q:pick([1,1,2]),子类:pick(['轻甲','法衣','戒指','项链','佩饰','手饰'])},{随机});
  }else{
    r=生成装备({L,Q:pick([0,1]),子类:pick(['刀剑','刀剑','长兵','扇类','术器','重器','奇门'])},{随机});
  }
  const def=r.装备??r.物品;
  const price=估值(def).单价;
  const effects=r.词条.map(v=>typeof v==='string'?v:v.描述);
  const hint=r.装备?r.词条.map(v=>v.效果||v.描述).join(' · '):effects.join(' ');
  return {def,price,effects,hint};
}

function previous(ref,level){
  const {seed,L,batch,slot}=ref;
  assert(uint(seed)&&uint(slot)&&slot<6&&uint(batch)&&L===Math.floor(level));
  if(!slot)return generate({kind:'灵石'},0,level);
  const x=oldOffer(seed,L,batch,slot);
  const kind=slot>3?'装备':'物品';
  return {kind,name:x.def.名称,...x,cost:openingCost(kind,x.def,level),
    legacy:{seed,L,batch,slot}};
}

export function restoreBasket(raw,realm,oldPrices=false){
  const b=newBasket();
  if(Array.isArray(raw)){
    assert(raw.length===6&&raw.every(v=>v===0));
    return b;
  }
  assert(raw&&Array.isArray(raw.items)&&raw.items.length<=maxPoints);
  const old=raw.serial===undefined;
  assert(uint(old?raw.batch:raw.serial));
  const ids=new Set(),names=new Set(),used=new Set();
  let quantity=0;
  for(const row of raw.items){
    assert(row&&uint(row.count)&&row.count>=1);
    quantity+=row.count;
    assert(quantity<=maxPoints);
    const x=old||row.legacy?previous(old?row:row.legacy,realm):generate(row.spec,row.seed,realm);
    // 先按封存版本校验，随后只保留现行开局点数。早期灵石袋每点转为一袋百枚。
    const oldCash=oldPrices&&x.kind==='灵石'&&(old||row.spec?.bag===undefined);
    const cost=oldPrices&&x.kind!=='灵石'?Math.ceil(x.price/oldUnit(realm)):x.cost;
    assert(row.price===(oldCash?oldUnit(realm):x.price)&&row.cost===cost&&JSON.stringify(row.def)===JSON.stringify(x.def));
    if(old){
      for(let i=0;i<row.count;i++)acquire(b,x,x.cost);
      continue;
    }
    const {id,count,place,alias}=row;
    assert(typeof id==='string'&&String(+id)===id&&uint(+id)&&+id>0&&+id<=raw.serial&&!ids.has(id));
    ids.add(id);
    assert(x.kind===row.kind&&JSON.stringify(row.skills)===JSON.stringify(x.skills));
    if(isPartner(x.kind)){
      assert(count===1&&['待命','出战'].includes(place));
      if(alias!==undefined){
        const suffix=typeof alias==='string'&&alias.slice(x.name.length+1);
        assert(suffix&&alias.startsWith(x.name+'·')&&/^[1-9]\d*$/.test(suffix)&&+suffix>=2&&+suffix<=maxPoints);
        x.alias=alias;
      }
      assert(!names.has(nameOf(x)));names.add(nameOf(x));
    }else if(x.kind==='装备')assert(count===1&&['行囊',...compatible(x)].includes(place));
    else assert(place===(x.kind==='灵石'?'灵石':'行囊'));
    const key=place==='灵石'?place+'/'+x.cost:place;
    if(!['行囊','待命'].includes(place)){assert(!used.has(key));used.add(key)}
    b.items.push({...x,id,count,place});
  }
  if(!old)b.serial=raw.serial;
  supplyDefinitions(b);
  return b;
}
