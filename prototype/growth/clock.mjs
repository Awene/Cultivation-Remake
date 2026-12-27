// 秒级时钟。调用方在暂存副本上使用，只有成功提交的行动才改变正式存档。
import { 每年秒数 } from './cultivation.mjs'
import { 建立功法索引 } from '../combat/arts.mjs'
import { 读数, 基数, 修正 } from '../combat/rules.mjs'
import { 每次消耗 } from '../combat/status.mjs'
import { 周期项目, 周期基础量 } from '../combat/periodic.mjs'

const 日 = 86400, 时 = 7200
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

// 战斗引擎已经逐轮消耗状态。该路径只记时间及年龄，不再计算药效。
export function 记时(save, name, seconds) {
  save.时间 = 加时(save.时间, seconds)
  年龄推进(save.人物[name].寿元,seconds)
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

// 无状态时直接跳到终点。固定药效可整段计算，按层衰减或按实时余量计算时逐秒处理。
function 状态段(pool, v, remaining) {
  const active = pool.常规状态.filter(x => 每次消耗(x)>0)
  const items = 周期项目(active.map(状态 => ({状态,战斗:false})),0,基数(v.L))
  const stable = active.every(x => 每次消耗(x)===1 && (x.层数===1 ||
    ['回春','回灵'].includes(x.名称) || ['强化','弱化'].includes(x.类型)))
  let span = stable && items.length<=1 && !items.some(x=>x.基准==='当前')
    ? Math.min(remaining,...active.map(x=>x.层数)) : 1
  const effects = []
  for (const item of items) {
    const {资源,恢复} = item
    const amount = 修正(周期基础量(item,v),'周期效果量',v.修正源)
    if (恢复 && 资源==='气血' && pool.常规状态.some(x=>x.名称==='禁疗')) continue
    const delta = 恢复 ? 修正(amount,'本次恢复量',v.修正源) : -amount
    if (资源==='气血' && delta<0) span = Math.min(span, Math.ceil(v.气血 / -delta))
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
  if (!limits.气血 || left<=0) throw Error('人物已经死亡或寿尽')
  return {name,life,pool,read,limits,left,expired:[]}
}

// 全体共用最早的状态边界。人物各自累计年龄，世界时钟只走一次。
export function 同步推进时间(input,names,seconds,onSpan) {
  if (input.战况) throw Error('战斗中请先结算战斗，不能额外推进时间')
  if (!整数(seconds) || seconds<=0) throw Error('推进秒数必须是正整数')
  if (!names.length || new Set(names).size!==names.length) throw Error('行动人物不能为空或重复')
  加时(input.时间,seconds)
  const save=structuredClone(input), clocks=names.map(name=>人物时钟(save,name))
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
      const {pool,limits,expired,life,left}=c
      for (const {资源,delta} of parts[i].effects) {
        const key = 资源+'损失'
        pool[key] = Math.max(0,Math.min(limits[资源+'上限'],pool[key]-delta*span))
      }
      for (const x of parts[i].active) {
        x.层数 -= 每次消耗(x)*span
        if (x.层数<=0) expired.push(x.显示名 ?? x.名称)
      }
      pool.常规状态 = pool.常规状态.filter(x=>x.层数>0)
      年龄推进(life,span)
      if (pool.气血损失>=limits.气血上限) c.reason='气血耗尽'
      else if (elapsed>=left) c.reason='寿尽'
    }
    reason=clocks.filter(c=>c.reason).map(c=>(names.length>1?c.name:'')+c.reason).join('、')||undefined
    if (reason || cut?.stop) break
  }
  const 各人变化=Object.fromEntries(clocks.map(({name,life,read,limits,expired})=>{
    const after=read(),变化={}
    for (const key of ['气血','灵气']) if (after[key]!==limits[key]) 变化[key]=after[key]-limits[key]
    if (expired.length) 变化.状态结束 = expired
    if (life.年龄!==input.人物[name].寿元.年龄) 变化.年龄=life.年龄-input.人物[name].寿元.年龄
    return [name,变化]
  }))
  return {save,elapsedSeconds:elapsed,各人变化,reason}
}

export function 推进时间(input,name,seconds,onSpan) {
  const {各人变化,...result}=同步推进时间(input,[name],seconds,onSpan)
  return {...result,变化:各人变化[name]}
}
