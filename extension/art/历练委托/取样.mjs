// 在仓库根运行 node extension/art/历练委托/取样.mjs。仅构造本地候选，不读取或发送聊天。
import assert from 'node:assert/strict'
import {readFileSync,writeFileSync} from 'node:fs'
import {createPlanDTurnSession} from '../../../extension/cultivation-remake/src/slice-session.mjs'
import {生成定义} from '../../../extension/cultivation-remake/lib/inventory/generate.mjs'

const load=name=>JSON.parse(readFileSync(new URL('../../../extension/cultivation-remake/data/'+name+'.json',import.meta.url),'utf8'))
const data={rawGraph:load('fanjie_graph'),loreDomains:load('lore_domains'),hanLore:load('lore_han'),hanPreset:load('preset_han')}
const session=previousStat=>createPlanDTurnSession(data,{previousStat,playerInput:'办理委托'})
const state=s=>s.exportRecoveryDraft().stagedSave
const fresh=()=>state(session())
const avatar='../雪谷三式/画稿/韩映雪.png'
const nodeId='loc_fj_04_001'
const deadline={年:7217,月:12,日:8,时辰:'酉时'}
const accept=(title,terms,npcName)=>({op:'接取',title,terms,...(npcName&&{npcName})})
const progress=(title,progress)=>({op:'推进',title,progress})
const reach=(title,progress)=>({op:'达成',title,progress})
const pay=(title,npcName)=>({op:'交付',title,...(npcName&&{npcName})})

// 试阅档预置交物。交差时仍由正式工具核对数量并扣除。
function supply(save,spec,quantity=1){
  const id=生成定义(save,spec)
  const bag=save.人物.沈青舟.持有.物品
  bag[id]=(bag[id]??0)+quantity
  return {kind:'物品',id,quantity}
}
function call(s,tool,args){
  const result=s.execPlannerTool(tool,args)
  assert.equal(result.accepted,true,result.error||JSON.stringify(result.errors))
  return result
}

// 同一组 actions 同楼执行，返回下一楼使用的候选存档。图样和原约仅从该步现场补取。
function floor(save,actions,elapsedSeconds=0){
  const s=session(save),rows=[]
  for(const [i,args] of actions.entries()){
    const before=state(s)
    const {panelId,result}=call(s,'manage_quest',{step:i+1,...args})
    const after=state(s),title=args.title
    const q=after.历练?.[title]??before.历练[title]
    const art=[]
    for(const [role,list] of [['submit',q.交物],['reward',q.奖品]]){
      for(const x of list??[]){
        const def=after.物品库[x.物品ID]??before.物品库[x.物品ID]
        assert.equal(def.名称,x.名称)
        const {名称,类型,子类,形式,大境界,品质,五行,五行精华,制造加成,描述}=def
        art.push({role,name:名称,kind:x.类别,qty:x.数量,def:{名称,类型,子类,形式,大境界,品质,五行,五行精华,制造加成,描述}})
      }
    }
    const terms={title,status:result.委托.状态,issuer:q.委托方,goal:q.目标,progress:args.progress??q.进展??'',
      delivery:q.交付,deadline:result.委托.明细.find(v=>v.startsWith('期限 · '))?.slice(5)??'',
      currency:q.灵石??0,favor:q.剧情回报??''}
    if(args.op==='交付')assert.equal(after.人物.沈青舟.持有.灵石-before.人物.沈青舟.持有.灵石,terms.currency)
    rows.push({panelId,op:args.op,terms,art,...(q.人物ID&&q.委托方==='韩映雪'&&{avatar})})
  }
  call(s,'submit_plan_handoff',{elapsedSeconds,scene:{},stopAt:'这一桩委托已有了下文。',
    beats:rows.length?rows.map(({panelId,terms},i)=>({order:i+1,panelId,summary:terms.title+' · '+terms.status})):
      [{order:1,panelId:'',summary:'山门前的日影又移了一寸。'}]})
  s.buildSettlementUserMessage('山道又静了下来。')
  const r=s.execSettlementTool('submit_settlement',{verdict:'OK'})
  assert.equal(r.accepted,true,JSON.stringify(r.errors))
  const {finalSave,panels}=s.getCommitCandidate()
  const events=rows.map(({panelId,...event})=>{
    const panel=panels[panelId]
    assert.equal(panel.type,'quest')
    assert.equal(panel.data.标题,'历练 · '+event.terms.title+' · '+event.terms.status)
    return {...event,panel,placement:'body'}
  })
  return {save:finalSave,events,end:panels.end}
}

