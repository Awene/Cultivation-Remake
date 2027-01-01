import {种族表} from '../lib/character/races.mjs'
// 校录的目标是选中候选里的一个实例。版本、资料包、世界书和共用定义表永不作为写目标。
import {axes,meters,slots,slotId} from './folio.mjs'
import {已故} from './reincarnation.mjs'
import {执行背包} from '../lib/inventory/tools.mjs'
import {执行生产} from '../lib/crafting/tools.mjs'
import {大境界} from '../lib/balance/prices.mjs'
import {时间戳,战外读数} from '../lib/growth/clock.mjs'
import {gradeFields} from '../lib/settlement/mvu-commit.mjs'

const fail=reason=>{throw Error(reason)}
const has=(o,k)=>o!=null&&Object.hasOwn(o,k)
const text=(value,limit=80)=>{
  if(typeof value!=='string'||!value.trim()||value.length>limit||/[<>\u0000]/.test(value))fail('请核对文字内容及长度。')
  return value.trim()
}
const num=(n,min=0,max=999999999,decimal=false)=>{
  if(!Number.isFinite(n)||n<min||n>max||!decimal&&!Number.isSafeInteger(n))fail('数值超出允许范围。')
  return n
}
function realm(r,value){
  const major=大境界.find(k=>value.startsWith(k)),minor=value.slice(major?.length)
  if(!major||(major==='凡人'?minor:!['前期','中期','后期'].includes(minor)))fail('请填写有效境界，如筑基前期。')
  r.大境界=major;r.小境界=minor||'凡人'
}
const threshold=(p,art)=>大境界.indexOf(p.修炼进度.大境界)>=大境界.indexOf(art.大境界)
const owns=(p,id)=>p.持有.功法?.includes(id)
function configure(s,name,op){
  const p=s.人物[name]
  if(op.type==='equipment'){
    const {slot,id}=op
    if(!slots.includes(slot)||typeof id!=='string'||!has(p.持有.装备,id))fail('请重新选择装备。')
    if(op.remove&&slotId(p.战斗配装?.装备栏?.[slot])!==id)fail('该槽位已经变化。')
    if(!op.remove&&p.持有.装备[id].完整度===0)fail('损坏的装备请先维修。')
    const action=op.remove?{op:'卸下',id}:{op:'穿戴',id,slot}
    return 执行背包(s,name,'manage_inventory',{step:1,actions:[action]}).save
  }
  if(op.type==='partner'){
    const {kind,beast}=op
    if(kind!=='收回'&&(!['灵兽','傀儡'].includes(kind)||!has(p.持有[kind],beast)))fail('伙伴已变化。')
    return 执行生产(s,name,'set_companion',{step:1,kind,...(kind!=='收回'&&{beast})}).save
  }
  if(op.type!=='move'||typeof op.enabled!=='boolean'||!owns(p,op.id))fail('没有这门功法。')
  const a=s.功法库[op.id]
  if(!a||!threshold(p,a))fail('功法缺失或境界不足。')
  if(['心法','身法','护体'].includes(a.类型)){
    const current=p.运转功法??={}
    if(!op.enabled&&current[a.类型]!==op.id)fail('当前未运转该功法。')
    current[a.类型]=op.enabled?op.id:null
  }else{
    const disabled=new Set(p.停用功法??[])
    if(op.enabled)disabled.delete(op.id)
    else disabled.add(op.id)
    if(disabled.size)p.停用功法=[...disabled]
    else delete p.停用功法
  }
  return s
}
function correct(s,name,mine,fields,graph){
  const p=s.人物[name],info=p.npc信息,h=p.持有,r=p.修炼进度
  const notes=()=>p.本局校录??={}
  const held=(table,id)=>has(table,id)?table[id]:fail('持有项目已变化。')
  const note=(kind,id,v)=>{(notes()[kind]??={})[id]=text(v,1200)}
  const inputBag={...h.物品}
  const changes=Object.entries(fields??{})
  if(!changes.length)fail('未修改资料。')
  const paths=new Set()
  for(const [key,v] of changes){
    switch(key){
      case 'name':
        if(/[\r\n]/.test(v))fail('称呼须为单行。')
        if(mine)notes().称呼=text(v,16) // 角色表键仍为身份依据，避免断开历史引用。
        else info.称呼=text(v,32)
        break
      case 'title':
        if(mine)p.身份=String(v).trim()?text(v,600).split(/\r?\n/).map(x=>x.trim()).filter(Boolean):[]
        else (info.公开档案??={}).可见身份=text(v,120)
        break
      case 'story':if(mine)p.身世=text(v,1000);else notes().见闻=text(v,1000);break
      case 'appearance':if(info?.隐藏预设外貌)fail('该外貌尚未公开。');(mine?p:info).外貌=text(v,600);break
      case 'clothes':(mine?p:info).着装=text(v,600);break
      case 'favor':if(mine)fail('没有该项。');info.好感度=num(v,-100,100);break
      case 'age.0':p.寿元.年龄=num(v);break
      case 'age.1':p.寿元.寿命=num(v,1);break
      case 'apparent':p.寿元.外观年龄=num(v);break
      case 'race':if(!has(种族表,v))fail('未知种族。');p.种族=v;break
      case 'rank':realm(r,text(v));p.境界={大境界:r.大境界,小境界:r.小境界};break
      case 'elements':
        if(typeof v!=='string'||!/^[金木水火土]{1,5}$/.test(v)||new Set(v).size!==v.length||p.灵根.变异名)fail('灵根组合不可用。')
        p.灵根.五行=[...v];p.灵根.品阶='零单双三四五'[v.length]+'灵根';break
      case 'body':p.体质.名称=text(v,18);break
      case 'bodyDesc':p.体质.描述=text(v,300);break
      case 'traitText':p.体质.叙述效果=text(v,300);delete p.体质.叙述词条;break
      case 'status':notes().状态=text(v,16);break
      case 'statusText':notes().状态说明=text(v,300);break
      case 'meters.0':case 'meters.2':break // 先重算上限
      case 'meters.4':r.修炼进度=num(v,0,100,true);break
      default:{
        const parts=key.split('.')
        const [area,k,part]=parts
        if(parts.length>3||parts.some(k=>!k))fail('不支持这项校录。')
        if(['stats','birth'].includes(area)&&/^[0-4]$/.test(k)&&!part){
          p[area==='stats'?'属性':'先天属性'][axes[k]]=num(v,1,9999)
        }else if(!mine&&!part&&area==='publicFacts'&&Object.values(gradeFields).includes(k)&&has(info.公开档案,k)){
          info.公开档案[k]=text(v,600)
        }else if(!mine||part&&['practice','time'].includes(area))fail('不支持这项校录。')
        else if(area==='practice'&&['丹毒','天谴'].includes(k))r[k]=num(v,0,100,true)
        else if(key==='purse')h.灵石=num(v)
        else if(area==='skills'&&['战斗类','生产类'].includes(k)&&has(p.技艺[k],part))p.技艺[k][part]=num(v)
        else if(area==='time'){
          if(s.在途)fail('赶路中不能校录时地。')
          if(['year','month','day','hour','second'].includes(k)){
            const prop={year:'年',month:'月',day:'日',hour:'时辰',second:'秒'}[k]
            s.时间[prop]=k==='hour'?text(v,4):num(v)
            paths.add('时间')
          }else if(k==='weather'){s.天气=text(v,32);paths.add('天气')}
          else if(k==='where'){s.地点.具体地点=text(v,64);paths.add('地点')}
          else if(k==='sect'){
            const found=graph?.nodes?.filter(x=>!x.hidden&&(x.id===v||x.name===v))
            if(found?.length!==1)fail('请填写唯一的公开地点名或地点编号。')
            const x=found[0]
            Object.assign(s.地点,{节点:x.id,节点名:x.name,地域:x.id.split('_')[2]+' · '+x.domain,具体地点:fields['time.where']||x.name})
            paths.add('地点')
          }else fail('不能直接修改该时地字段。')
        }else if(area==='moves'&&part==='2'&&/^\d+$/.test(k)&&has(h.功法,k))note('功法',h.功法[k],v)
        else if(area==='gear'&&/^\d+$/.test(k)&&has(slots,k)){
          const id=slotId(p.战斗配装?.装备栏?.[slots[k]])
          const instance=held(h.装备,id)
          if(part==='4')instance.完整度=num(v,0,100)
          else if(part==='2')note('装备',id,v)
          else fail('装备字段不可修改。')
        }else if(area==='bag'&&/^\d+$/.test(k)){
          const id=Object.keys(inputBag).filter(x=>inputBag[x]>0)[k]
          held(inputBag,id)
          if(part==='2'){
            if(num(v))h.物品[id]=v
            else delete h.物品[id]
          }else if(part==='3')note('物品',id,v)
          else fail('物品字段不可修改。')
        }else if(area==='entourage'&&/^\d+$/.test(k)){
          const entry=['灵兽','傀儡'].flatMap(t=>Object.keys(h[t]??{}).map(id=>[t,id]))[k]
          if(!entry)fail('随行记录已变化。')
          const [type,id]=entry
          const table=(notes().伙伴??={})[type]??={}
          const a=table[id]??={}
          if(part==='描述')a.描述=text(v,600)
          else if(part==='别名'){
            if(/[\r\n]/.test(v))fail('称呼须为单行。')
            a.称呼=text(v,32)
          }
          else if(part==='rank'&&type==='灵兽')realm(h[type][id].修炼进度,text(v))
          else fail('随行字段不可修改。')
        }else fail('不支持这项校录。')
      }
    }
  }
  if(p.寿元.年龄>p.寿元.寿命||axes.some(k=>p.属性[k]<(p.先天属性?.[k]??0)))fail('年龄不能超过寿命，五维不能低于先天值。')
  if(paths.has('时间'))时间戳(s.时间)
  const current=meters(p)
  for(const i of [0,2])if(has(fields,'meters.'+i)){
    p.资源池[i?'灵气损失':'气血损失']=current[i+1]-num(fields['meters.'+i],0,current[i+1])
  }
  return [...paths]
}

