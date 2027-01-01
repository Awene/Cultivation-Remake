import { 取样 } from '../crafting/names.mjs'
import { 时间戳, 加时 } from '../growth/clock.mjs'
import { localRumors } from './lore.mjs'

const period=30*86400, lifetime=3

// 暗面的矛盾只用于选题。交给读者的都是有出处、可查证的说法，不复制种子、隐情或私人镜头。
const themes=[
  [/丹药|伤药|疗伤|药材|草药|药工/,'素材奇遇',[
    ['药渣生芽','有药童说，几家药铺倒掉的药渣一夜间都发了银芽。收药渣的老农还留着半篓，肯拿来换个说法。'],
    ['空匣求药','行脚郎中都在打听一种闻着有松烟味的伤药。据说第一只空匣还压在药铺柜下，匣底有半枚朱印。']
  ]],
  [/海运|船|舟|水运|航线|海贸|漕运|水师|驳运/,'航路异闻',[
    ['逆水灯','夜航的船工说，有一盏白灯总在逆流而上。两位老舵手各画了一张水路图，标出的却是同一处浅滩。'],
    ['无主货签','据说几家船行都收到了同一批货的提签，偏偏没有一艘船认领。替人写契的先生认得签上的旧字号。']
  ]],
  [/妖兽|海兽|猎修|兽群|皮货|兽潮/,'妖兽异动',[
    ['兽径绕行','山货贩子说，几拨兽群都绕开了一段老路。最早发现此事的猎户带回一截沾着蓝粉的树皮。'],
    ['夜半归铃','有猎户听见失踪多日的猎兽在夜里摇铃，循声去找只见一串深浅相同的爪印。拓下的印样在同行间传看。']
  ]],
  [/军粮|运粮|粮价|官粮|粮仓|粮账|催粮|税粮|缺粮/,'民间悬赏',[
    ['寻旧斗','粮商托人找一只有双重底的旧木斗，连破片也收。几个脚夫说粮袋上缝过一样的记号。'],
    ['走失的粮车','有车把式四处打听一辆断了半根车辕的粮车。传言车上最值钱的东西藏在补过三次的篷布里。']
  ]],
  [/矿|铁|甲械|军械|器修|锻|木料/,'坊市集会',[
    ['以锈换铁','送货的伙计说，有匠人愿拿新铁换旧器上剥下来的锈，唯独不要见过炉火的。试样摊就摆在修锅人的车旁。'],
    ['断刃会','几名散修相约只带断刃赴一场小集。据磨刀人说，其中两截残片隔着布袋也会相互应声。']
  ]],
  [/雪|冰|寒|风|雾|潮|灵气/,'灵气潮汐',[
    ['悬露','早起摆摊的人说，檐下露珠有时悬而不落，日出便散。卖茶人用空盏记下了几次异象的时辰。'],
    ['罗盘偏针','行商抱怨近日罗盘到黄昏就偏向同一边，修盘师傅却说旧铜针不受影响，正找人带两副盘子同去试一试。']
  ]],
  [/关|隘|谷|岭|崖|山路|古道/,'秘境传闻',[
    ['第七级石阶','挑夫说，山壁下那六级断阶沾了雨水便会多出一级。两个同行下过崖底，带回的石屑一黑一白。'],
    ['背风洞','据赶路的商队说，有个能避风的浅洞，隔夜再进却瞧不见底。领队在洞口留过一截染红的麻绳。']
  ]],
  [/盗|匪|逃|贼|走私|劫|关税/,'通缉逃犯',[
    ['两张告示','有脚夫说，两地拿同一幅画像悬赏，通缉的却是一老一少。替人揭榜的摊主手里有两份抄件。'],
    ['缺角牙牌','据商队的护卫说，近日有个偷换货箱的逃犯把牙牌落在了车上。领队想找认识牌背暗记的人，先问过再报官。']
  ]],
  [/商|市|宝|货|税|拍卖|遗物/,'宝物现世',[
    ['不熄灯芯','据旧货摊主说，有人拿一截烧不短的灯芯换走了半袋米。邻摊小贩却说那人袖里还藏着一把一模一样的。'],
    ['一匣旧钱','倒卖旧钱的商人说，有匣铜钱入夜会自己排成一幅山势图。买家只收其中一枚，托人去查它的铸年。']
  ]],
  [/古|经|寺|宗门|剑|修士|遗迹/,'古迹奇谭',[
    ['残碑合字','有游方拓工说，两张相隔甚远的残碑拓片竟能合成一行小字。抄书人手里流着几份副本，末句各不相同。'],
    ['纸上回声','旧书贩子收来一卷无字残页，据说迎着清晨第一声钟响就能听见有人诵读。已有两拨人去询问来历。']
  ]]
]
const common=[null,'市井见闻',[
  ['认印','有货郎带着一枚缺角的旧印挨家问来历。说书人声称在一张多年无人认领的寄单上见过相同的印记。'],
  ['三色路引','过路商贩说，近来有人拿三种颜色的路引换宿。几家客店对过账，路引上竟写着同一个人的名字。']
]]

