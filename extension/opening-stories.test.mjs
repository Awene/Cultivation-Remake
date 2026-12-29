import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {painting} from './cultivation-remake/ui/opening/paintings.mjs'
import {buildOpening,openingMessage} from './cultivation-remake/src/opening-state.mjs'
import {choiceVersion,isHome,parseChoices,presetChoices} from './cultivation-remake/ui/opening/choices.mjs'
import {
  stories,storyArt,storyIdentity,storyStart,ensureStory,validateStory,applyStory,storyEditing,handleStory,renderStory,bindStory
} from './cultivation-remake/ui/opening/stories.mjs'

const defaults=()=>({
  story:1,prose:stories[1].text,race:'人族',L:1,mortalRoot:'',yin:null,yang:true,
  loc:'loc_fj_04_005',spot:'',freeIdentity:'',background:'自幼在客店长大。'
})
function screen(s){
  const search={value:''},only={getAttribute:()=>only.pressed,setAttribute:(_,v)=>only.pressed=String(v)},results={},count={}
  const controls={'.storyFilters input':search,'.onlyStories':only,'.storyLeaves':results,'.storyFilters output':count}
  const messages=[],ui={
    render:()=>{},toast:msg=>messages.push(msg),
    modal:{querySelector:k=>controls[k]},open:(_,html)=>{results.innerHTML=html},art:id=>id+'.webp',
    locationText:()=>'辰州 · 松津城 · 城中客店',dateText:()=>'7156年11月12日　酉时',
    loc:()=>({domain:'辰州',name:'松津城'}),
    btn:(a,text)=>'<button data-a="'+a+'">'+text+'</button>',
    esc:text=>String(text).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
  }
  return {
    click:(action,value='')=>handleStory(s,'story-'+action,String(value),ui),
    html:()=>renderStory(s,ui),messages,results,only,count,
    find:q=>{search.value=q;search.oninput()},
    type(value){
      const storyText={value},count={}
      bindStory(s,{getElementById:id=>({storyText,count})[id]})
      storyText.oninput()
      assert.equal(count.textContent,value.length+' / 600')
    }
  }
}
function start(s){
  const save={玩家名:'陆长青',人物:{陆长青:{},韩映雪:{身份:['飞雪剑脉脉主']}}}
  applyStory(s,save)
  assert.deepEqual(save.人物.韩映雪.身份,['飞雪剑脉脉主'])
  return save.人物.陆长青.身份
}

test('每篇标准开局都有独立画稿，目录与开篇同图，不能用界面底图或同图改名占位',()=>{
  const page=screen(defaults()),seen=new Map()
  page.click('index')
  for(const [story,a] of stories.entries()){
    if(a.category!=='标准开局')continue
    const key=storyArt({story}),file=painting[key]
    assert.ok(file?.endsWith('/'+a.name+'.webp'),a.name+'缺少同名画稿')
    assert.ok(page.results.innerHTML.includes('src="'+key+'.webp"'),a.name+'未进入选集')
    const bytes=readFileSync(new URL('../doc/美术/'+file,import.meta.url))
    const hash=createHash('sha256').update(bytes).digest('hex')
    assert.ok(!seen.has(hash),a.name+'与'+seen.get(hash)+'共用画稿')
    seen.set(hash,a.name)
  }
})

