// node extension/art/资产变动/取样.mjs。各例从独立的雪谷存档结算，只写离线试阅。
import {writeFileSync,readFileSync} from 'node:fs'
import {createPlanDTurnSession} from '../../../extension/cultivation-remake/src/slice-session.mjs'
import {生成定义} from '../../../extension/cultivation-remake/lib/inventory/generate.mjs'
import {装备类型,读取装备} from '../../../extension/cultivation-remake/lib/combat/items.mjs'
import {完整度状态,实际精华} from '../../../extension/cultivation-remake/lib/combat/equipment.mjs'
import {摘录词条} from '../交锋战报/摘录词条.mjs'

const read=k=>JSON.parse(readFileSync(new URL('../../../extension/cultivation-remake/data/'+k+'.json',import.meta.url),'utf8'))
const data={rawGraph:read('fanjie_graph'),loreDomains:read('lore_domains'),hanPreset:read('preset_han'),hanLore:read('lore_han')}
const start=createPlanDTurnSession(data,{}).exportRecoveryDraft().stagedSave
const who='沈青舟',npc='韩映雪'
const leaf=(name,element,quality='玄')=>({form:'素材',name,realm:'筑基',element,quality})
const sword={form:'装备',realm:'筑基',quality:'玄',name:'寒渊剑',subtype:'刀剑',shape:'长剑',element:'水',keywords:['冻结'],
  description:'剑脊如一线秋水。拔剑半寸，鞘口便结出细霜。',quote:4200}
const samples=[]
function send(s,name,args){
  const r=s.execPlannerTool(name,args)
  if(!r.accepted)throw Error(name+' '+r.error)
  return r
}
// 在交割当下按逐笔 ID 录取公开的物品资料。与 scene 分开存放，不向旧楼补附件。
function detail(save,line){
  if(!line.物品ID)return null
  const def=save.物品库[line.物品ID]
  const 装备=装备类型.includes(def.类型)
  const info={装备,...摘录词条(def)}
  if(装备){
    const v=save.人物[who].持有.装备[line.装备ID]
    const n=line.完整度??(v&&读取装备(v,save.物品库).完整度)
    if(n!=null)Object.assign(info,{完整度:n,状态:完整度状态(n),实际精华:实际精华({...def,完整度:n})})
  }
  return {line:line.摘要,def,info}
}
function sample(id,label,before,after,{gain=[],give=[],currency,npcName}){
  const save=structuredClone(start)
  save.presentNpcIds=npcName?[save.人物[npcName].人物ID]:[]
  function provision(person,{item,count=1}){
    const key=生成定义(save,item)
    save.人物[person].持有.物品[key]=count
    return {id:key,kind:'物品',quantity:count}
  }
  const loss=give.map(g=>({action:'失去',...provision(who,g)}))
  const lots=gain.map(g=>npcName?{npcName,...provision(npcName,g)}:{...g.item,quantity:g.count??1})
  const s=createPlanDTurnSession(data,{previousStat:save,playerInput:before,floor:3})
  let step=1
  const rows=lots.length?send(s,'show_items',{step:step++,scene:'雪谷',items:lots}).result.背包.明细:[]
  const items=rows.map(({ref,数量})=>({action:'获得',ref,quantity:数量})).concat(loss)
  const result=send(s,'change_assets',{step,reason:label,...(currency&&{currency}),...(npcName&&{npcName}),...(items.length&&{items})})
  const {panelsById,stagedSave}=s.exportRecoveryDraft()
  const panel=panelsById[result.panelId]
  const entries=result.result.背包.明细
  const details=entries.map(line=>detail(stagedSave,line))
  if(entries.some((line,i)=>line.摘要!==panel.data.变化[i]))throw Error('明细顺序与回执不符')
  samples.push({id,label,before,after,panel,details})
}
sample('buy','购入','掌柜把剑横在柜上，伸出四根指头。“四千。道友若是肯收，连鞘一并带走。”',
  '沈青舟拇指轻推剑镡，半寸寒光映着窗外的飞雪。他还剑入鞘，收了起来。',{
    gain:[{item:sword}],currency:-4000
  })
sample('trade','换物','韩映雪捻起一片青芝叶，对着雪光看了看。“两片足矣。这一瓶凝露珠归你，我再添三十枚灵石。”',
  '玉瓶入手微凉。隔着瓶壁，三点清光随着他的动作滚到一处。',{
    npcName:npc,gain:[{item:leaf('凝露珠','水'),count:3}],give:[{item:leaf('青芝叶','木'),count:2}],currency:30
  })
sample('sell','售出','药商将两味药分开过了秤。秤杆微微一翘，他又往沈青舟手中多拨了两枚灵石。',
  '柜上的铜铃轻响，下一位客人已掀帘进来。',{
    give:[{item:leaf('雪玉参','水','地'),count:2},{item:leaf('赤心果','火'),count:6}],currency:382
  })
sample('find','拾取','石阶尽头有一点月白。沈青舟拂开积雪，沿着石缝取出那块温润的玉髓。',
  '指腹沾着一缕凉意，久久不散。',{
    gain:[{item:{...leaf('月华玉髓','水','地'),description:'一滴凝在石缝里的玉髓。雾气散去时，里头还映着昨夜的月亮。',intent:'拾取'}}]
  })
sample('income','收入','“前些日子借你的，今日还清。”韩映雪解下腰间的锦囊，抛了过来。','沈青舟接住锦囊，朝她点了点头。',{npcName:npc,currency:60})
sample('pay','支出','谷口的茶棚里还生着火。沈青舟数出三枚灵石，搁在桌上。','老翁揭开壶盖，一股浓浓的姜香随热气散开。',{currency:-3})
sample('many','大宗','木匣分作十二格，各自贴着小签。沈青舟逐一验过，两份青芝叶虽是同名，品相却差了一等。',
  '柜上的灵石点清，掌柜取来一匹素绢，将匣子细细裹好。',{
    gain:[['青芝叶','木',5],['青芝叶','木',8,'黄'],['赤焰晶','火',3],['寒玉髓','水',2,'地'],
      ['流金沙','金',6],['紫云藤','木',7],['地心岩','土',4],['凝露珠','水',10],
      ['玄铁砂','金',12],['赤心果','火',6],['云母石','土',3],['雪玉参','水',2,'地']]
      .map(([name,e,count,q])=>({item:leaf(name,e,q),count})),currency:-6280
  })
// 只保留同一张真实回执，演示没有图鉴附件的旧档。
samples.push({...samples[0],id:'old',label:'旧楼',details:[]})
writeFileSync(new URL('样例.js',import.meta.url),'// 运行取样.mjs 生成。\nconst 交割样例='+JSON.stringify(samples,null,2)+'\n')
