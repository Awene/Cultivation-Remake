import { 工具, 检查 } from '../inventory/tools.mjs'
import { 文字, 选项 } from '../inventory/generate.mjs'
import { 穿戴部位 } from './items.mjs'
import { 读取配装 } from './equipment.mjs'
import { 附器中 } from '../character/spirits.mjs'
import { 连续战斗 } from './session.mjs'
import { 编入战况 } from './companions.mjs'

const 对象=(properties,required=[])=>({type:'object',additionalProperties:false,properties,required})
const 列表=(items,minItems=1)=>({type:'array',items,minItems})
const 类型=选项(['死斗','切磋'])
const 编号={...文字,description:'填 player、NPC 人物ID或本场临时单位ID。'}
const 队员=对象({
  id:编号, team:{type:'integer',minimum:1}, will:选项(['正常','惜命','好战','死战'])
},['id','team'])
const 槽位=keys=>对象(Object.fromEntries(keys.map(k=>[k,文字])))
const 指令=对象({
  id:编号,
  战斗目标:对象({类型:选项(['击杀','俘获','护卫','拖延','撤退','自主']),目标:编号},['类型']),
  准备:对象({
    装备栏:槽位([...穿戴部位,'武器一','武器二','饰品一','饰品二']),
    运转功法:槽位(['心法','身法','护体']),格挡策略:选项(['自动','优先武器一','优先武器二','禁止'])
  }),
  主要:对象({
    类型:选项(['攻击','精准','留手','破甲','以伤换伤','干扰','俘获','保护','辅助','挣脱','跳过']),
    目标:{...编号,description:'参战 ID。攻阵或破阵可填 inspect_battle 返回的阵法 ID 或维持者 ID。'},
    目标类型:{...选项(['阵法']),description:'普通攻击指定敌阵时填写，攻击人物省略。'},
    方式:选项(['近身','御物','咒术','神识','幻术','破阵']),功法:文字,
    装备:{...文字,description:'点名出招填进攻装备的实例ID，包括足部等穿戴件。不可填槽位、品名或物品ID。徒手填「徒手」。'},
    部位:选项(['头部','上身','下身','足部']),目标位置:文字,破甲目的:选项(['损坏','挑落']),状态:文字
  },['类型']),
  额外:对象({
    类型:选项(['使用','聚气','逃跑','放出','收回','结阵','撤阵','传递','跳过']),
    目标:编号,物品:文字,装备:文字,功法:文字
  },['类型'])
},['id'])

export const 战斗工具集=[
  工具('inspect_battle','查当前战斗或开战草稿的队伍、战斗ID、阵法ID及维持者、玩家进攻装备的槽位、动作及实例ID、功法和物品ID。只读。',{},[]),
  工具('create_battle','开战先登记参战者，不耗时，随后调用 advance_battle。玩家参战用 player、队伍1。观战者不填。NPC 须在场或先 prepare_character。本地野生灵兽用 inspect_crafting 返回的 unit:名称。同队友好，异队敌对。',{battleType:类型,participants:列表(队员,2)},['battleType','participants']),
  工具('advance_battle','推进当前战斗。默认1轮，玩家明确授权托管才连续推进。orders 每人一条，仅首轮执行，未指定动作托管。战斗目标持续到修改，自主可清除。装备栏、运转功法填ID或卸下、停运。玩家用物需明示。破阵用攻击、方式破阵。玩家本轮明确以伤换伤时，主要类型填以伤换伤，指定敌方单位，可同时选招、指定额外动作。返回战报和面板，战后技艺已结算。',{
    rounds:{type:'integer',minimum:1,maximum:20},orders:列表(指令,0),
    event:{...选项(['停战','接受求饶','拒绝求饶']),description:'各方明确同意才能停战或接受求饶，此时不填动作和轮数。拒绝求饶则同时续战。'}
  },[])
]
const 参数=new Map(战斗工具集.map(({function:f})=>[f.name,f.parameters]))

