import { hasRelic, relicName } from '../character/relics.mjs';
import { 灵炉加成, 炉炼升品 } from './furnace.mjs';
import { 工具 } from '../inventory/tools.mjs';
import { 素材文案 } from '../inventory/material-names.mjs';
import { 取素材, 元素 } from '../inventory/materials.mjs';
import { 灵兽操作, 灵兽清单 } from '../companions/tools.mjs';
import { 加工素材 } from './process.mjs';
import { 装备入库 } from '../inventory/stock.mjs';
import { 配方详情, 生产参考价, 炉炼成品 } from './recipe.mjs';
import { 大境界, 品质系数 } from '../balance/prices.mjs';
import { 生产辅助词 } from '../effects/practice.mjs';
import { 建立功法索引 } from '../combat/arts.mjs';
import { 生产词条池, 工具技艺, 物品定义, 装备类型 } from '../combat/items.mjs';
import { 主五行, 层级, 傀儡参数 } from '../combat/rules.mjs';
import { 重算技能 } from '../companions/skills.mjs';
import { 生成伙伴 } from '../companions/generate.mjs';
import { 生成装备成品 } from '../equipment/generate.mjs';
import { 方向 } from '../effects/catalog.mjs';
import { 子类模板 } from '../equipment/types.mjs';
import { 精华总量 } from '../equipment/essence.mjs';
import { 筑基丹关键词, 筑基物品, 筑基丹方, 筑基丹方ID, 筑基丹书ID } from '../consumables/foundation.mjs';
import { 生成消耗品 } from '../consumables/generate.mjs';
import { 形式表 } from '../consumables/catalog.mjs';
import { 叙述字段, 叙述参数 } from '../consumables/story.mjs';
import { 推进时间 } from '../growth/clock.mjs';
import { 写入技艺 } from '../growth/proficiency.mjs';
import { 分析生产, 辅助折算, 器具喂养加成, 生成生产工具, 工序计划, 生产成长, 成品精华 } from './production.mjs';
import { 改铸方案, 改铸工序 } from './evolve.mjs';
import { 取样, 拟名 } from './names.mjs';

const 品质表=Object.keys(品质系数);
const 文本={type:'string',minLength:1,maxLength:96};
const 选项=列表=>({type:'string',enum:列表});
const 列表=(上限,items=文本)=>({type:'array',items,minItems:1,maxItems:上限,uniqueItems:true});
const 工序={step:{type:'integer',minimum:1}};
const 装备文案={
  subtypeName:{...文本,description:'自定器型名，如「袖中折刃」。规则仍用 subtype 的正式模板。改形时只填此项可沿用原模板。'},
  name:{...文本,description:'装备自定名称，省略自动拟名。'},
  description:{...文本,description:'自写装备外观或材质，不含结算数值。'},
  attacks:{type:'object',additionalProperties:false,properties:{近身:文本,御物:文本},
    description:'装备出招动作，仅启用填写的方式，如 {"近身":"以鞋跟踢刺"}。空对象禁用。省略时新武器按器型默认，新穿戴件无动作，改形保留原动作。饰品不能出招。'},
};
const 目标={
  ...装备文案,
  bias:{...选项(方向),description:'仅限装备，按倾向补足余位，效果强度由生产结算。'},
  ...叙述字段,
  form:选项([...Object.keys(形式表),'装备','器具','火焰','傀儡']),
  shape:{...文本,description:'指定装备外形如长剑、弯刀、阵旗，必须与子类相符。'},
  slot:{...选项(装备类型),description:'成品部位，独立于器型。如足部可配刀剑。与已有款式一致，省略按款式或子类默认。'},
  subtype:{...文本,description:'装备子类如刀剑、法衣、阵器，或傀儡原型。'},
  keywords:{...列表(5),description:'只填效果偏好，如回血、吸血。装备可选一项固定场景判定，如隐匿判定。丹药可单选修为丹、降谴丹、突破加成丹、突破辅助丹，筑基起可填根骨洗髓丹等五维洗髓丹，维度在炼成时固定。饰品可选修炼速度、排毒效率、传功效率、夺灵效率、参悟减难、参悟所得、研习效率、喂养效率。饰品、内衣和袜装还可选双修速度、双修分配比例。器具和火焰只填生产词条。'},
  specialty:{...选项(工具技艺),description:'成品器具、火焰或傀儡的生产特长。'},
  trait:{...选项(生产词条池),description:'仅用于傀儡，须同时有生产特长。'},
};
const 品阶={realm:选项(大境界),quality:选项(品质表)};
const formationId={...文本,description:'本次布阵时填 inspect_crafting 中已学且对应工序的生产阵法 ID。运转中的对应心法自动生效。'};
const 批次={formationId,quantity:{type:'integer',minimum:1,maximum:9999,description:'目标总数，含首件。'},
  toolId:文本,fireId:文本,beast:文本,puppet:文本};
