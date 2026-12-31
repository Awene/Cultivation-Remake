// node extension/art/物品展示/取样.mjs。所有展示都走离线 show_items，详情附件不进入面板。
import {writeFileSync,readFileSync} from 'node:fs'
import {createPlanDTurnSession} from '../../../extension/cultivation-remake/src/slice-session.mjs'
import {执行资产,可用展示} from '../../../extension/cultivation-remake/lib/inventory/assets.mjs'
import {生成定义} from '../../../extension/cultivation-remake/lib/inventory/generate.mjs'
import {装备类型,读取装备} from '../../../extension/cultivation-remake/lib/combat/items.mjs'
import {实际精华,完整度状态} from '../../../extension/cultivation-remake/lib/combat/equipment.mjs'
import {hashText} from '../../../extension/cultivation-remake/lib/settlement/mvu-commit.mjs'
import {摘录词条} from '../交锋战报/摘录词条.mjs'

const read=k=>JSON.parse(readFileSync(new URL('../../../extension/cultivation-remake/data/'+k+'.json',import.meta.url),'utf8'))
const data={rawGraph:read('fanjie_graph'),loreDomains:read('lore_domains'),hanPreset:read('preset_han'),hanLore:read('lore_han')}
const save=createPlanDTurnSession(data,{}).exportRecoveryDraft().stagedSave
const who='沈青舟',player=save.人物[who],npc='韩映雪'
const gear=(name,subtype,element,quality='玄')=>({form:'装备',name,realm:'筑基',quality,element,subtype})
const herb={form:'素材',name:'青芝叶',element:'木',realm:'筑基',quality:'玄',quantity:4}
const pill={form:'丹药',realm:'筑基',quality:'黄',keywords:['回血'],quantity:5,quote:55}
const paper={form:'符箓',name:'封霜符',realm:'筑基',quality:'玄',keywords:['冻结'],quantity:3,quote:105}
const badge={form:'杂物',name:'半枚铜符',description:'铜符齐中折断，背面依稀辨得一个「澜」字。'}
const samples=[]

// 试阅配装。对照取自展示时的另存读数，只带面板涉及的同部位。
function give(person,id,params,完整度){
  save.人物[person].持有.装备[id]={物品ID:生成定义(save,params),来源:'正式',完整度}
}
give(who,player.战斗配装.装备栏.武器一,gear('照溪剑','刀剑','金'),86)
give(who,player.战斗配装.装备栏.上装,gear('烟罗衫','法衣','木','黄'),100)
give(npc,npc+'/旧剑',gear('青萝试剑','刀剑','木','地'),64)

function show(scene,items,前缀){
  return 执行资产(save,who,'show_items',{step:1,scene,items},{panels:[],在场:[save.人物[npc].人物ID],前缀:'展'+前缀})
}
function extra(x,完整度){
  const equipment=装备类型.includes(x.类型)
  return {...摘录词条(x),装备:equipment,...(equipment&&{
    实际精华:实际精华({...x,完整度}),状态:完整度==null?undefined:完整度状态(完整度)
  })}
}
function sample(id,label,receipt,{current=receipt.save??save,history=false,art='shop'}={}){
  const panels=Array.isArray(receipt)?receipt:[receipt.展示]
  const rows=panels.flatMap(p=>p.data.条目)
  const details=rows.map(row=>extra(row.定义,row.完整度))
  const worn=[]
  for(const [部位,key] of Object.entries(player.战斗配装.装备栏)){
    const x=读取装备(player.持有.装备[key],save.物品库)
    if(rows.some(row=>row.定义.类型===x.类型)){
      worn.push({部位,定义:x,...extra(x,x.完整度)})
    }
  }
  // 过期楼层不进入近期窗口。保留与核销量仍取当前分支，绝不重写旧数量。
  const available=可用展示(current,history?[]:panels)
  const stock=rows.map(({ref})=>({
    剩余:available.get(ref)?.剩余??0,保留:!!current.保留展示?.[ref],
    已取:current.展示已取?.[ref]??0
  }))
  samples.push({id,label,art,history,panels,details,worn,stock,funds:player.持有.灵石})
}
sample('shop','商铺报价',show('万宝阁',[
  {...gear('寒渊剑','刀剑','水'),shape:'长剑',keywords:['冻结'],quote:4200,
    description:'剑脊如一线秋水。拔剑半寸，鞘口便结出细霜。'},
  {...gear('流霞法衣','法衣','火'),quote:5400},
  {...gear('明心玉戒','戒指','木','地'),quote:18800},
  {...gear('引雷刀','刀剑','金','黄'),quote:2350},
  pill,paper,{form:'筑基丹',quote:230,quantity:2},
  {form:'符箓',name:'赤焰符',realm:'筑基',quality:'黄',element:'火',quantity:6,quote:45},
  {...herb,quote:48},{...herb,name:'玄铁砂',element:'金',quantity:15,quote:50},
  {...herb,name:'凝露珠',element:'水',quantity:9,quote:60},
  {...herb,name:'赤霞髓',element:'火',quality:'地',quantity:2}
],'607df4aedf10c711'))
sample('ask','问物',show('万宝阁',[herb],'60db507d1a0b0237'),{art:'herb'})
sample('owner','私物',show('韩映雪的藏品',[
  {npcName:npc,kind:'装备',id:npc+'/旧剑',quote:7500},
  {npcName:npc,kind:'装备',id:save.人物[npc].战斗配装.装备栏.上装,intent:'询问'}
],'2da192cd38a91a46'),{art:'box'})
sample('find','拾取',show('石阶遗物',[
  {...herb,name:'青玉芝',intent:'拾取'}, {...badge,intent:'拾取'},
  {...herb,name:'碎星砂',element:'金',quantity:7,intent:'拾取'}
],'88923be47bcbd652'),{art:'steps'})
sample('mixed','议价',show('渡口小摊',[
  {...herb,intent:'购买'}, {...pill,quote:0,quantity:2},
  {...herb,quality:'黄',quote:21,quantity:8}, {...badge,intent:'询问'},
  {...herb,name:'枯藤',quantity:2,intent:'拾取'}
],'84ac19ea0303419b'),{art:'market'})
const prior=show('万宝阁旧单',[
  {...pill,storage:'保留'},paper,{...herb,quote:50}, {...badge,storage:'保留'}
],'ff3a19ec8ecb0a32')
const acquired=执行资产(prior.save,who,'change_assets',{step:2,reason:'取走部分寄存物',items:
  [2,3].map((quantity,i)=>({action:'获得',ref:prior.展示.data.条目[i].ref,quantity}))
},{panels:[prior.展示]})
sample('old','旧楼',prior,{current:acquired.save,history:true,art:'box'})