test('原有序号对应剧情、标准和自由开局。模板身份不从正文、身世或自由身份反推',t=>{
  const added=stories.splice(3)
  t.after(()=>stories.push(...added))
  const s=defaults(),page=screen(s)
  assert.deepEqual(stories.map(a=>a.category),['剧情开局','标准开局','自由开局'])
  assert.match(page.html(),/剧情开局/)
  page.click('category',0)
  assert.match(page.results.innerHTML,/雪谷巡山/)
  assert.match(page.results.innerHTML,/disabled/)
  assert.match(page.results.innerHTML,/故乡须为天玄剑宗/)
  assert.match(page.results.innerHTML,/返回选择出生地/)
  assert.equal(s.story,1)
  s.freeIdentity='掌门'
  s.prose='我已经是掌门。'
  assert.deepEqual(start(s),['散修'])
  s.loc='loc_fj_04_001'
  page.click('category',0)
  assert.equal(storyArt(s),'snow')
  for(const race of ['人族','物化生灵','妖族','神族']){
    s.race=race
    assert.deepEqual(start(s),['天玄剑宗飞雪剑脉弟子'])
  }
  page.click('category',2)
  assert.equal(s.prose,'')
  assert.throws(()=>validateStory(s),/写下开篇/)
  s.prose='我奉师命下山。'
  assert.deepEqual(start(s),['掌门'])
  s.freeIdentity=''
  assert.deepEqual(start(s),[])
  s.freeIdentity='  玄药堂掌柜  '
  assert.equal(storyIdentity(s),'玄药堂掌柜')
  for(const bad of ['兵'.repeat(41),'客\n卿','<script>',{}]){
    s.freeIdentity=bad
    assert.throws(()=>validateStory(s),/身份/)
  }
})

test('客店旧图保留五段原文。改写中的空行、缩进和字面标签仅在显示时排版',()=>{
  const s=defaults(),page=screen(s)
  assert.equal(s.prose.split('\n').length,5)
  assert.match(s.prose,/一册修行手记换消息/)
  assert.match(s.prose,/我有件事得说在前头。”$/)
  assert.equal((page.html().match(/<p>/g)??[]).length,5)
  const draft='小院。\n\n　　<旧图> & "药铺"'
  page.click('edit')
  page.type(draft)
  page.click('save')
  assert.equal(s.prose,draft)
  assert.match(page.html(),/<p>小院。<\/p><p><br><\/p><p class="spaced">　　&lt;旧图&gt; &amp; &quot;药铺&quot;<\/p>/)
  assert.doesNotMatch(page.html(),/<旧图>/)
})

test('开篇阅读区可翻页，只有改写时才创建输入框，暂存或取消后恢复阅读区',()=>{
  const s=defaults(),page=screen(s)
  const reading=()=>{
    assert.match(page.html(),/<div id="storyText" class="storyReading">/)
    assert.doesNotMatch(page.html(),/<textarea id="storyText"/)
  }
  reading()
  assert.match(page.html(),/data-a="story-edit"/)
  page.click('edit')
  assert.match(page.html(),/<textarea id="storyText"/)
  assert.doesNotMatch(page.html(),/readonly|class="storyReading"/)
  page.type('原来旧图出自我手。')
  assert.equal(s.prose,stories[1].text)
  assert.throws(()=>start(s),/请先暂存/)
  page.click('choose',0)
  page.click('category',2)
  assert.equal(s.story,1)
  assert.match(page.messages.at(-1),/请先暂存/)
  assert.match(page.html(),/原来旧图出自我手。/)
  page.click('save')
  reading()
  assert.equal(storyEditing(s),false)
  assert.equal(s.prose,'原来旧图出自我手。')
  page.click('edit')
  page.type('再改一稿。')
  page.click('reset')
  assert.ok(page.html().includes(stories[1].text))
  page.click('cancel')
  reading()
  assert.equal(s.prose,'原来旧图出自我手。')
  page.click('edit')
  page.click('reset')
  page.click('save')
  assert.equal(s.prose,stories[1].text)
})

