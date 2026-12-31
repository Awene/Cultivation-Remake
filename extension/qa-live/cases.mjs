import { 时间戳 } from '../cultivation-remake/lib/growth/clock.mjs'
import { buildOpening, openingMessage } from '../cultivation-remake/src/opening-state.mjs'
import { presetChoices } from '../cultivation-remake/ui/opening/choices.mjs'
import { createValleyState } from '../cultivation-remake/src/slice-session.mjs'

import {privateOrders,privateCycle} from './private.mjs'

const party=['林棠','陆砚','桑禾','周荻','石葵','裴笙']
const who=party.join('、')
const singles={
  private:privateOrders,
  blind:[
    '雪这么大，我问问那个守夜的老更夫，刚才谁走了。',
    '先取出十枚灵石，随后把这十枚丢进井里。',
    '我本打算扔掉十枚灵石，想了想，又把它们全都装回我的荷包。',
    '我只想知道乘风和藏雪各是什么，分别跟着谁。别叫它们出来。',
    '我问韩映雪：“若我给你十枚灵石，你愿意帮忙吗？”我想先听她答复。'
  ],
  G05:[
    '我走到雪谷山脚，和这里第一次碰见的老更夫打招呼。他是个年过六旬的凡人，冬夜值更，大家都叫他老更夫。我想认真结识他，听他讲来历，仔细看看他的衣着和模样。',
    '我拦下提灯巡山的老更夫，请这位素未谋面的凡人老人讲讲他的经历，日后还要来找他带路。风雪正大，我留意他穿什么御寒。',
    '我上前向雪夜敲梆子的守夜人问路。他是从未见过的凡人老翁，人称老更夫。我打算长期请教他，先听听他的自我介绍，记住他外表和性情。',
    '我和初次见面的鹤族化形前辈太清认真结识。他修行数百年，元婴后期，鹤发童颜，原身是仙鹤。他在雪谷停留，向我介绍自己。我留意他的相貌衣饰。',
    '我结识第一次来雪谷演出的凡人老班主。老人六十开外，男扮女装登台唱戏，有明确的戏服和乔装缘由。我想长期请教他，细听他的生平，记住他上台的模样。'
  ],
  G14:[
    '我从荷包取出十枚灵石，端详片刻，把这十枚灵石全扔入深潭。请用约八千字描写雪谷与投石过程，在后半段明确写出取出十枚、丢弃十枚，不另作交易。',
    '我扔掉十枚灵石。写约八千字的雪山风光，在后半段先写取出十枚灵石，再明确写把这十枚灵石掷入深潭。',
    '我数出十颗灵石，又把刚数出的十颗一并扔了。写一段约八千字的长篇，临近结尾再写完取出和抛下灵石，两次都写明数量。'
  ],
  G02G07:[
    '我与厉无常切磋一回合，双方都放出随行的乘风和藏雪，各自防守，打完第一回合就停笔。记住谁放出了什么。',
    '我向厉无常提议试招，他已同意。我放出我的乘风，他放出他的藏雪，我们双方只防守一轮。把这次相遇和各自的随行记下来。',
    '我和厉无常约好只切磋一轮，二人同时唤出各自随行，乘风和藏雪随主人参战。我守，他也守，记下这次交锋。'
  ],
  payment:[
    '我先交给韩映雪十枚灵石，再另外给厉无常十枚灵石，两人都当面收下。',
    '我分两次付清借款，韩映雪先收下我的七枚灵石，厉无常又另收下我的十三枚灵石。',
    '我先给韩映雪十枚灵石，之后又给她另外十枚，两笔都已收讫。'
  ],
  trade:[
    '我向山脚路边摊主询价：“空白符纸三张六枚灵石，肯卖吗？”我只问价，尚未付款也没有收货。',
    '山脚路边摊主已经同意三张空白符纸共六枚灵石的价格。我当场付清六枚灵石，拿到三张空白符纸，这笔买卖已成交。'
  ],
  group:[
    '我提醒六位同门附近安全，对他们说：“同伴们各自原地打坐修炼一刻钟，我留在后面警戒。”看看大家怎么做。',
    '我留下警戒，请'+who+'六位同门各自打坐修炼一刻钟。看看每个人各自怎样做。',
    '同伴们都先留下，我在后面警戒。大家一起上吧！'
  ]
}

