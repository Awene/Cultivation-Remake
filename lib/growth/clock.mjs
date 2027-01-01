// 秒级时钟。调用方在暂存副本上使用，只有成功提交的行动才改变正式存档。
import { 每年秒数 } from './cultivation.mjs'
import { startGrowth, growthSpan, applyGrowth } from '../npc/growth.mjs'
import { startEncounters, encounterSpan, checkEncounter } from '../npc/encounters.mjs'
import { 建立功法索引 } from '../combat/arts.mjs'
import { 读数, 基数, 修正, 恢复资源 } from '../combat/rules.mjs'
import { 每次消耗, 发作间隔, 推进潜伏 } from '../combat/status.mjs'
import { 周期项目, 周期基础量 } from '../combat/periodic.mjs'
import { 推进灵兽时间 } from '../companions/growth.mjs'

const 日 = 86400, 时 = 7200
export const 自然恢复周期 = {气血:3*日, 灵气:日}
const 时辰表 = [...'子丑寅卯辰巳午未申酉戌亥'].map(x => x + '时')
const 月长 = [31,28,31,30,31,30,31,31,30,31,30,31]
const 月首 = 月长.map((_, i) => 月长.slice(0,i).reduce((a,b) => a+b, 0))
const 单位秒 = {秒:1, 分:60, 刻:900, 时辰:时, 日, 年:每年秒数}
const 整数 = Number.isSafeInteger

export function 时间戳(t) {
  const h = 时辰表.indexOf(t?.时辰)
  if (h < 0 || ![t.年,t.月,t.日,t.秒].every(整数) || t.年 < 1 || t.月 < 1 || t.月 > 12
      || t.日 < 1 || t.日 > 月长[t.月-1] || t.秒 < 0 || t.秒 >= 时) throw Error('无效的修仙历时间')
  const n = (t.年-1)*每年秒数 + (月首[t.月-1]+t.日-1)*日 + h*时 + t.秒
  if (!整数(n)) throw Error('时间超出可计算范围')
  return n
}

export function 加时(t, seconds) {
  const n = 时间戳(t) + seconds
  if (!整数(seconds) || seconds < 0 || !整数(n)) throw Error('无效的推进秒数')
  const d = Math.floor((n%每年秒数)/日)
  const i = 月首.findLastIndex(x => x <= d)
  return {年:Math.floor(n/每年秒数)+1, 月:i+1, 日:d-月首[i]+1, 时辰:时辰表[Math.floor(n/时)%12], 秒:n%时}
}

export function 计算时长(t, {duration, until}) {
  const start = 时间戳(t)
  if ((duration !== undefined) === (until !== undefined)) throw Error('时长与目标时刻必须且只能指定一项')
  let seconds
  if (until !== undefined) {
    const {dayOffset, 时辰} = until ?? {}
    if (!整数(dayOffset) || dayOffset < 0 || !时辰表.includes(时辰) || Object.keys(until).length!==2)
      throw Error('请指定有效的日期偏移和时辰')
    seconds = dayOffset*日 + 时辰表.indexOf(时辰)*时 - start%日
  } else {
    const {value, unit} = duration ?? {}
    if (!整数(value) || value <= 0 || typeof unit!=='string' || Object.keys(duration).length!==2)
      throw Error('时长须由正整数和单位组成')
    if (unit === '月') {
      const m = t.月-1+value
      seconds = 时间戳({...t,年:t.年+Math.floor(m/12),月:m%12+1,日:Math.min(t.日,月长[m%12])}) - start
    } else {
      if (!Object.hasOwn(单位秒,unit)) throw Error('不支持的时间单位')
      seconds = value * 单位秒[unit]
    }
  }
  if (!整数(seconds) || seconds <= 0 || !整数(start + seconds)) throw Error('时间必须向前且不能超出范围')
  return seconds
}

