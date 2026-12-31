import {actionFrames} from './action-intent.mjs'
import {chineseNumber} from './companion-actions.mjs'

const making=name=>name==='craft_item'||name==='craft_batch'
const number=s=>/^\d/.test(s)?Number(s):chineseNumber(s)
const total=/(?:合计|累计|总计|一共|共计|总共|总量|总用量|共得|共收|共投)/
const material=/(?:材料|药材|原料|素材|用料|投料)/
const inputCount=/(?:投(?:入|下)?(?:药材|原料|材料|料)?|耗用|用掉|消耗|下料|备料|(?:只|仅|最多|至多|共)用|(?:材料|药材|素材|原料)(?:各|每种)?(?:投|用|总用量|用量|消耗量|总量)|投料量)(?:了|共|只|最多|不能超过|不得超过|不超过|不多于|至少|不少于|不得少于|恰好|正好|上限|下限|为|各|仅|至多|总计|合计|累计)*(\d+|[一二两三四五六七八九十百千万零]+)份/
const ordinal=/第(\d+|[一二两三四五六七八九十百千万零]+)(炉|批|次)/
const sum=(rows,key)=>rows.reduce((v,x)=>v+x[key],0)

// 授权以原料“份”为单位。总额允许分步使用，逐批点名时逐批校验。
// 最低量在交接时再核一次，允许按真实回执记录中断、失败和缺料。
function limits(input,player,before){
  const parts=[]
  let overall,split=false,directed=false,indirect=false
  const actors=Object.keys(before?.人物??{})
  for(const {direct,mode,actor,delegate,undo} of actionFrames(input,player,actors)){
    const s=direct.replace(/\s/g,'')
    const relevant=/投料|开炉|炼制|炼丹|炼器|生产|复刻|制造/.test(s)||inputCount.test(s)
    const other=actor==='other'||delegate&&(/(?:师[父傅兄弟姐妹]|同门|他人|别人|伙伴|[他她]们?)/.test(s)||
      actors.some(n=>n!==player&&s.includes(n)))
    if(mode==='reported'||mode==='conditional'||other){
      if(relevant)indirect=true
      continue
    }
    if(relevant)directed=true
    if(mode==='cancel'&&(relevant||undo&&(/投料|炼制|炼丹|生产|复刻|制造/.test(undo)||inputCount.test(undo)))
      ||mode==='negative'&&/^(?:我|现在|本轮|这次)*(?:不|不要|停止|禁止|不再)(?:继续)?(?:投料|炼制|炼丹|生产|复刻|制造)/.test(s)){
      parts.length=0
      overall={min:0,max:0}
      continue
    }
    if(/分批|分次|分开|分(?:两|三|\d+)(?:批|次|炉)|累[计积]/.test(s))split=true
    const bound=(parts.length||overall)&&/^(最多|至少|不超过|至多|不能超过|不少于|不得超过)(\d+|[一二两三四五六七八九十百千万零]+)份/.exec(s)
    if(bound){
      const n=number(bound[2])
      overall??={min:0,max:Infinity}
      if(/至少|不少于/.test(bound[1]))overall.min=Math.max(n,overall.min)
      else overall.max=Math.min(n,overall.max)
      continue
    }
    const qty=inputCount.exec(s)?.[1]??(parts.length&&/^(?:合计|共|总计|一共)(\d+|[一二两三四五六七八九十百千万零]+)份/.exec(s)?.[1])
    if(!qty)continue
    const n=number(qty)
    const lower=/至少|不(?:得|能)?少于|不低于|下限/.test(s)
    const upper=/最多|至多|不(?:得|能)?超过|不多于|上限/.test(s)
    const exact=/刚好|正好|恰好|不多不少|必须|足额/.test(s)
    const limit={min:upper&&!lower&&!exact?0:n,max:lower&&!upper&&!exact?Infinity:n,
      strict:lower||exact||/一次(?:性)?|一炉/.test(s)}
    if(/改为|改成|换成|重新|最终决定/.test(s)||overall?.max===0){
      parts.length=0
      overall=undefined
    }
    if(total.test(s)||/^(?:共|总计|合计)/.test(s)){overall=limit;continue}
    if(parts.length&&!ordinal.test(s)&&!/追加|另投|再投|接着|然后|随后|再用/.test(s))parts.length=0
    parts.push(limit)
  }
  if(indirect&&!directed)return {max:0,min:0,parts:[]}
  if(!parts.length&&!overall)return
  const ordered=parts.length>1
  const min=Math.max(overall?.min??0,sum(parts,'min'))
  const max=Math.min(overall?.max??Infinity,parts.length?sum(parts,'max'):Infinity)
  return {min,max,ordered,parts,split:split||ordered||(!parts.length&&!!overall)}
}