test('暂存随本次捏人和各模板分别保留，身世共用。过长和空白文本无法提交',()=>{
  const s=defaults(),page=screen(s)
  page.click('edit')
  for(const bad of ['  ','云'.repeat(601)]){
    page.type(bad)
    page.click('save')
    assert.ok(storyEditing(s))
    assert.equal(s.prose,stories[1].text)
  }
  page.type('客店旧图')
  page.click('save')
  page.click('category',2)
  page.click('edit')
  page.type('抄自</textarea>残卷')
  page.click('save')
  assert.match(page.html(),/抄自&lt;\/textarea&gt;残卷/)
  page.click('category',1)
  assert.equal(s.story,1)
  assert.equal(s.prose,'客店旧图')
  s.loc='loc_fj_04_001'
  page.click('choose',0)
  assert.equal(s.prose,stories[0].text)
  page.click('category',2)
  assert.equal(s.prose,'抄自</textarea>残卷')
  assert.equal(s.background,'自幼在客店长大。')
  assert.doesNotMatch(JSON.stringify(s),/客店旧图/)
  const fresh=structuredClone(s)
  screen(fresh).click('choose',1)
  assert.equal(fresh.prose,stories[1].text)
})

test('作者明确分类才出现剧情。选中、重新捏人、改写后建档均按模板核对，立绘不替代性征',t=>{
  const index=stories.push({...stories[0],category:'剧情开局',name:'试用模板',roles:['守山弟子'],requires:{
    races:['妖族','灵族'],sexes:['女'],rooted:true,realms:['炼气','筑基'],homes:{loc_fj_04_005:'松津城'}
  }})-1
  t.after(()=>stories.pop())
  const s={...defaults(),L:0,mortalRoot:'无灵根'},page=screen(s)
  page.click('category',0)
  assert.match(page.results.innerHTML,/试用模板/)
  assert.match(page.results.innerHTML,/disabled/)
  assert.match(page.results.innerHTML,/种族须为妖族或灵族/)
  page.click('choose',index)
  assert.equal(s.story,1)
  assert.match(page.messages.at(-1),/种族须为妖族或灵族/)
  assert.throws(()=>start({...s,story:index}),/种族须为妖族或灵族/)
  Object.assign(s,{sex:1,L:1.2,mortalRoot:'',race:'灵族'})
  assert.throws(()=>start({...s,story:index}),/性别须为女/)
  s.yin=true;s.yang=null
  page.click('category',0)
  assert.equal(s.story,index)
  assert.deepEqual(start(s),['守山弟子'])
  for(const [changes,required] of [[{loc:'别处'},/故乡/],[{L:0},/境界/],[{mortalRoot:'无灵根'},/须有灵根/],[{race:'人族'},/种族/]])
    assert.throws(()=>start({...s,...changes,prose:'重写开篇。'}),required)
})

test('试选文件和酒馆建档读取同一份约束，不能用手改正文冒领其他故事的身份',t=>{
  const read=f=>JSON.parse(readFileSync(new URL('./cultivation-remake/data/'+f+'.json',import.meta.url)))
  const data={rawGraph:read('fanjie_graph'),npcCatalog:read('characters'),hanLore:read('lore_han')}
  const towns=data.rawGraph.nodes.filter(isHome)
  const restore=选择=>parseChoices({版本:choiceVersion,选择},towns,data.npcCatalog)
  const story=stories.push({...stories[1],name:'巡山试选',requires:{races:['妖族']},roles:['守山弟子']})-1
  t.after(()=>stories.pop())
  const s={...presetChoices(1),story,prose:'我今日出任掌门。',freeIdentity:'掌门'}
  assert.throws(()=>restore(s),/种族须为妖族/)
  assert.throws(()=>buildOpening(data,s),/种族须为妖族/)
  s.race='妖族'
  const role=state=>{
    const built=buildOpening(data,restore(state))
    const msg=openingMessage(built,'开局试选')
    const saved=msg.variables[0].stat_data
    assert.ok(built.prompt.includes(state.prose))
    assert.equal(msg.mes,'月下问道 · '+stories[state.story].name)
    return saved.人物[saved.玩家名].身份
  }
  assert.deepEqual(role(s),['守山弟子'])
  assert.deepEqual(role({...s,story:2}),['掌门'])
  assert.throws(()=>role({...s,story:0}),/天玄剑宗/)
  assert.deepEqual(role({...s,story:0,loc:'loc_fj_04_001'}),['天玄剑宗飞雪剑脉弟子'])
})

const indexOf=name=>stories.findIndex(a=>a.name===name)

