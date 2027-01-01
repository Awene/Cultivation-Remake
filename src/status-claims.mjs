import {outcome} from './event-assertions.mjs'
import {characterTargets,occurrences} from './action-intent.mjs'
import {claimGroups,conflict} from './event-claims.mjs'

// 只证实持续存在的效果。名字相同的两层来源、到期后重新获得、仅在战斗内部出现的状态
// 都不能由最终快照反推中间过程。状态名来自实际持有，不用固定的效果清单。
function active(save,player){
  const owners=new Map()
  for(const [name,p] of Object.entries(save.人物)){
    const id=name===player?'player':p.人物ID
    if(!id)continue
    const live=new Map()
    for(const pool of ['常规状态','战斗状态']){
      for(const s of p.资源池?.[pool]??[]){
        const label=s.显示名||s.名称
        if(!label||!(s.层数>0))continue
        const key=JSON.stringify([pool,s.名称,s.来源])
        live.set(label,live.has(label)?null:key)
      }
    }
    if(live.size)owners.set(id,{name,live})
  }
  return owners
}

// 对照每一步已执行动作的前后值，或整轮首尾快照。退回的试算没有执行面板。
function compare(start,end,result){
  const pairs=[]
  for(const [id,{name,live}] of start){
    const current=end.get(id)?.live
    if(!current)continue
    const expired=result?.各人变化?.[name]?.状态结束??(id==='player'?result?.变化?.状态结束:null)
    for(const [label,key] of live){
      if(key&&current.get(label)===key&&!expired?.includes(label))pairs.push([id,label])
    }
  }
  return pairs
}

export function retained(before,after,player,result){
  if(before?.人物&&after?.人物)return compare(active(before,player),active(after,player),result)
}

export function statusEvidence({initial,save,player,plan,battle},rows){
  const people=new Set(['player',...(initial.presentNpcIds??[]),...(save.presentNpcIds??[]),
    ...(plan.scene?.presentNpcIds??[]),...(plan.refs?.characters??[]).map(r=>r.id)])
  // 只在本轮凭据里留下相关人物 ID、显示名及可证明的范围。没有逐步依据的战斗不猜。
  // 其他在场人物若也持有同名效果，即使他已实际解除，也不能把省略主语的消退判给玩家。
  const start=active(initial,player),end=active(save,player),shared=new Set()
  for(const snapshot of [start,end])for(const [id,{live}] of snapshot){
    if(id!=='player'&&people.has(id))for(const label of live.keys())shared.add(label)
  }
  const cases=new Map()
  const add=(pairs,panel)=>{
    for(const [id,label] of pairs){
      if(!people.has(id))continue
      const key=JSON.stringify([id,label])
      if(!cases.has(key))cases.set(key,{id,label,at:[]})
      const item=cases.get(key)
      if(panel)item.at.push(panel)
      else item.whole=true
    }
  }
  for(const row of rows)if(row.kept)add(row.kept,row.panel)
  if(!battle&&rows.every(r=>r.kept))add(compare(start,end))
  const proof=[]
  for(const {id,label,at,whole} of cases.values()){
    const item={id,label}
    if(id==='player'&&shared.has(label))item.namedOnly=true
    if(whole&&at.length===rows.length)proof.push(item)
    else if(at.length)proof.push({...item,at})
  }
  return proof.length?proof:undefined
}

const ended=/^(?:的)?(?:状态|效果|加持|层数)?(?:已经|已然|现已|随之|终于|就此|彻底|尽数|全部|当场|刚|也|已|被|都|便|自行|完全|直接)*(?:散去|消散|散尽|已散|消失|解除|移除|失效|消退|结束|到期|耗尽|清零|归零|不复存在)(?=$|了|[，。；]|随|而|但|并|却)/
// 沿用公共时态和引语切分。“试算显示，……”等限定语跨逗号有效，直到转折或新句。
// 前句提到了其他人物时，不把省略主语的状态归给主角。
const indirect=/试算|推算|预估|预测|预期|想起|记起|追忆|昔日|当初|之前|以为|仿佛|好像|疑似|似乎|或许|可能|错觉|担心|唯恐|断定不了|不能断定|无法确认|不代表|不等于/
function* currentLines(text,labels,owners){
  for(const group of claimGroups(text)){
    let speculative=false,other=false
    for(const line of group){
      if(/^(?:但|然而|实际上|事实上|此刻|眼下|现在|最终)/.test(line))speculative=false
      if(indirect.test(line))speculative=true
      if(!speculative)yield {line,other}
      if(occurrences(line,labels).some(p=>owners.get(p.label)!=='player'))other=true
    }
  }
}

export function verifyStatus(proof,save,player,text,panel){
  if(!proof?.length||!text)return
  const rows=proof.filter(r=>r.label.length>=2&&(!r.at||r.at.includes(panel))&&text.includes(r.label))
  if(!rows.length)return
  const names=characterTargets(save,player)
  const owners=new Map([...names].map(([label,key])=>[label,key&&save.人物[key]?.人物ID]))
  for(const s of [player,'主角','你','我'])owners.set(s,'player')
  const labels=[...owners.keys()].sort((a,b)=>b.length-a.length)
  let source=text
  // “此前的护体状态已散”描述现在消退的旧效果；“此前护体状态已散”是回顾。
  for(const label of new Set(rows.map(r=>r.label))){
    // 只还原单独括起的状态名，整段对话仍由 claimGroups 略去。
    source=source.replaceAll('「'+label+'」',()=>label)
    for(const prefix of ['此前的','先前的','之前的'])source=source.replaceAll(prefix+label,()=>label)
  }
  for(const {line,other} of currentLines(source,labels,owners)){
    for(const {id,label,namedOnly} of rows){
      for(const {at} of occurrences(line,[label])){
        const right=line.slice(at+label.length)
        const verb=ended.exec(right)
        if(!verb)continue
        const left=line.slice(0,at)
        const who=occurrences(left,labels).at(-1)
        const prefix=who?left.slice(0,who.at):left
        if(outcome(prefix,right.slice(verb[0].length))!=='yes'||/(?:若|等|待|否认|不见)$/.test(prefix))continue
        if(who){
          if(owners.get(who.label)!==id||!/^(?:的)?(?:身上|体内|身前)?的?$/.test(left.slice(who.at+who.label.length)))continue
        }else if(other||namedOnly||id!=='player'||!/^(?:此时|此刻|眼下|现在|随后|于是|本轮|最终)?$/.test(left)||
          rows.some(r=>r.id!==id&&r.label===label))continue
        conflict((panel?'面板 '+panel:'本轮')+'并未结束'+(id==='player'?'主角':who.label)+'的「'+label+'」状态。退回的试算不生效，请按实际状态修正，不要重做行动。')
      }
    }
  }
}