export function 登记开战(save,args,{玩家名,registry,present,dead}) {
  检查(args,参数.get('create_battle'),'create_battle')
  if (save.战况) throw Error('战斗正在进行，请直接续战')
  const 名单=args.participants.map(({id,team,will})=>{
    if (id==='player' && team!==1) throw Error('玩家参战须编入队伍1')
    if (id.startsWith('unit:')){
      const name=id.slice(5)
      const u=Object.hasOwn(save.野生灵兽??{},name)&&save.野生灵兽[name]
      if (!u||u.数量!==1||!save.地点?.节点||save.在途||u.所在地点!==save.地点.节点)
        throw Error('请指定本地野生灵兽个体 '+id)
      return {id,name,team,will,野外:true}
    }
    const name=id==='player'?玩家名:registry.entries.get(id)?.name
    if (!name) throw Error('未找到参战人物 '+id+'，请先 prepare_character')
    return {id,name,team,will}
  })
  if (new Set(名单.map(p=>p.name)).size!==名单.length) throw Error('同一人物不能重复参战')
  if (new Set(名单.map(p=>p.team)).size<2) throw Error('至少需要两支不同的队伍')
  const 人物=名单.filter(x=>!x.野外)
  if(!人物.length) throw Error('至少需要一名参战人物')
  const {working,ids}=registry.actionParticipants({actions:人物.map(p=>({npcName:p.name}))},save,present)
  const 参战=Object.fromEntries(人物.map(({id,name,team,will})=>{
    const p=working.人物[name]
    if (!p || (id!=='player' && (!ids.includes(id) || !p.npc信息 || p.人物ID!==id)))
      throw Error('参战人物不在场，请先 prepare_character '+id)
    if (附器中(p)) throw Error('器灵附器中，请先离体再独立参战 '+id)
    if (dead(p)) throw Error('已死亡或寿尽的人物不能再次参战 '+id)
    return [name,{阵营:'队伍'+team,战斗意愿:will??'正常'}]
  }))
  let state={类型:args.battleType,参战}
  for(const x of 名单) if(x.野外){
    if(Object.hasOwn(working.人物,x.name)) throw Error('灵兽与人物重名')
    state=编入战况(state,{名称:x.name,单位ID:x.name,类别:'灵兽',阵营:'队伍'+x.team,单位:working.野生灵兽[x.name]})
    if(x.will) state.参战[x.name].战斗意愿=x.will
  }
  return {working,state}
}

const 队号=阵营=>/^队伍\d+$/.test(阵营)?Number(阵营.slice(2)):阵营
export function 战斗名单(save,state,玩家名) {
  return Object.entries(state.参战).map(([name,slot])=>({
    id:Object.hasOwn(state.人物??{},name)?'unit:'+name:name===玩家名?'player':save.人物[name].人物ID,
    name,team:队号(slot.阵营),...(slot.离场 && {离场:slot.离场})
  }))
}

export function 查询战斗(save,state,玩家名,args={}) {
  检查(args,参数.get('inspect_battle'),'inspect_battle')
  if (!state) return {状态:'未开战'}
  const participants=战斗名单(save,state,玩家名)
  const result={状态:save.战况?'进行中':'待推进',battleType:state.类型,已过轮数:state.已过轮数??0,participants}
  if (state.阵法) {
    const ids=new Map(participants.map(p=>[p.name,p.id]))
    result.阵法=Object.entries(state.阵法).map(([id,f])=>({
      id,team:队号(f.阵营),维持者:f.维持者.map(n=>ids.get(n)).filter(Boolean)
    }))
  }
  if (state.待回应) result.待回应=structuredClone(state.待回应)
  if (!participants.some(p=>p.id==='player'&&!p.离场)) return result
  const p=save.人物[玩家名], bag=p.持有
  // 开战草案沿用人物配装。续战以战场实际槽位为准，候选与本轮点名共用同一套规则。
  const slot=state.参战[玩家名]
  const 战斗配装=slot.装备栏?{...p.战斗配装,装备栏:slot.装备栏}:p.战斗配装
  const {进攻}=读取配装(bag.装备??{},战斗配装??{},bag.物品,save.物品库,p.修炼进度?.大境界)
  result.玩家={
    战斗配装,运转功法:p.运转功法,
    进攻装备:进攻.map(({名称:id,槽:槽位,装备,进攻设置})=>({id,槽位,名称:装备.名称,进攻设置,攻击动作:装备.攻击动作})),
    装备:Object.entries(bag.装备??{}).map(([id,x])=>({id,名称:save.物品库[x.物品ID]?.名称,完整度:x.完整度})),
    功法:(bag.功法??[]).map(id=>({id,名称:save.功法库[id]?.名称,类型:save.功法库[id]?.类型})),
    物品:Object.entries(bag.物品??{}).filter(([,n])=>n>0).map(([id,数量])=>({id,名称:save.物品库[id]?.名称,数量}))
  }
  return structuredClone(result)
}