// 单件来自在场人物的持有、商家货样和场景遗物。各自只产生一份回执。
sample('npc','单件',show('韩映雪出示佩剑',[
  {npcName:npc,kind:'装备',id:npc+'/旧剑',intent:'询问'}
],hashText('npc-sword')),{art:'box'})
sample('buy','单件',show('万宝阁',[
  {...gear('寒渊剑','刀剑','水'),shape:'长剑',keywords:['冻结'],quote:4200,
    description:'剑脊如一线秋水。拔剑半寸，鞘口便结出细霜。'}
],hashText('buy-sword')))
sample('pick','单件',show('石阶遗物',[
  {...herb,name:'月华玉髓',element:'水',quality:'地',quantity:1,intent:'拾取',
    description:'一滴凝在石缝里的玉髓。雾气散去时，里头还映着昨夜的月亮。'}
],hashText('moon-jade')),{art:'steps'})

// 百件为离线合看示例，各批独立调用并保留原 ref，不伪造超出工具上限的单张回执。
const prefixes=['沧浪','雪照','青冥','归雁','流萤','金霞','落梅','松风','月白','霁云']
const shapes=[['长剑','刀剑'],['羽扇','扇类'],['法衣','法衣'],['玉戒','戒指'],
  ['银枪','长兵'],['灵佩','佩饰'],['轻铠','轻甲'],['长弓','射器']]
function stockItem(i){
  const col=i%10,group=Math.floor(i/10)
  const name=prefixes[(group+col*3)%prefixes.length]
  const realm=['筑基','炼气','金丹'][(group+col*2)%3]
  const quality=['玄','黄','地','凡','天'][(group*2+col)%5]
  const element='水火木金土'[(group+col*3)%5]
  const base={realm,quality,element}
  const quantity=1+(i*13)%24
  if(col<4){
    const [suffix,subtype]=shapes[col+(group%2)*4]
    return {...gear(name+suffix,subtype,element),...base}
  }
  if(col===4||col===5)return {...base,form:'丹药',name:name+(col===4?'凝丹':'灵散'),quantity}
  if(col===6||col===7)return {...base,form:'符箓',name:name+(col===6?'灵符':'宝箓'),quantity}
  return {...base,form:'素材',name:name+(col===8?'砂':'芝'),quantity}
}
const catalog=Array.from({length:100},(_,i)=>stockItem(i))
function collection(id,scene,intent,n,art){
  const panels=[]
  for(let i=0;i<n;i+=12){
    const args=catalog.slice(i,Math.min(i+12,n)).map(x=>({...x,intent}))
    if(intent==='购买'){
      const prices=show(scene,args,'估价').展示.data.条目
      args.forEach((x,j)=>x.quote=Math.max(1,Math.round(prices[j].参考价*(.8+((i+j)%7)*.08))))
    }
    panels.push(show(scene,args,hashText(id+'-'+i)).展示)
  }
  sample(id,n+' 件',panels,{art})
}
for(const n of [3,12,100]){
  collection('view'+n,'藏珍阁','询问',n,'box')
  collection('sale'+n,'万宝阁','购买',n,'shop')
  if(n!==3)collection('find'+n,'秘境遗珍','拾取',n,'steps')
}

writeFileSync(new URL('样例.js',import.meta.url),'// 运行取样.mjs 生成。\nconst 展示样例=[\n'+samples.map(s=>JSON.stringify(s)).join(',\n')+'\n]\n')
