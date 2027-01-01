import {claimLines,digits,conflict} from './event-claims.mjs'
import {productionIssue} from './production-receipts.mjs'
import {breakthroughIssue} from './breakthrough-receipts.mjs'
import {practiceIssue,pillLabel} from './practice-receipts.mjs'

const result='(?:收得|收获|出炉|炼成|制得|产出|制成|炼出|得到|出丹|入库|收丹|成丹|共得)'
const quantity=digits+'(?:枚|颗|粒|柄|件|张|具|个|把|份)'
const made=new RegExp(result+'(?:了|共|一共|总计|合计|足足|仅有|整整|共计|实际|为|有|只|得|为数)*'+quantity)
const more=new RegExp('(?:以及|还有|另有|另得|外加|和|与|及|、|并且|并|又|另)(?=(?:'+result+'了?)?'+quantity+')','g')
const detail=new RegExp('^(?:其中|包括|分别是|分别为|内含)('+quantity+')')
const begins=new RegExp('^'+result)
const hypothetical=/本可|预计|至多|可能|至少|最多|有望|还差|差点|接近|不到|未能|不曾|没能|没有|并未|上限|尚未|未(?:制|炼|收)|尝试/
const consumed=new RegExp('^(?:吞服|服用|服下|吃下|吞下)了?'+quantity)
const elapsed=new RegExp('^(?:打坐|静修|入定|吐纳)了?'+digits+'个?(?:刻|时辰|分钟|天|日|月|年|秒)')
const battle=new RegExp('^(?:交手|切磋|交锋|对战)了?'+digits+'个?(?:轮|回合)')

// 没有执行记录时，只核对主角本人明确、可量化的当轮结算。
// 背景人物的日常动作、药品知识、展示旧藏品等不能用玩家的空回执否定。
function unrecorded({rows,player,noBattle},lines){
  for(const line of lines){
    const lead=line.replace(/^(?:这次|这回|本次|本轮|随后|于是|此刻|眼下|现在|接着)*/,'')
    const s=lead.startsWith(player)?lead.slice(player.length):/^(?:你|我|主角)(?!们)/.test(lead)?lead.replace(/^(?:你|我|主角)/,''):null
    if(!s||hypothetical.test(s)||/之前|刚才|方才|过去|先前|上楼|当初|旧事|的经历|的时候|之后将|风闻|回顾|原先|还记得/.test(s))continue
    const action=s.replace(/^(?:已经|已|刚刚|当场|正式|又|合计|总计|成功|共|本轮|此次|这次|本次|实际|最终|随即|一共|随后)*/,'')
    if(noBattle&&battle.test(action))return '本轮没有对应的战斗回执。'
    if(/^(?:突破至|晋升至|踏入|迈入|晋入)(?:炼气|筑基|金丹|元婴|化神|炼虚)(?:前期|中期|后期)/.test(action)&&
      !rows.some(r=>r.gates?.some(g=>g.actor===player)))return '本轮没有主角冲关的回执。'
    if(consumed.test(action)&&pillLabel(action)&&!rows.some(r=>r.pill))return '本轮没有主角服用修炼丹药的回执。'
    if(elapsed.test(action)&&!rows.some(r=>r.meditateSeconds!=null))return '本轮没有主角打坐的回执。'
    if(/^(?:炼成|炼出|出丹|制成|制得|产出)/.test(action)&&made.test(action)&&!rows.some(r=>r.production))
      return '本轮没有实际生产入库的回执。'
  }
}

// 同一动词所带的每个量词短语单独选取成品。材料投放、购买、分装、转赠
// 不继承制造动词。总数与其中的成品明细都须可证实，但并非两次入库。
function* products(lines){
  let preceding=false
  for(let line of lines){
    if(preceding&&detail.test(line))line=line.replace(detail,'制成$1')
    preceding=made.test(line)&&!hypothetical.test(line)
    if(!preceding){yield line;continue}
    const start=line.search(made)
    const [first,...rest]=line.slice(start).split(more)
    yield line.slice(0,start)+first
    for(const phrase of rest)yield begins.test(phrase)?phrase:'制成'+phrase
  }
}

// 核验一批记忆时保留事件顺序，不将正文、记忆和交接累计成多次行动。
export function compareGameplay(evidence,texts,productionOnly=false){
  const {rows}=evidence
  if(!texts.length)return
  const lines=texts.flatMap(claimLines)
  const issue=unrecorded(evidence,lines)||productionIssue(rows,products(lines))||
    (!productionOnly&&(breakthroughIssue(evidence,lines)||practiceIssue(evidence,lines)))
  if(issue)conflict(issue)
}
