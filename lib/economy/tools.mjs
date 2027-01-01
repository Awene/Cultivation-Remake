import { 估值, 合价 } from './value.mjs';
import { 读取装备 } from '../combat/items.mjs';

const 范围=['物品','装备','灵兽','傀儡','功法','货样'];
export const 估值工具={type:'function',function:{
  name:'inspect_value',
  description:'只读查询单件标准灵石价值。按来源列出玩家持有项，传 id 看明细；货样须提供已登记的物品ID。已学配方无实体，仅配方典籍可估价。不买卖、不结算。',
  parameters:{type:'object',additionalProperties:false,required:['source'],properties:{
    source:{type:'string',enum:范围},
    id:{type:'string',minLength:1,description:'物品或货样填物品ID，装备填装备实例ID，伙伴填持有名，功法填功法ID。'},
    offset:{type:'integer',minimum:0,description:'仅列表可用，每页20条。'},
  }}
}};
const 取=(表,id)=>Object.hasOwn(表??{},id)?表[id]:undefined;
export function 查询价值(save,who,args){
  if(!args||!范围.includes(args.source)||Object.keys(args).some(k=>!['source','id','offset'].includes(k)))
    throw Error('请指定估值来源，不接受自填价格或属性');
  const {source,id,offset=0}=args;
  if(!Number.isSafeInteger(offset)||offset<0||id!==undefined&&(typeof id!=='string'||!id.trim()||args.offset!==undefined))
    throw Error('请核对估值 ID 或分页位置');
  const h=save.人物[who].持有;
  if(source==='货样'&&!id) throw Error('货样须提供物品 ID');
  const 库=h[source];
  function 一项(k){
    const v=取(库,k);
    let x,数量=1,完整度;
    if(source==='物品'&&v>0){x=取(save.物品库,k);数量=v}
    if(source==='货样') x=取(save.物品库,k);
    if(source==='功法'&&库?.includes(k)) x=取(save.功法库,k);
    if(source==='装备'&&v&&(v.来源??'正式')==='正式'){
      x=读取装备(v,save.物品库);
      完整度=v.完整度;
    }
    if(['灵兽','傀儡'].includes(source)&&v){x=v;数量=v.数量}
    if(!x) throw Error('找不到该来源的条目，临时装备和已学配方不可估价');
    const 结果=估值(x,{来源:source,完整度});
    const 详情={id:k,名称:x.名称??k,...结果};
    if(source!=='货样'){
      详情.数量=数量;
      详情.合计=合价(结果.单价,数量);
    }
    return 详情;
  }
  const 基本={来源:source,单位:'灵石'};
  if(id) return {...基本,...一项(id)};
  const ids=source==='功法'?库??[]:Object.keys(库??{});
  const 列表=ids.slice(offset,offset+20).map(k=>{
    try{
      const {名称,类别,数量,单价,合计}=一项(k);
      return {id:k,名称,类别,数量,单价,合计};
    }catch(e){return {id:k,未估价:e.message}}
  });
  return {...基本,列表,...(ids.length>offset+20&&{下一页:offset+20})};
}