const 材料={...列表(5),description:'有序物品ID，第一项主材限定成品境界和品质上限，后续辅材，每种每份一个。'};
export const 生产工具集=[
  工具('inspect_crafting','查询玩家装备、素材、工具、协作伙伴、随行灵兽与本地野兽、典籍、已学功法和配方、修炼丹药。',{},[]),
  工具('process_material','战外用一份素材加工一份新素材，耗一时辰。name 写合理产物如妖丹或钢，element 可选提纯方向。至少填一项。炼器不足会降品或降境。',{
    ...工序,formationId,materialId:文本,name:文本,element:选项(元素)},['step','materialId']),
  工具('encounter_beast','仅当剧情实际遇见新妖兽时登记于本地，beast 为唯一名称，species 为物种。已有个体不得重建。收服另用 noncombat_check。',{
    ...工序,beast:文本,species:文本,...品阶,stage:选项(['前期','中期','后期'])},['step','beast','species','realm','quality']),
  工具('feed_beast','给持有的灵兽喂素材，直接增加修为，自动突破。喂养效率取运转心法、佩戴饰品、持有的可用驯兽器具中最高值。',{
    ...工序,beast:文本,materialId:文本,quantity:批次.quantity},['step','beast','materialId']),
  工具('teach_beast','向灵兽传授主人已学功法 artId 或持有典籍 bookId 中的功法，二选一。须明确指定被覆盖的原槽位。',{
    ...工序,beast:文本,slot:{type:'integer',minimum:1,maximum:2},artId:文本,bookId:文本},['step','beast','slot']),
  工具('set_companion','战外设置唯一出战位，beast 填灵兽或傀儡名称，收回时省略。',{
    ...工序,kind:选项(['灵兽','傀儡','收回']),beast:文本},['step','kind']),
  工具('generate_recipe','为商店或传承创建普通配方典籍定义，不交付、不学会、不赠送成品。给 materialIds 或 realm 和 quality。普通方可指定完整度 completeness，残方只增加技艺。固定筑基丹方仅填 step、form 丹药、keywords ["筑基丹方"]。',{...工序,...目标,...品阶,materialIds:材料,completeness:{type:'integer',minimum:1,maximum:100}},['step','form']),
  工具('generate_production_tool','为商店创建器具或火焰定义，不交付玩家，名称按用途自动生成。驯兽器具自带喂养加成。',{...工序,...品阶,form:选项(['器具','火焰']),specialty:目标.specialty,keywords:列表(2,选项(生产词条池))},['step','form','specialty','realm','quality']),
  工具('craft_item','战外自由研发。按背包 ID 依序投料，成功即保存配方。目标数大于一时先试制一件，再稳定复刻余量。',{...工序,...目标,...批次,materialIds:材料},['step','form','materialIds']),
  工具('craft_batch','战外按已掌握的固定配方批量生产，不重算成品。工具可省略自动选用，伙伴按持有名指定。',{...工序,...批次,recipeId:文本},['step','recipeId']),
  工具('evolve_equipment','战外按装备实例ID改铸，多道工序一次投料。升阶默认至主材境界，升品默认至主材品质，重塑按材料改五行，重铸用 keywords 替换整组效果与代价，精炼提高预算，改形可填外观、名称或描述，修复回满完整度。',{
    ...工序,formationId,...品阶,equipmentId:文本,operations:列表(7,选项(改铸工序)),materialIds:材料,
    keywords:目标.keywords,shape:目标.shape,subtype:目标.subtype,...装备文案,
    toolId:文本,fireId:文本,beast:文本,puppet:文本},['step','equipmentId','operations','materialIds']),
];
export const 生产行动=生产工具集.slice(1).map(t=>t.function.name);
function 检查(name,a){
  const p=生产工具集.find(t=>t.function.name===name)?.function.parameters;
  if(!p || !a || typeof a!=='object'||Array.isArray(a)) throw Error('未知生产请求');
  for(const k of p.required) if(!Object.hasOwn(a,k)) throw Error('缺少 '+k);
  const valid=(v,d)=>d.type==='integer'?Number.isSafeInteger(v)&&v>=d.minimum&&v<=(d.maximum??Number.MAX_SAFE_INTEGER)
    :d.type==='array'?Array.isArray(v)&&v.length>=1&&v.length<=d.maxItems&&new Set(v).size===v.length&&Array.from(v).every(x=>valid(x,d.items))
    :d.type==='object'?!!v&&typeof v==='object'&&!Array.isArray(v)&&Object.entries(v).every(([k,x])=>Object.hasOwn(d.properties,k)&&valid(x,d.properties[k]))
    :d.enum?d.enum.includes(v):typeof v==='string'&&!!v.trim()&&v.trim()===v&&v.length<=96;
  for(const [k,v] of Object.entries(a)) if(!Object.hasOwn(p.properties,k)||!valid(v,p.properties[k])) throw Error('不接受生产参数 '+k);
}
const 自有=(o,k)=>Object.hasOwn(o??{},k)?o[k]:undefined;
const 新号=(表,前缀)=>{
  let i=Object.keys(表).length+1;
  while(Object.hasOwn(表,前缀+i)) i++;
  return 前缀+i;
};
const 标准=x=>JSON.stringify(x,(_,v)=>v&&typeof v==='object'&&!Array.isArray(v)?Object.fromEntries(Object.entries(v).sort(([a],[b])=>a<b?-1:a>b?1:0)):v);
function 登记(save,def){
  const 库=save.物品库;
  const key=标准(def);
  const 已有=Object.keys(库).find(k=>库[k].名称===def.名称&&标准(库[k])===key);
  if(已有) return 已有;
  const id=新号(库,'制造/');
  库[id]=物品定义({[id]:def},id);
  return id;
}
function 技艺名(a){
  if(a.shape && a.form!=='装备') throw Error('只有装备可指定外形');
  if(a.form!=='装备'&&['slot','bias',...Object.keys(装备文案)].some(k=>Object.hasOwn(a,k))) throw Error('只有装备可定制部位、名称、描述、倾向或攻击动作');
  if(a.subtype && !['装备','傀儡'].includes(a.form)) throw Error('只有装备和傀儡可填子类');
  if(a.trait && (a.form!=='傀儡'||!a.specialty)) throw Error('傀儡生产词条需要生产特长');
  if(a.specialty&&!['火焰','器具','傀儡'].includes(a.form)) throw Error('该产物不接受生产特长');
  if(['器具','火焰'].includes(a.form)&&!a.specialty) throw Error('请指定生产工具用途 specialty');
  if(a.form==='装备'&&!Object.hasOwn(子类模板,a.subtype)) throw Error('装备子类可选 '+Object.keys(子类模板).join('、'));
  return ({丹药:'炼丹',灵酒:'炼丹',毒物:'医术',蛊虫:'医术',符箓:'制符'})[a.form]??'炼器';
}
const 书名={丹药:'丹方',灵酒:'酒方',符箓:'符谱',毒物:'药方',蛊虫:'蛊方',爆珠:'炼珠图',其他:'制法',装备:'铸谱',傀儡:'机巧图',器具:'制器图',火焰:'炼火诀'};
function 成品(save,a,分析,品质,加成,种子,炉炼=false){
  const 故事=叙述参数(a);
  const L=分析.L,Q=品质表.indexOf(品质),大=大境界[L];
  const 制造精华=成品精华(分析.材料,精华总量(L,Q)),五行=主五行(制造精华);
  const 炉加成=炉炼?{灵炉加成}:{};
  const 随机=取样(种子),环境={随机,制造精华,额外百分比:加成,...炉加成};
  const 关键词=[...(a.keywords??[])].sort();
  const 基本={L,Q,五行,关键词};
  const 已用=Object.values(save.物品库).map(x=>x.名称);
  if(a.form==='装备'){
    const 装备=生成装备成品({...基本,子类:a.subtype,位置:a.slot,名称:a.name,描述:a.description,
      倾向:a.bias,攻击动作:a.attacks},{...环境,描述分类:a.shape,器型名:a.subtypeName});
    return {物品:装备};
  }
  if(a.form==='傀儡'){
    const r=生成伙伴({类别:'傀儡',L,Q,关键词,...(五行!=='混沌'&&{五行}),...(a.subtype&&{原型:a.subtype}),
      ...(a.specialty&&{生产特长:a.specialty}),...(a.trait&&{生产词条:a.trait})},{随机});
    if(r.未匹配.length) throw Error('傀儡技能未匹配 '+r.未匹配.join('、'));
    if(加成||炉炼) r.单位.技能.forEach((id,i)=>{
      const 模板=r.单位.成长.技能[i];
      if(加成)模板.制造加成=加成;
      Object.assign(模板,炉加成);
      r.功法库[id]=重算技能(r.功法库[id],模板,L,Q);
    });
    r.单位.成长.精华.机体=r.单位.五行精华=制造精华;
    r.单位.灵气容量=10**L+制造精华.水;
    return {傀儡:r};
  }
  if(['器具','火焰'].includes(a.form)){
    const 名文=拟名({形式:a.form,技艺:a.specialty,品质,五行,词条:关键词[0]??'精工',种子:[种子,a.specialty,关键词],已用});
    return {物品:生成生产工具({...名文,大境界:大,品质,子类:a.form,生产特长:a.specialty,生产词条:关键词,...炉加成})};
  }
  const {物品}=生成消耗品({...基本,...故事,形式:a.form},{...环境,命名种子:种子,已用});
  return {物品:Object.assign(物品,炉加成)};
}

