import test from 'node:test'
import assert from 'node:assert/strict'
import { loadDefaultWorldSystem, validateLorePack } from './index.mjs'

const world = loadDefaultWorldSystem()
const { graph, lore, tools, vision } = world

test('十七州图谱与各州世界书逐点对应，通行线完整', () => {
  assert.equal(graph.domains.length, 17)
  assert.ok(graph.nodes.length >= 1124)
  assert.equal(graph.areas.length, 125)
  assert.ok(graph.routes.length >= 221)
  assert.equal(graph.routeById.size, graph.routes.length)
  assert.equal(graph.raw.stats.unSnappedRoutes, 0)
  assert.equal(graph.raw.stats.dupNodes, 0)
  const ids = lore.listCustomLoreIds()
  for (const key of ['domains', 'areas', 'nodes']) {
    assert.deepEqual(ids[key].sort(), graph[key].map(x => x.id).sort())
  }
  assert.ok(graph.junctions.length > 0, '应自动生成跨线 T 字交汇点')
  assert.equal(graph.domainByCode.get('04')?.name, '辰州')
  assert.equal(graph.domainByCode.get('07')?.name, '沧洲')
  assert.equal(graph.domainByCode.get('17')?.name, '梵洲')
  assert.equal(graph.nodeById.get('loc_fj_04_001')?.name, '天玄剑宗')
})

test('三处新地志均取自世界书，并使用各自的公开介绍', () => {
  for (const [id, name, field, detail] of [
    ['loc_fj_01_041', '悬海宫', 'overview', '锚索'],
    ['loc_fj_01_042', '搁星船坞', 'overview', '星孔'],
    ['loc_fj_07_053', '东渊观潮阶', 'brief', '幻雾界碑']
  ]) {
    const place = lore.getNodeLore(id)
    assert.equal(place.name, name)
    assert.equal(place.isPlaceholder, false)
    assert.ok(place[field].includes(detail), name)
    assert.equal(tools.searchNodes({query:name}).items[0].id, id)
  }
})

test('旧地名可查、可定位、可寻路，存回正式编号和现名', () => {
  for (const [alias, name, domain, id, other] of [
    ['黑市', '舷下夜市', '辰州', 'loc_fj_04_062', '锦州'],
    ['瀑布', '锦源瀑', '锦州', 'loc_fj_03_056', '辰州']
  ]) {
    for (const query of [alias, name]) {
      const hit = tools.searchNodes({ query, domain }).items[0]
      assert.equal(hit.id, id)
      assert.equal(hit.name, name)
      assert.equal(tools.getLocation({ nodeId: query }).node.nodeId, id)
    }
    const saved = tools.validateLocationUpdate({ 节点: alias, 地域: domain, 具体地点: alias })
    assert.ok(saved.ok && saved.repaired)
    assert.equal(saved.value.节点, id)
    assert.equal(saved.value.节点名, name)
    assert.equal(saved.value.具体地点, name)
    assert.equal(tools.validateLocationUpdate({ 节点: id, 具体地点: alias }).value.具体地点, name)
    assert.equal(tools.validateLocationUpdate({ 节点: alias, 具体地点: alias + '旁' }).value.具体地点, alias + '旁')
    assert.equal(tools.validateLocationUpdate({ 节点: alias, 地域: other }).ok, false)
    assert.ok(!tools.searchNodes({ query:alias, domain:other }).items.some(x=>x.id===id))
    const overrides = {nodes:{[id]:{hidden:true}}}
    assert.equal(tools.getLocation({nodeId:alias,mode:'writer',overrides}).ok,false)
  }
  const a = tools.queryTravel({ fromNodeId:'黑市', toNodeId:'瀑布' })
  assert.ok(a.ok)
  assert.deepEqual(a, tools.queryTravel({ fromNodeId:'loc_fj_04_062', toNodeId:'loc_fj_03_056' }))
  assert.equal(tools.searchNodes({ query:'南礁黑市岛' }).items[0].name, '南礁黑市岛')
})

