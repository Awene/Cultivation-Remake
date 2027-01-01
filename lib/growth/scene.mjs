import { REALM_PROFILES, gToLi } from '../world/graph.mjs'
import { 计算时长, 推进时间, 时刻文本, 时长文本 } from './clock.mjs'
import { 对抗说明 } from './breakthrough.mjs'
export { 打坐结算, 切换心法, 可用心法, 可用聚灵阵 } from './practice.mjs'

const duration = {
  type:'object', additionalProperties:false, required:['value','unit'],
  properties:{value:{type:'integer',minimum:1},unit:{type:'string',enum:['秒','分','刻','时辰','日','月','年']}}
}
const step = {type:'integer', minimum:1, description:'本轮行动共用的连续序号，从1起。重试用原序号。'}
const modes = ['wait','local','travel']
const methods = ['陆海通行','御空']
export const 转场工具 = {type:'function',function:{
  name:'advance_scene',
  description:'原地等待用 wait，填 duration 或 until（dayOffset 为今天起的天数）。同节点换景用 local，填 specificPlace 和 duration。跨节点用 travel，只填 nodeId 和 method，由图谱算耗时。打坐请选修炼突破组，勿用等待代替。先看回执，再写大纲。',
  parameters:{type:'object',additionalProperties:false,required:['step','mode'],properties:{
    step,mode:{type:'string',enum:modes},duration,
    until:{type:'object',additionalProperties:false,required:['dayOffset','时辰'],properties:{
      dayOffset:{type:'integer',minimum:0},时辰:{type:'string'}}},
    specificPlace:{type:'string'},nodeId:{type:'string'},method:{type:'string',enum:methods},
    weather:{type:'string',description:'可选的落点天气短语，仅用于叙事'}
  }}
}}
export const 打坐工具 = {type:'function',function:{
  name:'meditate',description:'打坐含计时和排毒。修满自动无丹尝试小突破，成功后继续，失败或需大突破停下。以实际回执为准，不另计时。',
  parameters:{type:'object',additionalProperties:false,required:['step','duration'],properties:{step,duration,
    formationId:{type:'string',minLength:1,description:'明确布阵修炼时，指定一门本人已学的聚灵阵 ID，仅本次打坐有效。'},
    mode:{type:'string',enum:['train','untilDetox','detox'],description:'默认 train 正常修炼。明确要求排尽丹毒用 untilDetox，遇瓶颈转为排毒。仅排毒用 detox。后两种以排尽或时限先到为准。'}
  }}
}}
export const 双修工具={type:'function',function:{
  name:'dual_cultivate',description:'玩家与在场人物实际双修时调用。单次按七日收益立即结算，长期只计实际经过的时间。分配、首次额外收益、自动小突破由程序处理。',
  parameters:{type:'object',additionalProperties:false,required:['step','npcName','mode'],properties:{
    step,npcName:{type:'string',minLength:1,description:'在场的另一方姓名'},
    mode:{type:'string',enum:['single','long'],description:'单次 single 不填时长，长期 long 必须填写 duration。'},duration
  }}
}}
export const 心法工具 = {type:'function',function:{
  name:'switch_heart_method',description:'玩家明确要求切换心法时，填本人已学且境界允许的心法 ID。战外生效，持续运转，不耗时。',
  parameters:{type:'object',additionalProperties:false,required:['step','artId'],properties:{step,artId:{type:'string',minLength:1}}}
}}

function validate(args, keys) {
  if (!args || typeof args!=='object' || Array.isArray(args) || Object.keys(args).some(k=>!keys.includes(k)))
    throw Error('本次行动参数不匹配')
}

function text(value, max) {
  if (typeof value!=='string' || !value.trim() || value.length>max || /[<>\r\n]/.test(value)) throw Error('请填写简短的地点或天气')
  return value.trim()
}

function travel(save, name, args, {world,discoveredIds=[],overrides={},blockedRouteIds=[]}) {
  const fromNodeId=save.地点.节点, toNodeId=args.nodeId, realm=save.人物[name].修炼进度.大境界
  if (!world || !methods.includes(args.method) || fromNodeId===toNodeId || !Object.hasOwn(REALM_PROFILES,realm))
    throw Error('请检查行程、方式和境界，同节点换景用 local')
  const {tools}=world
  if (!tools.getLocation({nodeId:toNodeId,mode:'writer',discoveredIds,overrides}).ok) throw Error('未知或未发现的目的地')
  const route=tools.queryTravel({fromNodeId,toNodeId,realm,blockedRouteIds})
  if (!route.ok) throw Error('找不到可用的起点或目的地')
  const seconds=行程秒数(route,realm,args.method)
  const dest=tools.validateLocationUpdate({nodeId:toNodeId})
  if (!dest.ok) throw Error('目的地校验失败')
  const hazards=args.method==='御空' ? route.straight.hazards.map(h=>h.name) : []
  return {seconds, dest:dest.value, hazards}
}