function 备料(save,a){
  if(a.materialIds){
    if(a.realm||a.quality) throw Error('已有材料时境界和品质由材料决定');
    return a.materialIds;
  }
  if(!a.realm||!a.quality) throw Error('独立生成配方需要境界与品质');
  const 种子=[a.realm,a.quality,a.form,a.subtype,[...(a.keywords??[])].sort(),a.specialty];
  const rng=取样(种子);
  const 起=Math.floor(rng()*5);
  return Array.from({length:2+Math.floor(rng()*2)},(_,i)=>{
    const 行='金水木火土'[(起+i)%5];
    const {名称,描述}=素材文案({行,L:大境界.indexOf(a.realm),Q:品质表.indexOf(a.quality),种子,形式:a.form,序:i});
    const 五行精华=Object.fromEntries([...'金木水火土'].map(k=>[k,k===行?精华总量(大境界.indexOf(a.realm),品质表.indexOf(a.quality)):0]));
    return 登记(save,{类型:'素材',名称,描述,大境界:a.realm,品质:a.quality,五行精华});
  });
}
function 材料表(save,ids){
  return ids.map(物品ID=>{
    const x=物品定义(save.物品库,物品ID);
    if(x.类型!=='素材') throw Error(x.名称+'不是素材');
    return {...x,物品ID};
  });
}
function 记录配方(save,a,分析,品质,加成,来源,预制,灵炉原品){
  const 材料=[...a.materialIds];
  const 技艺=技艺名(a);
  const 种子=[材料,a.form,a.subtype??''];
  const 定义=预制??成品(save,a,分析,品质,加成,种子);
  const 物=定义.物品??定义.傀儡.单位;
  const {名称,描述,...数值}=物;
  // 数值相同的显式外观也要能分别复刻。自动拟名不参与去重，首创仍由已知用料判断。
  const 外观=({shape,name,description}={})=>标准({shape,name,description});
  const 定制=a.form==='装备'?structuredClone(Object.fromEntries(
    ['slot','subtype','subtypeName','shape','name','description','attacks','bias','keywords'].filter(k=>a[k]!==undefined).map(k=>[k,a[k]]))):null;
  const 配方库=save.配方库??={};
  for(const [id,x] of Object.entries(配方库)){
    if(x.来源!==来源||x.灵炉原品!==灵炉原品||x.形式!==a.form||标准(x.材料)!==标准(材料)) continue;
    if(定制&&外观(x.定制)!==外观(定制)) continue;
    const 已有=x.傀儡?.单位??save.物品库[x.产物ID];
    if(!已有) continue;
    const {名称:名,描述:文,...旧}=已有;
    if(标准(旧)===标准(数值)&&标准(x.傀儡?.功法库)===标准(定义.傀儡?.功法库)) return id;
  }
  const id=新号(配方库,'配方/');
  const 物名=名称??定义.傀儡.名称;
  const 尾=书名[a.form]??'制法';
  const 名=物名+(物名.endsWith(尾[0])?尾.slice(1):尾);
  const 同名=Object.values(配方库).filter(x=>x.名称===名||x.名称.startsWith(名+'·')).length;
  配方库[id]={名称:同名?名+'·第'+(同名+1)+'式':名,来源,技艺,材料,形式:a.form,...(定制&&{定制}),
    ...(灵炉原品&&{灵炉原品}),...(定义.傀儡?定义:{产物ID:登记(save,物)})};
  return id;
}
function 掌握(p,id){
  const ids=p.持有.配方??=[];
  if(ids.includes(id)) return false;
  ids.push(id);
  return true;
}
export function 查询生产(save,who){
  const p=save.人物[who],h=p.持有;
  const 物品=Object.entries(h.物品??{}).flatMap(([物品ID,数量])=>{
    const x=save.物品库[物品ID];
    const 喂养=器具喂养加成(x);
    return x&&(x.类型==='素材'||x.类型==='工具'||x.内容?.配方ID||x.内容?.功法ID)?[{物品ID,数量,...x,...(喂养&&{喂养效率:'+'+喂养+'%'})}]:[];
  });
  const 伙伴=['灵兽','傀儡'].flatMap(类别=>Object.entries(h[类别]??{}).flatMap(([名称,x])=>x.生产特长?
    [{类别,名称,大境界:x.大境界??x.修炼进度.大境界,品质:x.品质,生产特长:x.生产特长,生产词条:x.生产词条,战斗技能:x.技能.map(id=>save.功法库[id]?.名称??id)}]:[]));
  const 装备=Object.entries(h.装备??{}).flatMap(([装备ID,x])=>(x.来源??'正式')==='正式'
    ?[{装备ID,完整度:x.完整度,...save.物品库[x.物品ID]}]:[]);
  const 可用=建立功法索引({...save,参战:{[who]:{}}}).get(who);
  const 功法=(h.功法??[]).map(功法ID=>{
    const 术=save.功法库[功法ID],词=生产辅助词(可用.get(功法ID));
    return {功法ID,名称:术.名称,...(词&&{类型:术.类型,大境界:术.大境界,生产辅助:词.修正+词.数值,
      ...(术.类型==='阵法'?{formationId:功法ID}:{运转中:p.运转功法?.心法===功法ID})})};
  });
  const 灵炉=hasRelic(save,who,'furnace')&&{来源:relicName('furnace'),规则:'新制与复刻自动叠加普通器具，必成，正常降品后升一品（天封顶），词条预算再增五成。消耗品每份出两件。'};
  return {...(灵炉&&{灵炉}),技艺:p.技艺.生产类,物品,伙伴,装备,功法,出战配置:p.出战配置,...灵兽清单(save,h),配方:(h.配方??[]).map(id=>配方详情(save,id))};
}
// 生产按行动开始时已学、未越阶的功法取值。仅传递强度，分数和总上限仍由生产辅助统一结算。
function 生产术法(save,who,技艺,目标L,formationId){
  const 心法=save.人物[who].运转功法?.心法;
  if(心法==null&&formationId==null) return {};
  const 可用=建立功法索引({...save,参战:{[who]:{}}}).get(who);
  const 结果={};
  for(const [槽,类型,id] of [['功法','心法',心法],['阵法','阵法',formationId]]){
    if(id==null) continue;
    const 术=可用.get(id);
    // 自动来源缺席时按无加成处理。显式布阵须在耗时投料前核实资格。
    if(槽==='功法'&&!术) continue;
    if(术?.类型!==类型) throw Error('请选本人已学且境界允许的'+类型);
    const 词=生产辅助词(术);
    const 强度=词?.修正===技艺+'辅助'?parseFloat(词.数值)/100*辅助折算(目标L,大境界.indexOf(术.大境界)):0;
    if(强度) 结果[槽]={名称:术.名称,强度};
    else if(槽==='阵法') throw Error('须选择能辅助本次'+技艺+'的阵法');
  }
  return 结果;
}

