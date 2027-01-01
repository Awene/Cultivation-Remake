import { 人物气血上限 } from '../combat/rules.mjs'
import { 五行表 } from '../equipment/essence.mjs'
import { 行动者 } from './practice.mjs'
import { 分配预览 } from './attributes.mjs'
import { 境界名称, 突破结算 } from './breakthrough.mjs'
import { 境界标尺 } from './cultivation.mjs'
import { 战外读数 } from './clock.mjs'
import { 五维 } from './curves.mjs'
import { 越阶 } from './scales.mjs'
import { 重算体质 } from '../character/physique.mjs'
import { 核对化神奖励 } from './trials.mjs'

const 散功='disperse_cultivation',换根='replace_spiritual_root'
export const 重修行动=[散功,换根]
const step={type:'integer',minimum:1}
const toName={type:'string',minLength:1,description:'散功本人或换根接收者的在场人物姓名。'}
const fromName={type:'string',minLength:1,description:'仅换灵根填写。被摘取灵根并死亡的在场人物姓名。'}
function 工具(name,description,properties,required=Object.keys(properties)) {
  return {type:'function',function:{name,description,parameters:{type:'object',additionalProperties:false,properties,required}}}
}
export const 重修工具集=[
  工具('check_retraining','只读试算散功或换灵根。只填 toName 看散功，加填 fromName 看换根。不改变人物。',{toName,fromName},['toName']),
  工具(散功,'仅战外已确定散功重修时调用。固定回到炼气前期 0%，恢复先天五维，清除洗髓加成和突破奖励，最多保留百年余寿。',{step,toName}),
  工具(换根,'仅战外已确定摘取成功时调用。来源死亡，接收者换根。修士散功，凡人引气入体。',{step,fromName,toName})
]

function 人物(save,name) {
  if (typeof name!=='string'||!name.trim()||!Object.hasOwn(save.人物,name)) throw Error('须指定实际存在的人物姓名')
  const p=行动者(save,name)
  if (['灵兽','傀儡'].includes(p.类别)) throw Error('仅人物可散功或换根')
  境界标尺(p.修炼进度)
  return p
}

export const 灵根品阶=['无灵根','单灵根','双灵根','三灵根','四灵根','五灵根']
export function 取灵根(root) {
  const n=灵根品阶.indexOf(root?.品阶)
  const xs=root?.五行
  if (n<1 || !Array.isArray(xs) || xs.length!==n || new Set(xs).size!==n || !xs.every(x=>五行表.includes(x)) ||
      (root.变异名!==undefined && (n!==1 || typeof root.变异名!=='string' || !root.变异名.trim())))
    throw Error('被摘取者须有已确认、五行与品阶相符的灵根')
  return {品阶:root.品阶,五行:[...xs],...(root.变异名 && {变异名:root.变异名})}
}

function 撤回突破(p) {
  分配预览(p)
  if (!五维.every(k=>Number.isSafeInteger(p.先天属性?.[k]) && p.先天属性[k]>=0 &&
      Number.isSafeInteger(p.属性?.[k]) && p.属性[k]>=p.先天属性[k]))
    throw Error('缺少可信的先天五维，不能用当前五维代替')
  // 只撤回本轮实际发过的奖励。直接生成的高阶人物没有过往三考奖励。
  const 化神=p.突破记录?.化神
  for (const {分类,技艺:k,数值:n} of 化神?核对化神奖励(化神):[]) {
    const 项=p.技艺?.[分类]
    if (!Number.isSafeInteger(项?.[k]) || 项[k]<n)
      throw Error('化神技艺奖励与熟练度不符')
    项[k]-=n
  }
  // 洗髓只增加当前属性，随突破加点一起清除。
  p.属性={...p.先天属性}
  p.待分配=0
  p.突破记录={}
  return 化神?.技艺奖励??{}
}

