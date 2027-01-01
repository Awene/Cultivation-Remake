import {已故} from './reincarnation.mjs'
import {characterTargets,occurrences} from './action-intent.mjs'
import {claimGroups,conflict} from './event-claims.mjs'
import {outcome} from './event-assertions.mjs'

// 只保留已故者的稳定 ID。死亡事实来自气血、寿元或离场结算，不能从称呼、离场或战败推导。
function dead(p){
  if(['身亡','坐化'].includes(p.npc信息?.离场?.状态))return true
  return p.寿元&&p.资源池&&p.修炼进度&&p.属性&&已故(p)
}
export function lifeEvidence(initial,save,player){
  const ids=s=>Object.entries(s.人物).flatMap(([name,p])=>name!==player&&p.人物ID&&dead(p)?[p.人物ID]:[])
  const before=new Set(ids(initial))
  const fallen=[],prior=[]
  for(const id of ids(save))(before.has(id)?prior:fallen).push(id)
  return {player,fallen,prior}
}

const remains=/(?:尸身|尸体|遗体|尸首|遗骸)/
const predicate=/^(?:却|也|已然|已经|已|刚|当场|就此|最终|竟然|竟|现已|确实|真的|仍然|仍|还|尚|确|并非|并未|没有|没|尚未|未曾|未|不曾|不|绝非|并不|再次|又|在此)*(身亡|死去|死亡|战死|毙命|气绝身亡|陨落|断气|死(?=$|了|于|在|后|时|透|无全尸|得|的消息|只是|并|却|而|才|也|或)|活着|在世|生还|健在|活了下来)/
const alive=/^(?:活着|在世|生还|健在|活了下来)$/
const indirect=/同名|重名|冒名|替身|假扮|伪装|伪造|假死|装死|冒充|假作|假象|假话|假消息|谎言|误传|误以为|误认|回想|想起|当初|昔日|若是|一旦|假使|如若|仿佛|好像|以为|掩饰|佯称|瞒称|伪称|谎报|谣言/
const notCurrent=/^(?:前|之前|以后才|的话|的(?:消息|传闻|谣言|可能|假象|假消息|说法|风险)|了?吗|也好|也罢)/
const explicit=/尸身|尸体|遗体|尸首|遗骸|死|身亡|毙命|陨落|断气|在世|生还|活着|健在|活了下来/

// 每个断言只取紧邻的主语或遗体的所有者。传闻和假设不采信，不猜代词和重名。
// 对已故者，生前经过不能等同于当前仍在世。对本轮新死者允许交代死亡前的动作。
export function verifyLife(proof,save,text){
  if(!text||!explicit.test(text))return
  const names=characterTargets(save,proof.player)
  const labels=[...names.keys()]
  for(const lines of claimGroups(text))for(const line of lines){
    if(!explicit.test(line))continue
    for(const {label,at} of occurrences(line,labels)){
      const p=save.人物[names.get(label)]
      if(!p?.人物ID)continue
      const left=line.slice(0,at).split(/但|然而|其实|事实上|随后|却/).at(-1)
      const right=line.slice(at+label.length)
      if(indirect.test(left)||/若$|要是$|以为$|不论$|无论$|担心$|害怕$|希望$/.test(left)||
         /^(?:若|如果|要是|假装|或许|是否)/.test(right))continue
      const m=predicate.exec(right)
      const corpse=remains.exec(right)
      const owner=corpse&&/^(?:的)?$/.test(right.slice(0,corpse.index))
      const reverse=remains.test(left)&&/(?:就是|正是|属于|是)$/.test(left)
      if(!m&&!owner&&!reverse)continue
      const tail=right.slice(m?m[0].length:owner?corpse.index+corpse[0].length:0)
      if(notCurrent.test(tail)||/^(?:只是|不过是|实为|是)(?:谣言|传闻|假象|假消息)/.test(tail))continue
      const prefix=m?m[0].slice(0,-m[1].length):''
      const denied=/(?:并非|并不是|不是|不像|不属于|未见|没见到|没有|找不到|绝非|不可能是)$/.test(left)
      if(denied)continue // 未看见尸身也不能证明某人活着。
      const polarity=outcome(prefix,tail)
      if(polarity==='intent')continue
      const saysDead=!m||(polarity==='no'?alive.test(m[1]):!alive.test(m[1]))
      const id=p.人物ID
      const died=proof.fallen.includes(id),wasDead=proof.prior.includes(id)
      if((saysDead!==Boolean(died||wasDead||dead(p)))||
        (wasDead&&saysDead&&/(?:当场|刚刚|刚|又|再次)/.test(prefix)))
        conflict('人物生死与实际结算不符。请核对本轮人物状态，不能把在世者写成遗体或虚构死亡。')
    }
  }
}