function 工序分析(save,who,技艺,素材,a,其他){
  const 术法=生产术法(save,who,技艺,大境界.indexOf(素材[0].大境界),a.formationId);
  const 辅助={...其他};
  for(const [槽,x] of Object.entries(术法)) 辅助[槽]=x.强度;
  const p=save.人物[who];
  const 分析=分析生产({人物L:层级(p.修炼进度.大境界,p.修炼进度.小境界),熟练度:p.技艺.生产类[技艺],技艺,素材,辅助});
  if(Object.keys(术法).length){
    分析.术法辅助=Object.entries(术法).map(([槽,x])=>({类型:槽==='功法'?'心法':槽,名称:x.名称,分数:分析.助力.明细[槽]}));
  }
  return 分析;
}
function 辅助表(save,h,技艺,a,目标L,炉炼){
  const out={};
  for(const [槽,子类,id] of [['工具','器具',a.toolId],['火焰','火焰',a.fireId]]){
    const 候选=Object.entries(h.物品??{}).filter(([k,n])=>{
      const x=save.物品库[k];
      return Number.isSafeInteger(n)&&n>0&&x?.类型==='工具'&&x.子类===子类&&x.生产特长===技艺;
    });
    const 分=k=>{
      const x=save.物品库[k];
      return (品质表.indexOf(x.品质)+1)*辅助折算(目标L,大境界.indexOf(x.大境界));
    };
    const 选=id?候选.find(([k])=>k===id):候选.sort(([a],[b])=>分(b)-分(a))[0];
    // 已获灵炉且未指定器具时可空槽生产，不虚构任何普通器具收益。
    if(!选&&(id||槽==='工具'&&!炉炼)) throw Error('缺少可用的'+技艺+子类);
    if(选) out[槽]=save.物品库[选[0]];
  }
  for(const [类别,名称] of [['灵兽',a.beast],['傀儡',a.puppet]]){
    if(!名称) continue;
    const u=自有(h[类别],名称);
    if(!u||u.生产特长!==技艺||!(u.数量>0)) throw Error('没有对应生产特长的'+类别);
    if(类别==='傀儡'&&u.资源池.结构损失>=u.数量*傀儡参数(u).结构上限) throw Error('傀儡已经停机');
    out[类别]=u;
  }
  return out;
}
function 入库(save,p,recipe,n){
  if(!n) return;
  const h=p.持有;
  if(recipe.傀儡){
    const {名称,单位,功法库}=recipe.傀儡;
    const 表=h.傀儡??={};
    const 名=Object.hasOwn(表,名称)?新号(表,名称+'·'):名称;
    const u=structuredClone(单位);
    u.技能=u.技能.map(id=>{
      const key=新号(save.功法库,'制造/机巧/');
      save.功法库[key]=structuredClone(功法库[id]);
      return key;
    });
    u.数量=n;
    表[名]=u;
  }else if(装备类型.includes(save.物品库[recipe.产物ID].类型)){
    装备入库(save,h,recipe.产物ID,n);
  }else{
    const id=recipe.产物ID;
    const 总数=(h.物品[id]??0)+n;
    if(!Number.isSafeInteger(总数)) throw Error('库存数量越界');
    h.物品[id]=总数;
  }
}