test('选集支持搜索、筛选、禁选和可选篇目循环，查阅不改变当前故事或正文',()=>{
  const s=defaults(),page=screen(s)
  page.click('index')
  const size=stories.filter(a=>a.category==='标准开局').length
  assert.equal(size,11)
  assert.doesNotMatch(page.results.innerHTML,/雪谷巡山/)
  assert.equal(page.count.textContent,size+' 篇')
  page.find('妖族')
  assert.match(page.results.innerHTML,/仙子诱宠/)
  assert.match(page.results.innerHTML,/disabled/)
  assert.match(page.results.innerHTML,/种族须为妖族/)
  page.only.onclick()
  assert.match(page.results.innerHTML,/没有相符/)
  page.find('')
  const eligible=Number.parseInt(page.count.textContent)
  assert.ok(eligible>1&&eligible<size)
  assert.doesNotMatch(page.results.innerHTML,/disabled/)
  page.click('choose',indexOf('仙子诱宠'))
  assert.deepEqual(s,defaults())
  for(let i=0;i<eligible;i++){
    page.click('turn',1)
    assert.doesNotThrow(()=>validateStory(s))
    assert.equal(stories[s.story].category,'标准开局')
  }
  assert.deepEqual(s,defaults())
  page.click('turn',-1)
  assert.equal(stories[s.story].category,'标准开局')
  assert.notEqual(stories[s.story].name,'雪谷巡山')
})

test('改选种族、境界、灵根与故乡会锁定不兼容开篇。改写稿随模板保留，不再满足的身份不随稿带入',()=>{
  for(const [name,allowed,changed,reason] of [
    ['雪谷巡山',{loc:'loc_fj_04_001'}, {L:0},/修士/],
    ['雪谷巡山',{loc:'loc_fj_04_001'}, {loc:'loc_fj_04_002'},/天玄剑宗/],
    ['雪谷巡山',{loc:'loc_fj_04_001'}, {loc:'loc_fj_01_001'},/天玄剑宗/],
    ['守兽相候',{race:'灵族'},{race:'妖族'},/灵族/],
    ['仙子诱宠',{race:'妖族'},{race:'人族'},/妖族/],
    ['洞府遗珍',{race:'物化生灵'},{race:'灵族'},/物化生灵/],
    ['精血养灵',{race:'物化生灵'},{race:'人族'},/物化生灵/],
    ['尘世一隅',{L:0},{L:1},/凡人/],
    ['问道之始',{L:1.2},{L:2},/境界/],
    ['问道之始',{L:0},{mortalRoot:'无灵根'},/须有灵根/],
    ['续根机缘',{L:0,mortalRoot:'无灵根'},{mortalRoot:''},/须无灵根/]
  ]){
    const valid={...defaults(),...allowed},s={...valid},page=screen(s)
    const index=indexOf(name)
    assert.ok(index>=0,name)
    page.click('choose',index)
    assert.equal(s.story,index,name)
    page.click('edit')
    page.type(name+'改稿')
    page.click('save')
    Object.assign(s,changed)
    assert.throws(()=>start(s),reason)
    ensureStory(s)
    assert.match(page.html(),reason)
    assert.equal(s.story,1)
    assert.equal(s.prose,stories[1].text)
    assert.deepEqual(start(s),s.L?['散修']:['旅人'])
    for(const k in changed)s[k]=valid[k]
    ensureStory(s)
    assert.match(page.html(),/可重新选用/)
    page.click('choose',index)
    assert.equal(s.prose,name+'改稿')
  }
})