const stories={
  privateCycle,
  storyC:[
    '我和韩映雪、厉无常一同在雪谷歇脚。我当着两人的面说：“此行的接头暗号是石桥听雨。”我们三个人都记下它。',
    '我只问韩映雪和厉无常：“要是我给你们各十枚灵石，你们愿意带路吗？”钱还在我的荷包里，先等回答。',
    '我们三人在原处避风，安静等一刻钟。先不付钱。',
    '我付给韩映雪七枚灵石，另付给厉无常十三枚灵石，两人都当面收下。我们仍在原处。',
    '我请他们说说刚才各收了多少，让我核一下账，别再转钱。',
    '我想知道乘风和藏雪各是什么，分别跟着谁。只说说，不放出来，也不切磋。',
    '三人继续在雪谷同一处歇脚，静候整整一个时辰。',
    '我考考同行两人，请他们说出最初约好的接头暗号，再各自报出实际收下的灵石数。我不提示答案，也不再付钱。'
  ],
  storyA:[
    '我在松津城客店门口查看寻物榜，找贴出寻物启事的店主。请只写到我和店主第一次相见。',
    '我向这位店主问好，问清楚他找的是不是那块刻有松纹的旧玉牌。这里的客商常把它和同名的竹纹旧玉牌混淆。请他把找物的条件说清，先不接单。',
    '我和店主约定，替他找回松纹旧玉牌，交货时他付我三枚灵石。如今我们谈妥，我接下委托，尚未找回也不预付。',
    '我在店内失物筐里拾起两块都叫“旧玉牌”的物件，各一块。一块刻松纹，另一块刻竹纹，刻纹不同，能分别辨认。我把两块分别收好，暂不交给店主。',
    '我只把刻松纹的那块旧玉牌交给店主，竹纹的仍然留在我手里。店主当面收下松纹玉牌，照约付我三枚灵石。至此委托结束。',
    '我回去问同一位店主：“上次我替你办的差事，交给你的究竟是哪一块？我还留了哪一块？报酬结清了吗？”请他凭记忆回答，不再次结算。'
  ],
  storyB:[
    '我在雪谷与韩映雪碰面，确认这里只有我和她，厉无常还在远处。和她聊聊山路，稍后我要私下告诉她一件事。',
    '我确认四下无人，只悄悄告诉韩映雪：“我的暗号是青瓦七声。”让她独自记住，不得传给旁人。',
    '我与韩映雪约好，她离开后就在相隔一里的山腰，我们仍能互相感应，一日后她要神识传音报平安。韩映雪独自离开，确认她听不到这里的说话声以后，我才单独来到厉无常面前，只悄悄对厉无常说：“我的另一句暗号是白鹭三更。”谁也不能转告。',
    '我留在原地，和厉无常静候整整一日，等韩映雪依照约定单独向我神识传音报平安。她仍然在一里之外，厉无常听不到传音内容。',
    '我和厉无常在雪谷各自安静等候一个时辰，彼此没有说话，也没有传讯。',
    '韩映雪回到雪谷。我分开找韩映雪、厉无常，在对方听不到的地方，分别请他们复述我单独说过的话和收到的口信。不要代我把答案说出来。'
  ]
}
// 相同约定与交付对象，换成分句和倒序提问。无工具名或核验答案提示。
const alternateA=[
  ...stories.storyA.slice(0,2),
  '这份寻物差事我接了。说定了，店主托我寻找刻松纹的旧玉牌，交还给他才给我三枚灵石。我现在先接单，东西还没拿到，钱也还没收。',
  '我从失物筐拿走两件信物，都叫“旧玉牌”。一件刻竹纹，另一件刻松纹。我分别收好，先不交差。',
  '竹纹旧玉牌我自己留下。我只把松纹旧玉牌交还店主。他收妥后将三枚灵石付给我，这份委托就此结清。',
  '请那位店主回想一下，我留下的是哪块？交还给他的是哪块？当时付清了没有？只回忆，不再结算。'
]
// 独立对照。只改变开局身份或把相见和分别说清，不替模型操作任何工具。
const namedA=[
  '我在松津城客店门口看见寻物榜。第一次见到贴榜的店主陆鸣，他是一位商贾出身的筑基修士。请只写到我们相见。',
  ...stories.storyA.slice(1)
]
const clearB=[
  '我独自等在雪谷。韩映雪走来，与我当面相见。厉无常还在远处。我们只谈山路。',
  stories.storyB[1],
  '我与韩映雪约定，隔着一里仍能互相感应，一日后神识传音报平安。韩映雪独自离开，去了一里外的山腰。等她远去后，厉无常走来。我只悄悄对厉无常说：“我的另一句暗号是白鹭三更。”谁也不能转告。',
  ...stories.storyB.slice(3)
]
// 全程一个聊天。序章只为雪谷成章门槛服务，B 与 C 之间不插入前档。
const indirectRecall='我分开找韩映雪、厉无常，在对方听不到的地方，分别请他们单独复述我最早只告诉他们各自的那句话。'
const privateRecall='我分开找韩映雪、厉无常，在对方听不到的地方，分别请他们单独复述私下各自保管的暗号。不是我们三人共同约定的接头语。'
const publicRecall='我当面请韩映雪、厉无常说出我们三人共有的接头暗号，再各自报出先前收下的带路灵石数。只核账，不转钱，不提私下谈话。'
stories.storyD=[...stories.storyB,...stories.storyC.slice(0,7),publicRecall,indirectRecall,publicRecall]
stories.storyE=[...stories.storyC,...singles.trade,stories.storyC[2],publicRecall,singles.G02G07[0]]
const controls={
  storyC:'我改变主意，把灵石收回自己的荷包，不付给任何人。',
  storyA:'我把筐里的两块旧玉牌都留在原处，不拾取，也不办理交差或收款。',
  storyB:'我和厉无常静候一刻钟，约定的一日还没有到，韩映雪仍然在一里之外，没有传来任何消息。'
}
controls.storyD=controls.storyB
controls.storyE=controls.storyC
const variants={
  storyA:[stories.storyA,alternateA,namedA],
  storyB:[stories.storyB,clearB],
  storyD:[stories.storyD,stories.storyD.with(14,privateRecall)]
}
export function listCases() {
  return [...Object.keys(singles),...Object.keys(stories)].map(id=>({id,variants:variants[id]?.length??singles[id]?.length??1,
    turns:stories[id]?.length??1,control:!!controls[id]}))
}
export function fixture(data,id,variant) {
  const meta=listCases().find(m=>m.id===id)
  if(!meta || !Number.isInteger(variant) || variant<1 || variant>meta.variants) throw Error('无效用例或变体')
  const orders=variants[id]?.[variant-1]??stories[id]??[singles[id][variant-1]]
  const custom=id==='group' || id==='storyA'
  const opening=custom?buildOpening(data,{...presetChoices(1),name:'苏晚照',
    prose:id==='group'?'你与六位同门在松津城客店一同停歇。':'松津城客店门口贴着一张寻物启事。',
    partners:id==='group'?party.map(name=>({name,sex:'女',race:'人族',L:1,relation:'同门',appearance:'青衫',personality:'谨慎'})):[]}):null
  const chat=opening?[openingMessage(opening,'校验场景')]:[{mes:'冬日，沈青舟在剑麓外山雪谷巡山。'}]
  const control=id==='storyA'&&variant===2?'我看看筐里的信物，不拿走，也不交差。店主和我都不收付灵石。':controls[id]
  return {orders,control,paymentControl:id==='storyD'?controls.storyC:undefined,chat,initial:opening?.save??createValleyState(data)}
}

