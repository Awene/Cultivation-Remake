import {境界名称} from '../lib/growth/breakthrough.mjs'
import {chineseNumber} from './companion-actions.mjs'

// 同一行动可能自动尝试多次，按工具原顺序留存每次结果。失败与未执行必须分开。
export function captureBreakthroughs({args,receipt,player,before,after}){
  const r=receipt.result,rows=[]
  function collect(actor,results){
    if(!results?.length)return
    const last=results.at(-1),person=after.人物[actor]
    if(!person||before.人物[actor]?.人物ID!==person.人物ID||last.当前境界!==境界名称(person.修炼进度))
      throw Error('冲关人物或实际境界与回执不符。')
    let lifespan=before.人物[actor].寿元?.寿命
    for(const b of results){
      if(typeof b.成功!=='boolean')continue
      const gain=b.增寿??0,loss=b.凡界反噬?.损寿??0
      rows.push({actor,id:person.人物ID,from:b.原境界,target:b.目标境界,to:b.当前境界,
        success:b.成功,gain,loss,lifeBefore:lifespan,lifeAfter:b.寿命})
      lifespan=b.寿命
    }
  }
  if(r.突破)collect(r.突破.人物??args.npcName??player,[r.突破])
  for(const stage of [r.修炼,r.服药,...(r.双修?.双方??[])])if(stage)collect(stage.人物??player,stage.自动突破)
  return rows
}

const number=s=>/^\d/.test(s)?Number(s):chineseNumber(s)
const success=/(?:成功|顺利|终于|已然|已|得以)(?:地)?(?:突破|破境|晋阶|进阶|晋升|冲关)|(?:突破|冲关|破境|晋阶|晋升|进阶)(?:了|至|到|成功|顺利|告成)|(?:踏入|迈入|进入|晋入|升至|晋级到)(?:炼气|筑基|金丹|元婴|化神|炼虚)/
const failed=/(?:突破|冲关|破境|晋升|进阶|强冲)(?:又|依旧|仍然|宣告|再度|再次)?(?:失败|未成|受挫|不成|未果|未成功|没有成功|没能成功)|(?:未能|没有|无法|没能|并未|未曾|不曾|未|没)(?:成功)?(?:突破|破境|晋阶|晋升|进阶|踏入|迈入|冲关)/
const stage=/(突破至|突破到|晋升至|晋升到|迈入|踏入|进入|升至|晋级到|晋入|停留在|仍(?:然|旧)?(?:在|为|处于|处在)|止步于|维持在)((?:炼气|筑基|金丹|元婴|化神|炼虚)(?:前期|中期|后期)?)/
const lifeChange=/(增寿|延寿|损寿|折寿|(?:寿元|寿命)(?:上限)?(?:增加|减少|损失|增长|缩短))(?:了|共|足足|整整|总计|合计)*(\d+|[一二两三四五六七八九十百千万零]+)年/
const lifeLimit=/(?:寿元|寿命)(?:上限)?(?:从|由)?(?:(\d+|[一二两三四五六七八九十百千万零]+)年?)?(?:增加至|增加到|增长至|增至|减至|降至|减少到|降到|变为|升至|升到|到|为|仍为|维持在)(\d+|[一二两三四五六七八九十百千万零]+)年/
const question=/尝试|试图|准备|冲击|能否|似乎|^若|难以|希望|不代表|并非/
const final=/最终|最后|到头来|终究|至今|如今|现在|本轮结束/
const following=/再度|再次|又一次|又|随后|接着|第二回|后来|此后/
const negation=/(?:未|没|未能|没能|没有|并未|不曾|无法)(?:获得|成功)?$/
const denial=/(?:未|没|未曾|没有|并未|不曾|并非)(?:突破|冲关|破境|晋升|进阶|强冲)(?:失败|受挫)/