// 作者定价不参与固定药效与用料校验，兼容未写定价的旧条目。
function 固定内容(x){
  if(!x) return;
  const {价值,...内容}=x;
  return 标准(内容);
}
function 登记筑基丹方(save,a){
  if(a.form!=='丹药'||a.keywords.length!==1||Object.keys(a).some(k=>!['step','form','keywords'].includes(k)))
    throw Error('筑基丹方固定用料与品阶，只填 form 丹药和 keywords ["筑基丹方"]');
  const 库=save.配方库??={};
  for(const [表,id,定义] of [[库,筑基丹方ID,筑基丹方],...Object.keys(筑基物品).map(k=>[save.物品库,k,物品定义(筑基物品,k)])]){
    if(Object.hasOwn(表,id)){
      if(固定内容(表[id])!==固定内容(定义)) throw Error('固定条目编号冲突 '+id);
      continue;
    }
    表[id]=structuredClone(定义);
  }
  return {...配方详情(save,筑基丹方ID),bookId:筑基丹书ID,摘要:'已登记《筑基丹方》，未交付、未掌握，未生产成品。'};
}

// 仅将配方与商品定义写入库。物品的购买、赠送或剧情发放由持有系统处理。
function 典籍与工具(save,name,a){
  if(name==='generate_production_tool'){
    const 种子=[a.realm,a.quality,a.form,a.specialty,a.keywords, Object.keys(save.物品库).length];
    const 随机=取样(种子),五行=a.form==='火焰'?'火':'金木水火土'[Math.floor(随机()*5)];
    const 词条=a.keywords??[生产词条池[Math.floor(随机()*生产词条池.length)]];
    const 文字=拟名({形式:a.form,技艺:a.specialty,品质:a.quality,五行,种子,词条:词条[0],已用:Object.values(save.物品库).map(x=>x.名称)});
    const 工具=生成生产工具({...文字,大境界:a.realm,品质:a.quality,子类:a.form,生产特长:a.specialty,生产词条:词条});
    const 加成=器具喂养加成(工具);
    return {工具,物品ID:登记(save,工具),...(加成&&{喂养效率:'+'+加成+'%'}),摘要:'已拟定商品「'+工具.名称+'」，未交付玩家。'};
  }
  const materialIds=备料(save,a);
  const 素材=材料表(save,materialIds);
  const 分析=分析生产({人物L:0,熟练度:0,技艺:技艺名(a),素材});
  const id=记录配方(save,{...a,materialIds},分析,素材[0].品质,10,'普通');
  const detail=配方详情(save,id);
  const 残本=a.completeness<100;
  if(残本&&Object.values(save.物品库).some(x=>x.内容?.配方ID===id&&x.完整度<100&&x.完整度!==a.completeness))
    throw Error('同一配方已有其他完整度的残本');
  const 书名=detail.名称+(残本?'·残本':'');
  const bookId=登记(save,{类型:'典籍',名称:书名,...(残本&&{完整度:a.completeness}),描述:'记载'+detail.产物.名称+'的用料顺序与制法。',大境界:detail.产物.大境界,品质:detail.产物.品质,内容:{配方ID:id}});
  return {...detail,bookId,...(残本&&{完整度:a.completeness}),摘要:'生成《'+书名+'》典籍，未交付、未掌握，未生产成品。'};
}

