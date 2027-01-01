import { chineseNumber } from './companion-actions.mjs'
import { phraseIn,replyScope,checkReplyScope } from './turn-answers.mjs'

// 识别明确的私下交代和定期传音，只核对本轮的凭据。是否能建立联络、何时送达都由原联络系统判定。
const amount=s=>/^\d/.test(s)?Number(s):chineseNumber(s)
const person=(save,id)=>Object.values(save.人物).find(x=>x.人物ID===id)
const assumed=/假如|如果|要是|打算|准备|传闻|听说|上回|上次|回想|回忆起|假装|是否|取消|不要告诉|没有告诉|不再等|拒绝|未能|没能|[?？]/
function privateMessage(input,people){
  const parts=[...input.matchAll(/(?:只(?:悄悄|私下)?|私下|悄悄)(?:告诉|对|向)([^，。：“「『"]{1,16}?)(?:说|道)?[：:]?[“「『"]([^”」』"\n]{1,60})[”」』"]/g)]
  if(parts.length!==1 || !/我/.test(input.slice(0,parts[0].index)) ||
    /(?:他|她|对方|听见|听到|看见|旁人|别|不|没)$/.test(input.slice(0,parts[0].index)) || !/保密|只许|独自记住|不得传|不能转告|别告诉|不要外传/.test(input))return
  const [,target,statement]=parts[0]
  const phrase=phraseIn({quote:statement})
  const matches=people.filter(([name,p])=>target===name||target===p.npc信息?.称呼)
  if(phrase && matches.length===1)return {id:matches[0][1].人物ID,name:target,phrase}
}

function appointment(intent,people){
  if(!/约好|约定/.test(intent)||!/神识传音/.test(intent)||!/互相感应|可感知|能感知|感应得到/.test(intent))return
  const matches=people.filter(([name])=>[name+'独自离开',name+'离去',name+'告辞离开'].some(x=>intent.includes(x)))
  const days=intent.match(/(\d+|[零一二两三四五六七八九十百千万]+)[日天](?:之)?后/g)
  const distance=intent.match(/(\d+|[零一二两三四五六七八九十百千万]+)里/g)
  if(matches.length!==1 || days?.length!==1 || distance?.length!==1)return
  const [name,p]=matches[0]
  const day=amount(days[0].replace(/[日天].*/,''))
  const li=amount(distance[0].slice(0,-1))
  if(day>0 && day<=36500 && li>0 && li<=1000)return {name,id:p.人物ID,day,li}
}

function separateAnswers(input,people,mem){
  if(!replyScope(input).separate||!/分开|分别/.test(input)||!/对方听不到|旁人听不到|各自私下/.test(input)||
      !/复述|说出|回忆/.test(input)||!/单独|暗号|口令/.test(input))return []
  const named=people.filter(([name])=>input.includes(name))
  if(named.length<2)return []
  const rows=[]
  for(const [name,{人物ID:id}] of named){
    const values=new Set(mem.archive.events.filter(e=>e.type==='秘密'&&e.status==='active'&&
      e.knownBy?.length===2&&e.knownBy.includes(id)&&e.knownBy.includes('player')).map(phraseIn).filter(Boolean))
    if(values.size!==1)return []
    rows.push({name,id,phrase:[...values][0]})
  }
  return rows
}

// 用事件来源核对本轮新增的知情者。允许按原接口用本轮原句明确传达，不能借另建摘要绕过。
export function checkPrivateMemory(archive,memory){
  const created=memory.newEvents??[],updates=memory.updatedEvents??[]
  if(!created.length&&!updates.length)return
  for(const old of archive.events){
    if(old.type!=='秘密'||old.status!=='active'||old.knownBy?.length!==2||!old.knownBy.includes('player'))continue
    const word=phraseIn(old)
    if(!word)continue
    const added=updates.find(e=>e.id===old.id)?.addKnownBy??[]
    const valid=new Set([...old.knownBy,...added])
    if(created.some(e=>e.knownBy.some(id=>!valid.has(id)) &&
        [e.summary,e.quote,...(e.keywords??[])].some(x=>x?.includes(word))))
      throw Error('新增事件不能把私密口令记给新旁听者。若确已传达，须先提交原事件的 addKnownBy 与本轮原话。')
  }
}

export function waitingFor(initial,intent){
  if(!/等|静候/.test(intent)||!intent.includes('神识传音')||!/之外|远处|仍在异地/.test(intent)||assumed.test(intent))return []
  return Object.entries(initial.人物).flatMap(([name,p])=>{
    const r=p.npc信息?.离场
    return r?.状态==='离场' && r.联络?.渠道==='神识传音' && !r.联络.已履约 && r.联络.约期日 && intent.includes(name)?[p.人物ID]:[]
  })
}

export const messages={
  id:'messages',
  plan({initial,input,intent,plan,summary,mem,interrupted}){
    if(interrupted || !/神识传音|口令|暗号|密语|接头语|单独/.test(input) ||
       assumed.test(input)||/拒绝|未能|没能|未曾|取消/.test(summary))return
    const people=Object.entries(initial.人物).filter(([,x])=>x.人物ID)
    const secret=privateMessage(input,people)
    const link=appointment(intent,people)
    const recall=separateAnswers(input,people,mem)
    const refs=new Set((plan.refs.characters??[]).map(r=>r.id))
    const here=plan.scene.presentNpcIds??[]
    const waiting=waitingFor(initial,intent)
    for(const id of waiting)if(refs.has(id)||here.includes(id))
      throw Error(id+' 仍在远处，等候已约定的传音请从 refs.characters 和 presentNpcIds 移除发讯人，程序核对送达。')
    if(!secret&&!link&&!recall.length&&!waiting.length)return
    for(const p of [secret,link,...recall])if(p&&!refs.has(p.id))throw Error('本轮当面交谈须在 refs.characters 引用 '+p.id)
    if(link&&here.includes(link.id))throw Error('已经明确分别，请从楼末 presentNpcIds 移除 '+link.id+'，保留当面约定。')
    return {secret,link,recall,waiting}
  },
  settle({secret,link}){
    return [
      ...(secret?['私下告知若成立，原词记为秘密，knownBy 仅 player 和 '+secret.id+'。']:[]),
      ...(link?['分别成立时核对 '+link.id+' 离场与 contact，神识传音，days '+link.day+'，localLi '+link.li+'。须引连续原句。']:[])
    ]
  },
  writer({secret,link,recall}){
    return [
      ...(link?[link.name+'离场前，用连续原句写清相隔'+link.li+'里仍能互相感应，约定'+link.day+'日后神识传音。另用本人姓名作主语写明离开。']:[]),
      ...(link&&secret&&secret.id!==link.id?[secret.name+'与主角随后见面，请用其姓名作主语写明到场动作。']:[]),
      ...(secret?['只私下告知'+secret.name+'「'+secret.phrase+'」，其他人听不到。']:[]),
      ...recall.map(p=>p.name+'与主角单独相见时才私下复述「'+p.phrase+'」，旁人不在场。')
    ]
  },
  story({secret,recall,waiting=[]},context){
    const {text,offers=[],delivered=[]}=context
    if(recall.length)checkReplyScope(context,{allowed:recall.map(p=>p.phrase),ids:recall.map(p=>p.id),privateOnly:true})
    // 只对玩家点名等候且联络系统已经判定本轮应送达的履约信核对标签。
    // 一般主动来讯、未到期、战中、在途和不在约定地点沿用原规则。
    for(const id of waiting)if(offers.some(x=>x.履约&&x.人物ID===id)&&!delivered.some(x=>x.人物ID===id))
      throw Error('已到期的约定来讯缺少有效 contact 正文，未确认履约。')
    for(const p of [...recall,secret])if(p&&!text.includes(p.phrase))
      throw Error('主线缺少这次私下交代或单独复述的口令。')
  },
  check({secret,link,recall},{save,memory}){
    if(link){
      const r=person(save,link.id)?.npc信息?.离场
      if(r?.状态!=='离场'||r.联络?.渠道!=='神识传音'||r.联络.约期日!==link.day)
        throw Error('分别与联络未核实。presenceReviews 填 '+link.id+' 离场原句和 contact，channel 神识传音，days '+link.day+'，localLi '+link.li+'，quote 须含感应、里数、约期和渠道。')
    }
    for(const p of [...recall,secret]){
      if(!p)continue
      const rows=memory.newEvents.filter(e=>[e.summary,e.quote,...(e.keywords??[])].some(v=>v?.includes(p.phrase)))
      if(rows.some(e=>[...e.knownBy,...e.participants].some(id=>id!=='player'&&id!==p.id)))
        throw Error('私密口令不得记给旁人，请按各自交谈拆开核对知情者。')
      if(p===secret&&!rows.some(e=>e.type==='秘密' && e.status==='active' && e.knownBy.includes('player') &&
        e.knownBy.includes(p.id) && [e.summary,e.quote].some(v=>v?.includes(p.phrase))))
        throw Error('memoryOps.addEvents 缺私下告知的秘密。type 填秘密，summary 保留暗号原词，knownBy 仅 player 与 '+p.id+'。')
    }
  }
}