// 修订记录按实例顶层字段保存，时地使用独立前缀。备份核验与写入共用这份范围。
const sharedFields=new Set(['本局校录','寿元','种族','修炼进度','境界','灵根','体质','属性','先天属性','资源池'])
const playerFields=new Set(['身份','身世','外貌','着装','持有','技艺','战斗配装','出战配置','运转功法','停用功法',
  '时地.时间','时地.天气','时地.地点'])
export const isFolioField=(mine,path)=>sharedFields.has(path)||(mine?playerFields.has(path):path==='npc信息')

export function changeInstance(input,name,mine,op,graph){
  if(input.战况)fail('交锋中请在战况下达指令，战后再调整资料。')
  if(!op||!has(input.人物,name)||mine!==(name===(input.玩家名??'沈青舟'))||(!mine&&op.type!=='edit')||已故(input.人物[input.玩家名??'沈青舟']))fail('当前人物不可操作。')
  let save=structuredClone(input),world=[]
  if(op.type==='edit')world=correct(save,name,mine,op.fields,graph)
  else save=configure(save,name,op)
  const before=input.人物[name],after=save.人物[name]
  战外读数(save,name)()
  const keys=[...new Set([...Object.keys(before),...Object.keys(after)])]
  const paths=keys.filter(k=>JSON.stringify(before[k])!==JSON.stringify(after[k]))
  if(paths.some(k=>!isFolioField(mine,k))||world.some(k=>!isFolioField(mine,'时地.'+k)))fail('不支持这项校录。')
  return {save,paths,world}
}
