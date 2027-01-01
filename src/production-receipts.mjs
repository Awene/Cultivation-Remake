import {形式表} from '../lib/consumables/catalog.mjs'
import {子类模板} from '../lib/equipment/types.mjs'
import {pillKind,pillLabel} from './practice-receipts.mjs'
import {actionFrames,inspectionOnly} from './action-intent.mjs'
import {chineseNumber} from './companion-actions.mjs'

const making=name=>name==='craft_item'||name==='craft_batch'
const number=s=>/^\d/.test(s)?Number(s):chineseNumber(s)
const total=/(?:合计|累计|总计|一共|共计|总共|总量|总用量|共得|共收|共投)/
const material=/(?:材料|药材|原料|素材|用料|投料)/
const inputCount=/(?:投(?:入|下)?(?:药材|原料|材料|料)?|耗用|用掉|消耗|下料|备料|(?:只|仅|最多|至多|共)用|(?:材料|药材|素材|原料)(?:各|每种)?(?:投|用|总用量|用量|消耗量|总量)|投料量)(?:了|共|只|最多|不能超过|不得超过|不超过|不多于|至少|不少于|不得少于|恰好|正好|上限|下限|为|各|仅|至多|总计|合计|累计)*(\d+|[一二两三四五六七八九十百千万零]+)份/
const ordinal=/第(\d+|[一二两三四五六七八九十百千万零]+)(炉|批|次)/
const sum=(rows,key)=>rows.reduce((v,x)=>v+x[key],0)

// 复刻从配方取身份，新制从参数取意图；回执只读本次入库品，避免把升品前的原方当成成品。
const forms=[...Object.keys(形式表),'装备','器具','火焰','傀儡'].filter(s=>s!=='其他')
const subtypes=Object.keys(子类模板).filter(s=>s!=='其他')
const manufacture=/炼(?=.{0,10}丹)|投料|开炉|新制|制符|炼(?:制|丹|器|剑|刀)|生产|复刻|制造/
const category=line=>{
  const pill=pillLabel(line)
  const subtype=subtypes.find(k=>line.includes(k))??(/(?:炼|[柄把]|品|复刻|制成)(?:长|短|飞|双)?[刀剑]/.test(line)?'刀剑':undefined)
  const form=pill||/炼丹|成丹|出丹|收丹|[颗粒]丹/.test(line)?'丹药':subtype?'装备':
    /制符|张符/.test(line)?'符箓':forms.find(k=>line.includes(k))
  return form?{form,subtype,pill}:undefined
}
function describes(product,wanted){
  if(!wanted)return true
  return (!product.form||wanted.form===product.form)&&(!wanted.subtype||!product.subtype||product.subtype===wanted.subtype)&&
    (!wanted.pill||!product.pill&&!product.name||product.pill?.endsWith(wanted.pill)||product.name?.includes(wanted.pill))
}

function authorizeProduct(text,args,player,save){
  if(!text||!save)return
  const recipe=save.配方库?.[args.recipeId]
  const item=save.物品库?.[recipe?.产物ID]
  const requested={form:recipe?.形式??args.form,subtype:recipe?.定制?.subtype??item?.子类??args.subtype,
    name:item?.名称??args.name,pill:pillKind(item)??args.keywords?.find(k=>k.endsWith('丹'))}
  if(!describes(requested,category(text)))deny('此次炼制品类与指定的配方不符，请核对本批投料和产物。')
  const bag=save.人物?.[player]?.持有
  const ids=bag?.配方??[]
  // 指明具体名称时，按已知配方中最长的匹配项核对；同名原方不替玩家挑选。
  const named=[]
  for(const id of ids){
    const r=save.配方库?.[id]
    if(!r)continue
    for(const label of [r.名称,save.物品库?.[r.产物ID]?.名称,r.傀儡?.名称]){
      if(label&&text.includes(label))named.push({id,length:label.length})
    }
  }
  if(args.recipeId&&named.length){
    const longest=Math.max(...named.map(x=>x.length))
    if(!named.some(x=>x.length===longest&&x.id===args.recipeId))deny('本批复刻配方与点名的成品不符。')
  }
  const materials=recipe?.材料??args.materialIds
  if(materials)for(const id of Object.keys(bag?.物品??{})){
    const x=save.物品库?.[id]
    if(x?.类型==='素材'&&x.名称&&text.includes(x.名称)&&!materials.some(k=>save.物品库?.[k]?.名称===x.名称))
      deny('本批指定的投料材料与所选配方不符。')
  }
}

