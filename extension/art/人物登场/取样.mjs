// 在本目录运行 node 取样.mjs 刷新试阅所用的公开样本与画稿位置。
import {createPlanDTurnSession} from '../../../extension/cultivation-remake/src/slice-session.mjs'
import {snowProfiles} from '../山河人物志/生成人物档案.mjs'
import {readFileSync,writeFileSync} from 'node:fs'
import {runInNewContext} from 'node:vm'
const read=f=>readFileSync(new URL(f,import.meta.url),'utf8')
const source=['../../extension/cultivation-remake/ui/private-profile','人物卷/样本','山河人物志/功法试样','山河人物志/装备试样','山河人物志/持有试样','山河人物志/人物试样','山河人物志/雪谷'].map(x=>read('../'+x+'.js')).join('\n;\n')
const {portraits,shadow,actors,art}=runInNewContext(source+';({portraits:valley.portraits,shadow:valley.shadow({}),actors:npcSample.main,art:folio.art})')
const ids=['zhou','xu','ji','han']
const actor=id=>actors.find(p=>p.id===id)
const illustration=Object.fromEntries(ids.map(id=>[id,portraits[id]]))
const themeArt={icons:{day:art.icons.day,night:art.icons.night},brush:art.brush}
const index=read('../../../doc/变量/正文面板与MVU取数索引.md')
const example=n=>JSON.parse(index.split(`<a id="p0${n}"></a>`)[1].split('```json')[1].split('```')[0])

// 复用同楼两个位置的真实引擎回执。只在离线会话中生成样例。
function apprenticeship(){
  const load=n=>JSON.parse(read('../../../extension/cultivation-remake/data/'+n+'.json'))
  const s=createPlanDTurnSession({rawGraph:load('fanjie_graph'),loreDomains:load('lore_domains'),
    hanPreset:load('preset_han'),hanLore:load('lore_han'),npcCatalog:load('characters')})
  const {id}=s.execPlannerTool('prepare_character',{create:{姓名:'林小满',L:1}}).result
  const plan=s.execPlannerTool('submit_plan_handoff',{elapsedSeconds:0,scene:{presentNpcIds:[id]},
    refs:{characters:[{id,fields:[]}]},stopAt:'等待回应',beats:[{order:1,summary:'药铺内交谈。'}],
    promotions:[{id,target:'核心人物',source:'本轮',evidence:'拜师礼成'}]})
  if(!plan.accepted)throw Error(plan.error)
  const block=(n,body)=>`<character_profile id="${id}" panelId="${n}">${body}</character_profile>`
  const first='林小满进屋，挨个掀开药罐的盖子，露出左眉一道浅疤。'
  const next='你接了林小满的拜师茶。茶盏还没放下，他已跪得笔直。“师父，我想学医，往后也好悬壶济世。”'
  s.buildSettlementUserMessage(first+block(1,'<appearance>左眉有一道浅疤</appearance><identity>药童</identity>')+
    next+block(2,'<habit>抓好一副药，总要先煎甘草。</habit><aspiration>悬壶济世。</aspiration>'))
  const result=s.execSettlementTool('submit_settlement',{verdict:'OK',appearanceReviews:[{id,quote:'林小满进屋'}],
    promotionReviews:[{id,quote:'你接了林小满的拜师茶'}]})
  if(!result.accepted)throw Error(result.error)
  const {panels,finalSave}=s.getCommitCandidate()
  return {story:[first,{panel:panels[1]},next,{panel:panels[2]}],finalSave}
}

// 这些是试阅情境。只抽取打算在该段文字里公开的字段，插画单独指定。
const scene=(id,picture,extra={},grade=actor(picture).importance)=>{
  const p=actor(picture)
  return {picture,panel:{id:String(id),type:'character',grade,data:{称呼:p.name,可见身份:p.title,
    外貌:p.appearance,着装:p.clothes,...extra}}}
}
const xu=actor('xu').publicFacts, ji=actor('ji').publicFacts
const han=snowProfiles().补录.公开档案
export const apprentice=apprenticeship()
export {source}
const examples={
  first:[
    '山门才开了一线，便有个年轻弟子探出头来。“我叫周砚，今日轮到我带路。”',
    scene(1,'zhou'),
    '行至药庐，廊下有人敲了敲药碗。“周砚，你又往我的药里搁了几块糖？”',
    scene(2,'xu',{行事习惯:xu.行事习惯,眼前所求:'请你趁药还温着，送一碗去问剑崖。'}),
    '崖上那人搁下药碗，随手折了枝松。“纪临川。听说你会回澜剑，劳驾，往这里刺。”',
    scene(3,'ji',{身世片段:ji.身世片段,行事习惯:ji.行事习惯,眼前所求:'想亲眼见识你的回澜剑式。',价值取舍:'“剑招好不好，得看它能不能救下身后的人。”'}),
    '松针上还挂着雪。他把松枝平平一递，枝头正抵着你的剑尖。'
  ],
  compare:[
    '“飞雪脉的韩映雪。”她在石阶上坐下，晃了晃靴尖，“若听见极北寒铁髓的消息，记得来听雪台找我。”',
    scene(1,'han',{},'普通人物'),
    scene(1,'han',{行事习惯:han.行事习惯,眼前所求:han.眼前所求},'重要人物'),
    scene(1,'han',{行事习惯:han.行事习惯,眼前所求:han.眼前所求,近期打算:'等东线雪停，便动身去巡冰崖。'},'核心人物')
  ],
  name:['风从帘后送来两个字。“乘风。”', {panel:{id:'1',type:'character',grade:'核心人物',data:{称呼:'乘风'}}},'你还想再问，帘子已经落下。'],
  smith:['炉门一开，满室铜光。公输绫拿锤柄敲敲桌上的断齿轮，示意你凑近些看。',{panel:example(6)}],
  meet:['昨夜路过药铺时，你曾见过一个在门口扫雪的孩子。','今日你才踏上台阶，那小药童便放下扫帚，迎上来接你的药筐。',{panel:example(7)}],
  master:apprentice.story,
  add:['林小满将甘草单搁到一边，说起当年立下的志向。',{panel:example(8)}],
  back:['石台上横着一截新折的松枝。纪临川已等了许久，见你回来，只问了一声。“还用上次那一剑？”',
    {picture:'ji',panel:{...scene(1,'ji',ji).panel,kind:'return'}},'你把行囊搁在石阶下，拔剑出鞘。'],
  old:['上次分别时还要踮着脚抓药的林小满，如今已能伸手够着最高那格药斗了。',{panel:example(9)}]
}
const json=x=>JSON.stringify(x,null,2)
if(import.meta.main)writeFileSync(new URL('样例.js',import.meta.url),
  `// 由取样.mjs 生成。画像按试阅片段指定，面板编号不作人物标识。\nconst folio={art:${json(themeArt)}}\n`+
  `const valley={portraits:${json(illustration)},shadow:()=>(${json(shadow)})}\nconst encounters=${json(examples)}\n`)
