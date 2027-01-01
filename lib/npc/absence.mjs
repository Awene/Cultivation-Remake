import {otherSubject,priorLabels} from './evidence.mjs'
import {mentions,positions,narration} from './narration.mjs'
import { 补算离场时间, 时间戳 } from '../growth/clock.mjs'
import { activities, dailyPlan } from './activity.mjs'
import { allocateTime } from './time-budget.mjs'
import { findNpc } from './registry.mjs'
import { localWork } from './livelihood.mjs'
import { startGrowth } from './growth.mjs'
import { nameConnections } from './connections.mjs'
import { contactSchema, departureContact } from './outreach.mjs'

export const presenceSchema={
  type:'array',description:'仅核实主线中的分别或到场。切镜、传讯、听闻和管理指令不改变在场名单。',
  items:{type:'object',additionalProperties:false,required:['id','status','quote'],properties:{
    id:{type:'string'},status:{type:'string',enum:['离场','在场']},
    quote:{type:'string',description:'本轮主线连续原句，须确有分别、独自转场或当面相见。'},
    atStart:{type:'boolean',description:'只在本轮所有计时行动开始前已分别时填 true。未能确定时按楼末离场。'},
    contact:contactSchema,
    task:{type:'object',description:'只限正文明确交代的离场后首项限时安排，没有则省略。',
      properties:{activity:{type:'string',enum:activities},days:{type:'integer',minimum:1},quote:{type:'string'}},
      required:['activity','days','quote'],additionalProperties:false}
  }}
}

function depart(p,time,location,entry,nodes,task) {
  const plan=dailyPlan(p,entry?.role)
  p.npc信息.日常修炼占比=plan.日常修炼占比
  p.npc信息.离场={
    状态:'离场',离场时间:{...time},结算至:{...time},上次叙事时间:{...time},
    最后确认地点:location?{...location}:null,
    安排:plan,...(task && {优先事务:task})
  }
  allocateTime(p.npc信息.离场,0)
  const record=p.npc信息.离场
  record.条件=localWork(p,record,entry,nodes)
  startGrowth(p,record)
}

export function meet(p) {
  const record=p?.npc信息?.离场
  if (record?.状态!=='离场') return
  record.状态='重逢'
}

// 旧存档仅从有在场名单的最后一个确认时刻起算。不把主角所在地猜作远方人物的所在地。
export function openPresence(save,priorIds,catalog,dead,initialIds=[],nodes) {
  const present=priorIds ?? initialIds
  const start={time:{...save.时间},location:{...save.地点},present:[...present],provisional:priorIds==null,
    baseline:{},contacts:[],battle:[]}
  for (const [name,p] of Object.entries(save.人物)) {
    const id=p.人物ID
    if (!id || !p.npc信息 || dead(p)) continue
    if (present.includes(id)) {
      meet(p)
      start.baseline[id]={寿元:structuredClone(p.寿元),资源池:structuredClone(p.资源池)}
    } else if (priorIds) {
      if (p.npc信息.离场?.状态!=='离场') depart(p,save.时间,null,catalog.get(id),nodes)
      const record=p.npc信息.离场
      if (record.安排 && !record.收益) {
        record.条件=localWork(p,record,catalog.get(id),nodes)
        startGrowth(p,record)
      }
      补算离场时间(save,name)
    }
  }
  return start
}

