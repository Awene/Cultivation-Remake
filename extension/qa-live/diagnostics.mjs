import { createPlanDTurnSession } from '../cultivation-remake/src/slice-session.mjs'
import { readMemoryBranch } from '../cultivation-remake/lib/memory/branch.mjs'

// Only report local rule names. Never include the model's arguments, tool response or offending prose.
const categories=[
  ['appointment',/已到期的约定来讯|分别与联络|等候已约定|联络约定|约定天数|同地间距|已经明确分别/],
  ['privatePhrase',/私下告知的秘密|私密口令|单独复述的口令/],
  ['milestone',/精选|旧事|newEvent/],
  ['eventState',/更新旧事件|事件状态|旧事件只|事件 ID/],
  ['previousNpc',/上轮已选正文|上轮正文无此称呼|本轮玩家与此人的交互/],
  ['clientFunds',/灵石不足或余额越界/],
  ['clientMismatch',/交付对象与原委托不符/],
  ['presenceExit',/在场引文须明确指向本人及实际离场/],
  ['presenceEntry',/在场引文须明确指向本人及实际在场/],
  ['presenceEvidence',/在场变动|在场引文/],
  ['step',/行动序号/],
  ['capacity',/剩余请求不足|仅能提交交接/],
  ['unselected',/尚未选择该组|本次不可用|没有新的检索/],
  ['itemForm',/杂物仅接受|指定境界与品质|指定器型|materialKind|入包时指定数量/],
  ['batch',/每次只执行一个行动|选组必须单独调用/],
  ['profileText',/补录只可逐字/],
  ['profileField',/补录必须逐字|不能丢弃已定稿/],
  ['recallMissing',/追问交出/],
  ['recallDirection',/交付和保留/],
  ['debutQuote',/登场原句|登场引文/],
  ['eventQuote',/事件原话/],
  ['memoryId',/knownBy|participants|当前存档人物表/],
  ['questAccept',/manage_quest 接取|接取报酬|委托出资人|私人约定|委托目标与/],
  ['questDeliver',/manage_quest 交付|按原物品 ID|指定交付|委托人|同名物品缺少|交割相反/],
  ['pairedItems',/沿用同名|各自特征|各入袋|同名物品的实例/],
  ['recall',/共同口令|逐笔回答|收款人的实际|追问交出|交付和保留|回忆不能|仅回忆|已结清的报酬/],
  ['acquaintance',/正式结识/],
  ['combatReceipt',/交锋尚无|实际战斗轮报|战报中缺少|实战随行|已写交锋/],
  ['proseConflict',/正文否认|正文写成|正文缺少|正文与两件/],
  ['stoneEvidence',/灵石.*(?:方向|本次收支|估算)/],
  ['missingPayment',/明确收付灵石|成交缺少交割/],
  ['duplicateWrite',/禁止覆盖|重复处理|已有.*特征|已经结算|由工具结算|已由本轮|同一字段|专门流程已处理/],
  ['counterparty',/npcName|收款人|转账|对方余额/],
  ['bargaining',/议价|未成交/],
  ['wrongSubject',/当事人|主体|谁|无法归属/],
  ['priorValue',/原值不符|结果不变/],
  ['range',/不在可补录|超出允许|允许范围/],
  ['wrongCompanion',/随行类别|随行.*是/],
  ['notPresent',/未在场|异地|缺席|离场|在场/],
  ['age',/年貌|外观年龄|外貌.*冲突/],
  ['proof',/肯定的本轮|连续原文|引文|原句|原话|主线|摘录|举证/],
  ['appearance',/初见|登场|appearanceReviews/],
  ['handoffPanel',/面板|panelId|拍次/],
  ['schema',/格式|必填|缺少|不支持|枚举|参数|类型|字段|JSON/],
  ['location',/地点|移动|节点/],
  ['memory',/知情|事件|记忆/],
  ['inventory',/物品|装备|背包/],
  ['battle',/战斗|参战|战报/]
]
const paths=['presenceReviews','appearanceReviews','memoryOps','mvuChanges','inventoryChanges','npcUpdates',
  'promotionReviews','location','rumorReviews','submit_settlement','submit_plan_handoff','持有','verdict']
function classify(res) {
  const errors=res?.errors?.length?res.errors:[res?.error??'']
  return errors.slice(0,8).map(x=>({
    field:paths.find(k=>String(x?.path??'').startsWith(k))??'tool',
    rule:categories.find(([,re])=>re.test(x?.reason??x))?.[0]??'other'
  }))
}
export function diagnostics(row) {
  const ids=new Map(),seen=new Set()
  let finalArgs
  row.rejections=[]
  return {
    previous(messages) {
      for(const m of messages) {
        if(m.role!=='tool'||seen.has(m.tool_call_id))continue
        seen.add(m.tool_call_id)
        try {
          const res=JSON.parse(m.content)
          if(res.accepted===false)row.rejections.push({tool:ids.get(m.tool_call_id)??'unknown',rules:classify(res)})
        }catch{}
      }
    },
    record(message,names){
      if(!Array.isArray(message.tool_calls))return
      for(const call of message.tool_calls) {
        const name=call?.function?.name
        ids.set(call?.id,names.includes(name)?name:'unknown')
        if(name==='submit_settlement'){
          try {finalArgs=JSON.parse(call.function.arguments)}catch{finalArgs=undefined}
        }
      }
    },
    // On the last rejected settlement the host stops before sending another message with the tool error.
    // Repeat only that validation against a private copy of the failed draft, without network calls or writes.
    final({result,store,chat,data}) {
      if(result.result?.errors)row.terminalRules=classify(result.result)
      if(result.settleOutcome?.status==='PAUSED_HARD_CONFLICT' && !result.settleOutcome.reqCount)
        row.localConflict=classify({error:result.settleOutcome.error})[0].rule
      if(result.settleOutcome?.status!=='PAUSED_VALIDATION_FAILED'||!finalArgs)return
      try{
        const draft=store.loadDraft('synthetic',chat.length+1,0)
        const branch=readMemoryBranch(chat)
        const prior=chat.at(-1)?.variables?.[0]
        const session=createPlanDTurnSession(data,{
          binding:draft.binding,previousSchema:prior?.remake_meta?.saveSchema,
          memoryArchive:branch.archive,memoryParent:branch.key,
          floor:draft.storyFloor,swipe:draft.storySwipe,playerInput:draft.playerInput,
          previousStat:draft.baseCommitVersion?prior.stat_data:null,
          baseCommitVersion:draft.baseCommitVersion,restoredDraft:draft
        })
        session.buildSettlementUserMessage(draft.rawProse)
        const reply=session.execSettlementTool('submit_settlement',finalArgs)
        row.replay=reply.accepted?'different':'rejected'
        if(!reply.accepted)row.terminalRules=classify(reply)
      }catch{row.replay='unavailable'}
    }
  }
}