// 本人赶路和来访试算共用同一份未取整路段数据。
export function 行程秒数(route,realm,method) {
  if (!route?.ok || !Object.hasOwn(REALM_PROFILES,realm) || !methods.includes(method))
    throw Error('请检查路线、方式和境界')
  const speed=REALM_PROFILES[realm]
  const {straight, commercial}=route
  let days
  if (method==='御空') {
    if (!straight.canFly || !speed.canFly) throw Error('当前境界不能长途御空')
    days=straight.distanceLi/speed.flyLiPerDay
  } else {
    if (!commercial.reachable || commercial.usedRestricted || !commercial.legs.length)
      throw Error('陆海路线不通或受限，请先处理通行条件')
    days=commercial.legs.reduce((n,l)=>n+gToLi(l.lengthG)/(speed.walkLiPerDay*(l.isOverland?0.6:1)),0)
  }
  return Math.ceil(days*86400)
}

export function 切换场景(save, name, args, env={}) {
  const {mode}=args
  if (!modes.includes(mode)) throw Error('未知转场方式')
  validate(args,['step','mode','weather',...({wait:['duration','until'],local:['specificPlace','duration'],travel:['nodeId','method']})[mode]])
  const weather=args.weather===undefined ? null : text(args.weather,32)
  let dest, seconds, hazards
  if (mode==='travel') {
    const trip=travel(save,name,args,env)
    seconds=trip.seconds
    dest=trip.dest
    hazards=trip.hazards
  } else {
    seconds=计算时长(save.时间,args)
    if (mode==='local') {
      const place=text(args.specificPlace,80)
      if (env.world) {
        for (const n of env.world.graph.nodes) {
          if (n.id!==save.地点.节点 && (place===n.id || (n.name.length>=2 && place.includes(n.name))))
            throw Error('跨节点移动请使用 travel')
        }
      }
      dest={...save.地点,具体地点:place}
    }
  }
  const out=推进时间(save,name,seconds)
  if (hazards?.length) out.沿线险地=hazards
  if (dest) {
    out.arrived=!out.reason
    if (out.arrived) out.save.地点=dest
    else if (mode==='travel') {
      out.save.在途={起点:save.地点.节点,终点:dest.节点,方式:args.method,已走秒:out.elapsedSeconds,总秒:seconds}
      out.save.地点={...save.地点,具体地点:'前往'+dest.节点名+'途中'}
    }
  }
  if (!out.reason) {
    if (weather) out.save.天气=weather
    else if (mode==='travel' || seconds>=86400) delete out.save.天气
  }
  return out
}

export function 地点文本({地域,世界,节点名,具体地点}) {
  const place=[世界,地域?.replace(/^\d+\s*·\s*/,''),节点名,具体地点].filter(Boolean)
  return [...new Set(place)].join(' · ')
}

function 显示体质变化(rows,事件) {
  if (事件.体质变化) rows.push('体质 · '+Object.entries(事件.体质变化).map(([k,[原,新]])=>k+' '+原+' → '+新).join(' · '))
}