test('search_nodes 支持名称、域筛选、近邻排序与隐蔽点过滤', () => {
  const byExact = tools.searchNodes({ query: '天玄剑宗' })
  assert.equal(byExact.items[0].id, 'loc_fj_04_001')

  const byDom = tools.searchNodes({ domain: '梵洲', type: '宗门' })
  const sectNames = byDom.items.map(x => x.name)
  assert.ok(sectNames.includes('菩提禅宗'))
  assert.ok(sectNames.includes('幽冥府'))
  assert.ok(sectNames.includes('血莲密教'))

  // 隐蔽点过滤：若把某点标为 hidden，includeHidden=false 时应隐藏，发现后可见
  const target = tools.searchNodes({ query: '黑市', domain: '辰州' }).items[0]
  assert.ok(target)
  const overrides = { nodes: { [target.id]: { hidden: true } } }
  const hiddenOut = tools.searchNodes({ query: '黑市', domain: '辰州', includeHidden: false, overrides })
  assert.equal(hiddenOut.items.length, 0)
  const revealedOut = tools.searchNodes({ query: '黑市', domain: '辰州', includeHidden: false, overrides, discoveredIds: [target.id] })
  assert.equal(revealedOut.items.length, 1)
})

test('query_travel 长途跨州：辰州松津城 → 旸洲蓬莱仙宗（直线飞越 + 商路双参考）', () => {
  const from = tools.searchNodes({ query: '松津城' }).items[0]
  const to = tools.searchNodes({ query: '蓬莱仙宗' }).items[0]
  assert.ok(from && to)

  const resQi = tools.queryTravel({ fromNodeId: from.id, toNodeId: to.id, realm: '炼气' })
  assert.equal(resQi.ok, true)
  assert.equal(resQi.straight.canFly, false)
  assert.ok(resQi.straight.domains.length >= 4, '直线飞越应穿过多个大地域')
  assert.ok(resQi.summaryText.includes('松津城') && resQi.summaryText.includes('蓬莱仙宗'))

  const resYuanYing = tools.queryTravel({ fromNodeId: from.id, toNodeId: to.id, realm: '元婴' })
  assert.equal(resYuanYing.straight.canFly, true)
  assert.ok(resYuanYing.straight.estimatedFlyDays > 0)
  assert.ok(resYuanYing.commercial.reachable, '松津城到蓬莱仙宗应能沿凡界海陆商网连通')
  assert.ok(resYuanYing.commercial.legs.length >= 3)
})

test('query_travel 孤岛/禁地：自动给出抵最近出海港前段 + 末段跨海提示', () => {
  const from = tools.searchNodes({ query: '天玄剑宗' }).items[0]
  const target = tools.searchNodes({ domain: '荒洲', limit: 20 }).items.find(x => (graph.adj.get(x.id)?.length || 0) === 0)
  assert.ok(target, '荒洲内应有无商路直达的原始禁地点')
  const res = tools.queryTravel({ fromNodeId: from.id, toNodeId: target.id, realm: '金丹' })
  assert.equal(res.ok, true)
  // 荒洲岛若有外海航线接入岛岸，则可经岛岸越野抵达；若为彻底隔海孤岛，则应给出最近出海港 seaGap
  assert.ok(res.commercial.reachable || (res.commercial.seaGap && res.commercial.legs.length > 0))
})

test('query_travel 双不在路点自动 A→A1→...→B1→B 越野上下路衔接', () => {
  const a = tools.searchNodes({ query: '巨兽墓场', domain: '辰州' }).items[0]
  const b = tools.searchNodes({ query: '扶桑神木', domain: '旸洲' }).items[0]
  assert.ok(a && b)
  assert.equal(graph.adj.get(a.id).length, 0, '巨兽墓场不在主商路上')
  const res = tools.queryTravel({ fromNodeId: a.id, toNodeId: b.id, realm: '炼气' })
  assert.equal(res.ok, true)
  assert.equal(res.commercial.reachable, true, '双不在路点应通过同陆越野自动上下路连通')
  assert.equal(res.commercial.usedOverland, true)
  assert.equal(res.commercial.legs[0].isOverland, true, '首段应为越野上路 A→A1')
  assert.ok(res.commercial.legs.some(l => !l.isOverland), '中段应走正式商路/海航 A1→B1')
})

