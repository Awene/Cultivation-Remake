// node extension/art/物品变动/取样.mjs。每组单独建档，只在本机读取本次行动的公开信息。
import {readFileSync,writeFileSync} from 'node:fs'
import assert from 'node:assert/strict'
import {createPlanDTurnSession} from '../../../extension/cultivation-remake/src/slice-session.mjs'
import {生成定义} from '../../../extension/cultivation-remake/lib/inventory/generate.mjs'
import {装备入库} from '../../../extension/cultivation-remake/lib/inventory/stock.mjs'
import {实际精华,完整度状态} from '../../../extension/cultivation-remake/lib/combat/equipment.mjs'
import {摘录词条} from '../交锋战报/摘录词条.mjs'

const read=k=>JSON.parse(readFileSync(new URL('../../../extension/cultivation-remake/data/'+k+'.json',import.meta.url),'utf8'))
const data={rawGraph:read('fanjie_graph'),loreDomains:read('lore_domains'),hanPreset:read('preset_han'),hanLore:read('lore_han')}
const start=createPlanDTurnSession(data,{}).exportRecoveryDraft().stagedSave
const who='沈青舟',npc='韩映雪'
const herb=(name,element='木',quality='玄')=>({form:'素材',name,realm:'筑基',element,quality})
const sword=(name,element,quality='玄')=>({form:'装备',name,subtype:'刀剑',shape:'长剑',realm:'筑基',quality,element,...(element==='水'&&{keywords:['冻结']})})
const samples=[]

// 批内只用临时序号区分同名堆叠。拆解明细上的物品 ID 指回收物，旧装备从本次操作前的实例取。
function attach(save,end,actions,lines){
  const held=save.人物[who].持有,stock=new Map(),groups=new Map()
  const instances=new Map()
  for(const person of [who,npc]){
    for(const [id,v] of Object.entries(save.人物[person].持有.装备))instances.set(id,v)
  }
  const material=id=>({def:end.物品库[id],info:摘录词条(end.物品库[id])})
  const equipment=id=>{
    const v=instances.get(id),def=end.物品库[v.物品ID],n=v.完整度
    return {def,info:{装备:true,完整度:n,状态:完整度状态(n),实际精华:实际精华({...def,完整度:n}),...摘录词条(def)}}
  }
  return lines.map((line,i)=>{
    const a=actions[i],id=line.装备ID||line.物品ID
    const entry={line:line.摘要}
    if(line.装备ID){
      if(a.op==='获得')instances.set(id,{物品ID:line.物品ID,完整度:100})
      entry.item=equipment(id)
      if(line.卸下ID)entry.previous=equipment(line.卸下ID)
      if(a.op==='拆解')entry.product=material(line.物品ID)
    }else{
      entry.item=material(id)
      if(!groups.has(id))groups.set(id,groups.size+1)
      entry.stack=groups.get(id)
      entry.before=stock.get(id)??held.物品[id]??0
      // 收取看玩家转入后，交给看玩家转出后。对方的库存不进附件。
      entry.after=a.op==='获得'?line.剩余:a.op==='收取'?line.转入后:line.转出后
      assert.equal(entry.after-entry.before,(a.quantity??1)*(['获得','收取'].includes(a.op)?1:-1))
      stock.set(id,entry.after)
    }
    return entry
  })
}
function sample(id,label,before,after,prepare){
  const save=structuredClone(start)
  const setup={
    stock(x,n=0,owner=who){
      const key=生成定义(save,x)
      if(n)save.人物[owner].持有.物品[key]=n
      return key
    },
    blade(x,condition,owner=who,worn=false){
      const person=save.人物[owner],key=生成定义(save,x)
      const [id]=装备入库(save,person.持有,key)
      person.持有.装备[id].完整度=condition
      if(worn)person.战斗配装.装备栏.武器一=id
      return id
    }
  }
  const actions=prepare(setup)
  save.presentNpcIds=actions.some(a=>a.npcName)?[save.人物[npc].人物ID]:[]
  const s=createPlanDTurnSession(data,{previousStat:structuredClone(save),floor:3,playerInput:before})
  const result=s.execPlannerTool('manage_inventory',{step:1,actions})
  if(!result.accepted)throw Error(id+' '+result.error)
  const {panelsById,stagedSave}=s.exportRecoveryDraft()
  const panel=panelsById[result.panelId]
  const lines=result.result.背包.明细
  assert.deepEqual(panel.data.变化,lines.map(r=>r.摘要))
  const details=attach(save,stagedSave,actions,lines)
  samples.push({id,label,before,after,panel,details})
}
const obtain=(id,quantity,origin='采集')=>({op:'获得',id,quantity,origin})
const pass=(op,id,quantity,kind='物品')=>({op,id,kind,npcName:npc,quantity})
const discard=(id,quantity)=>({op:'丢弃',kind:'物品',id,quantity})

