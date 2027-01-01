import { boundByGu, hasRelic, officialRelics } from '../lib/character/relics.mjs'
// 只从这一份已校验的候选生成山河人物志。定义表只用于解析已经持有的条目。
import {playerLabel,traitText} from './folio-context.mjs'
import {managementOptions} from '../lib/npc/importance.mjs'
import {gradeFields} from '../lib/settlement/mvu-commit.mjs'
import {分配预览} from '../lib/growth/attributes.mjs'
import {查阅典籍} from '../lib/growth/study.mjs'
import {阵法维持费} from '../lib/combat/arts.mjs'
import {人物气血上限,基数,层级,傀儡参数} from '../lib/combat/rules.mjs'
import {展开集群} from '../lib/combat/groups.mjs'
import {战斗单效,对敌效果} from '../lib/combat/consumables.mjs'
import {查询委托} from '../lib/quests/tools.mjs'
import {单位集群} from '../lib/combat/companions.mjs'
import {穿戴部位,生产词条表} from '../lib/combat/items.mjs'
import {生产辅助} from '../lib/crafting/production.mjs'
import {大境界} from '../lib/balance/prices.mjs'
import {读取战斗状态} from '../lib/combat/session.mjs'
import {配方详情} from '../lib/crafting/recipe.mjs'
import {已故} from './reincarnation.mjs'