test('旧试选迁移只回退不兼容的雪谷篇，当前试选与酒馆直接拒绝不符条件的选择',()=>{
  const rawGraph=JSON.parse(readFileSync(new URL('./cultivation-remake/data/fanjie_graph.json',import.meta.url)))
  const towns=rawGraph.nodes.filter(isHome),loc=towns.find(p=>p.domain!=='辰州').id
  const old={...presetChoices(0),loc,prose:'我只身上山。'}
  const s=parseChoices({版本:'月下问道试选7',选择:old},towns)
  assert.equal(old.story,0)
  assert.equal(s.story,1)
  assert.equal(s.loc,loc)
  assert.match(screen(s).html(),/故乡须为天玄剑宗/)
  assert.equal(presetChoices(0).loc,'loc_fj_04_001')
  const town={...old,loc:'loc_fj_04_002'}
  const migrated=parseChoices({版本:'月下问道试选8',选择:town},towns)
  assert.equal(migrated.story,1)
  assert.equal(migrated.loc,town.loc)
  assert.throws(()=>buildOpening({rawGraph},town),/天玄剑宗/)
  migrated.loc='loc_fj_04_001'
  screen(migrated).click('choose',0)
  assert.equal(migrated.prose,town.prose)
  s.loc='loc_fj_04_001'
  screen(s).click('choose',0)
  assert.equal(s.prose,old.prose)
  assert.throws(()=>parseChoices({版本:choiceVersion,选择:old},towns),/天玄剑宗/)
  assert.throws(()=>buildOpening({rawGraph},old),/天玄剑宗/)
  assert.throws(()=>buildOpening({rawGraph},{...old,loc:s.loc,L:0}),/修士/)
})

test('千形宗的问道之始只测灵，不预设山峰、录取或师承。封存、玩家消息保留原文与换行',()=>{
  const read=f=>JSON.parse(readFileSync(new URL('./cultivation-remake/data/'+f+'.json',import.meta.url)))
  const data={rawGraph:read('fanjie_graph'),npcCatalog:read('characters'),hanLore:read('lore_han')}
  const home=data.rawGraph.nodes.find(n=>isHome(n)&&n.name==='千形宗')
  const story=indexOf('问道之始'),prose=stories[story].text
  assert.equal(prose.split('\n').length,4)
  assert.doesNotMatch(prose,/峰|抢人|外门|内门|亲传/)
  assert.match(prose,/你的灵根资质开始显现。$/)
  for(const L of [0,1]){
    const s={...presetChoices(1),L,loc:home.id,story,prose}
    const copy=parseChoices({版本:choiceVersion,选择:s},[home])
    const built=buildOpening(data,copy)
    assert.equal(built.save.地点.节点名,home.name)
    assert.equal(built.save.地点.具体地点,'招生别院')
    assert.deepEqual(built.save.人物[s.name].身份,['求道者'])
    assert.ok(built.prompt.includes(prose))
  }
})

test('通用剧情跟随故乡节点，具体地点、开篇和身份与建档一致，无雪谷预设污染',()=>{
  const read=f=>JSON.parse(readFileSync(new URL('./cultivation-remake/data/'+f+'.json',import.meta.url)))
  const data={rawGraph:read('fanjie_graph'),npcCatalog:read('characters'),hanLore:read('lore_han')}
  const home=data.rawGraph.nodes.find(p=>isHome(p)&&p.domain==='锦州')
  for(const [story,a] of stories.entries()){
    if(!a.local)continue
    const s={...presetChoices(a.requires?.cultivator===false?2:1),story,prose:a.text,loc:home.id,spot:'自家后院'}
    if(a.requires?.races)s.race=a.requires.races[0]
    if(a.requires?.rooted===false)s.mortalRoot='无灵根'
    const {save,prose,prompt}=buildOpening(data,s)
    assert.deepEqual(storyStart(s),{id:home.id,spot:a.spot})
    assert.equal(prose,a.text)
    assert.ok(prompt.includes(a.text))
    assert.equal(save.地点.节点,home.id)
    assert.equal(save.地点.具体地点,a.spot)
    assert.equal(save.人物[s.name].故乡.具体地点,'自家后院')
    assert.deepEqual(save.人物[s.name].身份,a.roles)
    assert.equal(save.开局.雪谷同行,false)
    assert.deepEqual(save.presentNpcIds,[])
  }
})
