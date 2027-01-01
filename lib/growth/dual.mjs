import { 大境界 } from '../balance/prices.mjs'
import { 连续修正, 特效修正 } from '../combat/rules.mjs'
import { 境界标尺, 读取心法, 修炼配装, 灵气供需, 根基修速, 灵根倍率, 每年秒数 } from './cultivation.mjs'
import { 行动者, 修为入账, 自动突破 } from './practice.mjs'
import { 计算时长, 同步推进时间 } from './clock.mjs'
import { 境界名称 } from './breakthrough.mjs'

const 系数=[0,1,3,10,30,100,300,1000,3000]
const 单次秒数=7*86400
const 阶=p=>大境界.indexOf(p.修炼进度.大境界)
const 有灵根=p=>Object.hasOwn(灵根倍率,p.灵根?.品阶)
const 百分比=n=>Number(n.toFixed(10))

// 先合并等量时间的贡献，分配后再换算为各自当前阶段的进度。标准年数只用一次。
function 贡献(save,name) {
  const p=save.人物[name], k=阶(p)
  if (k===0 && !有灵根(p)) return {贡献:0,修正:0,单位:0}
  const stage=境界标尺(k===0?{大境界:'炼气',小境界:'前期'}:p.修炼进度)
  const 心法=读取心法(p,save.功法库,stage)
  const 运转=心法.id==null?[]:特效修正(save.功法库[心法.id],'运转时')
  const 来源=[p.体质,...运转,...修炼配装(save,p,true)]
  const 速度=连续修正(1,'双修速度',[...来源,...p.资源池.常规状态??[]])
  const 修正=百分比(连续修正(100,'双修分配比例',来源)-100)
  const 浓度=灵气供需(stage.需求,save.地点?.世界,{灵气浓度:save.地点?.灵气浓度})
  const 倍率=根基修速(p.灵根,p.属性).倍率*心法.倍率*浓度.倍率*速度
  const 权重=系数[k||1]
  return {贡献:倍率*权重,修正,单位:100/(stage.标准年数*每年秒数*权重)}
}

export function 双修试算(save,names) {
  const [a,b]=names.map(n=>贡献(save,n)), sum=a.贡献+b.贡献
  const base=sum?a.贡献/sum:.5
  const share=Math.max(0,Math.min(1,base+(a.修正-b.修正)/200))
  return [a,b].map((x,i)=>{
    const ratio=i?1-share:share
    return {人物:names[i],贡献:x.贡献,分配修正:x.修正,基础份额:百分比(100*(i?1-base:base)),
      最终份额:百分比(100*ratio),每秒:sum*1.1*ratio*x.单位}
  })
}

function 中断原因(save,names) {
  return names.flatMap(n=>{
    const r=save.人物[n].修炼进度
    if (r.修炼进度<100) return []
    const 原因=r.小境界==='后期'?'等待大境界突破':r.天谴>=100?'天谴已满':'未能自动晋升'
    return [n+'修为已满，'+原因]
  }).join('、')||undefined
}

