import {writeFileSync} from 'node:fs'
import {战外使用结算} from '../../../prototype/noncombat/use.mjs'
import {生成消耗品} from '../../../prototype/consumables/generate.mjs'
import {生成功法} from '../../../prototype/arts/generate.mjs'

const 随机=()=>.2
const drug=(名称,关键词,Q=2,形式='丹药',extra={})=>生成消耗品({L:2,Q,名称,关键词,形式,...extra},{随机}).物品
const art=(名称,...关键词)=>生成功法({L:2,Q:0,类型:'辅助',名称,关键词},{随机}).功法
const gu=drug('归潮蛊',['迟发'],4,'蛊虫',{叙述:'无法说出山门的方位。',持续:'一时辰'})
const samples={}
function take(key,def,{spell=false,other=false,count=1,skill=0,states=[]}={}){
  const p={
    人物ID:'A',寿元:{年龄:20,寿命:220},属性:{根骨:10,机敏:10,气感:10,神魂:10,悟性:10},
    技艺:{战斗类:{},生产类:{医术:skill}},修炼进度:{大境界:'筑基',小境界:'前期',修炼进度:0,丹毒:25,天谴:0},
    资源池:{气血损失:150,灵气损失:170,常规状态:states,战斗状态:[]},
    持有:{装备:{},物品:{},功法:[]},战斗配装:{装备栏:{}}
  }
  const npc={...structuredClone(p),人物ID:'B',npc信息:{}}
  const save={时间:{年:7217,月:12,日:6,时辰:'申时',秒:0},人物:{沈青舟:p,韩映雪:npc},功法库:{},物品库:{}}
  const args={step:1}
  if(spell){
    args.artId=key
    p.持有.功法.push(key)
    save.功法库[key]=def
  }else{
    args.itemId=key
    p.持有.物品[key]=count
    save.物品库[key]=def
  }
  if(other)args.targetName='韩映雪'
  const {摘要,明细}=战外使用结算(save,'沈青舟',args,['B']).战外使用
  const data={标题:spell?'战外施术':'战外使用物品',时间:'修仙历7217年12月6日申时',地点:'辰州 · 剑麓外山雪谷',经过时间:'0秒',变化:[摘要,...明细]}
  samples[key]={data,def:Object.fromEntries(['名称','类型','形式','五行','品质','大境界','五行精华'].filter(k=>def[k]!=null).map(k=>[k,def[k]]))}
}
take('heal',drug('回春丹',['回血']),{count:4})
take('mana',drug('归元丹',['回灵'],1),{count:2})
take('assist',art('青木回春诀','治疗'),{spell:true,other:true})
take('clean',drug('清心散',['解毒']),{states:[{名称:'中毒',层数:35}]})
take('boost',drug('锐锋符',['增伤'],1,'符箓'),{count:3})
take('gu',gu,{other:true,skill:100000})
take('miss',gu,{other:true})
take('side',drug('赤硝丹',['回血','自身中毒']))
take('recoil',art('逆脉还元诀','治疗','负面'),{spell:true})
take('life',art('燃灯续脉诀','治疗','燃寿'),{spell:true})
samples.old={data:{标题:'战外使用物品',变化:['苏照月对自己使用「回春散」，药效生效。','气血 +160','当前气血 784/860']}}
writeFileSync(new URL('样例.js',import.meta.url),'// 取样.mjs 生成。最后一例为旧版试排文字。\nwindow.FieldSamples='+JSON.stringify(samples,null,2)+'\n')
