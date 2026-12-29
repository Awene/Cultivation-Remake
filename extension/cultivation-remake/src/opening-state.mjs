import { createValleyState } from './slice-session.mjs'
import { 创建样本, 境界项 } from '../lib/character/profile/model.mjs'
import { 时刻文本 } from '../lib/growth/clock.mjs'
import { 境界名称 } from '../lib/growth/breakthrough.mjs'
import { 时空面板 } from '../lib/growth/scene.mjs'
import { initImportance } from '../lib/npc/importance.mjs'
import { hashText } from '../lib/settlement/mvu-commit.mjs'
import { 标准 } from '../lib/inventory/generate.mjs'
import { applyStory, storyStart } from '../ui/opening/stories.mjs'
import { applyYears } from '../ui/opening/years.mjs'
import { applyRelic, relicLabel } from '../ui/opening/relics.mjs'
import { trainedSkills, trainingLabel } from '../ui/opening/training.mjs'
import { applyKit, kitLabel } from '../ui/opening/study-kit.mjs'
import { applyPartners } from '../ui/opening/partners.mjs'
import { degree, choiceVersion, parseChoices, availablePoints, stories, sampleRequest, isHome, sexLabel } from '../ui/opening/choices.mjs'
import { foundationRecord, rootTitle } from '../ui/opening/foundation.mjs'
import { supplyDefinitions, suppliesLabel } from '../ui/opening/loadout.mjs'

// 输入只取选择和种子，封存文件中的派生数值、库存和功法定义没有写档权限。
export function buildOpening(data, choices) {
  const towns=data.rawGraph.nodes.filter(isHome)
  const s=parseChoices({版本:choiceVersion,选择:choices},towns,data.npcCatalog)
  if (!(availablePoints(s)>=0)) throw Error('开局点数不足，请调整根基、资材、功法或技艺。')
  const name=s.name.trim(), story=stories[s.story]
  const home=towns.find(n=>n.id===s.loc)
  const start=storyStart(s), place=towns.find(n=>n.id===start.id)
  if (!place) throw Error('找不到开篇地点。')
  const [年,月,日,时辰,秒]=story.date
  const {人物:p}=创建样本(sampleRequest(s),s.seed,foundationRecord(s)).数据
  const kit=supplyDefinitions(s.basket)
  // 人物生成器会补齐倾向。玩家熟练度只取开局加点，功法只取自选清单。
  Object.assign(p,{
    待分配:0,性别:sexLabel(s),外貌:s.appearance.trim(),身世:s.background.trim(),
    故乡:{节点:home.id,地域:home.domain,节点名:home.name,具体地点:s.spot.trim()},
    持有:kit.持有,战斗配装:kit.战斗配装
  })
  p.战斗倾向=[]
  p.生产倾向=[]
  p.技艺=trainedSkills(s)
  applyYears(s,p)
  delete p.出战配置
  if (kit.出战配置) p.出战配置=kit.出战配置
  // 旧封存也会带上当时的原文。保留原版雪谷的两位人物，玩家改写的故事仍由规划安排登场。
  const oldValley='冬末，你随飞雪剑脉脉主韩映雪沿东线巡山。刚转过冰崖，石阶上便横出一名绿衫修士。袖口的鹿纹在风里一闪，一面灵盾已封住去路。'
  const valley=s.story===0 && [story.text,oldValley].includes(s.prose.trim())
  const others=valley ? createValleyState(data,true) : {}
  const save={
    玩家名:name,开局:{故事:story.name,难度:degree[s.level][0],雪谷同行:valley},
    时间:{年,月,日,时辰,秒},
    地点:{世界:'凡界',地域:place.id.slice(7,9)+' · '+place.domain,节点:place.id,节点名:place.name,
      具体地点:start.spot||place.name},
    人物:{[name]:p,...others.人物},物品库:{...kit.物品库,...others.物品库},
    功法库:{...kit.功法库,...others.功法库},
    presentNpcIds:valley?['npc_fj_04_002','npc_enemy_li']:[]
  }
  applyStory(s,save)
  applyKit(s,save)
  applyRelic(s,save)
  applyPartners(s,save,data)
  initImportance(save,data.npcCatalog,data.hanLore)
  return {save,prose:s.prose.trim(),portrait:s.portrait,prompt:openingPrompt(save,s)}
}

// 与首楼 MVU 共用同一次校验和推演。只把可读的开局资料交给模型，不发送立绘、种子或隐藏人物档案。
function openingPrompt(save,s) {
  const p=save.人物[save.玩家名], years=p.寿元, place=save.地点
  const where=loc=>[loc.地域.replace(/^\d+ · /,''),loc.节点名,loc.具体地点!==loc.节点名&&loc.具体地点].filter(Boolean).join(' · ')
  const lines=[
    '【开局设定】'+save.开局.故事+' · '+save.开局.难度,
    [save.玩家名,p.种族,p.性别,境界名称(p.修炼进度),p.身份.join('、')].filter(Boolean).join(' · '),
    '年岁　'+years.年龄+' 岁，外观 '+years.外观年龄+' 岁，寿命 '+years.寿命+' 年',
    p.原身 && '原身　'+p.原身+'，已开智，具有人形',
    '根基　'+rootTitle(s)+' · '+p.体质.名称+'（'+p.体质.品阶+'）',
    p.体质.叙述效果 && '体质　'+p.体质.叙述效果,
    p.外貌 && '外貌　'+p.外貌,
    p.身世 && '身世　'+p.身世,
    '故乡　'+where(p.故乡),
    s.basket.items.length && '行囊　'+suppliesLabel(s.basket),
    s.kit.items.length && '所学　'+kitLabel(s),
    Object.keys(s.training).length && '技艺熟练度　'+trainingLabel(s,p.技艺),
    s.relic && '天地灵器　'+relicLabel(s),
    ...s.partners.map(x=>'伙伴　'+[x.name,x.relation,x.race,x.sex,境界项.find(([level])=>level===x.L)[1],x.appearance,x.personality].filter(Boolean).join(' · ')),
    '\n【开篇】'+时刻文本(save.时间)+(save.时间.秒?'末':'')+' · '+place.世界+' · '+where(place),
    s.prose.trim(),
    '\n请依照这些设定写出第一幕。文中的「你」指玩家角色'+save.玩家名+'。从上述时间和地点展开，写到需要我作出决定的地方停下。不要复述人物清单、重复发放已有物品或替我做出选择。'
  ]
  return lines.filter(Boolean).join('\n').replaceAll('\r\n','\n')
}

export const stateHash=slot=>hashText(标准([slot.stat_data,slot.remake_meta.memoryDelta,slot.remake_meta.panels]))

export function openingMessage({save,portrait},cardName) {
  const title='月下问道 · '+save.开局.故事
  const meta={floor:0,swipe:0,memoryParent:null,textHash:hashText(title),
    panels:{start:时空面板(save,'start')},memoryDelta:{newEvents:[],updatedEvents:[]}}
  const slot={stat_data:save,remake_meta:meta}
  meta.statHash=stateHash(slot)
  meta.commitVersion=hashText(JSON.stringify(['opening',meta.textHash,meta.statHash]))
  return {name:cardName,is_user:false,is_system:false,send_date:Date.now(),mes:title,
    swipe_id:0,swipes:[title],swipe_info:[{send_date:Date.now(),extra:{}}],extra:portrait?{remakePortrait:portrait}:{},variables:[slot]}
}
