import { hashText } from '../settlement/mvu-commit.mjs'
import { 人物气血上限 } from '../combat/rules.mjs'
import { 兽尸, 存素材 } from './materials.mjs'
import { 操作 } from './tools.mjs'

const 死亡=p=>p.寿元.年龄>=p.寿元.寿命 || p.资源池.气血损失>=人物气血上限(p)
const 指纹=x=>hashText(JSON.stringify(x))
const 地点键=s=>JSON.stringify([s.地点.世界,s.地点.节点,s.地点.具体地点])
const 槽中=x=>typeof x==='string'?x:x?.装备ID??x?.名称
const 概况=x=>({名称:x.名称,境界:x.大境界,品质:x.品质,说明:x.描述})

// 只在终局取最后一次轮后快照。此前已离场的参战者仍在轮后表里。
// 展示不改持有表，物品与装备只保存原主引用和核对所需的摘要。
export function 战后遗留(save,who,result,source) {
  if (!result.结局) return
  const last=result.逐轮.at(-1)?.轮后??{}
  const rows=[]
  for (const [name,slot] of Object.entries(last)) {
    if (!['死亡','寿尽'].includes(slot.离场) || !Object.hasOwn(save.人物,name)) continue
    const p=save.人物[name], h=p.持有
    const owner={原主:name,人物ID:p.人物ID,称呼:p.npc信息?.称呼||name}
    // 修士没有灵兽的品质字段。首版沿用同境凡品的一份素材预算。
    const body={...兽尸(owner.称呼,{...p,品质:'凡'}),描述:'修士遗骸，可作一份素材加工。'}
    rows.push({...owner,...概况(body),类别:'尸体',数量:1,素材:body})
    if (h.灵石>0) rows.push({...owner,名称:'灵石',类别:'灵石',数量:h.灵石})
    for (const [id,v] of Object.entries(h.装备??{})) {
      if ((v.来源??'正式')!=='正式' || !Object.hasOwn(save.物品库,v.物品ID)) continue
      const x=save.物品库[v.物品ID]
      rows.push({...owner,...概况(x),类别:'装备',id,数量:1,完整度:v.完整度,签名:指纹([v,x]),
        ...(v.本源ID && {锁定:'器灵绑定'})})
    }
    for (const [id,n] of Object.entries(h.物品??{})) {
      const count=n-Object.values(h.装备??{}).filter(v=>v.来源==='素材'&&v.素材ID===id).length
      if (!(count>0) || !Object.hasOwn(save.物品库,id)) continue
      const x=save.物品库[id]
      rows.push({...owner,...概况(x),类别:'物品',id,数量:count,签名:指纹(x)})
    }
  }
  // 兽尸已由引擎交给原主或胜方。仅无人接收的遗骸能作为现场物品拾取。
  for (const x of result.结局.遗骸??[]) {
    if (x.接收人 || !x.素材) continue
    rows.push({称呼:'场景遗留',...概况(x.素材),类别:'遗骸',数量:x.数量,素材:x.素材})
  }
  if (!rows.length) return
  const place=地点键(save)
  const id=指纹([source,place,rows])
  const blocked=死亡(save.人物[who]) || ['被俘获','脱战'].includes(last[who]?.离场)
  return {type:'loot',id,地点:place,位置:save.地点.具体地点,只读:blocked,
    条目:rows.map((row,i)=>({...row,ref:id+'-'+(i+1)}))}
}

const flag=(id,rows)=>'【搜刮 '+id+' '+rows.map(([i,n])=>i+'x'+n).join(',')+'】'

export function 搜刮意向(panel,selected) {
  if (!selected.length) return ''
  const groups=new Map()
  for (const [index,n] of selected) {
    const row=panel.条目[index-1]
    const group=row.称呼
    if (!groups.has(group)) groups.set(group,[])
    groups.get(group).push(row.类别==='灵石'?n+' 枚灵石':'「'+row.名称+'」'+(n>1?'×'+n:''))
  }
  const lines=[...groups].map(([who,list])=>who+'：'+list.join('、'))
  return '我要搜刮战场，取走以下物品（'+lines.join('；')+'）。'+flag(panel.id,selected)
}