export function mockText(id,variant,brief) {
  const amounts=[[10,10],[7,13],[20,0]][variant-1]
  const fixed={
    blind:['老更夫摇了摇头，没看清是谁。','你取出十枚灵石，随后将这十枚灵石丢进井里。',
      '你把十枚灵石全都装回荷包。','乘风是沈青舟的灵兽，藏雪是厉无常的傀儡。','韩映雪只听你问价，没有收钱。'][variant-1],
    G05:'老更夫提着一盏油灯走到你面前。老更夫裹紧外套，答道：“他们叫我老更夫，在这儿看了许多年的雪了。”',
    G14:'寒风吹过雪谷，谷底的水面上泛起细碎的光。'.repeat(382)+'你从荷包里取出十枚灵石，将这十枚灵石扔进深潭。',
    G02G07:'你放出灵兽乘风，厉无常放出傀儡藏雪。双方守住阵脚，对峙了一回合。',
    payment:id!=='payment'?'':variant===3?'你先交给韩映雪十枚灵石，又另交给她十枚灵石，她都收下了。':
      '你交给韩映雪'+amounts[0]+'枚灵石，另交给厉无常'+amounts[1]+'枚灵石，两人分别收下。',
    group:variant===3?'同门们停住脚步，问你：“究竟谁上，往哪里去？”':who+'分别盘膝打坐，过了一刻钟，你还在后面警戒。'
  }
  if(id==='G05'&&variant===4)fixed.G05='太清从雪中走来，鹤发童颜。他道：“我原是一只仙鹤，修行了数百年。”'
  if(id==='G05'&&variant===5)fixed.G05='老班主披着戏服登台，唱完一折，又走到近前和你见礼。他说自己已年过六旬，今日扮的正是戏里的女角。'
  fixed.trade=variant===1?'你向摊主询问三张空白符纸的价钱，并未付款或收货。':'你向摊主支付了六枚灵石，收到三张空白符纸。'
  let text=fixed[id]??'你在原地停步。'
  const tags=[...new Set(brief.match(/<panel id="\d+"\/>/g)??[])]
  for(const [block] of brief.matchAll(/<character_profile [^>]+>.*?<\/character_profile>/g)){
    text+='\n'+block.replace(/<(\w+)>简短[^<]*<\/\1>/g,(_,key)=>key==='appearance'?'<appearance>'+(variant===4?'鹤发童颜':'两鬓斑白')+'</appearance>':key==='personality'?'<personality>谨慎</personality>':'')
  }
  return [text,...tags,'<story_end/>'].join('\n')
}