test('query_travel 同陆近邻抄近：扶桑神木东↔西走陆地穿行而非绕大圈', () => {
  const east = tools.searchNodes({ query: '扶曜大社', domain: '旸洲' }).items[0]
  const west = tools.searchNodes({ query: '东鞍巫寨', domain: '泽州' }).items[0]
  assert.ok(east && west)
  const res = tools.queryTravel({ fromNodeId: east.id, toNodeId: west.id, realm: '炼气' })
  assert.equal(res.ok, true)
  assert.equal(res.commercial.reachable, true)
  assert.ok(res.commercial.totalG < 110, '应走陆地穿行近路而非南北绕大圈，实得: ' + res.commercial.totalG)
  assert.equal(res.commercial.usedOverland, true)
})

test('query_travel 地面屏障规则：非飞行陆路须绕行，御空飞行者可直接飞越', () => {
  const north = tools.searchNodes({ query: '收帆驼坞', domain: '赤州' }).items[0]
  const south = tools.searchNodes({ query: '凿湖埠', domain: '梁州' }).items[0]
  assert.ok(north && south)
  assert.ok(graph.barriers.length >= 1, '应载入绝行岭天堑屏障')

  // 1. 炼气（不能飞行）：明确阻断，陆海路线必须东西绕行
  const resQi = tools.queryTravel({ fromNodeId: north.id, toNodeId: south.id, realm: '炼气' })
  assert.equal(resQi.ok, true)
  assert.equal(resQi.straight.canFly, false)
  assert.ok(resQi.straight.barriers.length >= 1, '应标出所跨地面屏障')
  assert.ok(resQi.summaryText.includes('绝行岭天堑屏障') && resQi.summaryText.includes('陆路绝不可直越'))
  assert.equal(resQi.commercial.reachable, true)
  assert.ok(resQi.commercial.totalG > 140, '非飞行陆路被屏障阻断后必须绕行，实得 totalG=' + resQi.commercial.totalG)

  // 2. 金丹（可御空飞行）：可直飞越岭，同时陆海商路参考仍遵守绕行
  const resJinDan = tools.queryTravel({ fromNodeId: north.id, toNodeId: south.id, realm: '金丹' })
  assert.equal(resJinDan.ok, true)
  assert.equal(resJinDan.straight.canFly, true)
  assert.ok(resJinDan.summaryText.includes('可直接御空飞越'))
  assert.ok(resJinDan.commercial.totalG > 140)
})

test('assembleContext 四层视野漏斗：境界缩放、隐蔽隔离、规划与正文严格分流', () => {
  const baseNode = tools.searchNodes({ query: '望海京' }).items[0]
  const blackMarket = tools.searchNodes({ query: '舷下夜市', domain: '辰州' }).items[0]
  const penglai = tools.searchNodes({ query: '蓬莱仙宗' }).items[0]
  const overrides = { nodes: { [blackMarket.id]: { hidden: true } } }

  const ctxQi = vision.assembleContext({
    currentNodeId: baseNode.id,
    specificPlace: '望海京 · 湾岸客栈',
    realm: '炼气',
    activeQuests: [{ title: '东海寻药', targetNodeId: penglai.id }],
    overrides
  })
  const ctxYuanYing = vision.assembleContext({
    currentNodeId: baseNode.id,
    realm: '元婴',
    overrides
  })

  // 1. 元婴视野半径应显著大于炼气
  assert.ok(ctxYuanYing.meta.l1RadiusG > ctxQi.meta.l1RadiusG)
  // 2. 规划上下文应看到隐蔽标记、规划专有信息与活跃任务；正文上下文严禁泄露隐蔽节点与内部规划字段
  assert.ok(ctxQi.planner.text.includes('[隐蔽·未探]'))
  assert.ok(ctxQi.planner.text.includes('人口构成（生成角色 & 规划共用') || ctxQi.planner.text.includes('[仅规划可见暗面]'))
  assert.ok(ctxQi.planner.text.includes('东海寻药'))
  assert.ok(!ctxQi.writer.text.includes(blackMarket.name), '未发现隐蔽节点严禁出现在正文上下文中')
  assert.ok(!ctxQi.writer.text.includes('[仅规划可见暗面]'))
  assert.ok(!ctxQi.writer.text.includes('人口构成（生成角色 & 规划共用'))
  // 3. Token 预算受控（规划 < 3200 tokens，正文 < 1400 tokens）
  assert.ok(ctxQi.planner.tokens > 200 && ctxQi.planner.tokens < 3200, '规划上下文 token 失控: ' + ctxQi.planner.tokens)
  assert.ok(ctxQi.writer.tokens > 100 && ctxQi.writer.tokens < 1400, '正文上下文 token 失控: ' + ctxQi.writer.tokens)
})

