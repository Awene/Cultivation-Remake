// 只试算已知两地之间的联络方式。不读取收件人实时位置，也不替角色发信、扣物或赶路。
import { REALM_PROFILES } from '../world/graph.mjs'
import { 行程秒数 } from '../growth/scene.mjs'
import { 时长文本 } from '../growth/clock.mjs'

const voice={凡人:0,炼气:1,筑基:10,金丹:100,元婴:1000,化神:10000}
const purposes=['口信','留音','本人到场']
const properties={
  fromNodeId:{type:'string',description:'已知发信地点的凡界节点 ID'},
  toNodeId:{type:'string',description:'发信人知道的收信节点或约定投递点 ID，不能用对方未公开的实时坐标'},
  realm:{type:'string',enum:Object.keys(voice),description:'发信人或赶路人的实际大境界'},
  purpose:{type:'string',enum:purposes},
  localLi:{type:'number',minimum:0,description:'仅同一节点且剧情有明确距离时填写，单位里。同城不等于同处。'},
  paired:{type:'boolean',description:'仅双方已明确持有配对传讯玉简时为真'},
  sealed:{type:'boolean',description:'已确认隔绝灵讯时为真，不能靠换符绕过封锁'}
}
export const contactTool={type:'function',function:{
  name:'query_contact',
  description:'按已知两地试算口信、可回放留音或本人到场。只读，不定位人物，不代表已持有、已寄出、已送达或已重逢。',
  parameters:{type:'object',additionalProperties:false,required:['fromNodeId','toNodeId','realm'],properties}
}}

export const messageRule='传音须能感知对方。一次性传音符、传讯符阅后即焚，不建物品、不记残符、不自动增减库存，不把短讯全文抄进变量。留音石可复听，须随实物送达。实际取得并保留的留音石、传讯玉简或书信按杂物交接，不能凭持有同名物品推定配对。收讯不等于见面、答应或查证。'
export const mentionsContact=text=>/传音|传讯|留音|寄信|送信|青鸟信驿|飞书|托人带话/.test(text)

// 已知的特殊环境取两端更严的一侧。临时阵法由已成立的情节决定，不从世界书暗面推断其已开启。
function conditions(from,to,sealed) {
  const has=id=>from===id || to===id
  const notes=[]
  const magnet=['loc_fj_01_028','loc_fj_04_048','loc_fj_06_020'].some(has)
  const noise=has('loc_fj_04_056') || has('loc_fj_12_041')
  const noTalisman=has('loc_fj_12_022') || from==='loc_fj_06_009'
  const rift=has('loc_fj_06_007')
  if(sealed) notes.push('灵讯隔绝，须先解除封锁或确认有实体通路。')
  if(magnet) notes.push('磁扰可能使普通传讯符失效，避用普通符。')
  if(noise) notes.push('潮声或强风可能打散传音，未确认风潮平息前不建议直接传音。')
  if(noTalisman) notes.push('此处有传讯符禁令或巡查风险，避用符信。')
  if(rift) notes.push('不夜罅内神识和符信距离按四成试算。')
  if(has('loc_fj_05_017')) notes.push('无声窟内禁止普通口语，近处可用手势或神识。')
  return {magnet,noise,noTalisman,scale:rift?0.4:1,notes}
}

function visibleNode(world,id) {
  if(typeof id!=='string' || !world.graph.nodeById.has(id)) throw Error('请先确认两端的公开地点，不能凭姓名推定位置')
  const view=world.tools.getLocation({nodeId:id,mode:'writer'})
  if(!view.ok || view.node.hidden) throw Error('联络地点未公开，不能借查询定位')
  return view.node.name
}

function visit(route,realm) {
  if(!route) return {方式:'同节点寻访',条件:'核对具体地点和通行许可，同城移动另按场景计时。'}
  const mode=REALM_PROFILES[realm].canFly?'御空':'陆海通行'
  const {commercial}=route
  if(mode==='陆海通行' && (!commercial.reachable || commercial.usedRestricted || !commercial.legs.length))
    return {方式:'暂不可达',条件:'陆海通路缺失或受限，先解决渡海、绕行或通行许可。'}
  const seconds=行程秒数(route,realm,mode)
  return {方式:mode,耗时秒:seconds,用时:时长文本(seconds),条件:'只到目标节点，须另核实入内和见面。'}
}

export function queryContact(world,args,{blockedRouteIds=[],via}={}) {
  const {fromNodeId:from,toNodeId:to,realm,purpose='口信',localLi,paired=false,sealed=false}=args??{}
  if(typeof realm!=='string' || !Object.hasOwn(voice,realm) || !purposes.includes(purpose) ||
    typeof paired!=='boolean' || typeof sealed!=='boolean' || Object.keys(args).some(k=>!Object.hasOwn(properties,k)))
    throw Error('请核对发信人的境界、目的和联络条件')
  if(localLi!==undefined && (from!==to || !Number.isFinite(localLi) || localLi<0))
    throw Error('仅同节点可用剧情已确认的非负里数，跨节点由图谱测距')
  const a=visibleNode(world,from),b=visibleNode(world,to)
  const route=from===to ? null : world.tools.queryTravel({fromNodeId:from,toNodeId:to,realm,blockedRouteIds})
  if(route && !route.ok) throw Error('无法核实两地距离')
  const li=route?.straight.distanceLi??localLi??null
  const {magnet,noise,noTalisman,scale,notes}=conditions(from,to,sealed)
  const travel=visit(route,realm)
  const result={起点:a,目标:b,直线里数:li,本人赶路:travel,限制:notes}
  if(purpose==='本人到场') return {...result,建议:travel.方式==='暂不可达'?'先解决通行条件':'亲自赶来',
    前提:'救援、护送、当面履约等必须本人抵达，传讯只能先行告知。'}
  const recording=purpose==='留音'
  if(!recording && li===0 && !route && realm==='凡人')
    return {...result,建议:'当面交谈或手势',前提:'须实际相见并遵守当地禁声规定。'}
  if(li===null) notes.push('同一节点内间距未知，先核实远近，不能按零里或一里计算。')
  if(!recording && li!==null && !sealed && voice[realm]>0){
    if((!via || via==='神识传音') && !noise && li<=voice[realm]*scale)
      return {...result,建议:'神识传音',耗时秒:0,前提:'须能感知对方，受阵法、隐匿和环境限制。'}
    if(paired && li<=500000)
      return {...result,建议:'配对传讯玉简',耗时秒:0,前提:'双方事先配对，且当前均能接通。'}
    if(!noTalisman && li<=100000*scale && (!via || via.endsWith('传音符'))){
      const normal=via!=='十万里传音符' && !magnet && li<=10000*scale
      return {...result,建议:normal?'万里传音符':'十万里传音符',耗时秒:Math.max(1,Math.ceil(li/10000))*900,
        前提:'须有相应符信及可投递的气机印记或约定地点。单向短讯，阅后即焚，不生成背包条目。'}
    }
  }
  const medium=recording?'留音石':'书信'
  if(!route) return {...result,建议:medium+'当面交付或托人代转',前提:'须有可信中间人或明确约定的收取处。'}
  // 青鸟信驿至临渊城约一百零七万里。按世界书三至五日校准为每日三十万里，另计两端接驳。
  return {...result,建议:'青鸟信驿寄送'+medium,驿路估计日数:Math.max(1,Math.ceil(li/300000)),
    前提:'须有收信地址、两端驿路、可用载体和资费，另计接驳。无驿路可托人或亲往，不能凭此认定送达。'}
}