export function 时刻文本(t) {
  return '修仙历'+t.年+'年'+t.月+'月'+t.日+'日'+t.时辰
}
export function 时长文本(n) {
  return [[日,'日'],[3600,'小时'],[60,'分'],[1,'秒']].map(([size,u]) => {
    const v = Math.floor(n/size)
    n %= size
    return v ? v+u : ''
  }).join('') || '0秒'
}

// 参战者由战斗引擎逐轮结算。终局会删除战况，须传入本批开战时的名单。
export function 记时(save, name, seconds, 参战=save.战况?.参战, 上轮出战) {
  save.时间 = 加时(save.时间, seconds)
  推进灵兽时间(save,seconds,上轮出战)
  if (!seconds) return
  if (!参战) { 年龄推进(save.人物[name].寿元,seconds); return }
  const 已结算=new Set()
  for (const [n,slot] of Object.entries(参战)) {
    if (slot.离场 && slot.离场!=='收回') continue
    已结算.add(n)
    const life=save.人物[n]?.寿元
    if(life) 年龄推进(life,seconds)
  }
  推进旁人状态(save,已结算,seconds,name)
}
function 年龄推进(life,seconds) {
  const total = (life.年内已过秒 ?? 0)+seconds
  life.年龄 += Math.floor(total/每年秒数)
  life.年内已过秒 = total%每年秒数
}

export function 战外读数(save, name) {
  const p = save.人物[name]
  const arts = 建立功法索引({...save, 参战:{[name]:{}}}).get(name)
  const 装备栏=Object.fromEntries(Object.entries(p.战斗配装?.装备栏??{}).filter(([,opt])=>{
    const id=typeof opt==='string'?opt:opt?.装备ID??opt?.名称
    return p.持有?.装备?.[id]?.完整度!==0
  }))
  return () => 读数({...p,资源池:{常规状态:[],战斗状态:[],...p.资源池}}, {...p.战斗配装,装备栏}, arts, save.物品库)
}

// 每秒积累上限个单位，凑足一个周期才回一点。长时跳过也只需计算至回满。
function 自然恢复(pool, v, span) {
  if (v.类别==='傀儡' || pool.气血损失>=v.气血上限) return
  for (const [key,period] of Object.entries(自然恢复周期)) {
    const loss=pool[key+'损失'], rest=pool.恢复余量?.[key]??0
    if (!整数(rest) || rest<0 || rest>=period) throw Error(key+'恢复余量无效')
    if (!loss) {
      if (rest) 恢复资源(pool,key,0)
      continue
    }
    if (key==='气血' && pool.常规状态.some(x=>x.名称==='禁疗')) continue
    const total=rest+v[key+'上限']*Math.min(span,period)
    const amount=Math.floor(total/period)
    恢复资源(pool,key,amount)
    if (amount>=loss) continue
    if (total%period) (pool.恢复余量??={})[key]=total%period
    else if (rest) {
      delete pool.恢复余量[key]
      if (!Object.keys(pool.恢复余量).length) delete pool.恢复余量
    }
  }
}

// 无状态时直接跳到终点。固定药效可整段计算，按层衰减或按实时余量计算时逐秒处理。
function 状态段(pool, v, remaining) {
  remaining=Math.min(remaining,发作间隔(pool))
  const active = pool.常规状态.filter(x => 每次消耗(x)>0)
  const items = 周期项目(active.map(状态 => ({状态,战斗:false})),0,基数(v.L))
  const stable = active.every(x => 每次消耗(x)===1 && (x.层数===1 ||
    ['回春','回灵','禁疗','叙述'].includes(x.名称) || ['强化','弱化'].includes(x.类型)))
  let span = stable && items.length<=1 && !items.some(x=>x.基准==='当前')
    ? Math.min(remaining,...active.map(x=>x.层数)) : 1
  const effects = []
  for (const item of items) {
    const {资源,恢复} = item
    const amount = 修正(周期基础量(item,v),'周期效果量',v.修正源)
    if (恢复 && 资源==='气血' && pool.常规状态.some(x=>x.名称==='禁疗')) continue
    const delta = 恢复 ? 修正(amount,'本次恢复量',v.修正源) : -amount
    // 有损耗的秒须先判生死，再恢复，避免一段内跨过致死点或满值。
    if (delta<0) span=1
    effects.push({资源,delta})
    // 后续百分比读取本秒前项变化后的余量。
    v[资源] = Math.max(0,Math.min(v[资源+'上限'],v[资源]+delta))
    if (!v.气血) break
  }
  return {span,effects,active}
}