export const axes=['悟性','根骨','气感','机敏','神魂']
export const slots=['武器一','武器二',...穿戴部位,'饰品一','饰品二']
export const slotId=x=>typeof x==='string'?x:x?.装备ID??x?.名称
const entries=o=>Object.entries(o??{})
const rank=r=>r?.大境界?(r.大境界+(r.小境界==='凡人'?'':r.小境界||'')):''
const attempt=(fn,fallback)=>{try{return fn()}catch{return fallback}}
const describe=x=>typeof x==='object'&&x?entries(x).map(([k,v])=>k+' '+describe(v)).join(' · '):String(x??'')
const tag=(k,x)=>k+encodeURIComponent(x).replaceAll('.','%2E').replaceAll("'",'%27')
const display=(n,p)=>p.npc信息?.称呼||(p.人物ID==='npc_enemy_li'?'绿衫修士':n)
export function meters(p) {
  const r=p.修炼进度, pool=p.资源池
  if(!r||!pool||!p.属性)return
  const max=人物气血上限(p),mana=Math.floor(基数(层级(r.大境界,r.小境界))*(10+p.属性.气感)/10)
  return [Math.max(0,max-(pool.气血损失??0)),max,Math.max(0,mana-(pool.灵气损失??0)),mana,r.修炼进度]
}
function art(s,id,notes){
  const a=s.功法库[id]
  if(!a)return
  return {...a,id,描述:notes?.[id]??a.描述??'',词条:[...(a.特殊效果??[]).map(describe),...entries(a.修炼词条).map(([k,x])=>k+' '+describe(x))],
    ...(a.类型==='阵法'?{维持费:阵法维持费(a)}:{})}
}
function effects(pool){
  return [...pool?.常规状态??[],...pool?.战斗状态??[]].filter(x=>x?.显示名||x?.名称).map(x=>({
    name:x.显示名||x.名称,layers:x.层数??1,type:x.性质||'状态',text:x.说明||x.描述||describe(x.效果)||x.显示名||x.名称
  }))
}
function units(s,p,id){
  const result=[]
  for(const kind of ['灵兽','傀儡'])for(const [name,u] of entries(p.持有[kind])){
    const r=u.修炼进度,proto=u.成长?.原型||u.种族||name
    const hp=r?人物气血上限(u):傀儡参数(u).结构上限
    const mp=r?Math.floor(基数(层级(r.大境界,r.小境界))*(10+u.属性.气感)/10):u.灵气容量
    // 直接沿用战斗展开顺序和余数分配，维修指令的序号与结算一致。
    const group=单位集群(kind,u,'我方')
    const members=展开集群(group).map(({人物:{资源池:pool}})=>[
      Math.max(0,hp-pool.气血损失),Math.max(0,mp-pool.灵气损失)
    ])
    const prod=u.生产特长&&attempt(()=>生产辅助(大境界.indexOf(u.大境界??r.大境界),u.生产特长,{[kind]:u}))
    const [,词条单位,生产说明]=生产词条表[u.生产词条]??[]
    const notes=p.本局校录?.伙伴?.[kind]?.[name]
    result.push({id:tag('ally-',JSON.stringify([id,kind,name,proto])),名称:name,别名:notes?.称呼??name,类别:kind,原型:proto,
      形:u.形,品质:u.品质,数量:members.length,体型:u.体型,描述:notes?.描述??u.描述??'',rank:r?rank(r):u.大境界,五行:u.五行||u.成长?.五行||u.天然攻击?.五行,
      特长:u.特长,战斗倾向:u.成长?.战斗倾向,战斗技艺:group.人物模板.技艺?.战斗类??{},种族:u.种族,
      属性:u.属性,天然攻击:u.天然攻击,天然防御:u.天然防御,五行精华:u.五行精华,寿元:u.寿元,
      生产特长:u.生产特长,生产词条:u.生产词条,生产说明,词条单位,同境辅助:prod?.明细?.[kind],词条值:prod?.效果?.[u.生产词条],
      技能:(u.技能??[]).map(k=>art(s,k)).filter(Boolean),成员:members,hp,mp,大境界:u.大境界,修炼进度:r})
  }
  return result
}
function kit(s,n,p,id){
  const h=p.持有,notes=p.本局校录||{}
  const owned=new Map()
  for(const [key,x] of entries(h.装备)){
    const d=s.物品库[x.物品ID]
    if(!d||(x.来源??'正式')!=='正式')continue
    owned.set(key,{...d,id:key,位置:d.类型,子类:d.子类||d.类型,描述:notes.装备?.[key]??d.描述??'',完整度:x.完整度??100,
      词条:[...entries(d.效果).map(([k,v])=>({描述:k+' '+describe(v)})),...(d.特殊效果??[]).map(v=>({描述:describe(v)}))]})
  }
  const bar=s.战况?.参战?.[n]?.装备栏??p.战斗配装?.装备栏
  const gear=slots.map(k=>{
    const key=slotId(bar?.[k]),d=owned.get(key)
    if(!d)return [k]
    owned.delete(key)
    return [k,d.名称,d.描述,d.品质+'品',d.完整度,d]
  })
  const bag=[]
  for(const [key,count] of entries(h.物品)){
    const x=s.物品库[key]
    if(!x||count<=0)continue
    const book=x.类型==='典籍'?attempt(()=>查阅典籍(s,n,key)) : null
    const effect=战斗单效(x)
    const meta=x.类型==='典籍'?{bookId:key,...x.内容,完整度:x.完整度,grade:x.品质,realm:x.大境界,
      skill:book?.技艺,kind:book?.类别,hours:book?.需时辰,lock:book?.限制||(!book?.可读?'暂不可研读':''),
      gate:book?.门槛??book?.原门槛,points:book?.研读分,notice:book?.限制||'可研读'}:null
    bag.push([x.形式||x.类型,x.名称,count,notes.物品?.[key]??x.描述??'',[x.大境界,x.品质&&x.品质+'品'].filter(Boolean).join(' · '),
      meta,{...x,id:key},effect?describe(effect):'',!!effect&&对敌效果(effect)])
  }
  const moves=(h.功法??[]).flatMap(key=>{
    const a=art(s,key,notes.功法)
    return a?[[a.类型,a.名称,a.描述,p.运转功法?.[a.类型]===key?'运转中':'已学',a]]:[]
  })
  const recipes=(h.配方??[]).flatMap(key=>{
    const r=attempt(()=>配方详情(s,key))
    if(!r?.产物)return []
    const x=r.产物
    return [{id:key,name:r.名称,skill:r.技艺,product:x.名称||r.名称,type:x.类型||r.形式,quality:x.品质,
      realm:x.大境界,text:x.描述||r.形式,element:x.五行,materials:r.材料,labels:r.材料.map(m=>s.物品库[m]?.名称||m)}]
  })
  return {gear,spares:[...owned.values()],bag,purse:h.灵石,moves,recipes,entourage:units(s,p,id),skills:p.技艺,
    研读进度:p.研读进度,运转功法:p.运转功法??{},停用功法:p.停用功法??[],出战配置:p.出战配置}
}
function battle(s,people,hero){
  const b=s.战况
  if(!b)return
  const ids=new Map(), rows=entries(b.参战)
  for(const [n] of rows)ids.set(n,b.人物?.[n]?tag('unit-',n):people.get(n)?.id)
  const units=rows.flatMap(([n,slot])=>{
    const q=b.人物?.[n],person=q?null:people.get(n)
    if(!q&&!person)return []
    const name=person?.name??n
    let meter=person?.meters
    if(q?.类别==='傀儡'){
      const hp=q.结构上限,mp=q.灵气容量,pool=q.资源池
      meter=[Math.max(0,hp-pool.气血损失),hp,Math.max(0,mp-pool.灵气损失),mp]
    }else if(q)meter=attempt(()=>meters(q),[])
    return [{id:ids.get(n),name,rawName:name,person:!!person,rank:person?.rank||(q?.修炼进度?rank(q.修炼进度):q?.大境界),
      kind:q?.类别,阵营:slot.阵营,离场:slot.离场,主人:ids.get(slot.主人??q?.主人??rows.find(([,x])=>x.当前出战===n)?.[0]),
      conditions:person?.conditions??effects(q.资源池),meters:meter,status:slot.离场||'在场',equipment:person?.gear.flatMap(g=>g[1]?[g[1]]:[])??[]}]
  })
  const 阵法=entries(b.阵法).map(([key,f])=>{
    const a=s.功法库[f.功法ID??f.功法]??f
    return {id:tag('array-',key),name:a.名称||key,阵营:f.阵营,owners:(f.维持者??[]).map(x=>ids.get(x)),
      rank:a.品质,element:a.五行,cost:attempt(()=>阵法维持费(a)),toughness:a.基础数值?.坚韧度,mana:[f.灵气??0,f.灵气容量??a.基础数值?.灵气容量??0],active:f.已结阵}
  })
  const asker=ids.get(b.待回应?.求饶者)
  return {units,阵法,类型:b.类型,spectator:!读取战斗状态(s,hero).玩家参战中,待回应:asker?{求饶者:asker}:undefined}
}