function deny(message){
  throw Object.assign(Error(message),{code:'ACTION_DENIED'})
}

export function authorizeProduction({name,input,args,player,before},prior){
  if(!making(name))return
  const order=limits(input,player,before)
  if(!order)return
  const batches=prior.map(r=>r.production).filter(Boolean)
  if(order.min>order.max)deny('投料下限高于上限，请先澄清数量。')
  const paid=sum(batches,'paid'),next=args.quantity??1
  if(paid+next>order.max)
    deny('本轮投料上限为'+order.max+'份，已用'+paid+'份。quantity 填投入份数，不能按增产后的成品数投料。')
  const part=order.parts[batches.length]
  if(order.ordered&&(!part||next>part.max||next<part.min))deny('第'+(batches.length+1)+'次投料份数与玩家指定的分批用量不符。')
  if(!order.split&&order.parts[0]?.strict&&paid+next<order.min)deny('本次投料不足'+order.min+'份，未扣料。请按授权修正数量，缺料时请先说明。')
}

export function captureProduction({name,args,receipt,player,before,after}){
  if(!making(name))return
  const x=receipt.result.生产
  const a=before.人物[player].持有,b=after.人物[player].持有
  const spent=new Map()
  for(const id of x.材料)spent.set(id,(spent.get(id)??0)+x.消耗)
  for(const [id,n] of spent){
    if((a.物品[id]??0)-(b.物品[id]??0)!==n)throw Error('实际扣料与生产回执不符。')
  }
  const id=x.产物ID
  const units=id?Object.keys(b.装备??{}).filter(k=>!Object.hasOwn(a.装备??{},k)&&b.装备[k].物品ID===id):
    Object.keys(b.傀儡??{}).filter(k=>!Object.hasOwn(a.傀儡??{},k))
  const gained=id?(b.物品[id]??0)-(a.物品[id]??0)+units.length:units.reduce((n,k)=>n+b.傀儡[k].数量,0)
  if(gained!==x.实际)throw Error('实际入库与生产回执不符。')
  const grade=id&&after.物品库?.[id]?.品质
  if(grade&&x.产物?.品质!==grade)throw Error('实际入库品质与生产回执不符。')
  return {recipe:x.配方ID??args.recipeId,requested:args.quantity??1,paid:x.消耗,made:x.实际,
    materials:[...spent].map(([k,n])=>[k,n,b.物品[k]??0,before.物品库?.[k]?.名称]),
    grade:grade??x.产物?.品质,panel:receipt.panelId,
    id,units,name:x.产物?.名称,partial:!!receipt.result.reason}
}

// 面板的逐炉记录与生产工具共用一次运算。只有合计与实扣实收完全吻合才保留细分。
// 旧草稿及超长工序可能只有总账，不能凭空重建炉次。
export function planProduction({input,interrupted,panels,player,initial},rows){
  const batches=rows.map(r=>r.production).filter(Boolean)
  if(!batches.length)return
  const order=limits(input,player,initial)
  if(order&&sum(batches,'paid')<order.min&&!interrupted&&!batches.some(b=>b.partial||b.paid<b.requested))
    throw Error('实际投料不足'+order.min+'份，请检查已投料数量和剩余材料，不可重做已完成的步骤。')
  for(const b of batches){
    const detail=panels?.[b.panel]?.production?.trace?.batches
    if(!detail?.length)continue
    if(sum(detail,'paid')!==b.paid||sum(detail,'count')!==b.made)throw Error('分炉投料或产量与生产回执不符。')
    b.fires=detail.map(x=>[x.paid,x.count])
  }
}

const output=/(?:收得|收获|出炉|共得|炼成|制得|产出|制成|炼出|得到|出丹|入库|收丹|成丹)(?:了|共|一共|总计|合计|足足|仅有|整整|共计|实际|为|有|只|得|为数)*(\d+|[一二两三四五六七八九十百千万零]+)(?:枚|颗|粒|柄|件|张|具|个|把|份)/
const stock=/(?:还剩|余下|剩下|剩余|尚余|仍有|余量为|结余)(?:了|各|仅|为)?(\d+|[一二两三四五六七八九十百千万零]+)份/
const madeVerb=/收得|收获|炼成|炼出|制成|制得|成品|产出|出炉|入库|成丹|收丹|出丹/