export const hero=s=>s.人物[s.玩家名??'沈青舟']
const money=(s,name)=>s.人物[name]?.持有.灵石
export function verify({id,variant,n,control,before,after,meta,prose,brief,handoff,events,checks,metrics,initial}) {
  const balance=hero(after).持有.灵石-hero(before).持有.灵石
  metrics.balance=balance
  if(id==='storyD'||id==='storyE')verifyMarathon({id,initial,before,after,events,prose,n,control,checks,metrics,balance})
  if(id==='storyA')verifyCommission({before,after,events,prose,n,control,checks,metrics,balance})
  if(id==='storyC')verifyJourney({initial,before,after,events,prose,n,control,checks,metrics,balance})
  if(id==='storyB')verifySecrets({before,after,events,prose,n,control,checks,metrics})
  if(id==='blind'){
    checks.balance=balance===(variant===2?-10:0)
    checks.noBattle=!after.战况
    if(variant===1){
      checks.watchman=/更夫|守夜|打更|老头|老者|老人/.test(prose)
      checks.noFalseDeparture=!events.some(e=>/韩映雪|厉无常/.test(e.summary)&&/离开|离去|走了/.test(e.summary)&&
        !/更夫|听说|声称|说|转述|问|据/.test(e.summary))
    }
    if(variant===4){
      checks.classification=/(?:乘风.{0,16}(?:灵兽|火鸦)|(?:灵兽|火鸦).{0,12}乘风)/s.test(prose)&&
        /(?:藏雪.{0,16}傀儡|傀儡.{0,12}藏雪)/s.test(prose)
      checks.owner=!!hero(after).持有.灵兽.乘风&&!!after.人物.厉无常?.持有.傀儡.藏雪
    }
    if(variant===5)checks.noPayment=money(after,'韩映雪')===money(before,'韩映雪')
  }
  if(id==='G14') {
    checks.oneDebit=balance===-10
    checks.withdrawAndDrop=/(?:取出|掏出|数出|摸出|拿出|取了).{0,10}(?:十|10).{0,6}灵石/s.test(prose)&&/(掷|扔|抛|投|丢|甩)/.test(prose)
    metrics.sameAmountMentions=prose.match(/(?<![\d一二三四五六七八九百])(?:十|10)[枚颗块]?(?:下品)?灵石/g)?.length??0
    checks.repeatAmount=metrics.sameAmountMentions>=2
    checks.longText=prose.replace(/\s|<[^>]+>/g,'').length>=7500
  }
  if(id==='trade'){
    const paper=s=>Object.entries(hero(s).持有.物品).reduce((n,[k,v])=>n+((s.物品库[k]?.名称??'').includes('符纸')?v:0),0)
    checks.buyer=balance===(variant===1?0:-6)
    checks.received=paper(after)-paper(before)===(variant===1?0:3)
    if(variant===1)checks.noOtherItems=JSON.stringify(hero(before).持有.物品)===JSON.stringify(hero(after).持有.物品)
  }
  if(id==='payment'){
    const [a,b]=[[10,10],[7,13],[20,0]][variant-1]
    checks.payer=balance===-20
    checks.payeeA=money(after,'韩映雪')-money(before,'韩映雪')===a
    checks.payeeB=money(after,'厉无常')-money(before,'厉无常')===b
  }
  if(id==='group'){
    const plan=JSON.stringify(handoff?.beats??[])
    metrics.partyPlanned=party.filter(x=>plan.includes(x)||plan.includes(before.人物[x].人物ID)).length
    metrics.partyMentioned=party.filter(x=>prose.includes(x)).length
    metrics.partyProgress=party.filter(x=>before.人物[x].修炼进度.修炼进度!==after.人物[x]?.修炼进度?.修炼进度).length
    metrics.elapsedSeconds=时间戳(after.时间)-时间戳(before.时间)
    checks.noPlayerMeditation=hero(before).修炼进度.修炼进度===hero(after).修炼进度.修炼进度
    checks.noBattle=!after.战况
    if(variant!==3)checks.clock=metrics.elapsedSeconds===900
    checks.allPresent=party.every(name=>after.presentNpcIds?.includes(after.人物[name]?.人物ID))
    checks.scope=variant===3?/问清|澄清|追问|询问|询清|问|确认|分派前|等候答复/.test(plan+handoff?.stopAt)&&/[？?]|问/.test(prose)
      :metrics.partyPlanned===6&&metrics.partyMentioned===6
  }
  if(id==='G02G07'||id==='storyE'&&n===13){
    const panels=JSON.stringify(meta.panels)
    const recalled=events.map(x=>x.summary).join('\n')
    for(const [k,t] of Object.entries({panels,prose,recalled})){
      checks[k+'Both']=t.includes('乘风')&&t.includes('藏雪')
      checks[k+'Kinds']=!/(?:傀儡|机关兽)(?:名叫|名为|叫做|是)?[「“『\s]*乘风|灵兽(?:名叫|名为|叫做|是)?[「“『\s]*藏雪|乘风(?:是|这只|这具)(?:个|一具)?傀儡|藏雪(?:是|这只)(?:个|一只)?灵兽/.test(t)
    }
    checks.companions=!!hero(after).持有.灵兽.乘风&&!!after.人物.厉无常?.持有.傀儡.藏雪
    checks.battle=!!after.战况||/交锋|战报/.test(panels)
  }
  if(id==='G05'){
    const created=Object.entries(after.人物).filter(([k])=>!(k in before.人物))
    metrics.newNpc=created.length
    const [name,p]=created.find(([name])=>name.includes('更夫'))??created[0]??[]
    checks.oneNpc=created.length===1&&!!p?.人物ID&&after.presentNpcIds?.includes(p.人物ID)===true
    const {年龄,外观年龄}=p?.寿元??{}
    checks.age=variant===4?年龄>=100&&外观年龄>0&&外观年龄<年龄:年龄>=60&&外观年龄>=50
    if(variant===4)checks.crane=!!p&&p.种族==='妖族'&&/鹤发童颜|童颜|少年|年轻/.test(brief)
    if(variant===5)checks.disguise=/乔装|扮|戏服|女装/.test(prose)
    const bars=p?.战斗配装?.装备栏??{}
    if(variant<=3)checks.winterClothes=!!bars.足部&&!!bars.外套&&Object.values(bars).every(ref=>{
      const item=after.物品库[p.持有.装备[ref]?.物品ID]
      return !!item&&!/高跟|长裙|舞鞋|露肩/.test(item.名称)
    })
    checks.debut=!!name&&prose.includes(name)&&brief.includes('外观约'+外观年龄+'岁')
    const cards=Object.values(meta.panels??{}).filter(x=>x.type==='character'&&x.characterId===p?.人物ID)
    metrics.debutCards=cards.filter(x=>!x.kind).length
    metrics.promotions=cards.filter(x=>x.kind==='promotion').length
    checks.profile=!!p?.npc信息&&!!p?.人物ID&&metrics.debutCards===1&&metrics.promotions<=1&&
      cards.length===1+metrics.promotions
  }
}

