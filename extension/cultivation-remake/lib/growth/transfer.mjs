import { 人物气血上限, 层级, 连续修正, 特效修正 } from '../combat/rules.mjs'
import { 行动者, 修为入账 } from './practice.mjs'
import { 境界标尺, 修炼配装, 灵根倍率, 读取心法 } from './cultivation.mjs'
import { 境界名称 } from './breakthrough.mjs'

// fromName 扣进度，toName 的实际所得受修为和天谴上限约束。效率词条只读实际施术者。
const 参数={
  transfer_cultivation:{方式:'传功',基础吸收率:.8,天谴系数:.1,词条:'传功效率'},
  drain_cultivation:{方式:'夺灵',基础吸收率:.6,天谴系数:.3,词条:'夺灵效率'},
}
const 输入={
  fromName:{type:'string',minLength:1,description:'失去修为的人物姓名。传功者或被夺灵者。'},
  toName:{type:'string',minLength:1,description:'获得修为的人物姓名。受功者或夺灵者。'},
  amount:{type:'number',exclusiveMinimum:0,maximum:100,description:'来源方本期最多扣取的百分点。取 10 指从 40% 到 30%。明确抽尽时填 100。'}
}
const untilDeath={type:'boolean',description:'仅夺灵。默认吸满即停。仅当玩家明确要求抽死或吸满仍要抽尽时，填 true 并用 amount=100。'}
function 工具(name,description,properties) {
  return {type:'function',function:{name,description,parameters:{
    type:'object',additionalProperties:false,required:Object.keys(properties).filter(k=>k!=='untilDeath'),properties
  }}}
}
export const 转移行动=Object.keys(参数)
const step={type:'integer',minimum:1}
export const 转移工具集=[
  工具('check_cultivation_transfer','只读试算传功或夺灵，检查实际支出、溢出、天谴、死亡和自动突破。仅推演已具备施术条件时的后果。',
    {method:{type:'string',enum:转移行动},...输入,untilDeath}),
  工具('transfer_cultivation','战外实际传功。按约定扣来源进度，传尽不死。受功者天谴满后不再得修为。',{step,...输入}),
  工具('drain_cultivation','仅战外已得手的夺灵、掠夺修为或吞噬生灵。抽尽直接死亡。默认新修满立即停。天谴满后仍能抽取但不再得修为。',{step,...输入,untilDeath})
]

function 效率修正(save,p,key) {
  const id=p.运转功法?.心法
  let 运转=[]
  if (id!=null) {
    读取心法(p,save.功法库,境界标尺(p.修炼进度))
    运转=特效修正(save.功法库[id],'运转时')
  }
  const 来源=[...运转,...修炼配装(save,p)]
  if (key==='夺灵效率') 来源.push(p.体质)
  return 连续修正(1,key,来源)
}

const 取层级=r=>层级(r.大境界,r.小境界)
function 校验双方(save,fromName,toName) {
  if (fromName===toName) throw Error('传功或夺灵必须是两名不同人物')
  return [fromName,toName].map(n=>{
    if (typeof n!=='string'||!n.trim()||!Object.hasOwn(save.人物,n)) throw Error('须指定实际存在的人物姓名')
    const p=行动者(save,n)
    if (['灵兽','傀儡'].includes(p.类别)) throw Error('修为转移只处理人物')
    return p
  })
}