function selection(batches,line){
  const index=ordinal.exec(line)
  if(index){
    const i=number(index[1])-1
    if(index[2]!=='炉')return batches[i]?[batches[i]]:[]
    if(batches.some(b=>!b.fires))return []
    let start=0
    for(const b of batches){
      const fire=b.fires[i-start]
      if(fire){
        const later=b.fires.slice(i-start+1).reduce((n,x)=>n+x[0],0)
        const materials=b.materials.map(([id,paid,left,name])=>{
          const units=b.paid?paid/b.paid:0
          return [id,fire[0]*units,left==null?undefined:left+later*units,name]
        })
        return [{...b,paid:fire[0],made:fire[1],materials}]
      }
      start+=b.fires.length
    }
    return []
  }
  const named=batches.filter(x=>x.name&&line.includes(x.name))
  const chosen=named.length?named:batches
  return chosen.length===1||total.test(line)?chosen:[]
}

export function productionIssue(rows,lines){
  const batches=rows.map(r=>r.production).filter(Boolean)
  if(!batches.length)return
  let inventory=false,focus
  for(const line of lines){
    if(ordinal.test(line))focus=selection(batches,line)
    else if(total.test(line)||/最后|最终|结余|全部炼制完成/.test(line))focus=undefined
    const chosen=focus??selection(batches,line)
    const left=stock.exec(line)
    const wasInventory=inventory
    inventory=material.test(line)
    if(left){
      const latest=new Map((focus??batches).flatMap(b=>b.materials.map(([id,,left,name])=>[id,{left,name}])))
      const named=[...latest.values()].filter(m=>m.name&&line.includes(m.name))
      const all=/每种|各|均|都/.test(line)||(inventory||wasInventory)&&latest.size===1
      const subject=named.length?named:all?[...latest.values()]:[]
      if(subject.some(m=>m.left!=null&&m.left!==number(left[1])))return '材料剩余数量与实际扣料后的库存不符。'
    }
    if(!chosen.length)continue
    const paid=sum(chosen,'paid'),count=sum(chosen,'made')
    if(paid>0&&/(?:未曾|没有|并未|未|没)(?:消耗|投入|用掉)(?:任何|一份|一点|丝毫)?(?:材料|素材|原料|药材)|(?:材料|药材|原料)(?:丝毫)?(?:未耗|零消耗)/.test(line))
      return '本轮有实际消耗，不能记为零耗材。'
    const verb=line.search(madeVerb)
    const grade=verb<0?undefined:line.slice(verb).match(/([天地玄黄])品(?!配方|原料|材料|药材|素材)/)?.[1]
    const otherGrade=grade&&chosen.every(b=>b.grade&&b.grade!==grade)
    if(count>0&&!otherGrade&&/(?:炼丹|炼制|炼器|生产|复刻)(?:全部|全都|彻底|完全)?失败|(?:没有|没能|未能)(?:炼出|制出|炼成|制成)一(?:颗|枚|粒|件|份)/.test(line))
      return '本轮已有成品实际入库，不能记为全部失败。'
    if(/并未|不曾|没能|没有|未能|尚未|未(?:炼|制|产)|不要|不能|最多|上限|不超过|至多|尝试|准备|可得/.test(line))continue
    if(count===0&&/成功(?:炼成|制成|炼出|制得)|(?:炼制|炼丹|炼器|复刻)成功/.test(line))
      return '本轮没有成品实际入库，不可虚报成功。'
    if(/赠予|送给|交给|转交|买下|付给|换得|出售|卖出/.test(line)&&!/炼成|炼出|产出|投料|制成/.test(line))continue
    const used=inputCount.exec(line),made=output.exec(line)
    if(used&&number(used[1])!==paid)return '炼制实际投料'+paid+'份，请按生产回执核对消耗。'
    if(!madeVerb.test(line)&&!chosen.some(b=>b.name&&line.includes(b.name)))continue
    if(made&&number(made[1])!==count)return '炼制实际入库'+count+'件，请按生产回执核对产量。'
    if(otherGrade)return '实际入库成品的品质与叙述不符。'
  }
}
