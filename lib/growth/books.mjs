import { 工具 } from '../inventory/tools.mjs';
import { 大境界, 品质系数 } from '../balance/prices.mjs';
import { 物品定义 } from '../combat/items.mjs';
import { 心法可选项, 阵法聚灵, 生产辅助项, 生产辅助词 } from '../effects/practice.mjs';
import { 功法类型 } from '../combat/arts.mjs';
import { 生成功法, 登记功法 } from '../arts/generate.mjs';
import { 技艺表 } from '../noncombat/check.mjs';
import { 取样 } from '../crafting/names.mjs';
import { 研习结算 } from './training.mjs';
import { 抄录报价, 抄录结算 } from './scribe.mjs';
import { 查阅典籍, 研读 } from './study.mjs';

const 文本={type:'string',minLength:1,maxLength:256};
const site={...文本,description:'仅填当前场景已接触的机缘原名，不能同时指定书册、功法或配方 ID。'};
const step={type:'integer',minimum:1};
const 选项=列表=>({type:'string',enum:列表});
export const 典籍工具集=[
  工具('inspect_books','只读查看持有的典籍，可指定 bookId。查现场参悟资格改填 site。返回已读状态、门槛、耗时、限制与收益。',{bookId:文本,site},[]),
  工具('generate_book','登记技艺专著或功法传本，不交付、不授艺。name 是不带书名号的书名。专著填 skill，功法填 artType 并可选 element。残本仅传原书名及 completeness，同书只登记一种残本。登记配方书请选生产改铸组。',{
    step,name:{...文本,maxLength:36},realm:选项(大境界),quality:选项(Object.keys(品质系数)),
    completeness:{type:'integer',minimum:1,maximum:100,description:'完整度百分比，默认 100。残本削减功法预算，技艺收益按完整度平方计算。'},
    skill:选项(技艺表),artType:选项(功法类型),element:选项(['金','木','水','火','土','混沌']),
    keywords:{type:'array',items:选项([...心法可选项,'双修让利','聚灵']),minItems:1,maxItems:2,uniqueItems:true,
      description:'阵法选聚灵或一项生产辅助。心法选修炼、判定或生产辅助词条。双修分配比例增加本人份额，双修让利减少本人份额。地、天品心法可选两项，场景至多一项。'}
  },['step','name','realm','quality']),
  工具('study_book','玩家明确研读或现场参悟时使用。持有典籍含配方书填 bookId，现场填 site，二选一。读完配方全本返回研读.配方，残方仅增加技艺。整册计时，未达标不耗时，中断不授艺。',{
    step,bookId:文本,site
  },['step']),
  工具('practice_skill','按指定时间研习一门技艺。自练不填 npcName。已约定指导时填在场人物姓名，默认由对方指导玩家，teach 为玩家教对方。按学员的研习效率结算熟练度，已含双方时间。',{
    step,skill:选项(技艺表),npcName:文本,mode:选项(['learn','teach']),
    duration:{type:'object',additionalProperties:false,required:['value','unit'],properties:{value:{type:'integer',minimum:1},unit:选项(['秒','分','刻','时辰','日','月','年'])}}
  },['step','skill','duration']),
  工具('scribe_book','抄书填 bookId，现场拓印填允许拓印的 site，默写已掌握内容填 artId 或 recipeId。只填一项。按册计时扣灵石，不自动出售。',{
    step,bookId:文本,site,artId:文本,recipeId:文本,quantity:{type:'integer',minimum:1,maximum:9999}
  },['step'])
];
export const 典籍行动=典籍工具集.slice(1).map(t=>t.function.name);

