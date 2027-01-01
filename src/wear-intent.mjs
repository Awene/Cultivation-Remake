import {actionFrames,inspectionOnly} from './action-intent.mjs'
import {chineseNumber} from './companion-actions.mjs'

const wear=/穿戴|装备上|佩(?:上|在|戴|好)|穿上|换上|装到/

// 序号按同类正式装备在背包中的原顺序解析，不按武器槽序号或全包序号。
function select(text,before,player){
  const m=/第([一二两三四五六七八九十百\d]+)(?:把|柄|件|双|套|顶|条)(.+)/.exec(text)
  if(!m)return
  const index=(/^\d/.test(m[1])?Number(m[1]):chineseNumber(m[1]))-1
  const bag=before.人物[player]?.持有?.装备??{}
  const gear=Object.entries(bag).filter(([,v])=>(v.来源??'正式')==='正式').map(([id,v])=>({id,item:before.物品库[v.物品ID]}))
  const named=gear.map(g=>g.item?.名称).filter(n=>n&&m[2].startsWith(n)).sort((a,b)=>b.length-a.length)[0]
  const type=/^(?:长|短|飞)?(剑|刀)/.exec(m[2])?.[1]
  const key=named??(type?'刀剑':gear.find(g=>g.item?.子类&&m[2].startsWith(g.item.子类))?.item.子类)
  if(!key)return
  const available=gear.filter(g=>named?g.item?.名称===key:g.item?.子类===key)
  const exact=type&&!named?available.filter(g=>g.item.名称?.includes(type)):[]
  return (exact.length?exact:available)[index]?.id??null
}

export function authorizeWear({name,input,args,player,before}){
  if(name!=='manage_inventory'||!args.actions?.some(x=>x.op==='穿戴'))return
  const choices=[]
  let constrained=false
  for(const frame of actionFrames(input,player,Object.keys(before.人物))){
    const line=frame.direct
    if(inspectionOnly(frame))constrained=true
    if(!wear.test(line)){
      if(frame.undo&&wear.test(frame.undo))choices.pop()
      continue
    }
    constrained=true
    if(frame.stage!=='current'||frame.actor==='other'||frame.retain||frame.delegate)continue
    if(frame.mode==='negative'||frame.mode==='cancel'||/(?:禁止|不许|无需|不准|不要|不再)(?:再)?(?:穿|佩|换|装)/.test(line)){
      choices.length=0
      continue
    }
    if(frame.correction==='replace')choices.pop()
    choices.push({id:select(line,before,player),slot:line.match(/武器[一二]/)?.[0]})
  }
  if(!constrained)return
  for(const a of args.actions){
    if(a.op!=='穿戴')continue
    const i=choices.findIndex(o=>(o.id===undefined||o.id===a.id)&&(!o.slot||o.slot===a.slot))
    if(i<0)throw Object.assign(Error('穿戴装备未获授权，请核对物品实例序号和指定槽位。'),{code:'ACTION_DENIED'})
    if(choices[i].id||choices[i].slot)choices.splice(i,1)
  }
}