function 人物时钟(save,name) {
  const p=save.人物[name]
  if (!p?.寿元 || !p.资源池) throw Error('缺少行动人物的寿元或资源池')
  const life = p.寿元, pool = p.资源池
  pool.常规状态 ??= []
  pool.战斗状态 ??= []
  if (pool.常规状态.some(x=>!整数(x?.层数) || x.层数<1)) throw Error('常规状态层数应为正整数')
  if (![life.寿命,life.年龄,life.年内已过秒 ?? 0].every(n=>整数(n) && n>=0) || life.年内已过秒>=每年秒数)
    throw Error('无效的寿元或年内已过秒数')
  const read = 战外读数(save,name)
  const limits = read()
  const left = (life.寿命-life.年龄)*每年秒数 - (life.年内已过秒 ?? 0)
  return {name,life,pool,read,limits,left,expired:[]}
}

function 结算状态段({pool,limits,expired},part,span,计自然恢复) {
  for (const {资源,delta} of part.effects) {
    const key = 资源+'损失'
    if (delta>0) 恢复资源(pool,资源,delta*span)
    else pool[key] = Math.min(limits[资源+'上限'],pool[key]-delta*span)
  }
  if (计自然恢复) 自然恢复(pool,limits,span)
  for (const x of part.active) {
    x.层数 -= 每次消耗(x)*span
    if (x.层数<=0) expired.push(x.显示名 ?? x.名称)
  }
  pool.常规状态 = pool.常规状态.filter(x=>x.层数>0)
  if (pool.气血损失<limits.气血上限) 推进潜伏(pool,span)
}

// 离场者独立追到世界当前时刻。只移动个人游标，寿尽或原伤致死不截断其他人的时间。
export function 补算离场时间(save,name) {
  const p=save.人物[name],行程=p.npc信息?.离场
  if (行程?.状态!=='离场') return
  const seconds=时间戳(save.时间)-时间戳(行程.结算至)
  if (seconds<0) throw Error('离场结算时刻晚于当前世界时间')
  if (!seconds) return
  let c=人物时钟(save,name)
  if (行程.安排) {
    startGrowth(p,行程)
    startEncounters(p,行程,c.limits)
  }
  let remaining=seconds
  while (remaining>0) {
    if (c.left<=0) { 行程.状态='坐化'; break }
    if (!c.limits.气血) { 行程.状态='身亡'; break }
    const part=状态段(c.pool,c.read(),Math.min(remaining,c.left))
    const elapsed=行程.安排 && 时间戳(行程.结算至)-时间戳(行程.离场时间)
    const growth=行程.安排 && growthSpan(save,name,行程,elapsed,encounterSpan(行程,elapsed,part.span))
    const span=growth?.span ?? part.span
    结算状态段(c,part,span,true)
    年龄推进(c.life,span)
    c.left-=span
    remaining-=span
    行程.结算至=加时(行程.结算至,span)
    if (c.left<=0) 行程.状态='坐化'
    else if (c.pool.气血损失>=c.limits.气血上限) 行程.状态='身亡'
    const alive=行程.状态==='离场'
    // 小境界突破可能增寿、回满资源并改变上限，剩余时间须按新读数重算。
    if (growth && applyGrowth(save,name,行程,growth,alive)) c=人物时钟(save,name)
    if (!alive) break
    if (growth) {
      const result=checkEncounter(save,p,行程,c.limits,elapsed+span)
      if (result?.寿命) c.left-=result.寿命*每年秒数
      if (行程.状态!=='离场') break
    }
  }
}