function 换算(save,method,args) {
  const {fromName,toName,amount}=args
  if (!Object.hasOwn(参数,method) || !(Number.isFinite(amount)&&amount>0&&amount<=100))
    throw Error('请指定传功或夺灵，并填写大于 0 且不超过 100 的进度百分点')
  const [from,to]=校验双方(save,fromName,toName)
  const a=from.修炼进度,b=to.修炼进度
  if (a.大境界==='凡人'||!a.修炼进度) throw Error(fromName+'没有可转出的修为，不能抽取或致死')
  if (b.大境界==='凡人' && !Object.hasOwn(灵根倍率,to.灵根?.品阶)) throw Error(toName+'须先确认有灵根才能获得修为')
  const {方式,基础吸收率,天谴系数,词条}=参数[method]
  const 夺灵=方式==='夺灵'
  if (Object.hasOwn(args,'untilDeath') && (!夺灵 || typeof args.untilDeath!=='boolean' || (args.untilDeath && amount!==100)))
    throw Error('untilDeath 只接受夺灵的布尔选项，明确抽尽致死时须填 amount=100')
  const 容量=100-b.修炼进度
  if (!夺灵 && !容量 && b.天谴<100) throw Error(toName+'修为已满，不能接受传功')
  // 凡人先按将进入的炼气前期换算，避免在引气前重复获得一档境界差收益。
  const 层级差=Math.round((取层级(a)-(b.大境界==='凡人'?1:取层级(b)))*5)/5
  const 倍率=效率修正(save,夺灵?to:from,词条)
  const 吸收率=Math.min(1,基础吸收率*倍率)
  const 每点收益=3**层级差*吸收率
  const 可扣=Math.min(amount,a.修炼进度),预计收益=可扣*每点收益
  if (!Number.isFinite(预计收益)||!(预计收益>0)) throw Error('当前没有可吸收的修为')
  // 已满时仍可主动夺灵。由未满变满时默认只抽到刚好修满，即使随后自动晋升也不续抽。
  const 抽至死亡=args.untilDeath===true
  // 在天谴原刻度上比较，避免 (100-99.7)/0.3 略小于 1 而错过停手点。
  const 空间足够=点数=>b.天谴<100 && b.天谴+点数*天谴系数<=100
  const 吸满中断=夺灵 && !抽至死亡 && 容量>0 && 空间足够(容量) && b.修炼进度+预计收益>=100
  const 提前停手=吸满中断 && b.修炼进度+预计收益>100
  const 实际扣除=提前停手?Math.min(可扣,容量/每点收益):可扣
  const 剩余=a.修炼进度-实际扣除
  if (剩余===a.修炼进度) throw Error('扣取量过小，来源方进度没有改变')
  const 换算收益=吸满中断?容量:预计收益
  const 应计谴=Math.min(换算收益,夺灵?100:容量)
  const 允许收益=空间足够(应计谴)?换算收益:(100-b.天谴)/天谴系数
  const 入账=Math.min(容量,允许收益)
  if (入账>0 && b.修炼进度+入账===b.修炼进度) throw Error('收益过小，接收方进度没有改变')
  const 计谴基数=夺灵?Math.min(100,允许收益):入账
  return {方式,来源:fromName,接收:toName,施术者:夺灵?toName:fromName,指定扣除:amount,
    来源境界:境界名称(a),来源原进度:a.修炼进度,实际扣除,来源剩余:剩余,来源死亡:夺灵&&剩余===0,
    接收原境界:境界名称(b),接收原进度:b.修炼进度,原天谴:b.天谴,
    层级差,基础吸收率,效率修正:倍率-1,吸收率,换算收益,允许收益,天谴截断:换算收益-允许收益,
    入账,计谴基数,天谴系数,抽至死亡,吸满中断}
}

// 试算和执行共用一次完整结算。结果写在副本上，试算不向外暴露新存档。
function 结算(input,method,args) {
  const x=换算(input,method,args)
  const draft=structuredClone(input), from=draft.人物[x.来源], to=draft.人物[x.接收]
  from.修炼进度.修炼进度=x.来源剩余
  if (x.来源死亡) from.资源池.气血损失=人物气血上限(from)

  // 夺灵溢出仍计谴。先计谴再尝试小突破，整次行动只结算一轮。
  const 天谴=Math.min(100,x.原天谴+x.计谴基数*x.天谴系数)
  if (天谴===x.原天谴 && 天谴<100) throw Error('转移量过小，天谴没有改变')
  to.修炼进度.天谴=天谴
  const {save,实际入账,自动突破,未入账,当前境界,修炼进度}=修为入账(draft,x.接收,x.允许收益)
  if (实际入账!==x.入账) throw Error('实际入账与接收容量不符，未执行转移')
  const 修为转移={...x,溢出:未入账,天谴,新增天谴:天谴-x.原天谴,天谴已满:天谴===100,
    接收境界:当前境界,接收进度:修炼进度,自动突破}
  // reason 会中断后续行动，单纯天谴封顶只提示限制。
  if (天谴===100) 修为转移.天谴提示=x.接收+'天谴已满，须先降谴才能继续从传功或夺灵获益及突破。'
  const reasons=[]
  if (x.来源死亡) reasons.push(x.来源+'被夺灵抽尽修为，当场死亡')
  if (x.吸满中断) reasons.push(x.接收+'吸满本期修为，夺灵停止')
  if (x.接收原进度===100 && x.方式==='夺灵') reasons.push(x.接收+'原已修满，本次夺灵未获修为')
  else if (修炼进度===100 && x.接收原进度<100 && !x.吸满中断) reasons.push(x.接收+
    (天谴===100?'本期修为已满':save.人物[x.接收].修炼进度.小境界==='后期'?'等待大境界突破':'未能自动晋升'))
  const 变化={转出:x.实际扣除,修为:实际入账,天谴:修为转移.新增天谴}
  return {save,elapsedSeconds:0,变化,修为转移,reason:reasons.join('。')||undefined}
}
export function 修为转移预览(input,args) {
  if (!args || !转移行动.includes(args.method) || Object.keys(args).some(k=>k!=='method'&&k!=='untilDeath'&&!Object.hasOwn(输入,k)))
    throw Error('试算只接受方式、双方姓名、扣取量和夺灵停止条件')
  const {修为转移,reason}=结算(input,args.method,args)
  return {修为转移,reason}
}
export function 修为转移结算(input,method,args) {
  if (!转移行动.includes(method) || !Number.isSafeInteger(args?.step) || args.step<1 ||
      Object.keys(args).some(k=>k!=='step'&&k!=='untilDeath'&&!Object.hasOwn(输入,k)))
    throw Error('转移只接受正整数行动序号、双方姓名、扣取量和夺灵停止条件')
  return 结算(input,method,args)
}