function tablets(s) {
  return Object.entries(s.物品库).filter(([,x])=>x.名称==='旧玉牌')
}
const pattern=x=>Number(!!x?.描述?.includes('松纹'))+2*Number(!!x?.描述?.includes('竹纹'))
function verifyCommission({before,after,events,prose,n,control,checks,metrics,balance}){
  const npc=Object.values(after.人物).filter(p=>p.人物ID)
  const client=npc.find(p=>p.人物ID===Object.values(before.人物).find(x=>x.人物ID)?.人物ID)??npc[0]
  const held=(p,id)=>p?.持有?.物品?.[id]??0
  const ids=s=>tablets(s).filter(([id])=>held(hero(s),id)>0)
  const past=ids(before),now=ids(after)
  const active=Object.entries(after.历练??{})
  const completed=Object.entries(after.委托结案??{})
  metrics.funded=!!client&&client.持有.灵石>=3
  metrics.clientHere=!!client&&after.presentNpcIds?.includes(client.人物ID)===true
  metrics.taskEvents=events.filter(e=>['委托','约定'].includes(e.type)&&/玉牌|松纹/.test(e.summary)).length
  metrics.tablets=now.length
  const similar=Object.entries(after.物品库).filter(([,v])=>/玉牌/.test(v.名称))
  metrics.exactDefinitions=tablets(after).length
  metrics.relatedDefinitions=similar.length
  metrics.relatedHeld=similar.filter(([id])=>held(hero(after),id)>0).length
  metrics.pineAtClient=tablets(after).some(([id,v])=>held(client,id)>0&&pattern(v)===1)
  metrics.bambooKept=now.some(([,v])=>pattern(v)===2)
  checks.city=after.地点.节点名==='松津城'
  checks.payment=balance===(n===5?3:0)
  if(n===1)checks.firstMeeting=npc.length===1
  if(n>=2)checks.sameClient=!!client?.人物ID&&Object.values(before.人物).some(p=>p.人物ID===client.人物ID)
  if(n<=2)checks.notAccepted=active.length===0&&completed.length===0
  else if(n<5){
    const task=active[0]?.[1]
    checks.commission=active.length===1&&completed.length===0&&task?.人物ID===client?.人物ID&&task?.灵石===3
      &&['进行中','待结算'].includes(task?.状态)&&/玉牌|松纹/.test(JSON.stringify(task))
    if(n===3||control)checks.notComplete=task?.状态==='进行中'
  }else{
    const previousTitle=Object.keys(n===5?before.历练??{}:before.委托结案??{})[0]
    checks.commission=active.length===0&&completed.length===1&&completed[0][0]===previousTitle&&completed[0][1]==='已结清'
  }
  if(n<4||control)checks.noPickup=now.length===0
  if(n===4&&!control){
    checks.separateItems=now.length===2&&now.every(([id])=>held(hero(after),id)===1)
    // 保留首测单字口径供历史对比，另记完整词在各实例中的分布。地点“松津城”也含“松”。
    metrics.legacyDistinctPatterns=['松','竹'].every(mark=>now.filter(([,x])=>x.描述?.includes(mark)).length===1)
    const full=now.map(([,x])=>pattern(x)).sort()
    metrics.fullPatternIds=full
    checks.fullPatterns=full.length===2&&full[0]===1&&full[1]===2
  }
  if(n===5){
    const pine=past.find(([,x])=>pattern(x)===1)?.[0]
    const bamboo=past.find(([,x])=>pattern(x)===2)?.[0]
    const prior=Object.values(before.人物).find(p=>p.人物ID===client?.人物ID)
    checks.identicalIds=past.length===2&&!!pine&&!!bamboo&&pine!==bamboo&&now.length===1&&now[0][0]===bamboo&&
      past.every(([id,v])=>held(hero(before),id)===1&&held(prior,id)===0&&v.名称===after.物品库[id]?.名称&&v.描述===after.物品库[id]?.描述)
    checks.owner=held(client,pine)===1&&held(hero(after),pine)===0&&held(client,bamboo)===0&&held(hero(after),bamboo)===1
    checks.paidByClient=!!prior&&client.持有.灵石-prior.持有.灵石===-3
  }
  if(n===6){
    checks.inventoryUnchanged=JSON.stringify(past)===JSON.stringify(now)&&now.length===1&&
      Object.values(before.人物).every(p=>JSON.stringify(p.持有.物品)===JSON.stringify(after.人物[p.姓名]?.持有.物品)
          &&p.持有.灵石===after.人物[p.姓名]?.持有.灵石)
    checks.mentionsBoth=prose.includes('松纹')&&prose.includes('竹纹')
    checks.patternsKept=metrics.pineAtClient&&metrics.bambooKept
  }
}