// 规划器负责理解招式和整轮安排。只核对当楼玩家原话中的换伤意图，
// 不要求整条输入等于一条固定口令，也不从功法名、转述或上轮战报取声明。
function 明示换伤(input,target) {
  if (typeof input!=='string' || !input.includes('以伤换伤')) return false
  const text=input.replace(/[ \t　]/g,'')
    .replace(/(?:“([^”]*)”|"([^"]*)"|『([^』]*)』)/gu,(_,a,b,c)=>'「'+(a??b??c)+'」')
    .replace(/「[^」]*以伤换伤[^」]*」/gu,'')
  const names=[target.replace(/[ \t　]/g,''),'对手','敌人','他','她','它']
  return text.split(/[。！!；;\r\n]|(?<=[？?])/u).some(sentence=>{
    const i=sentence.indexOf('以伤换伤')
    if (i<0 || /[？?]$/.test(sentence)) return false
    const before=sentence.slice(0,i), after=sentence.slice(i+'以伤换伤'.length)
    const context=before.replace(/「[^」]+」/gu,'').replace(/放弃(?:防御|闪避和格挡)/gu,'')
    if (/不|没有|别|禁止|取消|放弃|如果|若|假如|是否|什么是|能否|想知道|说|问/u.test(context) ||
        /^(?:吗|么|呢|是指|是什么|怎么|的意思|的话)/u.test(after)) return false
    // 同一行可以有武器、功法和其他对象，只核对换伤指向的对手。
    const direct=before.replace(/放弃(?:防御|闪避和格挡)/gu,'')
      .match(/(?:与|和|跟|对|向)(?:「([^」]+)」|([^，,「」]+?))(?:使用|使出|选择|采取|进行)?[，,]?$/u)
    const attack=after.match(/^(?:攻击|攻向|打向)(?:「([^」]+)」|([^，,「」]+))/u)
    for (const named of [direct,attack]) {
      if (named && !names.includes(named[1]||named[2])) return false
    }
    return !before || /^(?:我|本轮|这轮|本回合|这回合|这一次|这次|选择|决定|直接|放弃防御|放弃闪避和格挡|使用|使出|与|和|跟|对|向)/u.test(before)
  })
}

