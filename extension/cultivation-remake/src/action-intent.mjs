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
const observing=/(?:目睹|看见|亲眼看[到见]|旁观|看到|看着|见到|听见|听到)/
// 未点名的撤回只回指上一条实义分句。带有对象的撤回由具体领域解析。
const genericUndo=/^(?:等等|我|本人|还是|现在|决定|先|又|这次|不过|其实|那)*(?:(?:撤回|撤销|取消)|(?:撤回|收回|取消|撤销)(?:刚才|上面|之前|前面|上一|上)(?:的)?(?:这个|那|个|这)?(?:提议|决定|话|步|打算|想法|条|句|条指令|动作)?|收回前言|算了|作罢|反悔|改(?:了|变)?主意)(?:了|吧)?$/
const reported=/听说|据说|传闻|传言|转述|听闻|听人说|听旁人说|回忆|复述|想象|梦见|听到.*说/
const hypothetical=/假如|假设|如果|要是|倘若|万一|是否|能否|本来|原本|本打算|本想|打算以后|考虑|若(?:我|是|你|他|她|给|付|用)|[?？]/
const cancel=/撤回|撤销|取消|收回(?:刚才|前言|成命|命令|指令)|打消念头|作罢|算了|反悔|改(?:了|变)?主意|收回(?:刚才的?)?(?:话|决定|提议)/
const negative=/^(?:但|不过|而|之后|随后|现在|本轮|这次|我|你|主角|又|并|也|暂时|暂|决定|明确|仍|还)*(?:别|不要|不再|不必|不曾|不打算|不会|不想|不许|不准|不能|不用|不(?!过)|没有|没|未曾|尚未|未|拒绝|禁止|无需)/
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
    if(/^(?:但(?:是)?|不过|现在|实际上|最终|后来|接着|随后|眼下|这次|这回|本轮|如今|转而)/.test(words))scope=''
    const retract=cancel.test(words)&&!/(?:不|没|未|别)(?:要|再|想|曾|有|会)?(?:撤回|撤销|取消|收回|反悔)/.test(words)
    // “撤销上一轮的命令”本身是当前行为。过往、目击只描述该分句，不吞掉随后自己的动作。
    const voice=reported.test(words)?'reported':hypothetical.test(text)||
      /(?:询问|只问|请问|问道|想知道|可否|[吗么]$)/.test(words)?'conditional':''
    if(voice)scope=voice
    const timing=words.replace(/(?:按(?:照)?|依(?:照)?|如)(?:上(?:一)?(?:次|回)|之前|先前|昨日|当时)的?(?:约定|约好|承诺|商定|计划|吩咐)/g,'')
    const background=!words||(!retract&&past.test(timing))||(!observed&&observing.test(words))
    const mode=scope||(background?'reported':retract?'cancel':negative.test(words)?'negative':'act')
    clauses.push({text,mode,direct,reset})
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

// 只标出明示的主体，省略主语的继承范围由使用方结合当前动作判断。
// 发令者与受令者分开。“请师父施术”不能扣自己的道具，“请问”“请教”也不是委托。
export function actionFrames(input,player='',names=[]){
  const known=names.filter(n=>n&&n!==player).sort((a,b)=>b.length-a.length)
  let last
  return segments(input).map(c=>{
    const body=c.direct.replace(/\s/g,'').replace(/^(?:但(?:是)?|不过|接着|随后|然后|而后|之后|此刻|现在|本轮|这次|这回|此时|最终|最后|还是|轮到|换成|改由|由|而|至于|等到|转而|于是|先|再|又|就|只|这时|今天)*/,'')
    const self=player&&body.startsWith(player)?player:body.match(/^(?:本人|主角|在下|我自己|我本人|自己|我)/)?.[0]
    const other=known.find(n=>body.startsWith(n))??body.match(/^(?:他们|她们|他|她|师父|师傅|师兄|师姐|同伴|同门|伙伴|对方|别人|其他人|其余|你们|旁人|众人)/)?.[0]
    const joint=/^(?:我们|我俩|咱们|咱俩)/.test(body)||self&&/^(?:与|和|同|跟|、)/.test(body.slice(self.length))||
      other&&/^(?:与|和|同|跟|、)(?:我|主角|本人)/.test(body.slice(other.length))
    const actor=joint?'group':self?'self':other?'other':'implicit'
    const rest=body.slice((self||other||'').length)
    const delegate=/^(?:只|先|随后|再|又|现在|还是|并|不|不要|不再|想|亲自|打算|决定|暂时|已|让人)*?(?:请(?!问|教|求)|委托(?!已|就|正式|被|是|的|到|结|收|完成|交|报酬|人|方|$)|托付|要求|嘱咐|叫|命令|吩咐|安排|指使|让)(?!我|主角|本人|自己)/.test(rest)
    const undo=actor!=='other'&&c.mode==='cancel'&&genericUndo.test(c.direct.replace(/\s/g,''))?last:undefined
    if(c.mode==='act'&&!/^(?:等等|等下|不|且慢|慢着|想了想)$/.test(c.direct))last=actor==='other'?undefined:c.direct
    if(undo)last=undefined
    return {...c,actor,delegate,undo}
  })
}
