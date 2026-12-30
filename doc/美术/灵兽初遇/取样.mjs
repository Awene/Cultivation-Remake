// 本地试阅。四次独立登记，每次只截取该时刻的显示字段，不执行驯服。
import {readFileSync,writeFileSync} from 'node:fs'
import {runInNewContext} from 'node:vm'
import assert from 'node:assert/strict'
import {createPlanDTurnSession} from '../../../extension/cultivation-remake/src/slice-session.mjs'
import {人物气血上限,基数,层级} from '../../../extension/cultivation-remake/lib/combat/rules.mjs'
import {单位集群} from '../../../extension/cultivation-remake/lib/combat/companions.mjs'
import {品质表} from '../../../extension/cultivation-remake/lib/companions/skills.mjs'
import {比分} from '../../../extension/cultivation-remake/lib/noncombat/check.mjs'
import {读取场景辅助} from '../../../extension/cultivation-remake/lib/noncombat/assist.mjs'

const read=k=>JSON.parse(readFileSync(new URL('../../../extension/cultivation-remake/data/'+k+'.json',import.meta.url),'utf8'))
const data={rawGraph:read('fanjie_graph'),loreDomains:read('lore_domains'),hanPreset:read('preset_han'),hanLore:read('lore_han')}
const scenes=runInNewContext(readFileSync(new URL('../遭遇妖兽/样例.js',import.meta.url),'utf8')+';encounters')
const samples={}
for(const [key,{story,basic,profile}] of Object.entries(scenes)){
  const {name:beast,realm,quality}=basic
  const s=createPlanDTurnSession(data,{playerInput:story[0]})
  const result=s.execPlannerTool('encounter_beast',{beast,species:profile.种族,realm:realm.slice(0,-2),stage:realm.slice(-2),quality,step:1})
  assert.ok(result.accepted,result.error)
  const {stagedSave:save,panelsById}=s.exportRecoveryDraft()
  const receipt=panelsById[result.panelId].data
  assert.deepEqual(receipt.变化,['在此地遇到'+realm+quality+'品「'+beast+'」，'+basic.status+'。'])
  const u=save.野生灵兽[beast],me=save.人物.沈青舟
  const {种族,描述,体型,成长,修炼进度:r,特长,属性,天然攻击,天然防御,寿元,资源池}=u
  const hp=人物气血上限(u)*u.数量,mp=Math.floor(基数(层级(r.大境界,r.小境界))*(10+属性.气感)/10)*u.数量
  const skill=u.技能.map(id=>{
    const {名称,描述,类型,品质,五行,大境界,消耗,特殊效果}=save.功法库[id]
    return {名称,描述,类型,品质,五行,大境界,消耗,特殊效果}
  })
  const combat=单位集群('灵兽',u,'野外').人物模板.技艺.战斗类
  const scene='驯服妖兽'
  const {主动方:a,目标:d,差值}=比分({scene},{...me,辅助:读取场景辅助(save,me,scene)},
    {修炼进度:r,属性,额外难度:品质表.indexOf(quality)})
  const player={境界:me.修炼进度.大境界+me.修炼进度.小境界,神魂:me.属性.神魂,悟性:me.属性.悟性,驯兽:a.永久}
  samples[key]={story,receipt,basic,player,seen:{种族,描述,体型},known:{
    原型:成长.原型,五行:成长.五行,特长:Object.fromEntries(特长.map(k=>[k,combat[k]])),属性,天然攻击,天然防御,寿元,
    气血:[hp-资源池.气血损失,hp],灵气:[mp-资源池.灵气损失,mp],修为:r.修炼进度,技能:skill,
    对照:{驯服:a.合计,抵抗:d.合计,差值,技艺分:a.基础,自身修正:a.修正,辅助:Object.values(a.辅助).reduce((n,v)=>n+v,0),
      境界分:d.基础,灵兽修正:d.修正,品质加难:d.额外难度||0}
  }}
}
writeFileSync(new URL('样例.js',import.meta.url),'// 由取样.mjs 生成。seen、known 仅模拟本次获准公开的资料。\nconst sightings='+JSON.stringify(samples,null,2)+'\n')