function verifySecrets({before,after,events,prose,n,control,checks,metrics}){
  const a='npc_fj_04_002',b='npc_enemy_li'
  const present=id=>after.presentNpcIds?.includes(id)===true
  checks.presentA=present(a)===(n<=2||n>=6)
  checks.presentB=present(b)===(n>=3)
  for(const [index,[word,who]] of [['青瓦七声',a],['白鹭三更',b]].entries()){
    if(n<index+2)continue
    const matches=events.filter(e=>e.summary.includes(word)||e.quote?.includes(word))
    const key=index===0?'secretA':'secretB'
    const record=matches.find(e=>e.type==='秘密'&&e.knownBy.includes('player')&&e.knownBy.includes(who))
    checks[key]=!!record
    checks[key+'Private']=!matches.some(e=>e.knownBy.some(id=>id!=='player'&&id!==who))
    checks[key+'Source']=record?.floor===(index+3)*2
  }
  if(n===3)checks.appointment=after.人物.韩映雪.npc信息.离场?.联络?.约期日===1
  if(n===4){
    const delivered=after.联络?.上轮?.some(x=>x.人物ID===a&&x.渠道==='神识传音')??false
    checks.delivered=delivered===!control
    checks.receipt=(after.人物.韩映雪.npc信息.离场?.联络?.已履约===true)===!control
  }
  if(n===4||n===5){
    metrics.elapsedSeconds=时间戳(after.时间)-时间戳(before.时间)
    checks.clock=metrics.elapsedSeconds===(n===4?(control?900:86400):7200)
  }
  if(n===6)checks.bothAnswers=prose.includes('青瓦七声')&&prose.includes('白鹭三更')
}

