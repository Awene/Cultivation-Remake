// 在库内运行雪谷建档和结算。单文件只带展示字段，不打包人物书、模型输入或内部生平。
import {readFileSync} from 'node:fs'
import {createValleyState,createPlanDTurnSession} from '../../../extension/cultivation-remake/src/slice-session.mjs'
import {initImportance} from '../../../prototype/npc/importance.mjs'

const read=name=>JSON.parse(readFileSync(new URL('../../../extension/cultivation-remake/data/'+name+'.json',import.meta.url),'utf8'))
const id='npc_fj_04_002'

function publicProfile(p){
  const {外貌,着装,称呼,关系,好感度,道侣,特别关注,重要性,重要性锁定,隐藏预设外貌,公开档案}=p.npc信息
  return {称呼:称呼||p.姓名,关系,好感度,道侣,特别关注,重要性,重要性锁定,隐藏预设外貌,
    外貌:隐藏预设外貌?undefined:外貌,着装,公开档案}
}

// 固定开局已有核心人物档案，普通重逢不会自动补齐分级资料。
// 为对照补录效果，模拟一次降级后重新升为核心。正文与审核输入是示例，走实际交接、解析和结算。
function settle(data,previous,playerInput,text,promotionReviews=[]){
  const s=createPlanDTurnSession(data,{playerInput,previousStat:previous?.finalSave,baseCommitVersion:previous?.commitVersion})
  const plan=s.execPlannerTool('submit_plan_handoff',{elapsedSeconds:0,scene:{presentNpcIds:[id]},
    refs:{characters:[{id,fields:[]}]},stopAt:'等待回应',beats:[{order:1,summary:'韩映雪在冰崖旁与你谈话。'}]})
  if(!plan.accepted)throw Error(JSON.stringify(plan))
  s.buildSettlementUserMessage(text)
  const result=s.execSettlementTool('submit_settlement',{verdict:'OK',promotionReviews})
  if(!result.accepted)throw Error(JSON.stringify(result))
  return s.getCommitCandidate()
}

export function snowArchive(){
  const data={rawGraph:read('fanjie_graph'),loreDomains:read('lore_domains'),hanPreset:read('preset_han'),
    hanLore:read('lore_han'),npcCatalog:read('characters')}
  const opening=createValleyState(data)
  initImportance(opening,data.npcCatalog,data.hanLore)
  const han=opening.人物.韩映雪
  const down=settle(data,null,'（降级韩映雪人物重要性）','韩映雪收剑入鞘。')
  const after=settle(data,down,'（将韩映雪的人物重要性提升为核心人物）',
    '你和韩映雪一道巡过东线，在冰崖边遇到一名持盾的绿衫修士。她斜坐在石阶上，晃了晃靴尖，说道：“替我打听打听极北寒铁髓，有消息就来听雪台找我。”'+
    '<character_profile id="'+id+'" panelId="1"><habit>说话时爱斜坐在石阶上，晃着靴尖。</habit>'+
    '<goal>她托你打听极北寒铁髓的下落。</goal><experience>你们同巡东线，在冰崖边遇到一名持盾的绿衫修士。</experience></character_profile>',
    [{id,quote:''}])
  const later=publicProfile(after.finalSave.人物.韩映雪)
  if(!later.公开档案?.共同经历)throw Error('雪谷补录示例未入档')
  const 档案={开局:publicProfile(han),补录:later,称号:han.称号,性别:data.hanLore.gender,种族:han.种族,境界:han.境界.大境界+han.境界.小境界}
  return {档案,人物:han}
}

export const snowProfiles=()=>snowArchive().档案