// 见证者与行动者分开。只有明确并列且共用同一结果的主体才逐人校验。
export function actorsBefore(prefix,actors,player,fallback){
  const names=actors.map(name=>({name,at:prefix.lastIndexOf(name)})).filter(x=>x.at>=0)
  const pronoun=/^(?:你|我|主角)(?!们)|(?:见证|目睹|看见|看到|旁观)(?:你|我|主角)/.exec(prefix)
  if(pronoun)names.push({name:player,at:pronoun.index+pronoun[0].length-1})
  names.sort((a,b)=>b.at-a.at)
  if(!names.length)return fallback
  const selected=[names[0].name]
  if(/一起|一同|双双|二人|两人|均|都|各自/.test(prefix.slice(names[0].at))){
    for(let i=1;i<names.length;i++){
      const item=names[i],left=prefix.slice(item.at,names[i-1].at)
      if(!/^(?:和|及|与|、|跟|同)$/.test(left.slice(left.startsWith(item.name)?item.name.length:1)))break
      selected.push(item.name)
    }
  }
  return selected
}

function spanIssue(actor,line,events,current){
  const limit=lifeLimit.exec(line)
  const total=/累计|总共|合计|一共|共计|本轮共/.test(line)
  const whole=total||final.test(line)
  if(limit){
    const first=whole?events[0]:current
    const last=whole?events.at(-1):current
    if((limit[1]&&first.lifeBefore!=null&&number(limit[1])!==first.lifeBefore)||
       (last.lifeAfter!=null&&number(limit[2])!==last.lifeAfter))
      return actor+'冲关前后寿命上限与回执不符。'
  }
  const delta=lifeChange.exec(line)??/增寿|延寿|损寿|折寿/.exec(line)
  if(!delta)return
  const kind=/损寿|折寿|减少|损失|缩短/.test(delta[0])?'loss':'gain'
  const actual=total?events.reduce((sum,x)=>sum+(x[kind]??0),0):current[kind]
  const denies=negation.test(line.slice(0,delta.index))
  const matches=delta[2]?number(delta[2])===actual:actual>0
  if(actual!=null&&(denies?matches:delta[2]&&!matches))
    return actor+'冲关'+(kind==='loss'?'损寿':'增寿')+'应为'+actual+'年。'
}

export function breakthroughIssue({player,rows,others=[]},lines){
  const gates=rows.flatMap(r=>r.gates??[])
  if(!gates.length)return
  const actors=[...new Set([player,...others,...gates.map(g=>g.actor)])].filter(Boolean)
  const positions=new Map()
  let selected=[player]
  for(const line of lines){
    const at=line.search(/突破|冲关|晋升|晋入|强冲|破境|踏入|迈入|进阶|寿命|寿元|增寿|延寿|折寿|损寿|反噬|仍在|停留在/)
    selected=actorsBefore(at<0?line:line.slice(0,at),actors,player,selected)
    if(question.test(line))continue
    for(const actor of selected){
      const issue=inspect(actor,line)
      if(issue)return issue
    }
  }
  function inspect(actor,line){
    const events=gates.filter(g=>g.actor===actor)
    if(!events.length)return
    const didFail=!denial.test(line)&&failed.test(line),didWin=!didFail&&success.test(line)
    const level=stage.exec(line)?.[2]
    const last=positions.get(actor)
    const nth=/第(\d+|[一二两三四五六七八九十百]+)(?:次|回)/.exec(line)
    let index
    if(final.test(line))index=events.length-1
    else if(nth)index=number(nth[1])-1
    else if(/首次|起初|初次|先冲关|先突破/.test(line))index=0
    else if((didWin||didFail)&&last!=null&&following.test(line))index=last+1
    else if(didWin||didFail){
      // 一句可只概括最后一次成功。记载了多个结果时，顺序不可倒退。
      index=events.findIndex((g,i)=>i>=(last??0)&&g.success===didWin&&(!level||didFail||g.to?.startsWith(level)))
      if(index===-1)index=last??events.length-1
    }else index=last??events.length-1
    const event=events[index]
    if(!event){
      if(didWin||didFail)return actor+'的冲关次数与回执不符。'
      return
    }
    if(didWin||didFail)positions.set(actor,index)
    if(didFail&&event.success)return actor+'已有成功冲关回执，不能记为失败。'
    if(didWin&&!event.success)return actor+'冲关未成功，不能记为破境或晋升。'
    if(level&&!didFail&&!event.to?.startsWith(level))return actor+'该次冲关后的实际境界为'+event.to+'。'
    return spanIssue(actor,line,events,event)
  }
}