export function presenceInstructions(start,plan,save,prose='') {
  const proposed=new Set(plan?.scene?.presentNpcIds ?? start.present)
  const refs=new Set((plan?.refs?.characters ?? []).map(r=>r.id))
  const leaving=[...new Set([...start.present,...refs,...start.contacts,...start.battle])].filter(id=>!proposed.has(id))
  const returning=[...refs].filter(id=>!start.present.includes(id) && findNpc(save,id)?.npc信息.离场)
  const marked=returning.filter(id=>{
    const r=plan.gradePlan?.returns?.find(x=>x.id===id)
    return r&&proposed.has(id)&&new RegExp('<panel\\s+id=["\']'+r.panelId+'["\']','i').test(prose)
  })
  if (!leaving.length && !returning.length && !start.present.length && !refs.size) return []
  return [
    '## 主线在场核对。'+(start.provisional?'初始备选 ':'上轮末在场 ')+JSON.stringify(start.present)+'，拟离开 '+JSON.stringify(leaving)+'，拟重逢 '+JSON.stringify(returning)+'。',
    '按实际正文填 presenceReviews。须引用含本人姓名或已知称呼和实际进出动作的完整分句，代词须紧接能唯一指认的原文。首楼未实际出现的备选直接省略，勿引他人补证。旁人转述不算进出，引用当面告辞时须连同说话人。上一楼在场者或本轮实际登场者有明确分别依据才填离场，漏写或没说话默认仍在场。前往别处须确认未同行。无重逢面板时确实到场才填在场，临时相见后又分别填离场。只用主线连续原句，传讯、旁白与切镜不算见面。',
    ...(marked.length?['已放置重逢面板 '+marked.join('、')+'，仍在场请省略对应项。']:[]),
    '明确在本轮开始就分别且没参与后续行动可填 atStart。只有正文明确安排了随后几天做何事，才附 task 及原句。不得自行指定地点、时间戳、收益或损失。',
    '分别时明确约定了可用的传讯渠道或限时来访才附 contact 和连续原句。异地 nodeId 须有地名，同节点用符或玉简须明示 localLi。仅约好几日后发信或来访才填 days。猜想、拒绝、未配对或尚未取得的道具无效。'
  ]
}

function readTask(task,p,evidence) {
  if (task===undefined) return
  if (!activities.includes(task?.activity) || Object.keys(task).some(k=>!['activity','days','quote'].includes(k)) ||
      !Number.isSafeInteger(task.days) || task.days<1 ||
      !Number.isSafeInteger(task.days*86400) || !evidence(task.quote))
    throw Error('优先事务须有本轮原句、有效活动及明确的正整数天数')
  if (task.activity==='修炼' && p.修炼进度.大境界==='凡人') throw Error('凡人尚不能按修士安排打坐')
  return {活动:task.activity,时长秒:task.days*86400,依据:task.quote.trim()}
}

