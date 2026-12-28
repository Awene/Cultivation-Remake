// 轮回只是一张本楼结局快照。生死仍由已结算的气血、寿元决定，不改变人物或分支。
import { 人物气血上限 } from '../lib/combat/rules.mjs'
import { 时刻文本 } from '../lib/growth/clock.mjs'
import { 境界名称 } from '../lib/growth/breakthrough.mjs'

export function 已故(p) {
  return p.寿元.年龄>=p.寿元.寿命 || p.资源池.气血损失>=人物气血上限(p)
}

export const 本世终止提示='此世已终，轮回尚未开放。可切换到死亡前的存档或其他候选。'
export const 死亡规划规则='玩家可能死亡。按既有条件和工具结果推演，不为延续剧情临时安排援军、奇遇或保命手段。只有回执确认玩家死亡时，写清死因及在场者当下的反应，立即交接并停笔。程序在正文末尾显示轮回面板，无需为它填写 panelId。遇险预停、被俘、落败与 NPC 死亡不触发轮回。'
export const 死亡正文规则='这一世到此结束。写清玩家死亡，可以用最后的感知、在场者的反应或周围景物自然收束。不得安排援军救回、假死、复活、魂魄脱逃或转生，不留求生悬念，不再要求玩家做选择。轮回面板由程序在文末追加，正文不要写系统提示或轮回标签。'
export const 死亡核验规则='玩家死亡是已结算的结局。若正文以临时救援、假死、复活等推翻死亡，或继续演绎转生和下一世，须提交 HARD_CONFLICT 并引用原句。轮回面板由程序另行显示，正文不需要写面板。'

export function 轮回快照(save,姓名,result) {
  const p=save.人物[姓名]
  if(!已故(p)) return
  const x=result?.修为转移,r=result?.重修,b=result?.突破
  const 死因=x?.方式==='夺灵' && x.来源===姓名 && x.来源死亡 ? '被夺灵致死'
    : r?.被摘取者===姓名 && r.来源死亡 ? '被摘取灵根致死'
    : p.寿元.年龄>=p.寿元.寿命 ? (b?.凡界反噬?.寿尽 && !b.人物 ? '凡界反噬，寿尽' : '寿尽')
    : result?.postStatus?.[姓名]?.curHp===0 ? '战死' : '气血耗尽'
  const {节点名,具体地点}=save.地点
  return {type:'reincarnation',data:{姓名,死因,年龄:p.寿元.年龄,境界:境界名称(p.修炼进度),
    时间:时刻文本(save.时间),地点:[...new Set([节点名,具体地点].filter(Boolean))].join(' · ')}}
}