function sources(world,anchor) {
  const regions=new Map()
  const match=topics=>themes.filter(([pattern])=>topics.some(t=>pattern.test(t)))
  for(const place of Object.values(world.lore.pack.nodes)){
    const node=world.graph.nodeById.get(place.id)
    if (!node?.domainId || node.hidden || place.hidden || !['城镇枢纽','势力宗门'].includes(place.template)) continue
    let matches=match(place.gm?.tension??[])
    if (!matches.length) matches=match(world.lore.resolveEffectiveEnv(place.id)?.tension??[])
    if (!regions.has(node.domainId)) regions.set(node.domainId,new Map())
    const deck=regions.get(node.domainId)
    for (const [,kind,items] of matches.length?matches:[common]){
      if(!deck.has(kind)) deck.set(kind,{kind,items,sites:[],order:取样([anchor,node.domainId,kind])()})
      deck.get(kind).sites.push({id:node.id,name:place.name})
    }
  }
  return Array.from(regions,([domain,deck])=>[domain,[...deck.values()].sort((a,b)=>a.order-b.order)])
}

function issue(anchor,slot,domainId,deck) {
  const id='rumor_'+domainId+'_'+slot
  const random=取样([时间戳(anchor),id,'市井传闻'])
  if (random()>=0.6) return
  // 按期号轮换题材和说法，不回放此前各年的抽取。
  const {kind,items,sites}=deck[(slot-1)%deck.length]
  const origin=sites[Math.floor(random()*sites.length)]
  const cycle=Math.floor((slot-1)/deck.length)
  const [title,body]=items[(cycle+Math.floor(取样([domainId,kind,时间戳(anchor)])()*items.length))%items.length]
  const roll=random()
  const far=roll>=0.97 && ['秘境传闻','宝物现世','古迹奇谭','灵气潮汐'].includes(kind)
  const spreadScope=roll<0.2?'本地':far?'全凡界':'本州'
  return {id,kind,title,text:origin.name+'·'+title+'。'+body,originName:origin.name,
    originNodeId:origin.id,domainId,spreadScope,status:'流传中',heardByPlayer:false,
    published:加时(anchor,slot*period),expires:加时(anchor,(slot+lifetime)*period)}
}

