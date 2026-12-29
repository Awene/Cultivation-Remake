import { createValleyState } from './slice-session.mjs'
import { 创建样本 } from '../lib/character/profile/model.mjs'
import { 时空面板 } from '../lib/growth/scene.mjs'
import { initImportance } from '../lib/npc/importance.mjs'
import { hashText } from '../lib/settlement/mvu-commit.mjs'
import { 标准 } from '../lib/inventory/generate.mjs'
import { applyStory, storyStart } from '../ui/opening/stories.mjs'
import { applyYears } from '../ui/opening/years.mjs'
import { applyRelic } from '../ui/opening/relics.mjs'
import { applyKit } from '../ui/opening/study-kit.mjs'
import { applyPartners } from '../ui/opening/partners.mjs'
import { choiceVersion, parseChoices, availablePoints, stories, sampleRequest, isHome, sexLabel } from '../ui/opening/choices.mjs'
import { foundationRecord } from '../ui/opening/foundation.mjs'
import { supplyDefinitions } from '../ui/opening/loadout.mjs'

// 输入只取选择和种子，封存文件中的派生数值、库存和功法定义没有写档权限。
export function buildOpening(data, choices) {
  const towns=data.rawGraph.nodes.filter(isHome)
  const s=parseChoices({版本:choiceVersion,选择:choices},towns,data.npcCatalog)
  if (!(availablePoints(s)>=0)) throw Error('开局点数不足，请调整根基、资材或功法。')
  const name=s.name.trim(), story=stories[s.story]
  const home=towns.find(n=>n.id===s.loc)
  const start=storyStart(s), place=towns.find(n=>n.id===start.id)
  if (!place) throw Error('找不到开篇地点。')
  const [年,月,日,时辰,秒]=story.date
  const {人物:p}=创建样本(sampleRequest(s),s.seed,foundationRecord(s)).数据
  const kit=supplyDefinitions(s.basket)
  // 人物生成器只提供根基、资历和技艺。玩家的功法和运转位只从自选清单建立。
  Object.assign(p,{
    待分配:0,性别:sexLabel(s),外貌:s.appearance.trim(),身世:s.background.trim(),
    故乡:{节点:home.id,地域:home.domain,节点名:home.name,具体地点:s.spot.trim()},
    持有:kit.持有,战斗配装:kit.战斗配装
  })
  applyYears(s,p)
  delete p.出战配置
  if (kit.出战配置) p.出战配置=kit.出战配置
  // 旧封存也会带上当时的原文。保留原版雪谷的两位人物，玩家改写的故事仍由规划安排登场。
  const oldValley='冬末，你随飞雪剑脉脉主韩映雪沿东线巡山。刚转过冰崖，石阶上便横出一名绿衫修士。袖口的鹿纹在风里一闪，一面灵盾已封住去路。'
  const valley=s.story===0 && [story.text,oldValley].includes(s.prose.trim())
  const others=valley ? createValleyState(data,true) : {}
  const save={
    玩家名:name,开局:{故事:story.name,雪谷同行:valley},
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
  return {save,prose:s.prose.trim(),portrait:s.portrait}
}

export const stateHash=slot=>hashText(标准([slot.stat_data,slot.remake_meta.memoryDelta,slot.remake_meta.panels]))

export function openingMessage({save,prose,portrait},cardName) {
  const meta={floor:0,swipe:0,memoryParent:null,textHash:hashText(prose),
    panels:{start:时空面板(save,'start')},memoryDelta:{newEvents:[],updatedEvents:[]}}
  const slot={stat_data:save,remake_meta:meta}
  meta.statHash=stateHash(slot)
  meta.commitVersion=hashText(JSON.stringify(['opening',meta.textHash,meta.statHash]))
  return {name:cardName,is_user:false,is_system:false,send_date:Date.now(),mes:prose,
    swipe_id:0,swipes:[prose],swipe_info:[{send_date:Date.now(),extra:{}}],extra:portrait?{remakePortrait:portrait}:{},variables:[slot]}
}