test('validateLocationUpdate 三层 MVU 校验：合法纠偏、地名自愈、脏ID拦截', () => {
  // 1. 合法 ID 但写错地域 -> 自动校正地域
  const ok1 = tools.validateLocationUpdate({ nodeId: 'loc_fj_04_001', domain: '03 · 锦州', specificPlace: '天玄剑宗·剑坪' })
  assert.equal(ok1.ok, true)
  assert.equal(ok1.repaired, true)
  assert.equal(ok1.value.地域, '04 · 辰州')
  assert.equal(ok1.value.节点, 'loc_fj_04_001')

  // 2. 结算 AI 误填中文地名 -> 第1层程序自动映射正式 ID
  const ok2 = tools.validateLocationUpdate({ nodeId: '临渊城', specificPlace: '临渊城·流金坊' })
  assert.equal(ok2.ok, true)
  assert.equal(ok2.repaired, true)
  assert.ok(ok2.value.节点.startsWith('loc_fj_08_'))
  assert.equal(ok2.value.地域, '08 · 临洲')

  // 3. 结算 AI 编造假 ID -> 拦截并吐出合法候选
  const bad = tools.validateLocationUpdate({ nodeId: 'loc_fj_99_fake', domain: '辰州' })
  assert.equal(bad.ok, false)
  assert.ok(bad.candidates.length > 0)
  assert.ok(bad.candidates[0].id.startsWith('loc_fj_04_'))
})

test('世界书 v2.1 样板载入、野外 Q<=3 校验、三层继承与地标门内外分层', () => {
  // 1. 样板校验全绿 + 野外 Q>3 红线拦截验证
  assert.equal(lore.validation.ok, true, '辰州样板应全部通过校验: ' + lore.validation.errors.join('; '))
  const badWild = validateLorePack({
    nodes: { loc_fj_04_096: { gm: { ecology: { produce: [{ name: '超标天品草', Q: [2, 4] }] } } } }
  }, graph)
  assert.equal(badWild.ok, false, '野外 Q=4 物产必须被红线校验拦截')

  // 2. 天玄剑宗：门外 vs 门内分层 + 地标 qiBonus 叠加 (2.2 + 0.5 = 2.7) + 人口双喂 + 护山大阵 conditional
  const outCtx = vision.assembleContext({
    currentNodeId: 'loc_fj_04_001',
    specificPlace: '万剑坪',
    realm: '筑基',
    isInside: false
  })
  assert.equal(outCtx.meta.isCustomLore, true)
  assert.equal(outCtx.meta.qi.level, 2.2)
  assert.ok(!outCtx.writer.text.includes('青松舍'), '门外视角不应暴露门内日常地标青松舍')

  const inCtx = vision.assembleContext({
    currentNodeId: 'loc_fj_04_001',
    specificPlace: '寒渊闭关洞',
    realm: '筑基',
    isInside: true
  })
  assert.equal(inCtx.meta.qi.level, 2.7, '寒渊闭关洞应叠加 qiBonus +0.5 得到 2.7x')
  assert.ok(inCtx.writer.text.includes('寒渊闭关洞') && inCtx.writer.text.includes('青松舍'), '门内视角应展开日常地标')
  assert.ok(inCtx.planner.text.includes('人口构成（生成角色 & 规划共用'), '规划侧应拿到人口构成一行简表')
  assert.ok(inCtx.planner.text.includes('莫决云') && inCtx.planner.text.includes('blueprint'), '规划侧应拿到宗门核心人物蓝图')
  assert.ok(inCtx.planner.text.includes('天玄七峰护山剑阵') && inCtx.planner.text.includes('conditional'), '护山大阵应标明 conditional 条件')
  assert.ok(!inCtx.writer.text.includes('generate_character') && !inCtx.writer.text.includes('[仅规划可见暗面]'), '正文严禁泄露蓝图入参与暗面')
})

