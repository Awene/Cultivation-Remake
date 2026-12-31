import {priorLabels} from '../lib/npc/evidence.mjs'

// 同一人物改称后继续以存档主键执行。重名不代选，按长名优先分词。
export function characterTargets(save,player){
  const records=new Map()
  for(const [key,{人物ID:id,npc信息:info}] of Object.entries(save.人物)){
    if(!key||!id||key===player)continue
    for(const label of [key,info?.称呼,...priorLabels(info)]){
      if(!label||label==='初见之人')continue
      records.set(label,records.has(label)&&records.get(label)!==key?null:key)
    }
  }
  return new Map([...records].sort(([a],[b])=>b.length-a.length))
}

// 保留原始分句和语气。授权域按自己的动作、目标和先后顺序解释，不能把引文里的动词当成指令。
const quote=/“[^”\n]*”|「[^」\n]*」|『[^』\n]*』|"[^"\n]*"|‘[^’\n]*’/g
const past=/(?:上(?:一)?(?:次|回|轮|周|个月|月|辈子)|昨[天日夜晚]|前[天日年]|去年|当年|当时|从前|曾经|先前|此前|早先|那时|多年前)/
const observing=/(?:见证|在旁(?:边)?看|目睹|看见|亲眼看[到见]|旁观|看到|看着|见到|听见|听到)/
// 未点名的撤回只回指上一条实义分句。带有对象的撤回由具体领域解析。
const genericUndo=/^(?:等等|但|当即|立即|我|本人|还是|现在|决定|先|又|这次|不过|其实|那)*(?:(?:撤回|撤销|取消)|(?:撤回|收回|取消|撤销)(?:刚才|上面|之前|前面|上一|上|这件|那件|这条|那条|这|那)(?:的)?(?:这个|那|个|这)?(?:提议|决定|话|步|打算|想法|条|句|条指令|动作|事)?|打消了?(?:这|那)?个?念头|收回前言|算了|作罢|反悔|改(?:了|变)?主意)(?:了|吧)?$/
const reported=/听[^，。！？]{1,10}说|听说|据说|传闻|传言|转述|听闻|听人说|听旁人说|回忆|复述|想象|梦见|听到.*说/
const hypothetical=/假装|佯装|假扮|假如|假设|如果|要是|倘若|万一|是否|能否|本来|原本|本打算|本想|打算以后|考虑(?!清楚|好了|过后|完毕|妥当)|若(?:我|是|你|他|她|给|付|用)|[?？]/
const cancel=/撤回|撤销|取消|收回(?:刚才|前言|成命|命令|指令)|打消了?(?:这|那)?个?念头|作罢|算了|反悔|改(?:了|变)?主意|收回(?:刚才的?)?(?:话|决定|提议)/
const negative=/^(?:但|不过|而|之后|随后|现在|本轮|这次|我|你|主角|又|并|也|暂时|暂|决定|明确|仍|还|今天|此刻|绝对|绝)*(?:别|不要|不再|不必|不曾|不打算|不会|不想|不许|不准|不能|不用|不(?!过)|没有|没|未曾|尚未|未|拒绝|禁止|无需)/
// 语气和发生时间独立于动作类别。“介绍一次操作”和“执行一次操作”可用同一动词。
// 保留根据旧约立即行动、否定撤回等正向路径；历史修饰语不覆盖本次改口指向的对象。
const future=/(?:明天|明日|明早|后天|来日|日后|将来|未来|另日|改天|下(?:一)?(?:次|回|轮|月|周|年)|稍后再|等以后|以后再)/
const explanation=/(?:讲解|讲述|举例|解释|科普|描述|介绍|推演|假想|讨论|演示如何|探讨|分析)(?:一下|如何|关于|如果|使用|施用|对|给|向|把|将|[「“]|.{0,16}(?:后果|方法|风险|用法|过程|原理|作用|步骤|如何|怎么))|^(?:我|本人)?(?:只|仅)(?:是)?(?:做|作)?(?:说明|讲解|介绍|讨论|分析|解释)/
const keepDecision=/(?:不|没|未|别)(?:要|再|想|曾|有|会)?(?:撤回|撤销|取消|收回|反悔|打消)/
function segments(input,{observed=false}={}){
  const clauses=[]
  // 跳过对白中的逗号和句号，名称、道具标题与命令原话仍保留在其外层分句。
  const parts=String(input??'').match(/“[^”\n]*”|「[^」\n]*」|『[^』\n]*』|"[^"\n]*"|‘[^’\n]*’|[^“「『"‘，,。；;！!？?\n]+|./gs)??[]
  let text='',scope='',reset=true
  const emit=()=>{
    text=text.trim()
    if(!text)return
    const direct=text.replace(quote,'').trim()
    const words=direct.replace(/\s/g,'')
    if(/^(?:但(?:是)?|不过|现在|实际上|最终|后来|接着|随后|眼下|我现在|我决定|我立刻|这次|这回|本轮|如今|转而)/.test(words))scope=''
    const retain=keepDecision.test(words),retract=cancel.test(words)&&!retain
    // “撤销上一轮的命令”本身是当前行为。过往、目击只描述该分句，不吞掉随后自己的动作。
    const voice=reported.test(words)?'reported':hypothetical.test(words)||/[?？][”」』"’]$/.test(text)||
      /(?:询问|只问|请问|问道|想知道|可否|[吗么]$)/.test(words)?'conditional':''
    if(voice)scope=voice
    const timing=words.replace(/(?:按(?:照)?|依(?:照)?|如)(?:上(?:一)?(?:次|回)|之前|先前|昨日|当时)的?(?:约定|约好|承诺|商定|计划|吩咐)/g,'')
    const history=!retract&&!retain&&(past.test(timing)||/^(?:我|本人|主角|在下)?(?:曾(?!经?用名)|刚才|方才)(?!的|那|这)/.test(timing))
    const stage=scope==='reported'||!words?'reported':scope==='conditional'?'hypothetical':
      history?'past':!retract&&future.test(timing)?'future':explanation.test(words)?'explain':
      !observed&&observing.test(words)?'observed':'current'
    const mode=stage!=='current'?(stage==='hypothetical'||stage==='future'?'conditional':'reported'):
      retract?'cancel':negative.test(words)?'negative':'act'
    clauses.push({text,mode,direct,reset,stage,retain})
    reset=false
    text=''
  }
  for(const part of parts){
    if(/^[，,。；;！!？?\n]$/.test(part)){
      if(/[?？]/.test(part))text+=part
      emit()
      if(!/[，,]/.test(part)){scope='';reset=true}
    }else{
      text+=part
      if(/[。！？!?][”」』"’]$/.test(part)){
        emit()
        scope='';reset=true
      }
    }
  }
  emit()
  return clauses
}

export function actionClauses(input,options){
  return segments(input,options).map(({text,mode})=>({text,mode}))
}

// 一句中显式切换行为者或并列动作时，先断开事件，避免将甲的时间、数量和物品移到乙身上。
// 先遮住引号内部。留下引号本身，供物品标题、命令原话等领域自行提取。
function events(input,actors){
  const source=String(input??'')
  const stripped=source.replace(quote,s=>' '.repeat(s.length))
  const cuts=[]
  for(const m of stripped.matchAll(/(?:后|完毕|接着|然后|随后|并且|同时|并|再|又|以及|、)/g)){
    const start=m.index+m[0].length
    const next=stripped.slice(start,start+40)
    const changed=actors.some(n=>n&&next.startsWith(n))
    if(m[0]==='后'&&!changed)continue
    if(!changed&&!/^(?:把|将|交给|交予|递给|给|转给|付给|付出|转交|赠给|送给|交付|投料|打坐|静修|入定|服用|使用|施用)/.test(next))continue
    const at=m[0]==='后'?start:m.index
    if(at>0&&!/[，,。；;！!？?\n]/.test(stripped[at-1])&&m[0]!=='、'&&
      /[给付交送转收守等炼看服用令拿取练坐修定问投]|灵石/.test(stripped.slice(Math.max(0,at-100),at).split(/[，,。；;！!？?\n]/).at(-1)))cuts.push(at)
  }
  if(!cuts.length)return source
  let last=0,parts=[]
  for(const cut of cuts){parts.push(source.slice(last,cut));last=cut}
  return [...parts,source.slice(last)].join('，')
}

// 只标出明示的主体，省略主语的继承范围由使用方结合当前动作判断。
// 发令者与受令者分开。“请师父施术”不能扣自己的道具，“请问”“请教”也不是委托。
export function actionFrames(input,player='',names=[]){
  const known=names.filter(n=>n&&n!==player).sort((a,b)=>b.length-a.length)
  let last
  const actors=['我','主角','本人',player,...known]
  return segments(events(input,actors)).map((c,sequence)=>{
    const body=c.direct.replace(/\s/g,'').replace(/^(?:但(?:是)?|不过|接着|随后|然后|而后|之后|此刻|现在|本轮|这次|这回|此时|最终|最后|还是|轮到|换成|改由|由|而|至于|等到|转而|于是|先|再|又|就|只|这时|今天)*/,'')
    const self=player&&body.startsWith(player)?player:body.match(/^(?:本人|主角|在下|我自己|我本人|自己|我)/)?.[0]
    const other=known.find(n=>body.startsWith(n))??body.match(/^(?:他们|她们|他|她|师父|师傅|师兄|师姐|同伴|同门|伙伴|对方|别人|其他人|其余|你们|旁人|众人)/)?.[0]
    const joint=/^(?:我们|我俩|咱们|咱俩)/.test(body)||self&&/^(?:与|和|同|跟|、)/.test(body.slice(self.length))||
      other&&/^(?:与|和|同|跟|、)(?:我|主角|本人)/.test(body.slice(other.length))
    const actual=body.split(/(?:的人是|的是)/).at(1)
    const assigned=actual&&(known.some(n=>actual.startsWith(n))||/^(?:他|她|师父|师傅|师兄|师姐|同伴|对方)/.test(actual))
    const actor=assigned?'other':joint?'group':self?'self':other?'other':'implicit'
    const rest=body.slice((self||other||'').length)
    const delegate=/^(?:只|先|随后|再|又|现在|还是|并|不|不要|不再|想|亲自|打算|决定|暂时|已|让人)*?(?:请(?!问|教|求)|委托(?!已|就|正式|被|是|的|到|结|收|完成|交|报酬|人|方|$)|托付|要求|嘱咐|叫|命令|吩咐|安排|指使|让)(?!我|主角|本人|自己)/.test(rest)
    const undo=actor!=='other'&&c.mode==='cancel'&&genericUndo.test(c.direct.replace(/\s/g,''))?last:undefined
    if(c.mode==='act'&&!/^(?:等等|等下|不|且慢|慢着|想了想)$/.test(c.direct))last=actor==='other'?undefined:c.direct
    if(undo)last=undefined
    const correction=/(?:改为|改成|改付|改给|改向|改对|改用|改投|换成|更正为?|修正为?|调整为|最后决定|最终决定|以.{1,18}为准)/.test(body)?'replace':
      /^(?:我|主角|本人)?(?:另|再|又|追加|加上|另外)/.test(c.direct)?'add':''
    return {...c,actor,delegate,undo,sequence,correction}
  })
}

// 钱物并列省略第二个“给”时，只有前后均为已知收件人和计量短语才补出分界。
// 不能把“给甲和乙各一件”、他人引语或者标点两侧的否定拆成两份独立授权。
export function transferFrames(input,player,names){
  const frames=[]
  const amount=/^(?:[零一二两三四五六七八九十百千万亿\d]+)(?:枚|颗|张|份|件|个|株|把|块|粒|瓶|本|只|套|柄|包)/
  let previous
  for(const frame of actionFrames(input,player,names)){
    const line=frame.direct,at=line.indexOf('给')
    // “某人先给甲，再给乙”沿用实际主体。只在同句话内连续给付时继承语境。
    if(previous&&!frame.reset&&frame.actor==='implicit'&&frame.stage==='current'&&
      /^(?:又|另|并且|并|再|接着|然后|随后|还|以及)(?:把|将|给|交给|递给|送给|付|转给)/.test(line)){
      if(previous.actor==='other'||previous.delegate)frame.actor='other'
      if(previous.stage!=='current'){
        frame.stage=previous.stage
        frame.mode=previous.mode
      }
    }
    previous=frame
    const nextName=(i)=>names.find(n=>n&&line.startsWith(n,i)&&amount.test(line.slice(i+n.length)))
    if(at<0||line!==frame.text||!nextName(at+1)){frames.push(frame);continue}
    let start=0
    const emit=end=>{
      const part=(start?'给':'')+line.slice(start,end)
      frames.push({...frame,direct:part,text:part,reset:!start&&frame.reset})
    }
    for(const m of line.matchAll(/和|与|及|、|交给|付给|给/g)){
      const after=m.index+m[0].length
      if(m.index>at&&nextName(after)){emit(m.index);start=after}
    }
    emit(line.length)
  }
  return frames
}

export function occurrences(text,labels){
  const found=[]
  for(let i=0;i<text.length;){
    const label=labels.find(n=>text.startsWith(n,i))
    if(label){found.push({label,at:i});i+=label.length}
    else i++
  }
  return found
}
