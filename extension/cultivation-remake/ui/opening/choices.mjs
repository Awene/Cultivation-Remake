// 试选页和酒馆建档共用同一套输入规则，派生读数以生成器重算为准。
import { 字段 } from '../../lib/character/profile/model.mjs';
import { 种族表 } from '../../lib/character/races.mjs';
import { newBasket, restoreBasket, suppliesCost } from './loadout.mjs';
import { legacyBody, spiritualRoot, checkBody, gradeCost } from './foundation.mjs';
import { stories, sexLabel, ensureStory, validateStory } from './stories.mjs';
import { newKit, kitCost, validateKit } from './study-kit.mjs';
import { validatePortrait } from './portrait.mjs';
import { chosenRelic } from './relics.mjs';
import { validatePartners } from './partners.mjs';
import { newYears, validateYears } from './years.mjs';
import { degree } from './opening-prices.mjs';

const versions=['朱砂试选1',...Array.from({length:8},(_,i)=>'月下问道试选'+(i+1))];
export const choiceVersion=versions.at(-1);
export const isHome=p=>!p.hidden&&['聚落','港口','城市','宗门'].includes(p.type);
export const rootPrice=s=>rootPrices[s.roots.includes('混沌')?'混沌灵根':spiritualRoot(s).品阶];
export const availablePoints=s=>degree[s.level][3]-rootPrice(s)-gradeCost(s.body.品阶)-suppliesCost(s.basket)-kitCost(s);
export {degree,elements,newChoices,freeRoots,rootPrices,stories,presets,sexLabel,presetChoices,sampleRequest,parseChoices};

const elements=字段.五行倾向.enum;
const freeRoots=()=>['金','木','水','火'];
const newChoices=()=>({level:2,roots:freeRoots(),body:legacyBody('凡骨'),bodyText:'',points:null,bodySeed:50,mortalRoot:'',mutation:'',basket:newBasket(),kit:newKit(),relic:''});
const rootPrices={五灵根:0,四灵根:0,三灵根:3,双灵根:6,单灵根:10,混沌灵根:12,无灵根:0};
const presets=[
  {name:'沈青舟',sex:0,yin:null,yang:true,race:'人族',origin:'',background:'年少时常随长辈入山，认得雪地里许多细微的踪迹。',L:4,elem:'水',seed:409,fight:['御物','咒法'],craft:[],story:0},
  {name:'陆长青',sex:0,yin:null,yang:true,race:'人族',origin:'',background:'',L:1,elem:'金',seed:50,fight:['御物'],craft:['制符'],story:1},
  {name:'林晚棠',sex:1,yin:true,yang:null,race:'人族',origin:'',background:'在药铺长大，常随家人进山采药。',L:0,elem:'木',seed:9,fight:['炼体'],craft:['医术','培育'],story:2}
];


function presetChoices(i){
  const s={portrait:null,appearance:'',freeIdentity:'',years:newYears(),partners:[],...structuredClone(presets[i]),...newChoices(),bodySeed:presets[i].seed};
  const a=stories[s.story];
  Object.assign(s,{loc:a.id,spot:'',prose:a.text});
  if(i===2)Object.assign(s,{loc:'loc_fj_04_005',spot:'药铺门前',prose:'晨雾还压在檐下，药铺的门刚卸了一扇。你把今早采来的草药铺在竹筛里，听见街口有人急声唤医。'});
  if(i===0)Object.assign(s,{loc:'loc_fj_04_002',spot:'',roots:['水'],body:legacyBody('先天剑体')});
  return s;
}