export function projectFolio(s,story=''){
  const hero=s.玩家名??'沈青舟',people=new Map(),t=s.时间,d=s.地点
  const roster=new Map(managementOptions(s).map(x=>[x.id,x]))
  const deadline=x=>x?[x.年+'年',x.月+'月',x.日+'日',x.时辰,x.秒===7199?'末':x.秒?x.秒+'秒':'初'].join(''):''
  const showItems=table=>entries(table).map(([id,x])=>(x?.名称||s.物品库[x?.物品ID??id]?.名称||id)+' × '+(x?.数量??x)).join('、')
  for(const n of [hero,...Object.keys(s.人物).filter(n=>n!==hero)]){
    const p=s.人物[n],mine=n===hero,info=p.npc信息??{},a=info.公开档案??{}
    const hidden=p.人物ID==='npc_enemy_li'&&!info.称呼
    const id=mine?'su':tag('npc-',p.人物ID)
    const notes=p.本局校录??{},r=p.修炼进度,life=p.寿元
    const budget=mine?attempt(()=>分配预览(p)):null
    const gear=kit(s,n,p,id),body=p.体质??{},root=p.灵根??{}
    const options=roster.get(p.人物ID)
    const name=mine?playerLabel(n,p):display(n,p),relation=info.道侣?'道侣':info.关系
    const data={id,actor:mine?'player':p.人物ID,name,rawName:name,sex:p.性别??(p.体质?.元阴!=null&&p.体质?.元阳==null?'女':undefined),race:p.种族,rank:rank(r),
      title:mine?[p.身份??[]].flat().join('\n'):a.可见身份??'',story:mine?p.身世??'':notes.见闻??'',
      appearance:mine?p.外貌:hidden||info.隐藏预设外貌?'':info.外貌,clothes:mine?p.着装:hidden?'':info.着装,
      hiddenLook:!mine&&(hidden||!!info.隐藏预设外貌),relation:hidden?'':relation,partner:!!info.道侣,
      publicFacts:Object.fromEntries(Object.values(gradeFields).filter(k=>k!=='可见身份'&&a[k]).map(k=>[k,a[k]])),
      favor:hidden?undefined:info.好感度,star:!!info.特别关注,importance:options?.level??'普通人物',locked:!!info.重要性锁定,
      orders:hidden?[]:options?.actions.filter(x=>x.follow==null).map(x=>[x.title,x.command,x.target])??[],
      present:!mine&&s.presentNpcIds?.includes(p.人物ID),age:[life.年龄,life.寿命],apparent:life.外观年龄,
      meters:meters(p),conditions:effects(p.资源池),practice:r,stats:axes.map(k=>p.属性[k]),
      status:已故(p)?'此世已终':notes.状态,statusText:notes.状态说明,birth:p.先天属性&&axes.map(k=>p.先天属性[k]),
      elements:root.五行?.join(''),rootGrade:root.品阶,variant:root.变异名,body:body.名称,grade:body.品阶,effects:body.效果,
      bodyDesc:body.描述,traitText:traitText(body),unspent:budget?.待分配??0,limits:axes.map(k=>budget?.单项剩余额度[k]??0),
      scale:基数(层级(r.大境界,r.小境界)),...gear}
    // 战况沿用原有提示，人物志从这条只读记录取主角授权，不从持有物或受蛊人的同名记录推断。
    if(mine&&s.天地灵宝){
      const relic=officialRelics.find(r=>hasRelic(s,n,r.id))
      if(relic){
        const bound=relic.id==='gu'&&!!s.天地灵宝.受蛊人,paused=relic.id==='field'&&!!s.战况
        const text=bound?'已结契，本世不可再用。':paused?'战时暂停，战后自动恢复。':relic.intro
        data.conditions.push({name:relic.名称,type:'天地灵宝',layers:1,text,
          relic:{id:relic.id,idea:relic.idea,bound,paused}})
      }
    }
    if(!mine&&boundByGu(s,p.人物ID))data.conditions.push({name:'问心蛊',type:'天地灵宝',layers:1,text:'永久听命于你，仍有自己的心志。'})
    if(mine)data.time={year:t.年,month:t.月,day:t.日,hour:t.时辰,second:t.秒,weather:s.天气??'',
      domain:(d.地域??d.世界??'').replace(/^\d+\s*·\s*/,''),sect:d.节点名||d.节点,node:d.节点,where:d.具体地点??''}
    people.set(n,data)
  }
  const quests=查询委托(s).列表.map(q=>({name:q.名称,status:q.状态,goal:q.目标,deadline:deadline(q.截止),
    client:q.委托方,progress:q.进展,delivery:q.交付,items:showItems(q.交物),
    reward:[q.灵石&&q.灵石+' 灵石',showItems(q.奖品),q.剧情回报].filter(Boolean).join('、')}))
  const contacts=(s.联络?.上轮??[]).map(x=>({人物ID:tag('npc-',x.人物ID),称呼:x.称呼,渠道:x.渠道}))
  const news={时间:t,联络:{上轮:contacts},传闻:{条目:(s.传闻?.条目??[]).filter(x=>x.heardByPlayer).map(
    ({id,originName,originNodeId,title,kind,text,status,published,expires,spreadScope})=>
    ({id,originName,originNodeId,title,kind,text,status,published,expires,spreadScope,heardByPlayer:true}))}}
  return {people:[...people.values()],story,news,quests,closed:entries(s.委托结案),battle:battle(s,people,hero),
    traveling:!!s.在途,dead:已故(s.人物[hero])}
}