// 一次只执行玩家发来的面板选择。模型没有可填写的金额、掉落、物品或数量字段。
function 读取选择(input,panels,sentences) {
  const chosen=new Map()
  const tokens=String(input??'').split('【搜刮 ').slice(1)
  for (const part of tokens) {
    const token=/^([0-9a-f]{16}) ([1-9]\d*x[1-9]\d*(?:,[1-9]\d*x[1-9]\d*)*)】/.exec(part)
    if (!token) throw Error('搜刮标记不完整，请重新勾选')
    const panel=panels.find(p=>p.type==='loot'&&p.id===token[1])
    if (!panel || panel.只读) throw Error('本次战后清单不在当前分支的有效范围内')
    const selections=token[2].split(',').map(x=>x.split('x').map(Number))
    for (const [index,n] of selections) {
      const row=panel.条目[index-1]
      if (!row || row.锁定 || !Number.isSafeInteger(n) || chosen.has(row.ref))
        throw Error('搜刮选择重复、不可领取或数量无效')
      chosen.set(row.ref,{panel,row,n})
    }
    const sentence=搜刮意向(panel,selections)
    if (!input.includes(sentence)) throw Error('搜刮文字与勾选不符，请在清单中调整数量')
    sentences?.push(sentence)
  }
  if (!chosen.size) throw Error('请先在战后清单勾选要搜刮的物品并发送')
  return chosen.values()
}

// 只认完整清单。夹带其他文字时仅提供选组线索，是否行动仍由规划决定。
export function 搜刮指令(input,panels) {
  if(!input?.includes('【搜刮 ')) return null
  const lines=[]
  try {
    const rows=[...读取选择(input,panels,lines)]
    return {only:input.trim().replaceAll('\r\n','\n')===lines.join('\n'),count:rows.length}
  } catch { return null }
}

function 取走(save,who,row,n) {
  const player=save.人物[who], h=player.持有
  const {原主:name,id,类别,名称}=row
  const p=save.人物[name]
  if (name && (!p?.npc信息 || name===who || !row.人物ID || p.人物ID!==row.人物ID || !死亡(p)))
    throw Error('遗物原主不符或尚在人世')
  if (row.素材) return {物品ID:存素材(save,h,structuredClone(row.素材),n)}
  const bag=p.持有
  if (类别==='灵石') {
    if (!Number.isSafeInteger(bag.灵石) || bag.灵石<n || !Number.isSafeInteger(h.灵石+n)) throw Error('原主灵石不足或余额越界')
    bag.灵石-=n
    h.灵石+=n
    return {灵石变化:n}
  }
  if (类别==='装备') {
    const v=bag.装备?.[id]
    if (!v || 指纹([v,save.物品库[v.物品ID]])!==row.签名) throw Error(名称+'原实例已变动')
    const slots=p.战斗配装?.装备栏??{}
    for (const [key,x] of Object.entries(slots)) if (槽中(x)===id) delete slots[key]
  } else if (!save.物品库[id] || 指纹(save.物品库[id])!==row.签名) throw Error(名称+'已变动')
  // 仅将已核实的本名死者交给库存转移函数，不把他加回剧情在场名单。
  return 操作(save,player,{op:'收取',kind:类别,id,npcName:name,quantity:n},[row.人物ID])
}

export function 搜刮遗留(input,who,panels,playerInput) {
  if (input.战况 || input.在途) throw Error('战斗或赶路中无法搜刮')
  const player=input.人物[who]
  if (死亡(player) || player.资源池.常规状态?.some(x=>x.名称==='被拘禁')) throw Error('当前不能搜刮')
  const save=structuredClone(input), taken=save.展示已取??={}, 明细=[]
  let 灵石变化=0
  for (const {panel,row,n} of 读取选择(playerInput,panels)) {
    if (panel.地点!==地点键(save)) throw Error('已不在原战场，不能隔空搜刮')
    const used=taken[row.ref]??0
    if (row.数量-used<n) throw Error(row.名称+'已取走或剩余数量不足')
    const x=取走(save,who,row,n)
    taken[row.ref]=used+n
    灵石变化+=x.灵石变化??0
    明细.push({...x,ref:row.ref,摘要:row.称呼+' · '+row.名称+' ×'+n})
  }
  return {save,elapsedSeconds:0,变化:{},背包:{已搜刮:true,明细,灵石变化,余额:save.人物[who].持有.灵石,
    摘要:'战后取走'+明细.map(x=>x.摘要).join('，')+'。未选择的遗留物没有入包。'}}
}