function 检查配装(save,name) {
  const p=save.人物[name]
  const 停运=[]
  for (const [槽,id] of Object.entries(p.运转功法??{})) {
    if (id!=null && 越阶(p.修炼进度.大境界,save.功法库?.[id]?.大境界)) {
      p.运转功法[槽]=null
      停运.push(槽)
    }
  }
  const 新=战外读数(save,name)()
  const 卸下=新.配装.越阶槽
  for (const 槽 of 卸下) delete p.战斗配装.装备栏[槽]
  return {停运,卸下,新}
}

function 折算资源(p,原,新) {
  delete p.资源池.恢复余量
  // 保留剩余比例。旧境界的绝对损失可能远高于炼气期上限。
  for (const k of ['气血','灵气']) {
    const max=新[k+'上限']
    const 余=Math.max(k==='气血'?1:0,Math.floor(原[k]*max/原[k+'上限']))
    p.资源池[k+'损失']=max-余
  }
}

function 处理(input,method,args,试算) {
  const 换灵根=method===换根
  const keys=[...(试算?[]:['step']),'toName',...(换灵根?['fromName']:[])]
  if (!重修行动.includes(method) || !args || Object.keys(args).some(k=>!keys.includes(k)) ||
      (!试算 && (!Number.isSafeInteger(args.step)||args.step<1)))
    throw Error('请仅指定行动需要的姓名和序号，不能指定境界、灵根或结算数值')
  const {toName:name,fromName:source}=args
  if (换灵根 && name===source) throw Error('换灵根必须指定两个不同人物')
  let save=structuredClone(input)
  const p=人物(save,name),凡人=p.修炼进度.大境界==='凡人'
  if (凡人 && !换灵根) throw Error('凡人尚未入道，不能单独散功')
  const 前={原境界:境界名称(p.修炼进度),原进度:p.修炼进度.修炼进度,原灵根:p.灵根,
    原寿命:p.寿元.寿命,原属性:p.属性,原待分配:p.待分配??0}
  if (换灵根) {
    const donor=人物(save,source)
    p.灵根=取灵根(donor.灵根)
    donor.灵根={品阶:'无灵根',五行:['无']}
    donor.资源池.气血损失=人物气血上限(donor)
  }
  let 原,体质变化,撤回技艺={}
  if (凡人) {
    const out=突破结算(save,name,{step:1})
    save=out.save
    体质变化=out.突破.体质变化
  } else {
    原=战外读数(save,name)()
    撤回技艺=撤回突破(p)
    delete p.修炼进度.已洗髓
    if (p.修炼进度.大境界!=='炼气') 体质变化=重算体质(p.体质,'炼气')
    Object.assign(p.修炼进度,{大境界:'炼气',小境界:'前期',修炼进度:0})
    p.寿元.寿命=Math.min(p.寿元.寿命,p.寿元.年龄+100)
    if (p.境界) p.境界={大境界:'炼气',小境界:'前期'}
  }
  const after=save.人物[name],life=after.寿元
  const {停运,卸下,新}=检查配装(save,name)
  if (原) 折算资源(after,原,新)
  const {气血上限,灵气上限}=新
  const 气血=气血上限-after.资源池.气血损失,灵气=灵气上限-after.资源池.灵气损失
  const 重修={方式:换灵根?'换灵根':'散功',人物:name,...(换灵根 && {被摘取者:source,来源死亡:true}),
    ...前,...(体质变化 && {体质变化}),撤回技艺,停运,卸下,引气入体:凡人,当前境界:境界名称(after.修炼进度),修炼进度:after.修炼进度.修炼进度,
    灵根:after.灵根,属性:after.属性,年龄:life.年龄,寿命:life.寿命,余寿:life.寿命-life.年龄,气血,气血上限,灵气,灵气上限}
  return {save,elapsedSeconds:0,重修,变化:{寿命:life.寿命-前.原寿命,待分配:(after.待分配??0)-前.原待分配},
    ...(换灵根 && {reason:source+'被摘取灵根，当场死亡'})}
}

export function 重修预览(input,args) {
  const {重修,reason}=处理(input,args && Object.hasOwn(args,'fromName')?换根:散功,args,true)
  return {重修,reason}
}
export function 重修结算(input,method,args) {
  return 处理(input,method,args,false)
}