sample('share','分赠','崖下长着一簇青玉芝。沈青舟将六株一一采下，挑出两株递给韩映雪，又拣去一株根须发黑的。',
  '他把余下的青玉芝裹进湿苔，连同先前采的两株，一起收入竹匣。',({stock})=>{
    const id=stock({...herb('青玉芝'),description:'叶脉碧透，菌盖下缀着细细的银丝。离土后须以湿苔覆根。'},2)
    return [obtain(id,6),pass('交给',id,2),discard(id,1)]
  })
sample('single','寻宝','雪水渗进石壁的裂隙，一线金光从冰层底下透了出来。','沈青舟捻了捻指尖的细砂，取出瓷瓶，小心收好。',({stock})=>[
  obtain(stock(herb('流金沙','金','地')),4,'探索')
])
sample('handover','交接','韩映雪将修好的青霜剑递还。沈青舟接过剑，又从行囊里取出另一柄同名的旧剑，托她带去修整。',
  '两柄剑的剑穗一青一白，倒也不难分辨。',({blade})=>{
    const x=sword('青霜剑','水')
    const fixed=blade(x,100,npc),old=blade(x,43)
    return [pass('收取',fixed,1,'装备'),pass('交给',old,1,'装备')]
  })
sample('swap','换装','谷中寒气渐盛，照溪剑上的薄霜一擦便又结上。他解下旧剑，换上了寒渊剑。','剑锋微颤，风里响起一声清越的长吟。',({blade})=>{
  blade(sword('照溪剑','金','黄'),76,who,true)
  return [{op:'穿戴',slot:'武器一',id:blade(sword('寒渊剑','水'),100)}]
})
sample('off','卸下','山门前立着一块解剑石。沈青舟驻足，将佩剑解下，收入行囊。','守门弟子见状，让开了上山的石阶。',({blade})=>[
  {op:'卸下',id:blade(sword('照溪剑','金','黄'),76,who,true)}
])
sample('salvage','拆解','断口已生出斑斑锈迹。沈青舟取出那柄折剑，送入炉中，缓缓催动真火。','待炉火熄尽，炉底只留下一捧细润晶砂。',({blade})=>[
  {op:'拆解',id:blade(sword('折雪剑','水'),0)}
])
sample('many','批量','两人沿着山道搜寻了半日，直到雪停，才在崖下铺开一块青布，将沿途拾得的东西逐一分好。',
  '韩映雪把空药篓背回肩上，抬头看了眼天色。',({stock})=>{
    const list=[['青玉芝','木',6],['寒玉髓','水',3],['赤焰晶','火',4],['流金沙','金',3],['紫云藤','木',5],['玄铁砂','金',8],
      ['凝露珠','水',7],['赤心果','火',5],['云母石','土',11],['雪玉参','水',2],['地心岩','土',4],['苍松脂','木',3],
      ['青玉芝','木',4,'黄'],['赤霞髓','火',2,'地'],['冰魄砂','水',2],['星纹石','土',6]]
    const rows=list.map(([name,e,n,q])=>obtain(stock(herb(name,e,q)),n))
    return [...rows,pass('交给',rows[0].id,2),discard(rows[8].id,1),pass('交给',rows[4].id,1),pass('收取',stock(herb('秋露草'),4,npc),2)]
  })
samples.push({...samples[0],id:'old',label:'旧楼',details:[]})
writeFileSync(new URL('样例.js',import.meta.url),'// 运行取样.mjs 生成。\nconst 行囊样例='+JSON.stringify(samples,null,2)+'\n')
