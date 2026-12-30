// S5 本地样例。只接已经解析的终态条目，不解析包、执行脚本或回写正式图谱。
export function projectWorld(data,{places=[],persons=[]}={}) {
  const result=structuredClone(data)
  const {rawGraph:graph,loreDomains,npcCatalog}=result
  const domains=new Map(loreDomains.map(pack=>[pack.domain.id,pack]))
  const nodes=new Map(graph.nodes.map(n=>[n.id,n]))
  const ids=new Set([...graph.nodes,...graph.routes,...graph.junctions,...npcCatalog].map(x=>x.id))
  function reserve(id) {
    if (typeof id!=='string' || !id.includes(':') || ids.has(id)) throw Error('工坊编号无效或重复 '+id)
    ids.add(id)
  }

  for (const {id,name,from,brief} of places) {
    const base=nodes.get(from)
    const pack=domains.get(base?.domainId)
    if (!pack || base.hidden) throw Error('渡口缺少可用的接入地点 '+from)
    reserve(id)
    const routeId=id+':approach'
    reserve(routeId)
    // 样例仅画出临近支路，归属按显式 domainId 解析，不能从工坊 ID 推算州号。
    const {domainId,domain}=base
    const coord=[base.coord[0]+1,base.coord[1]]
    while (graph.nodes.some(n=>n.coord[0]===coord[0] && n.coord[1]===coord[1])) coord[0]++
    const point={id,name,domainId,domain,type:'港口',tier:'低',hidden:false,coord,areas:[...(base.areas??[])],desc:brief}
    graph.nodes.push(point)
    nodes.set(id,point)
    graph.routes.push({id:routeId,name:'渡口支路',type:'商路',domainId,domain,flow:'both',
      from,to:id,via:[from,id],lengthG:coord[0]-base.coord[0],desc:''})
    graph.stats.nodes++
    graph.stats.routes++
    graph.stats.tiers.低++
    pack.nodes.push({id,name,template:'城镇枢纽',tier:'低',hidden:false,brief,public:{overview:brief},
      trigger:{mode:'auto',keys:[name]},roster:[]})
  }

  for (const {id,name,home,role,manner,summary} of persons) {
    reserve(id)
    const place=domains.get(nodes.get(home)?.domainId)?.nodes.find(n=>n.id===home)
    if (!place) throw Error('船师缺少常驻地志 '+home)
    const roster=place.roster??=[]
    if (roster.some(row=>row.name===name)) throw Error('船师与常驻人物重名 '+name)
    // 仅姓名传入正式生成器。其余文案只进入公开资料，不接受外部工具名、数值和生成选项。
    const args={姓名:name,种族:'人族',L:1.4,元阳:true,元阴:null,同阶实力:'普通',战斗倾向:['炼体'],生平:['散修出身']}
    const mode='blueprint'
    roster.push({npcId:id,name,role,summary,mode,tool:'generate_character',args:structuredClone(args)})
    npcCatalog.push({id,name,role,summary,mode,args,homeNodeId:home,home:place.name,importance:'普通人物',
      layers:{public:{identity:role,appearance:'双手布满划桨留下的老茧。',manner}}})
  }
  return result
}