// 配方仍按有序投料和成品定义登记。首创只看本人已知的同一形式与同组原料，
// 调整顺序、更名或工艺提升可留下不同配方，但不再领取该组原料的首次研发奖励。
function 已知用料(save,p,形式,ids){
  // 改名可产生新的物品 ID，首创按相同品阶和精华分布的多重集比较，不保存加工历史。
  const 组合=材料=>标准(材料.map(k=>{
    const x=自有(save.物品库,k);
    return x?.类型==='素材'?标准([x.大境界,x.品质,x.五行精华]):k;
  }).sort());
  const 本次=组合(ids);
  return (p.持有.配方??[]).some(id=>{
    const x=自有(save.配方库,id);
    return x?.形式===形式&&x.材料.length===ids.length&&组合(x.材料)===本次;
  });
}

function 结转生产(p,分析,技艺,产物,成品数,首次研发=false){
  const 来源L=大境界.indexOf(产物.大境界);
  const g=生产成长(分析,{成品数,首次研发,来源L,余量:p.技艺余量?.[技艺]});
  写入技艺(p,'生产类',技艺,g.新值,g.余量);
  return g;
}

function 改铸(input,who,a,分析){
  const p=input.人物[who],实例=自有(p.持有.装备,a.equipmentId);
  if(!实例||(实例.来源??'正式')!=='正式'||!Number.isInteger(实例.完整度)) throw Error('请指定持有的正式装备实例');
  const 原件=物品定义(input.物品库,实例.物品ID);
  if(!装备类型.includes(原件.类型)) throw Error('实例未引用装备');
  if(Object.values(input.配方库??{}).some(x=>x.来源==='特殊'&&x.产物ID===实例.物品ID)
    &&a.operations.some(k=>k!=='修复')) throw Error('特殊配方装备仅可修复');
  const {物,完整度,表现,附加难度,分钟}=改铸方案(原件,实例,a,分析);
  if(分析.记录)分析.记录.计划秒=分钟*60;
  if(完整度===实例.完整度&&标准(物)===标准(原件)) throw Error('改铸未产生变化');
  const out=推进时间(input,who,分钟*60),next=out.save,actor=next.人物[who];
  const 完成=out.elapsedSeconds===分钟*60&&!out.reason;
  const 消耗=Number(out.elapsedSeconds>0);
  for(const k of a.materialIds) if((actor.持有.物品[k]-=消耗)===0) delete actor.持有.物品[k];
  const target=actor.持有.装备[a.equipmentId];
  let 成长;
  if(完成){
    if(标准(物)!==标准(原件)) target.物品ID=登记(next,物);
    target.完整度=完整度;
    成长=结转生产(actor,分析,'炼器',物,1);
  }
  const 摘要=完成?'「'+原件.名称+'」完成'+a.operations.join('、')+'，成为'+物.大境界+物.品质+'品「'+物.名称+'」，完整度 '+完整度+'，炼器 +'+成长.实得:'改铸中断，保留原装备';
  out.生产={摘要,...(分析.术法辅助&&{术法辅助:分析.术法辅助}),装备ID:a.equipmentId,原件,产物:next.物品库[target.物品ID],产物ID:target.物品ID,
    完整度:target.完整度,表现,附加难度,实际:Number(完成),材料:a.materialIds,消耗,技艺:'炼器',技艺收益:成长?.实得??0,首次研发:false,...(成长&&{成长})};
  return out;
}

