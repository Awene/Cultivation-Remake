import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {buildOpening, openingMessage} from './cultivation-remake/src/opening-state.mjs'
import {presetChoices} from './cultivation-remake/ui/opening/choices.mjs'
import {hashText} from './cultivation-remake/lib/settlement/mvu-commit.mjs'
import {selected, readFloor} from './cultivation-remake/ui/status/read.mjs'
import {panelHtml} from './cultivation-remake/ui/status/view.mjs'

const read=f=>JSON.parse(readFileSync(new URL('./cultivation-remake/data/'+f+'.json',import.meta.url)))
const data={rawGraph:read('fanjie_graph'),loreDomains:read('lore_domains'),hanPreset:read('preset_han'),hanLore:read('lore_han'),npcCatalog:read('characters')}

test('只读楼层状态栏按首楼存档取值，渲染六页不改正文、变量或公开未识之人的真名',async()=>{
  const c={...presetChoices(0),name:'苏照月',background:'雪谷巡山'}
  const opening=buildOpening(data,c)
  opening.save.人物[c.name].资源池.气血损失=42
  const json=JSON.stringify(openingMessage(opening,'本格修仙'))
  const msg=JSON.parse(json)
  const slot=selected([msg],0)
  const p=await readFloor(slot)
  assert.equal(p.姓名,c.name)
  assert.equal(p.气血,p.气血上限-42)
  assert.equal(JSON.stringify(msg),json)
  for(const page of ['人物','修行','行囊','随行','人物志','行迹']){
    const html=panelHtml({...p,身世:'<img src=x>'},{page},0,0,'side',false)
    assert.match(html,/苏照月/)
    assert.doesNotMatch(html,/undefined|NaN|厉无常|<img src=x>/)
    if(page==='人物')assert.match(html,/&lt;img src=x&gt;/)
    if(page==='人物志')assert.match(html,/绿衫修士/)
  }
  slot.stat_data.人物[c.name].持有.灵石++
  await assert.rejects(readFloor(slot),/存档校验不符/)
})

test('只选本楼当前已提交候选，忽略待结算、用户、系统和被编辑的消息',()=>{
  const input={is_user:true,mes:'巡山'}
  const meta={floor:2,swipe:1,textHash:hashText('落雪'),inputHash:hashText(input.mes),commitVersion:'v1'}
  const slot={remake_meta:meta,stat_data:{}}
  const reply={mes:'落雪',swipe_id:1,variables:[null,slot]}
  const pick=(patch={},question=input)=>selected([{},question,{...reply,...patch}],2)
  assert.equal(pick(),slot)
  assert.equal(pick({},{...input,mes:'回家'}),undefined)
  assert.equal(pick({},{...input,is_system:true}),undefined)
  for(const patch of [{is_user:true},{is_system:true},{mes:'晴天'},{swipe_id:0},
    {variables:[null,{...slot,remake_pending:true}]}]){
    assert.equal(pick(patch),undefined)
  }
  assert.equal(selected([reply],0),undefined)
})
