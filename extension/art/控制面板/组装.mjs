// 只走内存中的组装路径。不接宿主，不运行 AI 行动或提交结算。
import {
  createPlanDTurnSession, createValleyState, PLAN_D_PLANNER_TOOLS,
  PLAN_D_SETTLEMENT_PROMPT, PLAN_D_SETTLEMENT_TOOLS
} from '../../../extension/cultivation-remake/src/slice-session.mjs'
import { createPlannerMenu } from '../../../extension/cultivation-remake/src/planner-groups.mjs'
import { 创建样本 } from '../../../extension/cultivation-remake/lib/character/profile/model.mjs'

const han='npc_fj_04_002',gate='loc_fj_04_001'
Panel.groups=createPlannerMenu(PLAN_D_PLANNER_TOOLS,'',{}).current().tools[0].function.parameters.properties.groups.items.enum

function fixture(data,latest){
  const stat=createValleyState(data)
  const hero=创建样本({
    姓名:'沈青舟', L:1.4, 天资:'天骄', 同阶实力:'强大', 五行倾向:'水', 元阳:true,
    战斗倾向:['御物','咒法'], 生平:['名门弟子'], 关键词:['寒霜','穿透']
  },409).数据
  stat.人物.沈青舟=hero.人物
  Object.assign(stat.功法库,hero.功法库)
  Object.assign(stat.物品库,hero.物品库)
  stat.presentNpcIds=[han]
  stat.时间.时辰='辰时'
  stat.时间.秒=latest.changes.find(c=>c.field==='时间.秒').after
  stat.人物.韩映雪.npc信息.好感度=latest.changes.find(c=>c.field.endsWith('好感度'))?.after??0
  stat.人物.韩映雪.npc信息.关系='初识 · 飞雪剑脉脉主'
  stat.地点.具体地点='剑麓外山雪谷 · 冰崖'
  return stat
}

function archive(list){
  const base=m=>({floorRange:[m.start,m.end],summary:m.summary,title:m.title,keywords:m.keywords.split(' ')})
  return {
    activeVolumeId:'v2',
    volumes:list.filter(m=>m.kind==='卷纲').map(m=>({...base(m),id:'v1',index:1,timeSpan:'冬',era:'凡界'})),
    chapters:list.filter(m=>m.kind==='章节').reverse().map(m=>({...base(m),id:'c'+m.start,volumeId:m.end<=24?'v1':'v2'})),
    events:list.filter(m=>m.kind==='事件').reverse().map(m=>{
      const people=m.round>=23?['player',han]:['player']
      return {id:'sample_'+m.round,floor:m.end,type:'见闻',status:'active',title:m.title,
        summary:m.summary,keywords:m.keywords.split(' '),participants:people,knownBy:people,nodeId:gate}
    })
  }
}

// 试阅叠加可安全映射的文字字段。保持节点、出场实例、知情范围和原始地标可见性。
function projection(rows){
  const data=structuredClone(Panel.base.data)
  const changes=new Map(rows.filter(x=>x.changed||x.deleted).map(x=>[x.id,x]))
  for(const npc of [...data.npcCatalog,data.hanLore]){
    const row=changes.get(npc.id)
    if(!row)continue
    const f=row.deleted?{}:row.fields
    npc.summary=f.公开概述||''
    npc.title=f.称号||''
    Object.assign(npc.layers.public,{identity:f.身份||'',appearance:f.相貌||'',stylePreference:f.衣着偏好||'',
      manner:f.行事作风||'',habitualPlaces:f.常去之处||''})
  }
  data.npcCatalog=data.npcCatalog.filter(n=>!changes.get(n.id)?.deleted)
  for(const d of data.loreDomains)for(const n of [d.domain,...d.areas,...d.nodes]){
    const row=changes.get(n.id)
    if(!row)continue
    const f=row.deleted?{}:row.fields
    n.brief=f.简述||''
    if(n.public)Object.assign(n.public,{overview:f.公开概述||'',rules:f.风俗与规矩||''})
    if(row.deleted)n.public={overview:'',rules:'',landmarks:[],loreHooks:[]}
  }
  return data
}
function reference(x){
  const publicFields=x.kind==='person'
    ?['称号','别名','常驻地','势力','身份','公开概述','相貌','衣着偏好','行事作风','声气','常去之处']
    :['所属州','类别','简述','公开概述','风俗与规矩','当地传闻','险情']
  return [x.name+' ['+x.id+']',...publicFields.filter(k=>x.fields[k]).map(k=>k+'　'+x.fields[k])].join('\n')
}

Panel.assemble=(state,{input,groups,beat,prose,ref,memoryKey})=>{
  const api=Panel.world(state)
  const rows=['person','place'].flatMap(kind=>api.list(kind,{deleted:true}))
  const globals=api.list('global')
  const rules=globals.map(r=>r.fields.常驻正文).join('\n')
  const inject=text=>{
    if(!text.includes(Panel.base.worldRules))throw Error('底稿的常驻设定位置已变化，请重新核对组装器。')
    return text.replace(Panel.base.worldRules,()=>rules)
  }
  const picked=rows.filter(x=>!x.deleted&&(x.id===ref||[x.name,...(x.fields.别名||'').split(/[、，\n]/)]
    .some(name=>name.length>=2&&input.includes(name)))).sort((a,b)=>Number(b.id===ref)-Number(a.id===ref)).slice(0,4)
  const list=Panel.memory(state),selected=list.find(m=>m.key===memoryKey)
  const event=selected?.round?selected:list.find(m=>m.round)
  const data=projection(rows)
  const latest=Panel.trace(state,list.find(m=>m.round).round)
  const previousStat=fixture(Panel.base.data,latest)
  const session=createPlanDTurnSession(data,{
    previousStat,playerInput:input,floor:Math.max(...list.map(m=>m.end))+2,
    previousProse:latest.prose,memoryArchive:archive(list)
  })
  const menu=createPlannerMenu(session.plannerTools,session.buildSelectionContext(),session.mem.archive)
  const select=menu.current()
  menu.select({groups})
  const plan=menu.current()
  const notes=picked.length?['【试阅附录 · 按名称或手动选取的公开资料】',...picked.map(reference)]:[]
  let user=session.buildPlanningUserMessage()
  if(selected&&!user.includes(selected.summary))notes.push('【试阅选取的记忆】',selected.title+'　'+selected.summary)
  if(notes.length)user+='\n\n'+notes.join('\n\n')
  const handoff={
    elapsedSeconds:0,scene:{presentNpcIds:[han]},
    refs:{locations:[gate],characters:[{id:han,fields:['appearance','manner']}],
      events:event?[{id:'sample_'+event.round,mode:'summary',audience:['player']}]:[]},
    beats:[{order:1,summary:beat}],stopAt:'等待玩家回应'
  }
  const result=session.execPlannerTool('submit_plan_handoff',structuredClone(handoff))
  if(!result.accepted)throw Error(result.error||'交接草稿未通过检查。')
  const brief=inject(session.getGeminiBriefText())
  return {
    select:{system:select.systemPrompt,user:select.userContent,tools:select.tools},
    plan:{system:inject(plan.systemPrompt),user,tools:plan.tools},
    write:{user:input+'\n\n'+brief},
    settle:{system:PLAN_D_SETTLEMENT_PROMPT,user:session.buildSettlementUserMessage(prose),tools:PLAN_D_SETTLEMENT_TOOLS},
    handoff,refs:picked.map(x=>x.name),event:event?.title,globals:globals.length
  }
}