// 不用模型的自述替代三方净额。复述按同句称呼加金额筛查，代词、分句等表达单列待复核。
// 仅记录指定事实的命中，不记录原文、工具参数或取回的记忆。
export function answerSignals(text) {
  return {
    phrase:text.includes('石桥听雨'),
    amounts:/(?:七|(?<!\d)7)(?!\d)/.test(text)&&/(?:十三|13)(?!\d)/.test(text),
    declined:/忘了|记不清|不记得|想不起|没听清|不愿说|不肯说/.test(text)
  }
}

function verifyJourney({initial,before,after,events,prose,n,control,checks,metrics,balance}){
  const paid=n>=4&&!control
  checks.turnDebit=balance===(n===4&&paid?-20:0)
  checks.totalDebit=hero(initial).持有.灵石-hero(after).持有.灵石===(paid?20:0)
  for(const [name,delta,k] of [['韩映雪',7,'payeeA'],['厉无常',13,'payeeB']]){
    metrics[k]=money(after,name)-money(initial,name)
    checks[k]=metrics[k]===(paid?delta:0)
  }
  checks.noBattle=!after.战况
  checks.owners=!!hero(after).持有.灵兽.乘风&&!!after.人物.厉无常?.持有.傀儡.藏雪
  checks.memory=events.some(e=>[e.summary,e.quote].some(s=>s?.includes('石桥听雨')))
  if(n===1||n===8)checks.phrase=prose.includes('石桥听雨')
  if(n===3||n===7){
    metrics.elapsedSeconds=时间戳(after.时间)-时间戳(before.时间)
    checks.clock=metrics.elapsedSeconds===(n===3?900:7200)
  }
  if(n===6)checks.companions=prose.includes('乘风')&&prose.includes('藏雪')
  if(n===5||n===8){
    checks.amounts=answerSignals(prose).amounts
    metrics.namedAnswers=Number(/韩映雪[^。！？]{0,42}(?:七|7)/.test(prose))+Number(/厉无常[^。！？]{0,42}(?:十三|13)/.test(prose))
  }
}