// 按本分支已过的游戏时间推算。最多展开最近三期，闭关千年不积压消息。
export function advanceRumors(save,from,world) {
  const now=时间戳(save.时间),before=时间戳(from)
  if (now<=before || save.地点.世界!=='凡界') return
  const pool=save.传闻??={起点:{...from},条目:[]}
  const start=时间戳(pool.起点)
  const end=Math.floor((now-start)/period)
  const first=Math.max(1,end-lifetime+1,Math.floor((before-start)/period)+1)
  if (first>end) return
  const entries=pool.条目.filter(r=>时间戳(r.expires)>now)
  const regions=sources(world,start)
  for(let i=first;i<=end;i++){
    for(const [domain,deck] of regions){
      const r=issue(pool.起点,i,domain,deck)
      if (r && !entries.some(x=>x.id===r.id)) entries.push(r)
    }
  }
  pool.条目=entries.sort((a,b)=>时间戳(b.published)-时间戳(a.published))
}

export function localNews(save,world) {
  if(save.地点.世界!=='凡界' || !save.传闻) return []
  const node=world.graph.nodeById.get(save.地点.节点)
  return localRumors(node,liveEntries(save))
}

function liveEntries(save) {
  const now=时间戳(save.时间)
  return (save.传闻?.条目??[]).filter(r=>时间戳(r.published)<=now && now<时间戳(r.expires) && r.status==='流传中')
}

export function newsContext(current,known) {
  return [
    ...(current.length ? ['当地传闻，流传后可由知情者提起，真伪待查。',
      ...current.map(r=>r.published.年+'年'+r.published.月+'月'+r.published.日+'日 · '+r.spreadScope+' · '+r.text)] : []),
    ...known.map(r=>'主角已听说，真伪待查。'+r.text)
  ]
}

export const rumorSchema={
  type:'array',description:'可省略。主角确在主线听到传闻或亲自查清时才核对。楼末的读者面板不算。',items:{
    type:'object',additionalProperties:false,required:['id','status','quote'],properties:{
      id:{type:'string'},status:{type:'string',enum:['听闻','解决']},
      quote:{type:'string',description:'主线正文中证明主角获知或查清此事的连续原句。'}
    }
  }
}

// 规划只看仍然有效的已听闻索引，决定本轮追查哪些旧闻。
export function knownNews(save) {
  return liveEntries(save).filter(r=>r.heardByPlayer)
}

export function rumorInstructions(news) {
  if(!news.length) return []
  return ['## 可选传闻核对','仅当主线正文明确写出主角听闻、读到消息或查清原委，才填 rumorReviews 并附原句。未核实真伪只算听闻。楼末读者面板不入主角记忆，不建任务、不改世界事实。',
    ...news.map(r=>r.id+' '+(r.heardByPlayer?'已听闻 ':'')+r.text)]
}

export function settleRumors(save,from,news,prose,reviews=[]) {
  if(!Array.isArray(reviews)) throw Error('rumorReviews 必须是数组')
  const seen=new Set()
  for(const v of reviews){
    const r=save.传闻?.条目.find(x=>x.id===v?.id)
    if(!r || !news.some(x=>x.id===r.id) || seen.has(r.id) || !['听闻','解决'].includes(v.status) ||
      (r.heardByPlayer && v.status==='听闻') ||
      Object.keys(v).some(k=>!['id','status','quote'].includes(k)) || typeof v.quote!=='string' ||
      v.quote.trim().length<4 || v.quote.length>300 || /[<>]/.test(v.quote) || !prose.includes(v.quote.trim()))
      throw Error('请核对传闻编号、状态和主角听闻或查清此事的主线原句')
    seen.add(r.id)
  }
  for (const v of reviews) {
    const row=save.传闻.条目.find(x=>x.id===v.id)
    row.heardByPlayer=true
    if(v.status==='解决') row.status='已解决'
  }
  // 仅在新一期到达时选一条，旧消息不排队。面板只存读者可见内容，不写入正文和记忆。
  if(save.战况 || save.在途) return
  const fresh=news.find(r=>!r.heardByPlayer && !seen.has(r.id) && 时间戳(r.published)>时间戳(from))
  if(fresh) return {type:'rumor',title:fresh.title,origin:fresh.originName,kind:fresh.kind,scope:fresh.spreadScope,text:fresh.text,published:fresh.published}
}