function 校验(name,args){
  const schema=典籍工具集.find(t=>t.function.name===name)?.function.parameters;
  if(!schema||!args||typeof args!=='object'||Array.isArray(args)) throw Error('无效的典籍请求');
  for(const k of schema.required) if(!Object.hasOwn(args,k)) throw Error('缺少 '+k);
  for(const [k,v] of Object.entries(args)){
    if(!Object.hasOwn(schema.properties,k)) throw Error('典籍参数无效 '+k);
    const f=schema.properties[k];
    if(f.type==='object'){
      if(!v||typeof v!=='object'||Array.isArray(v)) throw Error('典籍参数无效 '+k);
      continue; // 由共享时钟校验具体时长。
    }
    if(f?.type==='array'){
      if(!Array.isArray(v)||v.length<f.minItems||v.length>f.maxItems||new Set(v).size!==v.length||
        !Array.from(v).every(x=>f.items.enum.includes(x))) throw Error('典籍参数无效 '+k);
      continue;
    }
    if(f.type==='integer'?
      !Number.isSafeInteger(v)||v<f.minimum||v>(f.maximum??Number.MAX_SAFE_INTEGER):
      typeof v!=='string'||!v.trim()||v.trim()!==v||v.length>f.maxLength||(f.enum&&!f.enum.includes(v)))
      throw Error('典籍参数无效 '+k);
  }
}

// 这几类效果必须点名才会生成。原本与残本共用所选方向，数值由各自的完整度决定。
function 传本词条(术){
  const 聚灵=阵法聚灵(术);
  const 效果=术?.类型==='心法'?(术.特殊效果??[]).filter(e=>心法可选项.includes(e.修正)):[];
  const 选项=效果.map(e=>e.修正==='双修分配比例'&&e.数值.startsWith('-')?'双修让利':e.修正);
  if(聚灵) 选项.push('聚灵');
  if(术?.类型==='阵法'&&生产辅助词(术)) 选项.push(生产辅助词(术).修正);
  return {选项,聚灵,修炼词条:效果.map(e=>e.修正+e.数值)};
}

function 登记典籍(input,{name,realm,quality,skill,artType,element,keywords,completeness=100}){
  if(input.战况) throw Error('战斗中不能登记典籍');
  if(keywords){
    if(artType==='阵法'){
      if(keywords.length!==1||!['聚灵',...生产辅助项].includes(keywords[0])) throw Error('阵法可选聚灵或一项生产辅助');
    }else{
      if(artType!=='心法'||keywords.includes('聚灵')) throw Error('心法可选修炼、判定或生产辅助，聚灵仅限阵法');
      if(keywords.length>1&&!['地','天'].includes(quality)) throw Error('地品及以上心法可指定两项');
      if(keywords.includes('双修让利')&&keywords.includes('双修分配比例')) throw Error('双修分配只选一个方向');
    }
  }
  if(!!skill===!!artType||(skill&&element)) throw Error('请在技艺和功法类型中选一项，只有功法可以指定五行');
  if(/[<>《》/\\\r\n]/.test(name)) throw Error('书名请使用不带书名号的单行文字');
  const save=structuredClone(input);
  if(name.endsWith('·残本')) throw Error('请填原书名，用 completeness 指定残本');
  const 原号='典籍/'+(skill?'技艺':'功法')+'/'+name;
  const 残本=completeness<100,bookId=原号+(残本?'/残本':''),书名=name+(残本?'·残本':'');
  const 库=save.物品库;
  const 另本=库[原号+(残本?'':'/残本')];
  if(另本){
    const 术=save.功法库?.[另本.内容?.功法ID];
    if(artType) element??=术?.五行;
    if(另本.大境界!==realm||另本.品质!==quality||(skill?另本.内容?.技艺!==skill:术?.类型!==artType||element&&术.五行!==element))
      throw Error('原书与残本须保持同样的境界、品质和内容类型');
    if(artType){
      const {选项}=传本词条(术);
      if(keywords?.some(k=>!选项.includes(k))) throw Error('原书与残本的指定词条不符');
      if(选项.length) keywords=选项;
    }
  }
  if(Object.hasOwn(库,bookId)){
    const b=物品定义(库,bookId),术=save.功法库?.[b.内容?.功法ID];
    if(b.类型!=='典籍'||(b.完整度??100)!==completeness||b.大境界!==realm||b.品质!==quality||
      (skill?b.内容?.技艺!==skill:术?.类型!==artType||(element&&术.五行!==element)))
      throw Error('同名典籍已存在，不能更改品阶或内容');
  }else{
    let 内容={技艺:skill};
    if(artType){
      const 成品=生成功法({L:大境界.indexOf(realm),Q:Object.keys(品质系数).indexOf(quality),
        类型:artType,名称:书名,...(keywords&&{关键词:keywords}),...(element&&{五行:element})},{完整度:completeness,随机:取样([原号,realm,quality,artType,element])});
      内容={功法ID:登记功法(save.功法库,bookId,成品)};
    }
    库[bookId]={名称:书名,...(残本&&{完整度:completeness}),类型:'典籍',大境界:realm,品质:quality,描述:skill?'讲解'+skill+'要诀的专著。':'记载'+artType+'功法的传本。',内容};
    物品定义(库,bookId);
  }
  const 术=artType&&save.功法库[库[bookId].内容.功法ID];
  const {选项,聚灵,修炼词条}=传本词条(术);
  const 辅助=生产辅助词(术);
  if(keywords?.some(k=>!选项.includes(k))) throw Error('同名典籍内容不符或词条预算不足');
  return {save,elapsedSeconds:0,变化:{},书目:{bookId,典籍:库[bookId],...(artType==='心法'&&{修炼词条}),...(聚灵&&{聚灵}),...(辅助&&{生产辅助:辅助.修正+辅助.数值}),摘要:'《'+书名+'》已登记，未交付、未授艺。'}};
}