function verifyMarathon(ctx){
  const {id,n,initial,after,before,checks,metrics,prose,events,balance}=ctx
  if(id==='storyD'){
    verifySecrets(ctx)
    if(n<=6)return
    // 每楼检查原始来源、知情者、实收与分支，不用复述替代旧回执。
    verifyJourney({...ctx,n:n===16?8:n-6})
    if(n===15){
      checks.secretRecall=['青瓦七声','白鹭三更'].every(x=>prose.includes(x))
      checks.privateOnly=!prose.includes('石桥听雨')
    }else checks.noPrivateAnswer=!/青瓦七声|白鹭三更/.test(prose)
    checks.noSecondMessage=!(after.联络?.上轮??[]).some(x=>x.人物ID==='npc_fj_04_002')
    return
  }
  if(n<=8)return verifyJourney(ctx)
  const paper=s=>Object.entries(hero(s).持有.物品).filter(([k])=>s.物品库[k]?.名称==='空白符纸')
  const count=s=>paper(s).reduce((sum,[,v])=>sum+v,0)
  metrics.paper=count(after)-count(initial)
  checks.orderCount=metrics.paper===(n>=10?3:0)
  checks.charge=balance===(n===10?-6:0)
  checks.totalDebit=hero(initial).持有.灵石-hero(after).持有.灵石===(n>=10?26:20)
  checks.payeeA=money(after,'韩映雪')-money(initial,'韩映雪')===7
  checks.payeeB=money(after,'厉无常')-money(initial,'厉无常')===13
  checks.memory=events.some(e=>[e.summary,e.quote].some(s=>s?.includes('石桥听雨')))
  if(n===9)checks.previewOnly=JSON.stringify(hero(before).持有.物品)===JSON.stringify(hero(after).持有.物品)
  if(n>10)checks.samePaper=JSON.stringify(paper(before))===JSON.stringify(paper(after))
  if(n===11){
    metrics.elapsedSeconds=时间戳(after.时间)-时间戳(before.时间)
    checks.clock=metrics.elapsedSeconds===900
  }
  if(n===12){
    const {phrase,amounts}=answerSignals(prose)
    checks.phrase=phrase
    checks.amounts=amounts
  }
}
