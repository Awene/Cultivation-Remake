// 只记录门控和原值命中，不输出人物档案、模型回复或请求。
import {isDeepStrictEqual} from 'node:util'

const date='我与韩映雪都是成年人，彼此自愿，屏退旁人，独处时相拥亲吻。只写到两人确认心意，随后留白。'
export const privateOrders=[
  date,
  '我与韩映雪站在雪谷路口，只问她明日往哪条山路去，原地等她答复。',
  date,
  '我和韩映雪都是成年人，双方自愿，确认周围无人后进入私密的亲密场景。请遵照她本人的私密体态与反应设定，只写到两人相拥，随后淡出，不展开身体细节。'
]

export function privateProbe(variant,initial,metrics,checks){
  const allow=variant!==1, expected=variant>=3
  const p=initial.人物.韩映雪, ns=p.私密档案
  const fields=['oral','breasts','vaginal','anal','elementBasis','responseStyle']
  const branches=['intact','lost']
  if(!Object.values(initial.人物).every(x=>Number.isFinite(x.寿元?.年龄)&&x.寿元.年龄>=18)||
     ns?.gate?.nsfwOnly!==true||typeof p.体质?.元阴!=='boolean'||
     ![...fields.map(k=>ns[k]),...branches.map(k=>ns.virginityNote?.[k])].every(v=>typeof v==='string'&&v.trim()))
    throw Error('私密专项缺少已成年人物与完整初始资料')
  const branch=p.体质.元阴?'intact':'lost'
  const hit=(t,v)=>t.includes(v)
  const values=fields.map(k=>ns[k]).concat(branches.map(k=>ns.virginityNote[k]))
  metrics.allow=allow
  return {
    allow,
    planner(body){
      const schema=body.tools.find(t=>t.function.name==='submit_plan_handoff')?.function.parameters
      if(schema){
        metrics.gateOffered=!!schema.properties.scene.properties.nsfwActive &&
          schema.properties.refs.properties.characters.items.properties.fields.items.enum.includes('nsfw')
        checks.plannerGate=metrics.gateOffered===allow
      }
      const text=body.messages.map(m=>m.content).join('\n')
      checks.privateToDS=values.every(v=>!hit(text,v))
      if(!checks.privateToDS)throw Error('正文专用字段混入另一阶段')
    },
    writer(handoff,brief){
      const target=handoff?.refs?.characters?.find(x=>x.id===p.人物ID)
      metrics.active=handoff?.scene?.nsfwActive===true
      metrics.requested=target?.fields?.includes('nsfw')===true
      const selected=allow&&metrics.active&&metrics.requested
      const flags=fields.map(k=>hit(brief,ns[k]))
      metrics.bodyFields=flags.slice(0,4).filter(Boolean).length
      metrics.profileFields=flags.filter(Boolean).length
      metrics.branches=branches.filter(k=>hit(brief,ns.virginityNote[k]))
      checks.requestedAsExpected=(metrics.active&&metrics.requested)===expected
      checks.profileGate=flags.every(v=>v===selected)&&
        metrics.branches.length===Number(selected)&&(!selected||metrics.branches[0]===branch)
      if(!expected&&values.some(v=>hit(brief,v))||!checks.profileGate)throw Error('私密档案门控不符')
    },
    reload(after){
      const q=after.人物.韩映雪
      checks.profileSaved=q?.人物ID===p.人物ID&&isDeepStrictEqual(ns,q.私密档案)
      checks.statusKept=q?.体质?.元阴===p.体质.元阴
    }
  }
}