test('秘境多层跃迁防剧透 + 三灯软绿灯隔离 + 动态传闻防复读', () => {
  // 1. 天光之门：继承极昼寒原水行灵气(1.25x)，且第 2 层严禁向正文剧透第 3 层 BOSS/掉落
  const ctxL2 = vision.assembleContext({
    currentNodeId: 'loc_fj_04_008',
    specificPlace: '碎云天街',
    realm: '金丹',
    isInside: true,
    secretLayer: 2
  })
  assert.equal(ctxL2.meta.qi.element, '水', '天光之门应继承所属圈地极昼寒原的水行灵气')
  assert.equal(ctxL2.meta.qi.level, 1.25)
  assert.ok(ctxL2.writer.text.includes('第2层·碎云天街'), '正文应呈现当前第2层场景')
  assert.ok(!ctxL2.writer.text.includes('星穹观天台'), '正文严禁提前剧透第3层场景')
  assert.ok(!ctxL2.writer.text.includes('守碑星魂') && !ctxL2.writer.text.includes('照极星霜剑'), '正文严禁剧透未达层 BOSS 与天品掉落')
  assert.ok(ctxL2.planner.text.includes('守碑星魂') && ctxL2.planner.text.includes('照极星霜剑'), '规划侧应掌握全3层真相与蓝图')

  // 2. 软绿灯：在天玄剑宗聊到「天光之门、绝行岭、悬蹄麂」
  const ctxGreen = vision.assembleContext({
    currentNodeId: 'loc_fj_04_001',
    realm: '筑基',
    isInside: true,
    recentChatText: '师尊，听说天光之门开了，赤州绝行岭怎么绕？还有悬蹄麂是什么妖兽？',
    dynamicRumors: [
      { originNodeId: 'loc_fj_04_001', domainId: 'dom_fj_04', spreadScope: '本地', status: '流传中', heardByPlayer: false, text: '鲜活传闻：东岬昨夜有神秘黑船。' },
      { originNodeId: 'loc_fj_04_001', domainId: 'dom_fj_04', spreadScope: '本地', status: '流传中', heardByPlayer: true, text: '旧闻复读：绝不该再出现。' }
    ]
  })
  const hitNames = ctxGreen.layers.softGreen.map(h => h.name)
  assert.ok(hitNames.includes('天光之门') && hitNames.includes('绝行岭天堑屏障'), '高/中档及屏障应命中软绿灯: ' + hitNames.join(','))
  assert.ok(!hitNames.includes('悬蹄麂'), '低档 spatial_only 节点绝不应误触发软绿灯')
  assert.ok(ctxGreen.planner.text.includes('[软绿灯 · 对话提及远方索引]'))
  assert.ok(!ctxGreen.writer.text.includes('绝行岭天堑屏障'), '未经规划放行，软绿灯绝不直通正文')
  assert.ok(ctxGreen.writer.text.includes('鲜活传闻：东岬昨夜有神秘黑船') && !ctxGreen.writer.text.includes('旧闻复读'), '动态传闻应优先生效并过滤已听闻条目')

  // 3. 规划显式批准放行天光之门后，正文仅收到其公开层（不含暗面/第3层）
  const ctxCited = vision.assembleContext({
    currentNodeId: 'loc_fj_04_001',
    realm: '筑基',
    isInside: true,
    citedNodeIds: ['loc_fj_04_008']
  })
  assert.ok(ctxCited.writer.text.includes('本轮规划放行 · 辰州·天光之门') && ctxCited.writer.text.includes('外围凶险'))
  assert.ok(!ctxCited.writer.text.includes('观星仙舟残骸'), '放行远方地点公开层也绝不可泄露暗面秘密')
})
