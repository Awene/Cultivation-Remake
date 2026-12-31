// 只为试阅采集初遇时的完整档案。直接逐次调用离线会话，不走联网规划、交接或存档提交。
import {readFileSync,writeFileSync} from 'node:fs'
import {runInNewContext} from 'node:vm'
import assert from 'node:assert/strict'
import {createPlanDTurnSession} from '../../../extension/cultivation-remake/src/slice-session.mjs'
import {人物气血上限,基数,层级} from '../../../extension/cultivation-remake/lib/combat/rules.mjs'
import {单位集群} from '../../../extension/cultivation-remake/lib/combat/companions.mjs'

const read=k=>JSON.parse(readFileSync(new URL('../../../extension/cultivation-remake/data/'+k+'.json',import.meta.url),'utf8'))
const data={rawGraph:read('fanjie_graph'),loreDomains:read('lore_domains'),hanPreset:read('preset_han'),hanLore:read('lore_han')}
const original=runInNewContext(readFileSync(new URL('../遭遇妖兽/样例.js',import.meta.url),'utf8')+';encounters')
function sample(s,step,{name,realm,quality,species}){
  const result=s.execPlannerTool('encounter_beast',{step,beast:name,species,realm:realm.slice(0,-2),stage:realm.slice(-2),quality})
  assert.ok(result.accepted,result.error)
  const {stagedSave:save,panelsById}=s.exportRecoveryDraft()
  const receipt=panelsById[result.panelId].data
  const basic={name,realm,quality,status:'尚未收服'}
  assert.deepEqual(receipt.变化,['在此地遇到'+realm+quality+'品「'+name+'」，'+basic.status+'。'])
  const unit=save.野生灵兽[name],r=unit.修炼进度
  const hp=人物气血上限(unit)*unit.数量
  const mp=Math.floor(基数(层级(r.大境界,r.小境界))*(10+unit.属性.气感)/10)*unit.数量
  const skills=unit.技能.map(id=>save.功法库[id])
  const combat=单位集群('灵兽',unit,'野外').人物模板.技艺.战斗类
  return {basic,receipt,unit,skills,combat,hp:[hp-unit.资源池.气血损失,hp],mp:[mp-unit.资源池.灵气损失,mp]}
}
function scene(label,story,beasts){
  const s=createPlanDTurnSession(data,{playerInput:story[0]})
  return {label,story,animals:beasts.map((v,i)=>sample(s,i+1,v))}
}
const single=Object.fromEntries(Object.entries(original).map(([k,{basic,profile}])=>[k,{...basic,species:profile.种族}]))
const samples={
  mixed:scene('群兽',[
    '溪心的薄冰裂开一道口子。两只青丘狐凑在一处饮水，石上伏着一只白额虎。对岸的月照貂刚探出头，枝上三只火鸦便争着叫了起来。',
    '白额虎抬起头，隔着水雾望向你。两只狐狸一前一后退到了岩石背后。'
  ],[single.fox,single.tiger,single.crow,{...single.fox,name:'松烟',realm:'筑基前期',quality:'黄'},
    single.marten,{...single.crow,name:'朱羽'},{...single.crow,name:'灼云',quality:'地'}]),
  wolves:scene('狼群',[
    '雪坡上立着一头白额妖狼。它低低一嗥，松林里又钻出九头，沿着坡脚绕到你身后，截住了来路。',
    '白额狼王压低肩背，前爪在雪上刨出两道深痕。'
  ],['白额狼王','断耳','乌爪','灰脊','长尾','缺牙','赤瞳','黑鬃','银颈','霜足'].map((name,i)=>({
    name,species:'妖狼',realm:i===0?'金丹前期':i<4?'筑基后期':'筑基前期',quality:i===0?'地':i<4?'玄':'黄'
  })))
}
for(const [k,v] of Object.entries(single)) samples[k]=scene(v.species,original[k].story,[v])
// 单独保留一份只有旧回执的输入，不从其他情境借用它缺少的资料。
const {receipt,basic}=samples.fox.animals[0]
samples.legacy={label:'旧档',story:samples.fox.story,animals:[{receipt,basic}]}
writeFileSync(new URL('样例.js',import.meta.url),'// 由取样.mjs 生成。多只情境合看数次离线登记，没有提交到酒馆。\nconst sightings='+JSON.stringify(samples,null,2)+'\n')