// 先保留每个配方的顺序。只有“各”或“分别”能把后置用量分配给同一个列表。
function recipeList(text){
  const entries=text.split(/(?:并且|并|然后|接着|再)(?=(?:另)?(?:炼|复刻|制符))|和|与|及|、/).map(s=>/^(?:长|短|飞)?[刀剑]$/.test(s)?'炼'+s:s)
  return entries.length>1&&entries.every(s=>category(s))?entries:[]
}
function* batches(input,player,actors){
  for(const frame of actionFrames(input,player,actors)){
    const clauses=frame.direct.split(/(?:并且|并|然后|接着|又)(?=(?:另|再)?投料)/)
    for(const [i,clause] of clauses.entries()){
      yield clauses.length===1?frame:{...frame,direct:clause,correction:i?'add':frame.correction}
    }
  }
}

// 授权以原料“份”为单位。总额允许分步使用，逐批点名时逐批校验。
// 最低量在交接时再核一次，允许按真实回执记录中断、失败和缺料。
function limits(input,player,before){
  const parts=[]
  let overall,split=false,directed=false,indirect=false,pending=''
  const actors=Object.keys(before?.人物??{})
  for(const frame of batches(input,player,actors)){
    const {direct,mode,actor,delegate,undo,retain,correction,reset}=frame
    if(retain)continue
    const s=direct.replace(/\s/g,'')
    const relevant=manufacture.test(s)||inputCount.test(s)
    const other=actor==='other'||delegate&&(/(?:师[父傅兄弟姐妹]|同门|他人|别人|伙伴|[他她]们?)/.test(s)||
      actors.some(n=>n!==player&&s.includes(n)))
    if(inspectionOnly(frame)){
      if(correction==='replace'){parts.pop();pending='';overall=undefined;directed=false}
      indirect=true
      continue
    }
    if(mode==='reported'||mode==='conditional'||other){
      if(relevant)indirect=true
      continue
    }
    if(relevant)directed=true
    if(mode==='cancel'&&(relevant||undo&&(manufacture.test(undo)||inputCount.test(undo)))
      ||mode==='negative'&&relevant&&!/不(?:得|能)?(?:少于|超过|多于|低于)/.test(s)){
      const at=ordinal.exec(s)
      if(at){
        const index=parts.findIndex(x=>x.ordinal===number(at[1]))
        if(index>=0)parts.splice(index,1)
        if(!parts.length)overall={min:0,max:0}
        pending=''
        continue
      }
      if(undo)parts.pop()
      else parts.length=0
      pending=''
      overall=parts.length?undefined:{min:0,max:0}
      continue
    }
    if(relevant&&(correction==='replace'||overall?.max===0)){
      const previous=parts.pop()
      pending=!category(s)?previous?.text??pending:''
      overall=undefined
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
    if(!qty){
      if(relevant){
        if(parts.length&&!reset&&!ordinal.test(s)&&correction!=='add')parts.at(-1).text+=s
        else pending=s
      }
      continue
    }
    const n=number(qty)
    if(/分别投|各投|各用|分别用/.test(s)){
      const items=recipeList(pending||s.split(/分别投|各投|各用|分别用/)[0])
      if(items.length){
        const counts=[...s.matchAll(/(\d+|[一二两三四五六七八九十百千万零]+)份/g)].map(m=>number(m[1]))
        if(counts.length!==items.length&&counts.length!==1)deny('配方与投料份数不能一一对应。')
        for(const [i,text] of items.entries()){
          const count=counts[i]??counts[0]
          parts.push({text,min:count,max:count,ordinal:parts.length+1})
        }
        pending=''
        continue
      }
    }
    const lower=/至少|不(?:得|能)?少于|不低于|下限/.test(s)
    const upper=/最多|至多|不(?:得|能)?超过|不多于|上限/.test(s)
    const exact=/刚好|正好|恰好|不多不少|必须|足额/.test(s)
    const limit={text:pending+s,min:upper&&!lower&&!exact?0:n,max:lower&&!upper&&!exact?Infinity:n,
      strict:lower||exact||/一次(?:性)?|一炉/.test(s)}
    pending=''
    if(total.test(s)||/^(?:共|总计|合计)/.test(s)){overall=limit;continue}
    if(parts.length&&!ordinal.test(limit.text)&&!correction&&!/追加|另投|再投|接着|然后|随后|再用/.test(s))parts.length=0
    const mark=ordinal.exec(limit.text)
    limit.ordinal=mark?number(mark[1]):parts.length+1
    parts.push(limit)
  }
  if(indirect&&!directed)return {max:0,min:0,parts:[]}
  if(!parts.length&&!overall&&!pending)return
  const ordered=parts.length>1
  const min=Math.max(overall?.min??0,sum(parts,'min'))
  const max=Math.min(overall?.max??Infinity,parts.length?sum(parts,'max'):Infinity)
  return {min,max,ordered,parts,text:pending||overall?.text,split:split||ordered||(!parts.length&&!!overall)}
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
  const part=order.parts[order.ordered?batches.length:0]
  authorizeProduct(part?.text??order.text,args,player,before)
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
    form:x.形式??args.form,subtype:x.定制?.subtype??x.产物?.子类??args.subtype,pill:pillKind(x.产物),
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
  const wanted=madeVerb.test(line)&&category(line)
  const chosen=named.length?named:batches.filter(b=>describes(b,wanted))
  if(chosen.length===1||total.test(line))return chosen
  return []
}

export function productionIssue(rows,lines){
  const batches=rows.map(r=>r.production).filter(Boolean)
  if(!batches.length)return
  let inventory=false,focus
  for(const line of lines){
    if(ordinal.test(line))focus=selection(batches,line)
    else if(total.test(line)||/最后|最终|结余|全部炼制完成/.test(line)||/^(?:接下来|随后|接着|另|而后|下一批)/.test(line)&&madeVerb.test(line))focus=undefined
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
    const verb=line.search(madeVerb)
    const made=output.exec(line)
    const wanted=verb>=0&&category(line.slice(verb))
    const affirmative=!/并未|不曾|没能|没有|未能|尚未|未(?:炼|制|产)|不要|不能|最多|上限|不超过|至多|尝试|准备|可得/.test(line)
    if(affirmative&&made&&verb>=0){
      const candidates=focus??batches
      if(candidates.length&&!candidates.some(b=>describes(b,wanted)))return '本次炼制的实际入库品类与叙述不符。'
      if(focus?.length&&batches.some(b=>b.name&&line.includes(b.name))&&!focus.some(b=>b.name&&line.includes(b.name)))
        return '本批实际入库成品与配方名称不符。'
    }
    if(!chosen.length)continue
    const paid=sum(chosen,'paid'),count=sum(chosen,'made')
    if(paid>0&&/(?:未曾|没有|并未|未|没)(?:消耗|投入|用掉)(?:任何|一份|一点|丝毫)?(?:材料|素材|原料|药材)|(?:材料|药材|原料)(?:丝毫)?(?:未耗|零消耗)/.test(line))
      return '本轮有实际消耗，不能记为零耗材。'
    const grade=verb<0?undefined:line.slice(verb).match(/([天地玄黄凡])品(?!配方|原料|材料|药材|素材)/)?.[1]
    const otherGrade=grade&&chosen.every(b=>b.grade&&b.grade!==grade)
    if(count>0&&!otherGrade&&/(?:炼丹|炼制|炼器|生产|复刻)(?:全部|全都|彻底|完全)?失败|(?:没有|没能|未能)(?:炼出|制出|炼成|制成)一(?:颗|枚|粒|件|份)/.test(line))
      return '本轮已有成品实际入库，不能记为全部失败。'
    if(!affirmative)continue
    if(count===0&&/成功(?:炼成|制成|炼出|制得)|(?:炼制|炼丹|炼器|复刻)成功/.test(line))
      return '本轮没有成品实际入库，不可虚报成功。'
    if(/赠予|送给|交给|转交|买下|付给|换得|出售|卖出/.test(line)&&!/炼成|炼出|产出|投料|制成/.test(line))continue
    const used=inputCount.exec(line)
    if(used&&focus?.length){
      const referenced=batches.flatMap(b=>b.materials.filter(m=>m[3]&&line.includes(m[3])))
      if(referenced.some(m=>!chosen.some(b=>b.materials.some(x=>x[3]===m[3]))))
        return '本批投料材料与实际消耗不符。'
    }
    if(used&&number(used[1])!==paid)return '炼制实际投料'+paid+'份，请按生产回执核对消耗。'
    if(!madeVerb.test(line)&&!chosen.some(b=>b.name&&line.includes(b.name)))continue
    if(made&&number(made[1])!==count)return '炼制实际入库'+count+'件，请按生产回执核对产量。'
    if(otherGrade)return '实际入库成品的品质与叙述不符。'
  }
}