// 旁观者也消耗寿元和限时状态。寿尽或伤亡只停止本人时钟，离场者沿用独立游标。
function 推进旁人状态(save,已计时,seconds,玩家名) {
  if (!seconds) return
  for (const [name,p] of Object.entries(save.人物)) {
    if (已计时.has(name) || (!p.npc信息 && name!==玩家名)) continue
    if (p.npc信息?.离场?.状态==='离场') {
      补算离场时间(save,name)
      continue
    }
    if (!p.寿元 || !p.资源池) continue
    const c=人物时钟(save,name)
    if (!c.limits.气血 || c.left<=0) continue
    const elapsed=Math.min(seconds,c.left)
    let left=elapsed
    while (left>0 && (c.pool.常规状态.length || c.pool.潜伏?.length)) {
      const part=状态段(c.pool,c.read(),left)
      if (!part.active.length && !c.pool.潜伏?.length) break
      结算状态段(c,part,part.span,false)
      left-=part.span
      if (c.pool.气血损失>=c.limits.气血上限) break
    }
    年龄推进(c.life,c.pool.气血损失>=c.limits.气血上限?elapsed-left:elapsed)
  }
}

// 全体共用最早的状态边界。人物各自累计年龄，世界时钟只走一次。
export function 同步推进时间(input,names,seconds,onSpan) {
  if (input.战况) throw Error('战斗中请先结算战斗，不能额外推进时间')
  if (!整数(seconds) || seconds<=0) throw Error('推进秒数必须是正整数')
  if (!names.length || new Set(names).size!==names.length) throw Error('行动人物不能为空或重复')
  加时(input.时间,seconds)
  const save=structuredClone(input), clocks=names.map(name=>人物时钟(save,name))
  if (clocks.some(c=>!c.limits.气血 || c.left<=0)) throw Error('人物已经死亡或寿尽')
  const end=Math.min(seconds,...clocks.map(x=>x.left))
  let elapsed = 0, reason
  while (elapsed<end) {
    const parts=clocks.map(c=>状态段(c.pool,c.read(),end-elapsed))
    const limit=Math.min(...parts.map(x=>x.span))
    const cut=onSpan?.(save,limit)
    const span=cut?.span ?? limit
    if (!整数(span) || span<=0 || span>limit) throw Error('行动分段秒数无效')
    save.时间=加时(save.时间,span)
    elapsed += span
    for (const [i,c] of clocks.entries()) {
      const {pool,limits,life,left}=c
      结算状态段(c,parts[i],span,true)
      年龄推进(life,span)
      if (pool.气血损失>=limits.气血上限) c.reason='气血耗尽'
      else if (elapsed>=left) c.reason='寿尽'
    }
    reason=clocks.filter(c=>c.reason).map(c=>(names.length>1?c.name:'')+c.reason).join('、')||undefined
    if (reason || cut?.stop) break
  }
  推进旁人状态(save,new Set(names),elapsed)
  const 灵兽事件=推进灵兽时间(save,elapsed)
  const 各人变化=Object.fromEntries(clocks.map(({name,life,read,limits,expired})=>{
    const after=read(),变化={}
    for (const key of ['气血','灵气']) if (after[key]!==limits[key]) 变化[key]=after[key]-limits[key]
    if (expired.length) 变化.状态结束 = expired
    if (life.年龄!==input.人物[name].寿元.年龄) 变化.年龄=life.年龄-input.人物[name].寿元.年龄
    const 伙伴=灵兽事件.filter(x=>x.主人===name)
    if (伙伴.length) 变化.灵兽=伙伴
    return [name,变化]
  }))
  return {save,elapsedSeconds:elapsed,各人变化,reason}
}

export function 推进时间(input,name,seconds,onSpan) {
  const {各人变化,...result}=同步推进时间(input,[name],seconds,onSpan)
  return {...result,变化:各人变化[name]}
}