// 一条长线可逐楼试阅，单步样例可省去中间楼层。
function story(save,steps){
  const events=[]
  for(const [i,action] of steps.entries()){
    const turn=floor(save,[action],i<steps.length-1?1800:0)
    events.push(turn.events[0])
    save=turn.save
  }
  return events
}
const pair=events=>[events[0],events.at(-1)]
const samples=[]
function add(id,label,description,events){samples.push({id,label,description,events})}

function bridge(save){
  const title='雪谷断桥'
  const rubbing=supply(save,{form:'杂物',name:'冰纹拓片',description:'桥南石墩上逆生的冰纹，浓墨拓在一张桑皮纸上。'})
  return [accept(title,{organization:'飞雪剑脉',goal:'查清雪谷山道断桥的缘由，拓下桥墩上的冰纹。',
    delivery:'回剑麓外山，向值守弟子呈交拓片，禀明断桥缘由。',nodeId,deadline,
    submit:[rubbing],currency:100,rewards:[
      {form:'装备',name:'归雪剑',realm:'筑基',quality:'玄',subtype:'刀剑',element:'水'},
      {form:'丹药',name:'复元丹',realm:'筑基',quality:'玄',element:'木',keywords:['回血'],quantity:2}
    ]}),
    progress(title,'桥南石墩的冰纹逆水而生，最深的一道藏在桥底。'),
    reach(title,'谷底的冰层崩裂，掀断了石桥。桥南冰纹已拓在纸上。'),
    pay(title)]
}
function letter(save){
  const title='雪中寄书',npc='韩映雪'
  save.presentNpcIds=[save.人物[npc].人物ID]
  const item=supply(save,{form:'杂物',name:'旧驿家书',description:'一封薄薄的家书，信口的梅花火漆还完好。'})
  return [accept(title,{goal:'去雪岭旧驿取回一封钤着梅花印的家书，切勿拆封。',
    delivery:'回到剑麓外山，将家书亲手交还韩映雪。',nodeId,submit:[item],currency:40},npc),
    reach(title,'家书已从旧驿取回，封上的梅花印完好无损。'),pay(title,npc)]
}
function herbs(save){
  const title='十二峰开炉'
  const names=['赤霞芝','冰魄莲','地脉参','青萝藤','金灯草','丹砂果','玉髓花','黄精根','春生蕊','银叶兰','焰心藤','寒潭雪蕊']
  const submit=names.map((name,i)=>supply(save,{form:'素材',name,realm:'筑基',quality:['黄','玄','地'][i%3],
    element:'火水土木金'[i%5]},[6,12,24,36,48,60,72,84,96,108,216,360][i]))
  const rewards=[
    ['斩霜剑','刀剑','水','地'],['碧梧琴','乐器','木','玄'],['玄火炉心戒','戒指','火','玄'],
    ['金羽扇','扇类','金','地'],['镇岳盾','盾牌','土','玄'],['云河法衣','法衣','水','地'],
    ['合欢佩','佩饰','木','玄'],['朱雀长弓','射器','火','地'],['琅玕镯','手饰','金','玄']
  ].map(([name,subtype,element,quality])=>({form:'装备',realm:'筑基',name,subtype,element,quality}))
  rewards.push({form:'丹药',name:'养元丹',realm:'筑基',quality:'玄',element:'木',keywords:['回血'],quantity:36},
    {form:'灵酒',name:'千山醉',realm:'筑基',quality:'地',element:'水',quantity:12},
    {form:'符箓',name:'金光护身符',realm:'筑基',quality:'玄',element:'金',keywords:['护盾'],quantity:128})
  return [accept(title,{organization:'天玄剑宗丹房',goal:'替十二峰备齐春炉所需的十二味药材，每味分匣封好。',
    delivery:'交至剑麓外山丹房，由执事逐匣验收。',nodeId,submit,rewards,currency:12800,deadline}),
    reach(title,'十二味药材均已装匣，所缺的最后一味寒潭雪蕊也已补足。'),pay(title)]
}
{
  const save=fresh()
  add('bridge','雪谷断桥','从接契到交差，沿同一份原约查看四次回执。',story(save,bridge(save)))
}
{
  const save=fresh()
  add('private','私人委托','韩映雪本人在场，交差时家书与灵石在两人之间转手。',pair(story(save,letter(save))))
}
{
  const save=fresh()
  const events=pair(story(save,herbs(save)))
  assert.ok(events.every(e=>e.art.length===24))
  add('many','十二峰开炉','交物十二项，奖品十二项，均达到单份委托的条目上限，另付灵石。',events)
}
{
  const title='长夜岭旧道失踪的七辆药车与山神庙下的无名行旅'
  const offer=accept(title,{organization:'辰州行药同盟北路分号',
    goal:'沿旧道查清七辆药车失踪的先后，逐一核对车辙、货签和沿途驿站的换马簿。山神庙下还住着几名不肯留名的行旅，请问明他们从何处来，有无伤病，切莫将无辜的过路人当成劫匪。',
    delivery:'回到剑麓外山，在北路分号的药棚当面向老掌柜逐一说明药车去向。遇有不能开口作证的伤者，记下安置之处即可。若需封存口供，请将证人与车队的名册分开递交。',
    favor:'老掌柜答应亲自引见走过长夜岭旧道的末代领队，并准许借阅药行三十年来的行路簿、失物簿和历次改道留下的手绘舆图。若有意随队南下，还可在明年开春时为你留一匹驮马。',deadline})
  add('long','长篇委托','长题名、目标、交付条件、剧情回报与进展，逐项保留原文。',story(fresh(),[offer,
    progress(title,'换马簿上只记了六辆车，第七辆的货签却钉在山神庙后门。守庙人记得那夜有人借了整整一瓮热水，天亮才来还瓮。留宿的行旅中有两名车夫受伤，已托往来药师照看，待雪停再去查北坡岔道。')]))
}
const book=accept('失落的剑谱',{organization:'藏书楼',goal:'找回雪谷废庐中遗落的剑谱残卷。',delivery:'将原卷交还守阁弟子。',currency:80})
const vigil=accept('风雪守夜',{organization:'巡山堂',goal:'在山口值守一夜，记下进山人数。',delivery:'天明后将人数报给巡山弟子。',currency:15})
{
  const save=fresh()
  const b=bridge(save),l=letter(save),h=herbs(save)
  const start=floor(save,[b[0],l[0],h[0],book,vigil])
  const ready=floor(start.save,[l[1],reach(book.title,'残卷已在废庐的夹墙中找到。')])
  const extra=accept('新守火符',{organization:'丹房',goal:'为丹房更换炉前守火符。',delivery:'请值炉弟子验看。',currency:25})
  const turn=floor(ready.save,[b[1],h[1],extra,l[2],pay(book.title)])
  for(const e of turn.events)if(e.op==='交付')e.placement='end'
  add('together','同楼五事','同一楼有三处正文事件，最后两笔交付并入楼末账单。',turn.events)
}
{
  const first=floor(fresh(),[book,vigil])
  const turn=floor(first.save,[{op:'失败',title:book.title,progress:'废庐在雷火中烧尽，夹墙里只余一角焦黑的书皮，剑谱已毁。'},
    {op:'放弃',title:vigil.title}])
  assert.equal(turn.save.委托结案[book.title],'失败')
  assert.ok(!Object.hasOwn(turn.save.委托结案,vigil.title))
  add('fail','委托失败','失败原因随本次进展保留，未发奖。',[turn.events[0]])
  add('abandon','主动放弃','玩家主动辞去守夜差事，未发奖，也不留结案记录。',[turn.events[1]])
}
{
  const title='山门候使'
  const offer=accept(title,{organization:'知客堂',goal:'在山门迎候东岭来使。',delivery:'迎使后向知客堂复命。',
    deadline:{年:7217,月:12,日:6,时辰:'申时'},currency:30})
  const start=floor(fresh(),[offer])
  const turn=floor(start.save,[],600)
  assert.equal(turn.save.委托结案[title],'逾期')
  assert.ok(turn.end.data.变化.some(x=>x.includes(title+'」逾期')))
  add('expired','委托逾期','申时已过，楼末落点提示逾期。',[{op:'逾期',placement:'end',art:[],panel:turn.end,
    terms:{...start.events[0].terms,status:'逾期'}}])
}
{
  const offer=accept('古碑残字',{organization:'藏书楼',goal:'拓下谷口古碑背面的三行残字。',
    delivery:'把拓本送到山门，交由守阁弟子辨认。',favor:'由守阁弟子引荐，得见藏书楼守阁人。'})
  const events=pair(story(fresh(),[offer,reach(offer.title,'拓本已晾干，三行旧字均可辨认。'),pay(offer.title)]))
  assert.ok(events.every(e=>e.terms.currency===0&&!e.art.length))
  add('favor','一诺为酬','仅有引荐之约，交差时没有钱物收支。',events)
}

const output='// 运行 取样.mjs 生成。panel 取自本地候选，terms、art 和头像为当次试阅补充。\nwindow.QuestSamples='+JSON.stringify(samples,null,2)+'\n'
writeFileSync(new URL('./样例.js',import.meta.url),output)
console.log(samples.map(x=>x.id+' '+x.events.map(e=>e.op).join(' / ')).join('\n'))