// 核对的是动词在主线中的位置，防止只截出更夫转述里的“某人离开”。
// 未出引号须能确认是本人当面告辞。引号外另有实际动作仍按叙述核对。
function speechEvidence(visible,at,status,id,actors) {
  const pairs={'“':'”','‘':'’','「':'」','『':'』','"':'"'}
  const open=[]
  const prior=visible.slice(0,at)
  for(const m of prior.matchAll(/[“”‘’「」『』"]/g)){
    if(m[0]===open.at(-1)?.end)open.pop()
    else if(pairs[m[0]])open.push({at:m.index,end:pairs[m[0]]})
  }
  if(!open.length){
    const context=prior.split(/[。！？；\n”’」』"]/).at(-1)
      .replace(/(?:没(?:有)?|未|不曾)(?:再|继续)?说话(?=[，,])/g,'')
    // 间接引语允许跨逗号。说完、说罢等已经回到叙述。
    if(/说(?!完|罢|着|话间)|告诉|转述|声称|称道|答道|回道|言道|问道|提到|听闻|听见|道[：:]/.test(context))return false
    return null
  }
  if(open.length!==1||status!=='离场')return false
  const start=open[0].at
  const speaker=visible.slice(0,start).replace(/[，,\s]+$/,'').split(/[。！？；，,\n”’」』"]/).at(-1)
  if(/传讯|传音|传闻|听说|回忆|想起|昨日|昨夜|梦见|以为|身旁的|身边的|转述|告诉|问[：:]?$/.test(speaker))return false
  const who=actors(speaker.split(/[向对朝跟与问]/)[0])
  if(who.size!==1||!who.has(id))return false
  const subject=visible.slice(start+1,at).trim()
  if(!/^(?:那|好)?(?:我|在下|晚辈|老夫|贫道|小女)?(?:这便|就此|先|就|也|便)*$/.test(subject))return false
  return /^(?:告辞|先行一步|走了|道别)[了啦罢]?(?:[，,！。；\n”’」』"]|$)/.test(visible.slice(at))
}

function presenceNames(save,catalog) {
  const names=new Map()
  for(const [name,p] of Object.entries(save.人物)){
    if(!p.npc信息) continue
    const key=p.人物ID,entry=catalog.get(key)
    for(const a of [name,p.npc信息.称呼,...priorLabels(p.npc信息),...(entry?.aliases??[])]){
      if(!a||a==='初见之人'||typeof a!=='string') continue
      if(!names.has(a)) names.set(a,new Set())
      names.get(a).add(key)
    }
  }
  return {names,sorted:[...names].sort(([a],[b])=>b.length-a.length)}
}

// 自动催补和手工引文都回到动词在原文中的位置。“趁甲走远”可能只是耳语的时机，
// 不能凭截短的“甲走远”把一个仍在同行的人送去单独计时。
function localMovement(visible,at){
  const before=visible.slice(Math.max(0,at-48),at).split(/[。！？；，,\n“”‘’「」『』"]/).at(-1)
  const after=visible.slice(at,at+90).split(/[。！？；\n“”‘’「」『』"]/)[0]
  if(/^(?:走远|远去)/.test(after)){
    if(/暂时|暂且|略微|稍微/.test(before)||/^走远了?(?:几步|两步|一点|一小段)/.test(after))return true
    if(/趁|等|待/.test(before)&&!/(?:告别|独自|告辞|辞别|分头)/.test(before)&&
        /(?:耳边|耳畔|耳语|附耳|压低声音|听不见|听不清)/.test(after))return true
  }
  return /^(?:返回|回到)(?:你|我|众人)(?:身边|身旁|面前|跟前)/.test(after)||
    /^离开了?(?:自己的)?(?:座位|坐席|椅子)/.test(after)||
    /^(?:退到|走到|走出|退出|离开|转身)[^，,]{0,12}[，,]?[^，,]{0,6}(?:让位|让路|让座|让开道路)/.test(after)
}

// 双方的动作要相互印证。单独“错身而过”或向前走几步不是分别。
// 引文须包含本人及完整动作；相反方向由紧接的主线原文复核。
function parting(visible,index,entry,line,actors){
  const before=line.slice(0,entry.at).trim(),after=line.slice(entry.end)
  const paired=/^(?:就此|就|在此)?(?:分道扬镳|各奔东西|相背走远)(?:了)?$/
  if((!before&&/^[与和同跟][你我]/.test(after)&&paired.test(after.slice(2)))||
     (/^[你我][与和同跟]$/.test(before)&&paired.test(after)))return line.trim()
  if(before||otherSubject.test(after))return
  const [out,next]=visible.slice(index,index+200).split('。',2)
  if(!next||out.length>90||!/(?:错身|擦肩)而过[，,][^，,]{0,22}(?:往|朝|向)前走去$/.test(out))return
  const action=out.slice(entry.end)
  if(/[！？；\n“”‘’「」『』"<>我你他她]|未|没|不|想|打算|准备|旁人|同伴|弟子|听说|传闻|假如|如果/.test(action))return
  const opposite=/^\s*[你我](?:也?没再停留[，,])?(?:转身)?(?:朝|向|往)(?:另一头|另一个方向|相反的?方向)[^！？；，,\n“”‘’「」『』"<>]{0,10}(?:迈开步子|走去|走远)(?=[，,！\n]|$)/.exec(next)
  if(!opposite||actors(out+opposite[0]).size!==1||/同行|一起|打算|准备|不走/.test(opposite[0]))return
  return out.trim()
}

// 无论本次核验是否提交了出入记录，都从同一份主线原文重算楼末的强证据。
// 只跟踪本人独自离场和明确折返，询问、间接转述、意向和离开座位等局部动作不强制离场。
function finalDepartures(visible,roster){
  const result=new Map(),returned=new Map()
  const actors=s=>new Set(mentions(s,roster.sorted).flatMap(m=>[...m.id]))
  let lead,detail=false
  for(const m of visible.matchAll(/[^。！？；，,\n“”‘’「」『』"]+/g)){
    const s=m[0],who=actors(s)
    const resume=lead?.left&&/^(?:但|却|又|随后|随即|转身|很快|便|[他她]){0,4}(?:折返|折了回来|走回|回来|回到|(?:仍然?|依旧|继续)(?:与|同|跟|和)[你我](?:同行|同游))/.test(s)
    if(who.size||(!resume&&(/[你我]|旁人|他人|别人/.test(s)||lead?.left))){lead=undefined;detail=false}
    const id=who.size===1?[...who][0]:!who.size?lead?.id:undefined
    if(!id)continue
    const entry=who.size&&mentions(s,roster.sorted)[0]
    const subject=entry?s.slice(0,entry.at):''
    const part=entry?s.slice(entry.end):s
    const apart=entry&&parting(visible,m.index,entry,s,actors)
    if(/未|不(?:曾|愿|肯|想|会|再|打算|走|离)|没有|没走|没离|没出|昨天|上次|当时|以前|刚想|假如|若是|如果|打算|准备|想要|即将|将要|正要|目送|看着|听说|昨[夜日]|曾经|回忆|传讯|传音|传闻|梦见|想起|以为|劝|要求|阻止|催促|遥望|远处的|听闻|转述/.test(s)||
        /[？?]/.test(visible[m.index+s.length]??'')||(!apart&&/[叫请让喊问向对与和跟看见]/.test(subject))||
        speechEvidence(visible,m.index,'离场',id,actors)!==null){
      lead=undefined
      continue
    }
    if(lead&&m.index-lead.start>100)lead=undefined
    if(!entry&&!lead)continue
    if(entry)lead={id,start:m.index}
    if(/(?:转身|动身|迈步|举步|走向|走进|走出|步入)/.test(part))detail=true
    const exit=/(?:离开|离去|离场|走远|远去|飞走|遁去|拂袖而去|转身(?:便|就)?出(?:了)?门)(?:了|啦)?\s*$/.exec(part)
    const back=/(?:走回|折返|回来|回到|返回|重新出现|再次现身|留在|(?:仍然?|依旧|继续)(?:与|同|跟|和)[你我](?:同行|同游))/.exec(part)
    if(apart){result.set(id,apart);lead={id,start:m.index,left:true};continue}
    const action=exit??back
    if(action&&!otherSubject.test(part.slice(0,action.index))&&!/的(?:弟子|同伴|徒弟|师尊)|身[边旁]的|他们|她们/.test(part)){
      const at=m.index+(entry?.end??0)+action.index
      if(exit&&!localMovement(visible,at)){
        result.set(id,visible.slice(lead.start,m.index+s.length).trim())
        lead={id,start:m.index,left:true}
      }else{
        if(back){
          result.delete(id)
          // 回到自家山门可能是在离开玩家，不能仅据“返回”抹掉同句的分别证据。
          if(/折返|回来|同游|同行|重新出现|再次现身/.test(back[0])||
             /^(?:回到|返回|走回)(?:你|我|众人)(?:身边|身旁|面前|跟前)/.test(part.slice(back.index)))returned.set(id,at)
        }
        lead=undefined
      }
    }else if(!entry&&!detail)lead=undefined
  }
  return {departures:result,returned}
}

// 只认同一人和同一动作。截去否定词或更换代词的先行人均不能成为证据。
function presenceEvidence(visible,{id,status,quote},roster,returned) {
  const {names,sorted}=roster
  function actors(text){
    return new Set(mentions(text,sorted).flatMap(m=>[...m.id]))
  }
  function speaksForSelf(text){
    const actor=mentions(text,sorted).find(m=>m.id.has(id))
    return actor&&!otherSubject.test(text.slice(actor.end))
  }
  const departure=/告辞|告别|辞别|离去|离开|离场|道别|分别(?![向为将给收把对拿交是说])|走了(?=$|[。！；，,])|走远|远去|转身(?:就走|(?:朝|向|往)[^，。]{1,10}(?:走去|飞去))|退到|退出|返回|飞走|遁去|消失在|先行一步|走出|拂袖而去|转身(?:便|就)?出(?:了)?门(?=[。；，,！\s]|$)|没入|不再同行|(?:沿着?|顺着?)[^，。]{1,8}(?:而去|离去)/
  const arrival=/来到|走(?:了?过)?来|入场|走到|赶到|走近|靠近你|走上前|上前来|进来|走进|而入|现身|露面|迎上|迎来|站在|站着|重逢|相见|在场|同行|出现在|会合|回到|行至|落在你/
  const action=status==='离场'?departure:arrival
  const excluded=/未|没(?!入)|不(?:再)?(?:走|离|告|辞|在|去|来|会合|见|曾)|不肯|并非|不会|不愿|不打算|假如|如果|若是|假设|设想|打算|准备|想要|即将|将要|正要|目送|看着|听说|昨[夜日]|曾经|回忆|传讯|传音|传闻|梦见|想起|以为|劝|要求|阻止|催促|远远|遥望|远处的|[？?]/
  // 只接受主角亲自来到某人面前、与其会合等明确关系，不能用“你走向某人的住处”替代见面。
  function meeting(part){
    if(status!=='在场'||!/[你我]/.test(part))return
    const m=/[你我](?:[^你我他她]{0,12}?)(?:(?:来到|走到|行至|来到了|走到了|站在)(.{1,12}?)(?:的)?(?:面前|跟前|身旁|身边)|(?:见到了?|碰见了?|遇见了?)(.{1,12}?)$|(?:与|和|同)(.{1,12}?)(?:当面)?(?:相见|会合|重逢))/.exec(part)
    if(!m)return
    const person=m[1]||m[2]||m[3]
    if(names.get(person)?.size===1&&names.get(person).has(id))return m.index
  }
  const q=quote.trim()
  for(const index of positions(visible,q))if(matches(index))return true
  return false
  function matches(index){
    const before=visible.slice(0,index)
    let last=before.trim().split(/[。！？；，,\n]/).filter(Boolean).at(-1)??''
    for(const m of q.matchAll(/[^。！？；，,\n“”‘’「」『』"]+/g)){
      const part=m[0],at=index+m.index
      // 检查原文上下文，不能靠截去“没有”“若是”或问号使动作成立。
      const prefix=visible.slice(0,at).split(/[。！？；，,\n“”‘’「」『』"]/).at(-1)
      const tail=visible.slice(at+part.length).split(/[。！；，,\n“”‘’「」『』"]/)[0]
      const explicit=actors(part)
      const verb=action.exec(part)
      if(verb&&status==='离场'&&(at+verb.index<(returned.get(id)??0)||localMovement(visible,at+verb.index))){last='';continue}
      const met=explicit.size===1&&!/^的/.test(tail)&&!/[叫请让喊问劝]/.test(prefix+part)?meeting(part):undefined
      const cut=verb?.[0]==='走了'&&tail.trim()
      if((verb||met!==undefined)&&!cut&&!/[叫请让喊]|要求|命令/.test(prefix)&&!excluded.test(prefix+part)&&!/[？?]/.test(tail)&&
          !(status==='在场'&&/不再同行/.test(part))){
        const speech=speechEvidence(visible,at+(met??verb.index),status,id,actors)
        if(speech===true)return true
        if(speech===false){last='';continue}
        if(met!==undefined)return true
        const subject=part.slice(0,verb.index)
        const who=explicit.size?actors(subject):actors(last)
        if(who.has(id)&&who.size===1 && explicit.size<=1 && speaksForSelf(explicit.size?subject:last) &&
           (explicit.size||(!excluded.test(last)&&!/[他她它]们|别人|你|我/.test(subject)&&visible.lastIndexOf(q)===index&&
             !/[向对问叫让喊见与和跟看]|[“”‘’「」『』"]/.test(last))) &&
           !/[叫让请喊问]|[向对朝](?![你我])|[他她]们|告知|看见|听闻|[与和](?![你我])\S+|的(?:弟子|同伴|徒弟|师尊)|身[边旁]的/.test(subject)) return true
      }
      last=part
    }
    return false
  }
}

// 旧档已离场、原 ID 的重逢面板已落在主线时，重复报在场不必再证明走进来。
// 仍须原句中是该人亲自在场，包含点头等当面动作。转述、同名和截断否定均不作证。
function returnGreeting(visible,quote,id,roster){
  const {main}=narration(visible)
  const gesture=/(?:点(?:了)?(?:一?下|点)?头|颔首|回礼|行礼|拱手|招手|施礼|作揖|抱拳)/
  for(const at of positions(visible,quote.trim())){
    const part=main.slice(at,at+quote.trim().length)
    const line=main.slice(0,at).split(/[。！？；\n]/).at(-1)+part+main.slice(at+part.length).split(/[。！；\n]/)[0]
    const labels=mentions(part,roster.sorted)
    if(labels.length!==1||labels[0].id.size!==1||!labels[0].id.has(id))continue
    if(mentions(line,roster.sorted).length!==1||/[？?]|曾经|昨日|记得|如果|假[如使]|将要|打算|准备|想起|传闻|转述|听说|传讯|传音|画像|远处|请|让|别人|旁人|他们|她们|身旁|弟子|同伴|喊道|说过/.test(line))continue
    const before=part.slice(0,labels[0].at)
    const tail=part.slice(labels[0].end)
    const action=gesture.exec(tail)
    if(!action||otherSubject.test(tail)||/[没未不无]/.test(line.slice(0,line.indexOf(part)+labels[0].end+action.index)))continue
    if(speechEvidence(visible,at+labels[0].end+action.index,'在场',id)!==null)continue
    if(/^(?:那位|那名|这位|只见|那|这)?$/.test(before.trim())&&
       !/向|对|朝|看见|目送/.test(line.slice(0,line.indexOf(part)))&&
       /^(?:(?:隔着|透过)(?:面纱|面巾|斗笠)|[，,]|又|也|才|便|随即|向[你我他她]|对[你我他她]|朝[你我他她]|轻轻|微微|略微|当面|转身|笑着)*$/.test(tail.slice(0,action.index)))return true
  }
  return false
}

// 只修改结算副本。以实际出场 ID 为边界，重试从原草稿重新计算。
export function settlePresence(save,{start,plan,reviews=[],prose,catalog,panels,dead,nodes,world}) {
  const refs=new Set((plan?.refs?.characters ?? []).map(r=>r.id))
  const prior=new Set(start.present)
  const desired=new Set(plan?.scene?.presentNpcIds ?? start.present)
  const contacts=new Set([...start.contacts,...start.battle])
  const visible=prose.replace(/<panel\b[^>]*>/gi,'\n')
  const evidence=q=>typeof q==='string' && q.trim().length>=2 && q.length<=300 &&
    !/[<>]/.test(q) && visible.includes(q.trim())
  if (!Array.isArray(reviews)) throw Error('presenceReviews 必须是数组')
  const roster=presenceNames(save,catalog)
  const {departures,returned}=finalDepartures(visible,roster)
  const checked=new Map()
  for (const r of reviews) {
    const id=r?.id, p=findNpc(save,id)
    const replay=r?.atStart===true && start.baseline[id] && !contacts.has(id)
    if (!p || (dead(p) && !replay) || checked.has(id) || (!prior.has(id) && !refs.has(id) && !contacts.has(id)) ||
        !['离场','在场'].includes(r.status))
      throw Error('请核对在场变动的人物、唯一 ID、状态和主线正文原句')
    if (Object.keys(r).some(k=>!Object.hasOwn(presenceSchema.items.properties,k)) ||
        (r.atStart!==undefined && typeof r.atStart!=='boolean') ||
        (r.status==='在场' && (r.atStart || r.task || r.contact!==undefined)) ||
        (r.atStart && !replay))
      throw Error('只有上轮末在场且本轮未参与行动的人可从起点离场，不能指定额外变更')
    const complete=r.status==='离场'&&typeof r.quote==='string'&&departures.has(id)&&r.quote.includes(departures.get(id))
    const entry=plan?.gradePlan?.returns?.find(x=>x.id===id)
    const panel=entry&&panels?.[entry.panelId]
    const returning=r.status==='在场'&&refs.has(id)&&desired.has(id)&&!prior.has(id)&&
      p.npc信息.离场?.状态==='离场'&&panel?.kind==='return'&&panel.characterId===id
    const proven=evidence(r.quote)&&(complete||presenceEvidence(visible,r,roster,returned)||
      returning&&returnGreeting(visible,r.quote,id,roster))
    if(!proven){
      const error=Error(!evidence(r.quote)?'请核对在场变动的人物、唯一 ID、状态和主线正文原句':
        '在场引文须明确指向本人及实际'+r.status+'动作，勿用旁人、意向或含混代词 '+id)
      // 只在退回时找一个可复核的完整分句。沿用原判据，不能用候选句代替重提。
      if(r.status==='离场'||!prior.has(id)){
        const names=[p.姓名,p.npc信息?.称呼,...priorLabels(p.npc信息),...(catalog.get(id)?.aliases??[])].filter(n=>n&&n!=='初见之人')
        const clauses=[...visible.matchAll(/[^。！？；，,\n]+/g)]
        const options=[],pairs=[]
        for(const [i,m] of clauses.entries()){
          if(!names.some(n=>m[0].includes(n)))continue
          if(m[0].length<=90)options.push(m[0].trim())
          const next=clauses[i+1]
          if(next&&next.index+next[0].length-m.index<=100)
            pairs.push(visible.slice(m.index,next.index+next[0].length).trim())
          if(options.length>=32)break
        }
        const quote=[...options,...pairs].find(q=>evidence(q)&&presenceEvidence(visible,{...r,quote:q},roster,returned))
        if(quote)error.reviewHint='核对 '+id+' 是否确实'+r.status+'。可对照主线原句 '+JSON.stringify(quote)
      }
      if(returning&&!error.reviewHint)error.reviewHint='已确认 '+id+' 的重逢面板，如仍同场请删除重复在场项。'
      throw error
    }
    checked.set(id,r)
  }

  const result=new Set()
  for (const [name,p] of Object.entries(save.人物)) {
    const id=p.人物ID
    if (!id || !p.npc信息) continue
    const record=p.npc信息.离场
    const review=checked.get(id)
    if (dead(p) && !review?.atStart) continue
    const wasHere=prior.has(id)
    const returnPanel=plan?.gradePlan?.returns?.find(r=>r.id===id)
    const confirmed=review || contacts.has(id) || (returnPanel && panels?.[returnPanel.panelId]?.kind==='return')
    if (record?.状态==='离场' && !confirmed) continue
    if (record?.状态==='离场') meet(p)
    const staying=review ? review.status==='在场' :
      (wasHere && !start.provisional) || desired.has(id) || refs.has(id) || contacts.has(id)
    if(staying&&departures.has(id)){
      const err=Error('在场引文须明确指向本人及实际离场动作，请核对楼末去留 '+id)
      err.reviewHint='请核对 '+id+' 的离场记录和主线原句 '+JSON.stringify(departures.get(id))
      throw err
    }
    if (staying) { result.add(id); continue }
    // 首楼样例自带的人物未必真的出场。只从楼末建立时钟，不猜测所在地。
    if (!review) {
      if (!record) depart(p,save.时间,null,catalog.get(id),nodes)
      continue
    }
    const task=readTask(review.task,p,evidence)
    if (review.atStart) {
      // 此人只受过旁人状态结算。用行动前的两项读数重放个人时钟，避免药效重复扣层。
      Object.assign(p,structuredClone(start.baseline[id]))
    }
    // 本轮跨节点且分别时点不明，不能自动认定同行到了目的地或留守原地。
    const moved=start.location.节点!==save.地点?.节点
    const location=review.atStart ? start.location : moved && wasHere ? null : save.地点
    const contact=departureContact(p,location,task,review.contact,world,evidence)
    depart(p,review.atStart ? start.time : save.时间,location,catalog.get(id),nodes,contact.task)
    if(contact.link) p.npc信息.离场.联络=contact.link
    补算离场时间(save,name)
  }
  // 保留楼末名单原顺序，再补上规划遗漏但并未离开的旧人。
  save.presentNpcIds=[...new Set([...desired,...result])].filter(id=>result.has(id))
  nameConnections(save,catalog,时间戳)
}
