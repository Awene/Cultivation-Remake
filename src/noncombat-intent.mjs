import {actionFrames,characterTargets,occurrences} from './action-intent.mjs'

// 盗取会产生带有行动者、对象及成败的正式面板。先核对本轮实际行动，不用隐匿状态推定占有意图。
// 分开“偷偷”这种方式和移动财物的谓语；单独的翻看、摸动、借阅不提供第二项证据。
const conceal=/隐身|隐匿|趁.{0,12}(?:不备|不注意|分神|没看|转身)/
const covert=/偷偷|悄悄|悄然|暗中|神不知鬼不觉/
const taking=/取走|拿走|拿去|带走|摸走|抽走|收走|揣走|收入(?:我的?)?(?:囊中|怀中|储物袋)|塞进(?:我|自己)的?(?:怀里|口袋|储物袋)/
const theft=/盗取|(?<![小偷])偷(?:走|取|拿(?!起)|窃|盗|来|出)|窃(?:取|走)|顺(?:手)?(?:牵羊|走)|扒走|据为己有|占为己有/
// 单字“偷”须有对象或数量。“偷偷”“偷听”“偷看”等不因包含同一字就成为取得行为。
function acquisition(part,refs,hidden){
  const verb=theft.exec(part)
  if(verb)return {verb,explicit:true}
  const single=/(?<![小偷])偷(?!偷)/.exec(part)
  if(single){
    const object=part.slice(single.index+1)
    if(refs.some(m=>m.at===single.index+1)||/^(?:[一二两三四五六七八九十几半\d]|[他她]的|这|那|对方|东西|枚|件|个|点|些)/.test(object))
      return {verb:single,explicit:true}
  }
  const take=(hidden||covert.test(part))&&taking.exec(part)
  if(take)return {verb:take,explicit:false}
}
const revise=/^(?:我|本人|主角)?(?:改(?:为|成|去|偷|盗|拿)|更正|换成|还是只|转而只)/
const negative=/(?:不|未|别|没|勿|放弃|取消|拒绝)(?:要|再|去|会|许|能|想|打算|准备|尝试|继续|实际|真的|敢|准|同意)*$/

function attempts(input,save,player){
  const targets=characterTargets(save,player),labels=[...targets.keys()]
  const active=[]
  let last,referent,hidden=false,other=false
  for(const f of actionFrames(input,player,labels)){
    if(f.reset){other=false;referent=undefined;hidden=false}
    if(f.actor!=='implicit')other=f.actor==='other'
    if(other||f.delegate||f.stage!=='current')continue
    const text=f.direct.replace(/\s/g,'')
    const amend=f.revision?.kind==='replace'||revise.test(text)
    const revoked=f.mode==='cancel'&&/(?:撤回|取消|撤销|收回|作废|算了)/.test(text)||
      f.mode==='negative'&&/(?:不|别|勿)(?:要|再|去)?(?:偷|盗|取走|拿走|顺走)/.test(text)
    if(f.undo||revoked||f.revision?.kind==='withdraw'||f.revision?.kind==='pause'||amend){
      const prior=active.at(-1)
      const named=revoked?occurrences(text,labels).map(m=>targets.get(m.label)):[]
      if(prior&&(!named.length||named.includes(prior.target))&&(f.undo?prior.source===f.undo:prior.source===last)){
        active.pop()
        // “改为乙”只替换紧邻的一次盗取的对象，独立出现时不能授权新动作。
        const value=f.revision?.value
        if(value&&targets.get(value)){
          active.push({source:f.direct,target:targets.get(value)})
          last=f.direct
          continue
        }
      }
    }
    const contrast=f.mode==='negative'?text.split('而是').at(1):null
    if(f.mode!=='act'&&!contrast)continue
    last=f.direct
    // 并列的动作各找自己的取得谓语和对象，不从全段汇总人名或把前一人的物品移给下一人。
    const parts=(contrast||text).split(/(?:然后|随后|接着|并且|同时|并(?!不)|再|又|而是|、)/)
    for(const part of parts){
      if(!part)continue
      const refs=occurrences(part,labels)
      const named=refs.map(m=>targets.get(m.label))
      if(conceal.test(part))hidden=true
      if(/现身|解除隐身|显露身形/.test(part))hidden=false
      const action=acquisition(part,refs,hidden)
      if(action){
        const {verb,explicit}=action
        const before=part.slice(0,verb.index),after=part.slice(verb.index+verb[0].length)
        if(!explicit&&/(?:借(?:用|走|阅|来|给)|归还|放回|翻看|查看|看看|验看|讨回|自己的|递给我|送给我|交给我|允许|同意)/.test(part.replace(/(?:塞进|收入)自己的/,'')))continue
        if(negative.test(before)||/^(?:来|走|得|取|到)?的/.test(after)||
           /(?:被|询问|问起|如何|练习|演示|讲述|讨论|提到|假装|阻止|防止|打算|计划|准备|让|请|命令|叫|劝|以为|怀疑|能否|是否|想看|看看|查看|研究|观察|检查)/.test(before)||
           /[？?]|(?:借用|借阅|借来|归还|放回|取回自己的)/.test(part))continue
        const local=new Set(named)
        if(!local.size&&/[他她]|对方|此人|其中|里面/.test(part)&&referent!==undefined)local.add(referent)
        if(local.size>1||local.has(null))continue
        active.push({source:f.direct,target:[...local][0]})
      }
      if(named.length)referent=named.length===1?named[0]:null
    }
  }
  return active
}

export function authorizeNoncombat({name,args,input,before,player}){
  if(name!=='noncombat_check'||args.scene!=='盗取'||(args.actorName??player)!==player)return
  const orders=attempts(input,before,player)
  if(!orders.length)throw Error('未确认玩家本轮有盗取行动。按实际动作处理，不用盗取代替隐匿、查看或挪动物品；日常动作无需判定。')
  const single=before.presentNpcIds?.length===1&&before.人物[args.targetName]?.人物ID===before.presentNpcIds[0]
  if(!orders.some(o=>o.target===args.targetName||o.target===undefined&&single))
    throw Error('盗取的防守方与玩家指明的对象不符或无法唯一确认，请核对本次行动的对象。')
}