export function 执行生产(input,who,name,a,记录){
  const out=生产结算(input,who,name,a,记录);
  if(out.生产?.产物||out.生产?.工具) out.生产.估值=生产参考价(out.save,out.生产);
  return out;
}

function 生产结算(input,who,name,a,记录){
  检查(name,a);
  if(input.战况) throw Error('战斗中无法生产');
  const save=structuredClone(input),p=save.人物[who],h=p.持有;
  if(name==='inspect_crafting') return 查询生产(save,who);
  if(['feed_beast','teach_beast','set_companion','encounter_beast'].includes(name))
    return 灵兽操作(save,who,name,a);
  if(name==='process_material'){
    if(save.在途) throw Error('请先结束赶路');
    const x=取素材(save,h,a.materialId,1);
    const 分析=工序分析(save,who,'炼器',[x],a);
    if(记录){
      分析.记录=记录;
      Object.assign(记录,{能力:分析.能力,辅助:分析.助力.合计,计划秒:7200});
    }
    return 加工素材(input,who,a,x,分析);
  }
  if(a.keywords?.some(k=>筑基丹关键词.includes(k))){
    if(name!=='generate_recipe') throw Error('筑基丹只能学习固定筑基丹方后用 craft_batch 炼制');
    return {save,elapsedSeconds:0,变化:{},生产:{即时:true,...登记筑基丹方(save,a)}};
  }
  if(!['craft_item','craft_batch','evolve_equipment'].includes(name))
    return {save,elapsedSeconds:0,变化:{},生产:{即时:true,...典籍与工具(save,name,a)}};
  if(save.在途) throw Error('请先结束赶路');
  const 改=name==='evolve_equipment',自由=name==='craft_item'||改;
  if(!自由&&!h.配方?.includes(a.recipeId)) throw Error('未掌握该配方');
  const 配方=自由?null:配方详情(save,a.recipeId);
  const 技艺=改?'炼器':自由?技艺名(a):配方.技艺;
  const ids=自由?a.materialIds:配方.材料;
  const 素材=材料表(save,ids),数量=a.quantity??1;
  if(配方){
    const L=大境界.indexOf(配方.产物.大境界);
    if(L<0||L>大境界.indexOf(素材[0].大境界)) throw Error('配方产物境界无效或超过主材上限');
    if(配方.产物.效果?.突破门槛==='筑基' && (a.recipeId!==筑基丹方ID||
      标准(save.配方库[a.recipeId])!==标准(筑基丹方)||
      [配方.产物ID,...ids].some(id=>固定内容(save.物品库[id])!==固定内容(筑基物品[id]))))
      throw Error('旧筑基丹配方不可复刻，请学习固定筑基丹方');
  }
  for(const x of 素材) 取素材(save,h,x.物品ID,数量);
  // 灵炉独立于器具槽，不改普通器具的选择、资格、词条或加分。
  const 炉炼=!改&&hasRelic(save,who,'furnace');
  if(配方?.灵炉原品){
    if(!炉炼)throw Error('此方超出普通品阶或预算，须获得'+relicName('furnace')+'才能复刻');
    if(配方.产物.品质!==炉炼升品(配方.灵炉原品))throw Error('灵炉配方品阶不匹配');
  }
  const 辅助=辅助表(save,h,技艺,a,大境界.indexOf(素材[0].大境界),炉炼);
  const 分析=工序分析(save,who,技艺,素材,a,辅助);
  if(记录){
    分析.记录=记录;
    Object.assign(记录,{能力:分析.能力,辅助:分析.助力.合计,器具:分析.助力.明细.工具,共鸣:分析.共鸣加分});
  }
  if(改) return 改铸(input,who,a,分析);
  // 沿用试算默认值。装备和机关单独成形，普通消耗品一炉八份。
  const 形式=自由?a.form:配方.形式;
  const 消耗品=自由?Object.hasOwn(形式表,形式):配方.产物.类型==='消耗品';
  const 基础炉量=消耗品?8:1;
  const 计划={数量,基础炉量,每炉分钟:60,配方品质:配方?.灵炉原品??配方?.产物.品质};
  const plan=工序计划(分析,计划,炉炼);
  const 倍数=炉炼&&消耗品?2:1;
  if(!自由&&!plan.复刻.可复刻) throw Error('未达稳定复刻门槛，还差 '+(-plan.复刻.表现)+' 分');
  let id=a.recipeId,首次登记=false,首次研发=false;
  // 先试制校验，实际完炉后才在计时结果上分配编号，保留期间新增的遗骸等定义。
  let 预制,灵炉原品;
  if(plan.研发?.成功){
    const {品质,额外百分比}=plan.研发;
    const 种子=[ids,a.form,a.subtype??''];
    try{
      预制=成品(save,a,分析,品质,额外百分比,种子);
    }catch(e){
      if(!炉炼||e?.constructor!==Error)throw e;
      // 普通档容不下点名效果时，用升品后的实际预算完整重试，仍过同一生成器的参数校验。
      预制=成品(save,a,分析,炉炼升品(品质),额外百分比,种子,true);
      灵炉原品=品质;
    }
  }
  const out=推进时间(input,who,plan.总分钟*60);
  const next=out.save,actor=next.人物[who];
  const 每炉秒=plan.单炉分钟*60;
  // 同秒寿尽或气血耗尽优先，已投入的材料仍然消耗。
  const 完炉=Math.max(0,Math.floor((out.elapsedSeconds-Number(!!out.reason))/每炉秒));
  const 已投=Math.ceil(out.elapsedSeconds/每炉秒);
  const 已用份数=n=>n===0?0:Math.min(数量,Number(自由)+Math.max(0,n-Number(自由))*plan.单炉容量);
  const 消耗=已用份数(已投),实做=Math.min(已用份数(完炉),plan.成品数),实际=实做*倍数;
  // 与真实投料共用同一个分界。超长任务保留成果和总账，避免历史楼层膨胀。
  if(记录&&已投>0&&已投<=96){
    Object.assign(记录,{计划秒:plan.总分钟*60,基础炉量,容量:plan.单炉容量,逐件:[],炉次:[]});
    if(plan.研发?.成功){
      const {工艺档,材料档,额外百分比}=plan.研发;
      记录.品质={craft:工艺档,material:材料档,bonus:额外百分比};
    }
    for(let i=0;i<已投;i++){
      const paid=已用份数(i+1)-已用份数(i);
      const count=Math.max(0,Math.min(paid,实做-已用份数(i)))*倍数;
      记录.炉次.push({kind:自由&&!i?'试制':'复刻',seconds:Math.min(每炉秒,out.elapsedSeconds-i*每炉秒),
        paid,count,interrupted:i>=完炉});
    }
  }
  for(const k of ids) if((actor.持有.物品[k]-=消耗)===0) delete actor.持有.物品[k];
  let detail,成长;
  if(实际){
    if(预制){
      id=记录配方(next,a,分析,plan.研发.品质,plan.研发.额外百分比,'自创',预制,灵炉原品);
      首次登记=!h.配方?.includes(id);
      首次研发=首次登记&&!已知用料(save,p,形式,ids);
      掌握(actor,id);
    }
    // 同方再次研发会复用已登记的名称。仅从该定义派生成品，避免重新拟名导致同方库存分裂。
    let 成方=next.配方库[id];
    if(炉炼&&!成方.灵炉原品){
      const 炉产=炉炼成品(成方.傀儡?{傀儡:成方.傀儡}:{物品:next.物品库[成方.产物ID]});
      成方={...成方,...(炉产.傀儡?炉产:{产物ID:登记(next,炉产.物品)})};
    }
    detail=配方详情({物品库:next.物品库,配方库:{[id]:成方}},id);
    入库(next,actor,成方,实际);
    成长=结转生产(actor,分析,技艺,detail.产物,实做,首次研发);
    if(倍数===2&&记录?.逐件)记录.逐件=记录.逐件.flatMap(n=>[n,0]);
  }
  if(out.elapsedSeconds>=86400) delete next.天气;
  const 技艺收益=成长?.实得??0;
  const 判定=plan.研发??plan.复刻;
  const 灵炉=炉炼&&{来源:relicName('furnace'),原表现:判定.原表现,终表现:判定.表现,原品:plan.研发?.品质??计划.配方品质,
    预算加成:灵炉加成,倍数,实做,专用:!!(灵炉原品||配方?.灵炉原品)};
  const 摘要=[实际?'制成「'+detail.产物.名称+'」×'+实际:'未制成物品',
    实际&&首次登记?'掌握《'+detail.名称+'》':'',
    实际&&灵炉?灵炉.来源+'必成，'+灵炉.原品+'品→'+detail.产物.品质+'品，词条预算再加五成'+(倍数===2?'，产量翻倍':'')+(灵炉.专用?'，仅获得此灵宝后可复刻':''):'',
    实际&&实做<数量&&!out.reason?'未达稳定复刻门槛，停止追加生产':'',
    '每种素材消耗 '+消耗+' 份',技艺+' +'+技艺收益].filter(Boolean).join('，');
  out.生产={摘要,...(分析.术法辅助&&{术法辅助:分析.术法辅助}),技艺,技艺收益,首次登记:!!实际&&首次登记,首次研发:!!成长?.首次研发,...(成长&&{成长}),实际,消耗,完炉,材料:ids,
    辅助:Object.fromEntries(Object.entries(辅助).map(([k,v])=>[k,v.名称??(k==='灵兽'?a.beast:a.puppet)])),
    表现:判定?.表现,...(灵炉&&{灵炉}),可复刻:!!实际&&plan.复刻.可复刻,...detail};
  return out;
}
