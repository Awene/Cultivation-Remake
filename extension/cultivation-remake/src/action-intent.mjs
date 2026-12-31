// 保留原始分句和语气。授权域按自己的动作、目标和先后顺序解释，不能把引文里的动词当成指令。
const reported=/听说|据说|传闻|传言|转述|听闻|听人说|听旁人说|回忆|复述|想象|梦见|听到.*说/
const hypothetical=/假如|假设|如果|要是|倘若|万一|是否|能否|本来|原本|本打算|本想|打算以后|考虑|若(?:我|是|你|他|她|给|付|用)|[?？]/
const cancel=/撤回|撤销|取消|收回(?:刚才|前言|成命|命令|指令)|打消念头|作罢|算了|反悔|改变主意/
const negative=/^(?:但|不过|而|之后|随后|现在|本轮|这次|我|你|主角|又|并|也|暂时|暂|决定|明确|仍|还)*(?:别|不要|不再|不必|不曾|不打算|不会|不想|不许|不准|不能|不用|不|没有|没|未曾|尚未|未|拒绝|禁止|无需)/
export function actionClauses(input){
  const clauses=[]
  // 跳过对白中的逗号和句号，名称、道具标题与命令原话仍保留在其外层分句。
  const parts=String(input??'').match(/“[^”\n]*”|「[^」\n]*」|『[^』\n]*』|"[^"\n]*"|[^“「『"，,。；;！!？?\n]+|./gs)??[]
  let text='',scope=''
  const emit=()=>{
    text=text.trim()
    if(!text)return
    const words=text.replace(/[“「『"][^”」』"\n]*[”」』"]/g,'')
    if(/^(?:但(?:是)?|不过|现在|实际上|最终|后来|接着我|随后我)/.test(words))scope=''
    const voice=reported.test(words)?'reported':hypothetical.test(text)?'conditional':null
    if(voice)scope=voice
    const mode=scope||(!words.trim()?'reported':cancel.test(words)?'cancel':negative.test(words)?'negative':'act')
    clauses.push({text,mode})
    text=''
  }
  for(const part of parts){
    if(/^[，,。；;！!？?\n]$/.test(part)){
      if(/[?？]/.test(part))text+=part
      emit()
      if(!/[，,]/.test(part))scope=''
    }else{
      text+=part
      if(/[。！？!?][”」』"]$/.test(part)){
        emit()
        scope=''
      }
    }
  }
  emit()
  return clauses
}