export function 时空面板(save, id, out) {
  const data={时间:时刻文本(save.时间),地点:地点文本(save.地点)}
  if (save.天气) data.天气=save.天气
  if (out?.重修) {
    const x=out.重修
    const 根=r=>(r?.品阶??'未检测')+(r?.五行?.length?'（'+r.五行.join('、')+'）':'')+(r?.变异名??'')
    data.标题=x.方式+'结算'
    const rows=data.变化=[x.人物+' · '+x.原境界+' '+Number(x.原进度.toPrecision(7))+'% → '+x.当前境界+' 0%']
    if (x.来源死亡) rows.push('灵根 · '+根(x.原灵根)+' → '+根(x.灵根),out.reason)
    if (x.引气入体) rows.push('首次引气入体 · 增寿 '+(x.寿命-x.原寿命)+' 年')
    else {
      rows.push(Object.keys(x.属性).map(k=>k+' '+x.原属性[k]+' → '+x.属性[k]).join(' · '))
      if (x.原待分配) rows.push('待分配 '+x.原待分配+' → 0')
      for (const [k,n] of Object.entries(x.撤回技艺)) rows.push('撤回化神奖励 · '+k+' −'+n)
    }
    rows.push('年龄 '+x.年龄+' 岁 · 寿命 '+x.原寿命+' → '+x.寿命+' 岁 · 剩余 '+x.余寿+' 年',
      '气血 '+x.气血+'/'+x.气血上限+' · 灵气 '+x.灵气+'/'+x.灵气上限)
    显示体质变化(rows,x)
    if (x.停运.length) rows.push('停运 · '+x.停运.join('、'))
    if (x.卸下.length) rows.push('卸回背包 · '+x.卸下.join('、'))
    return {id,type:'retraining',data}
  }
  if (out?.修为转移) {
    const x=out.修为转移, fmt=n=>Number(n.toPrecision(7))
    const 余量=n=>n>0 && n<100 && fmt(n)===100?'接近 100':fmt(n)
    data.标题=x.方式+'结算'
    data.变化=[
      x.来源+' · '+x.来源境界+' '+余量(x.来源原进度)+'% → '+余量(x.来源剩余)+'%（扣除 '+fmt(x.实际扣除)+' 点）',
      '境界差 '+x.层级差+' · 吸收率 '+fmt(x.吸收率*100)+'% · 换算 '+fmt(x.换算收益)+' 点',
      x.接收+' · 修为 +'+fmt(x.入账)+' 个百分点'+(x.溢出?'，溢出 '+fmt(x.溢出)+' 点':''),
      x.接收原境界+' '+余量(x.接收原进度)+'% → '+x.接收境界+' '+余量(x.接收进度)+'% · 天谴 '+fmt(x.原天谴)+' → '+fmt(x.天谴)
    ]
    if (x.天谴截断) data.变化.push('受天谴上限限制，另有 '+fmt(x.天谴截断)+' 点无法吸收')
    if (x.天谴提示) data.变化.push(x.天谴提示)
    if (x.方式==='夺灵' && x.溢出) data.变化.push('溢出仍计天谴 · 按 '+fmt(x.计谴基数)+' 点计算')
    for (const b of x.自动突破) {
      data.变化.push(x.接收+' · '+b.原境界+' → '+b.目标境界+' · '+(b.成功?'成功':'失败')+'，'+对抗说明(b))
      显示体质变化(data.变化,b)
    }
    if (out.reason) data.变化.push(out.reason)
    return {id,type:'transfer',data}
  }
  if (out?.双修) {
    const {模式,双方,分段}=out.双修
    const fmt=n=>Number(n.toPrecision(6))
    data.标题=模式==='single'?'单次双修':'长期双修'
    if (模式==='long') data.经过时间=时长文本(out.elapsedSeconds)
    data.变化=[]
    if (分段.length) {
      const 比例=段=>段.双方.map(x=>fmt(x.最终份额)+'%').join(' ∶ ')
      const 初=比例(分段[0]),末=比例(分段.at(-1))
      data.变化.push(双方.map(x=>x.人物).join(' · ')+' 分配 '+初+(初===末?'':' → '+末))
    }
    for (const x of 双方) {
      data.变化.push(x.人物+' · 修为 +'+fmt(x.修为)+' 个百分点'+(x.额外入账?'（含额外 '+fmt(x.额外入账)+'）':'')+' · '+x.当前境界+' '+fmt(x.修炼进度)+'%')
      if (x.转出.length) data.变化.push(x.人物+'已失'+x.转出.join('、'))
      for (const b of x.自动突破) {
        data.变化.push(x.人物+' · '+b.原境界+' → '+b.目标境界+' · '+(b.成功?'成功':'失败'))
        显示体质变化(data.变化,b)
      }
      if (x.状态结束.length) data.变化.push(x.人物+' · '+x.状态结束.join('、')+'结束')
    }
    if (out.reason) data.变化.push(out.reason)
    return {id,type:'dual',data}
  }
  if (out?.服药) {
    const f=out.服药
    data.标题='服用'+f.类别
    data.变化=[f.名称+' × '+f.已服+'，剩余 '+f.剩余+' 枚']
    if (f.洗髓) {
      const {维度,原值,现值,上限,所得}=f.洗髓
      data.变化.push(维度+' '+原值+' → '+现值+'（+'+所得+'）','药力 '+f.药力+' · 洗髓上限 '+上限+' · 本境机会已用')
    } else for (const [k,n] of Object.entries(out.变化)) if (typeof n==='number'&&n)
      data.变化.push(k+' '+(n>0?'+':'')+Number(n.toPrecision(6))+(k==='修为'?' 个百分点':k==='寿命'?' 年':''))
    for (const b of f.自动突破) {
      data.变化.push(b.原境界+' → '+b.目标境界+' · '+(b.成功?'成功':'失败')+'，'+对抗说明(b))
      显示体质变化(data.变化,b)
    }
    data.变化.push(f.当前境界+' · 进度 '+Number(out.修炼进度.toPrecision(6))+'% · 丹毒 '+Number(f.丹毒.toPrecision(6))+' · 天谴 '+Number(f.天谴.toPrecision(6)))
    if (out.reason) data.变化.push(out.reason)
    return {id,type:'medicine',data}
  }
  if (out?.心法) {
    const h=out.心法
    data.标题='切换心法'
    data.变化=[h.原心法+' → '+h.当前心法,(h.契合?'五行契合':'五行不合')+'，心法倍率 ×'+Number(h.倍率.toPrecision(5)),...h.修炼词条]
    return {id,type:'heart',data}
  }
  if (out?.分配) {
    const f=out.分配
    data.标题='五维分配'
    data.变化=Object.entries(f.增加).filter(([,n])=>n).map(([k,n])=>k+' +'+n+' → '+f.属性[k])
    data.变化.push('待分配 '+f.待分配+' 点')
    return {id,type:'attributes',data}
  }
  if (out?.突破) {
    const b=out.突破
    data.标题=(b.引气入体?'引气入体':b.成功?'突破成功':'突破失败')+' · '+b.原境界+' → '+b.目标境界
    if (b.人物) data.标题=b.人物+' · '+data.标题
    data.变化=[对抗说明(b),'当前 '+b.当前境界,'修炼进度 '+out.修炼进度+'%']
    显示体质变化(data.变化,b)
    const m=b.修正
    if (m) {
      data.变化.push(m.灵根+'基础强度 '+m.灵根强度)
      if (m.丹毒天谴阻力) data.变化.push('丹毒与天谴使难度增加 '+m.丹毒天谴阻力+' 点')
      if (m.增益 || m.减益) data.变化.push('状态修正 '+Number((m.增益+m.减益).toFixed(2))+' 点')
    }
    if (b.用药) {
      for (const 丹 of b.用药) data.变化.push(丹.类型+' · '+丹.名称+' 1 枚，剩余 '+丹.剩余+' 枚')
    } else if (b.服用) {
      data.变化.push('服用'+b.服用.名称+' 1 枚，剩余 '+b.服用.剩余+' 枚')
      if (m) data.变化.push('服药前强度 '+b.服用.服用前强度+'，药力 +'+b.服用.加成)
    }
    if (b.凡界反噬) data.变化.push('剩余气血 '+b.凡界反噬.剩余气血+' / '+b.凡界反噬.气血上限,'寿命 '+b.寿命+' 年')
    if (b.结算阶段) {
      const q=b.质量阶段, r=b.结算阶段
      data.变化.push('品质 · '+q.品质)
      if (q.计分!=null) data.变化.push('五维计分 '+q.计分+' · 灵气调档 '+q.灵气调档+' · 丹毒调档 '+q.丹毒调档+' · 天谴调档 '+q.天谴调档)
      if (q.轮次) data.变化.push('三轮注灵 '+q.轮次.map(x=>x.注入).join(' / ')+'，初始 '+q.辅助+'，借灵 '+q.借灵+'，共 '+q.总量)
      if (q.命中数!=null) data.变化.push('心魔六击 · '+q.记录.map(x=>x.方式+(x.命中?'中':'避')).join(' '))
      if (r.技艺奖励) for (const x of q.记录) data.变化.push(x.名称+' · '+x.技艺+(x.通过?' +'+x.奖励:' 未通过'))
      data.变化.push('五维 +'+r.五维点数+'，'+(r.自动分配?Object.entries(r.自动分配).map(([k,n])=>k+' +'+n).join('、'):'待分配共 '+r.待分配+' 点'),
        '寿命 +'+r.增寿+' 年，'+(q.重创?'心魔重创，':'')+'气血 '+r.气血+' / '+r.气血上限+'，灵气已满')
    } else if (b.成功) data.变化.push('寿命 +'+b.增寿+' 年','气血、灵气恢复至上限')
    return {id,type:'breakthrough',data}
  }
  if (out) {
    data.经过时间=时长文本(out.elapsedSeconds)
    data.变化=[]
    for (const [key,v] of Object.entries(out.变化)) {
      if (key==='灵兽') continue
      if (key==='状态结束') data.变化.push(...v.map(s=>s+'结束'))
      else if (v) data.变化.push(key+' '+(v>0?'+':'')+Number(v.toPrecision(5))+(['修为','丹毒'].includes(key)?' 个百分点':''))
    }
    if (out.修炼) {
      const r=out.修炼
      if (r.模式==='detox') data.标题='打坐排毒'
      if (r.阵法) data.变化.push(r.阵法.名称+' · 本次打坐灵气浓度 +'+r.阵法.聚灵+'%')
      for (const b of r.自动突破) {
        data.变化.push(时长文本(b.经过秒数)+' · '+b.原境界+' → '+b.目标境界+' · '+(b.成功?'成功':'失败')+'，'+对抗说明(b))
        显示体质变化(data.变化,b)
      }
      data.变化.push(r.当前境界+' · 进度 '+Number(out.修炼进度.toPrecision(6))+'% · 丹毒 '+Number(r.丹毒.toPrecision(5)))
      if (r.排毒完成) data.变化.push('丹毒已排尽')
    }
    if (out.reason) data.变化.push(out.reason)
  }
  return {id,type:out?.修炼进度!==undefined?'cultivation':'scene',data}
}