// 玩家不参与随机实力抽档。同阶基线只供生成人物时决定技艺熟练度，额外购买统一核价。
function sampleRequest(s){
  const r={姓名:s.name.trim()||'无名',种族:s.race,天资:'普通',L:s.L,体质:s.body,同阶实力:s.L?'普通':'入门',元阴:s.yin,元阳:s.yang,
    生平:['独行'],
    战斗倾向:s.L?s.fight:['炼体'],生产倾向:s.craft};
  if(s.origin.trim()&&种族表[s.race].length)r.原身=s.origin.trim();
  if(s.L)r.五行倾向=s.roots[0];
  return r;
}
function parseChoices(data,towns,catalog=[]){
  const s=presetChoices(1);
  const c=structuredClone(data?.选择);
  const check=ok=>{if(!ok)throw Error('请选择本页封存的开局试选文件')};
  check(c && typeof c==='object');
  const version=versions.indexOf(data.版本);
  if(data?.版本==='玉阙试选1'){
    Object.assign(c,newChoices(),{roots:[c.elem]});
    if(!towns.some(p=>p.id===c.loc))c.loc=towns.find(p=>p.id.slice(0,9)===String(c.loc).slice(0,9))?.id;
  }
  else check(version>=0);
  if(version<3){
    if(typeof c.body==='string')c.body=legacyBody(c.body);
    Object.assign(c,{mutation:'',mortalRoot:'',bodySeed:c.seed,points:null});
  }
  if(version<7){
    delete c.flavor;
    c.relic='';
    c.portrait=null;
  }
  if(version<6){
    delete c.power;
    Object.assign(c,{kit:newKit(),partners:[],years:newYears(),freeIdentity:''});
  }
  if(version<5){
    c.appearance='';
    delete c.buddy;
    delete c.wealth;
  }
  if(version<4){
    c.background=c.birth??'';
    c.bodyText='';
    delete c.birth;
    delete c.talent;
    if(c.L===0&&c.mortalRoot==='未检测'){
      c.mortalRoot='';c.roots=freeRoots();c.elem=c.roots[0];c.mutation='';
    }
  }
  check(Object.keys(c).length===Object.keys(s).length&&Object.keys(s).every(k=>Object.hasOwn(c,k)));
  check(Number.isInteger(c.level)&&!!degree[c.level]&&checkBody(c));
  c.basket=restoreBasket(c.basket,c.L,version<8);
  check(Array.isArray(c.roots)&&c.roots.length>=1&&c.roots.length<=5&&new Set(c.roots).size===c.roots.length&&
    c.roots.every(x=>elements.includes(x))&&(!c.roots.includes('混沌')||c.roots.length===1));
  check((c.L?['']:['','无灵根']).includes(c.mortalRoot));
  check(typeof c.mutation==='string'&&c.mutation.length<=16&&(!c.mutation||(!c.mortalRoot&&c.roots.length===1)));
  const enums={sex:[0,1],yin:[true,false,null],yang:[true,false,null],race:字段.种族.enum,
    L:字段.L.enum,elem:字段.五行倾向.enum,
    story:stories.map((_,i)=>i)};
  for (const [k,opts] of Object.entries(enums))check(opts.includes(c[k]));
  for (const [k,max] of Object.entries({name:10,origin:16,spot:24,appearance:300,prose:600,background:300}))check(typeof c[k]==='string'&&c[k].length<=max);
  if(!c.prose.trim())throw Error('请先在开局故事写下开篇');
  check(c.name.trim()&&towns.some(p=>p.id===c.loc)&&Number.isInteger(c.seed)&&c.seed>=0&&c.seed<=0xffffffff);
  for(const [k,items] of [['fight','战斗倾向'],['craft','生产倾向']]){
    check(Array.isArray(c[k])&&c[k].every(v=>字段[items].items.enum.includes(v))&&new Set(c[k]).size===c[k].length);
  }
  check(c.fight.length && !(c.name.trim() in Object.prototype)&&c.name.trim()!=='prototype'&&!/[<>\/\r\n]/.test(c.name));
  if(version<8)ensureStory(c);
  validateStory(c);
  // 兼容旧试选，已填的进度不带入新开局。
  delete c.years?.progress;
  validateYears(c);
  // 凡人不进入功法页。旧试选即使残留购买记录也不扣点、不发放。
  if(c.L===0)c.kit=newKit();
  validateKit(c);
  chosenRelic(c);
  validatePortrait(c.portrait);
  if(['player','玩家','厉无常','韩映雪'].includes(c.name.trim())||catalog.some(n=>n.name===c.name.trim()))
    throw Error('姓名和已有角色或玩家标识重复，请换一个名字。');
  validatePartners(c,catalog);
  return c;
}