// 地点取当步存档，书目取程序加载的世界书。查阅和被拒的行动都不写入书目。
function 现场书目(input,节点表,site){
  if(input.战况||input.在途) throw Error('战斗或赶路中无法接触现场传承');
  const {节点,具体地点}=input.地点??{};
  const 候选=节点 && Object.hasOwn(节点表,节点) && 节点表[节点].gm?.studies;
  const 匹配=(候选||[]).filter(x=>x.site===site&&(!x.place||x.place===具体地点));
  if(匹配.length!==1) throw Error('当前地点无法接触该传承');
  const {book,bookId,rubbing}=匹配[0];
  if(!!book===!!bookId) throw Error('现场传承须绑定唯一书目');
  if(bookId){
    if(物品定义(input.物品库,bookId).类型!=='典籍') throw Error('现场传承须关联典籍');
    return {save:input,bookId,可拓印:rubbing===true};
  }
  const spec={...book,step:1};
  校验('generate_book',spec);
  const {save,书目}=登记典籍(input,spec);
  return {save,bookId:书目.bookId,可拓印:rubbing===true};
}

export function 执行典籍(input,who,name,args,在场=[],节点表={}){
  校验(name,args);
  if(name==='practice_skill') return 研习结算(input,who,args,在场);
  if(name==='generate_book') return 登记典籍(input,args);
  if(args.site){
    if(args.bookId||args.artId||args.recipeId) throw Error('现场传承与随身书稿只能指定一项');
    const {save,bookId,可拓印}=现场书目(input,节点表,args.site);
    if(name==='inspect_books'){
      const x=查阅典籍(save,who,bookId,args.site);
      return {...x,可拓印,...(可拓印&&{拓印:抄录报价(save.物品库[bookId])})};
    }
    if(name==='scribe_book'&&!可拓印) throw Error('这处传承无法拓印');
    const out=name==='scribe_book'
      ? 抄录结算(save,who,{bookId,quantity:args.quantity},args.site)
      : 研读(save,who,{bookId},args.site);
    if(out.reason&&!out.抄录?.完成册数){
      // 未参悟、未成册时仅保留时钟结算，撤下本次临时登记的书与功法。
      if(!Object.hasOwn(input.物品库,bookId)){
        const id=save.物品库[bookId].内容?.功法ID;
        if(id&&!Object.hasOwn(input.功法库,id)) delete out.save.功法库[id];
        delete out.save.物品库[bookId];
      }
    }
    return out;
  }
  if(name==='scribe_book') return 抄录结算(input,who,args);
  if(name==='inspect_books'){
    const x=查阅典籍(input,who,args.bookId);
    const 附价=b=>({...b,抄录:抄录报价(input.物品库[b.bookId])});
    return Array.isArray(x)?x.map(附价):附价(x);
  }
  return 研读(input,who,args);
}