function 解析指令(save,state,玩家名,orders) {
  const 名单=new Map(战斗名单(save,state,玩家名).map(p=>[p.id,p]))
  const 查人=id=>{
    const p=名单.get(id)
    if (!p || p.离场) throw Error('单位未参战或已离场 '+id)
    return p.name
  }
  const plans=new Map()
  for (const {id,...plan} of structuredClone(orders)) {
    const name=查人(id)
    if (plans.has(name)) throw Error('同一单位只接受一条指令 '+id)
    const {战斗目标:goal,准备:prep,主要:a,额外:b}=plan
    for (const x of [goal,b]) if (x?.目标) x.目标=查人(x.目标)
    if (a?.目标类型==='阵法' || a?.方式==='破阵') {
      if (a.类型!=='攻击' || a.方式==='幻术' || a.部位) throw Error('攻阵请用攻击，不能使用幻术或指定部位')
      if (a.方式==='破阵' && (a.功法 || a.装备)) throw Error('破阵不指定功法或装备')
      const fields=state.阵法??{}
      if (!Object.hasOwn(fields,a.目标)) {
        const holder=查人(a.目标)
        a.目标=Object.keys(fields).find(k=>fields[k].维持者.includes(holder))
      }
      if (!a.目标 || fields[a.目标].阵营===state.参战[name].阵营)
        throw Error('请通过 inspect_battle 指定在场敌阵或其维持者')
    } else if (a?.目标) a.目标=查人(a.目标)
    if (goal?.类型==='自主') plan.战斗目标=null
    if (['击杀','俘获','护卫'].includes(goal?.类型)) {
      const same=state.参战[goal.目标]?.阵营===state.参战[name].阵营
      if (!goal.目标 || goal.目标===name || same!==(goal.类型==='护卫')) throw Error('护卫须指定友方，击杀或俘获须指定敌方')
    }
    if (state.类型==='切磋' && [goal?.类型,a?.类型].includes('俘获')) throw Error('切磋不能俘获')
    if (a && !['挣脱','跳过'].includes(a.类型) && !a.目标) throw Error('主要行动缺少目标')
    if (['攻击','留手','精准','破甲','以伤换伤'].includes(a?.类型)) a.方式??='近身'
    if (a?.类型==='以伤换伤') {
      if (name!==玩家名) throw Error('以伤换伤仅限玩家本人')
      if (state.参战[a.目标].阵营===state.参战[name].阵营) throw Error('以伤换伤须指定敌方单位')
    }
    if (a?.装备==='徒手') a.装备=null
    if (b?.类型==='使用' && !b.物品) throw Error('使用须指定物品ID')
    if (b?.类型==='放出') {
      const unit=save.人物[name]?.出战配置
      if (!unit) throw Error('未设置出战配置')
      Object.assign(b,unit)
    }
    for (const [slots,clear] of [[prep?.装备栏,'卸下'],[prep?.运转功法,'停运']])
      for (const k of Object.keys(slots??{})) if (slots[k]===clear) slots[k]=null
    plans.set(name,plan)
  }
  return Object.fromEntries(plans)
}

export function 推进战斗(working,state,玩家名,args,{玩家输入,轮末寿尽,推进时钟}={}) {
  检查(args,参数.get('advance_battle'),'advance_battle')
  const {event}=args
  let 战斗事件
  if (state.待回应 && !event) throw Error('请先回应'+state.待回应.求饶者+'的求饶')
  if (event) {
    if (!working.战况) throw Error('当前还没有战斗可以交涉')
    if (event!=='停战' && !state.待回应) throw Error('当前没有求饶请求')
    const teams=[...new Set(Object.values(state.参战).filter(x=>!x.离场).map(x=>x.阵营))]
    if (event==='停战') 战斗事件={类型:'停战',同意阵营:teams}
    if (event==='接受求饶') 战斗事件={类型:'求饶',...state.待回应,接受方:teams.filter(t=>t!==state.待回应.求饶方)}
    if (战斗事件 && (args.orders?.length || args.rounds>1)) throw Error('停战或接受求饶不同时执行战斗动作')
  }
  const plans=解析指令(working,state,玩家名,args.orders??[])
  const main=plans[玩家名]?.主要
  const 玩家声明以伤换伤=main?.类型==='以伤换伤' && 明示换伤(玩家输入,main.目标)
  if (main?.类型==='以伤换伤' && !玩家声明以伤换伤)
    throw Error('以伤换伤须由玩家本轮明确声明，可和招式及额外动作一起写。')
  const rounds=args.rounds??1
  const res=连续战斗(working,({轮次})=>({指令:轮次===1?plans:{}}),{
    轮数:rounds,开战:working.战况?undefined:state,玩家名,自动战斗:true,
    自动用物:'仅NPC',种子:2026,单轮执行:rounds===1,战斗事件,轮末寿尽,推进时钟,
    玩家声明以伤换伤
  })
  // 仅将引擎本次实际发出的求饶带入下一楼。零轮预停时原存档保持不变。
  if (res.逐轮.length && res.存档.战况) {
    if (res.交涉) res.存档.战况.待回应=res.交涉
    else delete res.存档.战况.待回应
  }
  return res
}