export function 双修结算(input,name,args) {
  const {step,npcName,mode,duration}=args??{}
  if (!Number.isSafeInteger(step)||step<1||!['single','long'].includes(mode)
    ||Object.keys(args).some(k=>!['step','npcName','mode','duration'].includes(k))
    ||(mode==='long'?!duration:Object.hasOwn(args,'duration'))) throw Error('单次双修省略时长，长期双修须指定时长')
  const names=[name,npcName]
  if (name===npcName||names.some(n=>typeof n!=='string'||!Object.hasOwn(input.人物,n))) throw Error('须指定两名不同的在场人物')
  const seconds=mode==='long'?计算时长(input.时间,{duration}):0
  const 双方=names.map(n=>{
    const p=行动者(input,n)
    if (['傀儡','灵兽'].includes(p.类别)) throw Error('须指定人物')
    return {人物:n,原境界:境界名称(p.修炼进度),修为:0,普通入账:0,额外入账:0,转出:[],自动突破:[],状态结束:[]}
  })
  const 灵兽=[]
  let save=structuredClone(input),elapsedSeconds=0,reason
  const 分段=[]
  function 检查修满() {
    for (const x of 双方) {
      const r=save.人物[x.人物].修炼进度
      if (r.修炼进度===100 && r.大境界!=='凡人')
        save=自动突破(save,x.人物,x.自动突破,elapsedSeconds)
    }
    return 中断原因(save,names)
  }
  if (seconds) reason=检查修满()
  if (!reason) {
    const 初始=双修试算(save,names)
    const 额外=[0,0]
    // 双方按同一时刻的境界交付，只有保有标记为 true 时才发奖。
    for (const [i,n] of names.entries()) {
      const p=save.人物[n], other=save.人物[names[1-i]]
      for (const key of ['元阴','元阳']) if (p.体质?.[key]===true) {
        双方[i].转出.push(key)
        p.体质[key]=false
        额外[1-i]+=Math.min(100,20*5**(阶(p)-阶(other)))
      }
    }
    for (const [i,x] of 双方.entries()) {
      const 普通=seconds?0:初始[i].每秒*单次秒数
      const out=修为入账(save,x.人物,普通+额外[i])
      save=out.save
      x.修为=out.实际入账
      x.额外入账=Math.min(x.修为,额外[i])
      x.普通入账=x.修为-x.额外入账
      x.自动突破.push(...out.自动突破)
    }
    if (!seconds) 分段.push({秒数:0,双方:初始})
    reason=中断原因(save,names)
  }

  while (!reason && elapsedSeconds<seconds) {
    // 有正收益的凡人在开始计时前引气。无灵根的一方仍随时间增长年龄。
    const rates=双修试算(save,names)
    for (const [i,x] of 双方.entries()) if (rates[i].每秒>0 && !阶(save.人物[x.人物])) {
      save=自动突破(save,x.人物,x.自动突破,elapsedSeconds)
      if (!阶(save.人物[x.人物])) throw Error('引气入体条件不足')
    }
    const 待引气=names.some(n=>!阶(save.人物[n]) && 有灵根(save.人物[n]))
    const out=同步推进时间(save,names,seconds-elapsedSeconds,(s,limit)=>{
      const 当前=双修试算(s,names)
      const 进度=names.map(n=>s.人物[n].修炼进度)
      const 到期=当前.map(({每秒},i)=>{
        if (!每秒) return Infinity
        const t=(100-进度[i].修炼进度)/每秒
        return Math.max(1,Math.ceil(t-Number.EPSILON*Math.max(1,t)*8))
      })
      const span=Math.min(limit,...到期)
      for (const [i,r] of 进度.entries()) {
        const old=r.修炼进度
        r.修炼进度=span>=到期[i]?100:Math.min(100,old+当前[i].每秒*span)
        双方[i].修为+=r.修炼进度-old
        双方[i].普通入账+=r.修炼进度-old
      }
      const 上段=分段.at(-1)
      if (上段 && 当前.every((x,i)=>x.每秒===上段.双方[i].每秒 && x.最终份额===上段.双方[i].最终份额)) 上段.秒数+=span
      else 分段.push({秒数:span,双方:当前})
      // 若减速令凡人暂时没有收益，效果到期后须在下一段入账前重新检查引气。
      const 重查=待引气 && names.some(n=>s.人物[n].资源池.常规状态.some(x=>
        x.效果?.双修速度!=null && x.层数<=span))
      return {span,stop:重查||进度.some(r=>r.修炼进度===100)}
    })
    elapsedSeconds+=out.elapsedSeconds
    save=out.save
    灵兽.push(...out.各人变化[name].灵兽??[])
    for (const x of 双方) x.状态结束.push(...out.各人变化[x.人物].状态结束??[])
    // 同秒死亡优先，另一方也保留此刻进度。正常情况下必须把两人的突破都判完。
    reason=out.reason??检查修满()
  }
  for (const x of 双方) {
    const p=save.人物[x.人物], old=input.人物[x.人物]
    x.当前境界=境界名称(p.修炼进度)
    x.修炼进度=p.修炼进度.修炼进度
    x.年龄变化=p.寿元.年龄-old.寿元.年龄
    x.寿命变化=p.寿元.寿命-old.寿元.寿命
  }
  if (elapsedSeconds>=86400) delete save.天气
  return {save,elapsedSeconds,reason,变化:{修为:双方[0].修为,...(灵兽.length&&{灵兽})},修炼进度:双方[0].修炼进度,
    双修:{模式:mode,计划秒数:seconds,双方,分段}}
}
