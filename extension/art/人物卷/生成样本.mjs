// 从开局器构造聊天用例。后两份是同一个角色楼的模拟候选，不写入酒馆。
import { readFileSync, writeFileSync } from 'node:fs'
import { buildOpening, openingMessage } from '../../../extension/cultivation-remake/src/opening-state.mjs'
import { presetChoices } from '../../../extension/cultivation-remake/ui/opening/choices.mjs'
import { generate, acquire } from '../../../extension/cultivation-remake/ui/opening/loadout.mjs'
import { icon, brush, coin } from '../../../extension/cultivation-remake/ui/opening/icons.mjs'
import { 战外读数, 加时 } from '../../../extension/cultivation-remake/lib/growth/clock.mjs'
import { possessions } from '../../../extension/cultivation-remake/ui/status/read.mjs'

const read = name => JSON.parse(readFileSync(new URL('../../../extension/cultivation-remake/data/'+name+'.json', import.meta.url)))
const data = {
  rawGraph: read('fanjie_graph'), loreDomains: read('lore_domains'),
  hanLore: read('lore_han'), hanPreset: read('preset_han'), npcCatalog: read('characters')
}
const choices = Object.assign(presetChoices(0),{name:'苏照月',sex:1,yin:true,yang:null,level:1,
  background:'自幼入天玄剑宗，随飞雪剑脉弟子巡守山门。'})
const specs = [{kind:'灵石',bag:5},{kind:'物品',form:'丹药'},{kind:'物品',form:'素材'},
  {kind:'装备',position:'武器',form:'刀剑'},{kind:'灵兽'},{kind:'傀儡',quality:'玄'}]
specs.forEach((spec,i)=>acquire(choices.basket,generate({realm:'金丹',quality:'黄',...spec},409+i,choices.L),70))
choices.kit.items=['心法','身法','护体','近身'].map((type,i)=>({
  kind:'功法',type,title:['平湖养气诀','怀沙步','飞瀑护体诀','回澜剑式'][i],element:'水',bias:'',
  seed:409+i,realm:'元婴',quality:'黄',book:false
}))
choices.kit.items.push({kind:'配方',type:'回春丹方',realm:'炼气',quality:'黄',book:true})
const first=openingMessage(buildOpening(data,choices),'本格修仙')
const start=first.variables[first.swipe_id].stat_data

function snapshot(s) {
  const name=s.玩家名,p=s.人物[name],h=p.持有
  const {气血,气血上限,灵气,灵气上限}=战外读数(s,name)()
  const {姓名,种族,身份,身世,寿元,灵根,体质,修炼进度,属性,先天属性,技艺,出战配置}=p
  // 本段正文只公开了一个姓名。后端预置的敌人身份不交给网页。
  const 在场=s.presentNpcIds.map(id=>id==='npc_fj_04_002'?['韩映雪','飞雪剑脉脉主']:['绿衫修士','身份未明'])
  return {姓名,种族,身份,身世,寿元,灵根,体质,修炼进度,属性,先天属性,技艺,出战配置,
    ...possessions(s,name),在场,灵石:h.灵石,气血,气血上限,灵气,灵气上限,
    时间:s.时间,地点:s.地点,历练:s.历练??{}}
}

function variant(delay,hp,qi) {
  const s=structuredClone(start)
  s.时间=加时(start.时间,delay)
  const pool=s.人物[s.玩家名].资源池
  pool.气血损失=hp
  pool.灵气损失=qi
  return snapshot(s)
}
const messages=[
  {name:first.name,swipes:['冬末，你随飞雪剑脉脉主韩映雪沿东线巡山。刚转过冰崖，石阶上便横出一名绿衫修士。袖口的鹿纹在风里一闪，一面灵盾已封住去路。'],variables:[snapshot(start)]},
  {name:choices.name,is_user:true,mes:'我退开半步，暗扣剑诀，先看那人的来意。'},
  {name:first.name,swipes:[
    '“师姐，当心！”\n灵盾陡然压下，剑尖擦过冰面。你运起飞瀑护体诀，仍被震得虎口一麻。韩映雪横剑挡在你身前，那人袖口的鹿纹随即隐入风雪。',
    '你敛息退到石阶旁。寒气沿剑脊流转，凝成一层薄霜。\n“借道而已。”绿衫修士收回灵盾，却仍不肯让出身后那条山路。'
  ],variables:[variant(660,2940,10260),variant(120,0,1350)]}
]
const keys='day night 人族 sword 囊 book hill scroll stars 机 gold 沙漏 next prev 飞羽 珮'.split(' ')
const icons=Object.fromEntries(keys.map(k=>[k,icon(k)]))
const art={icons,brush,water:coin('水')}
writeFileSync(new URL('样本.js',import.meta.url),'// 由生成样本.mjs 导出，仅含本地演示所需字段。\nconst folio = '+JSON.stringify({messages,art},null,2)+'\n')
