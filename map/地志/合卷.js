// 画卷保持原始顺序。配图用正式州号和图谱 ID，跨州干线独立收纳。
window.bindGazetteer = function (items, lore) {
  const { domains, nodes, routes } = lore
  const byCode = new Map(domains.map(d => [d.code, d]))
  const ids = new Set(items.map(o => o.id))
  const extra = { 'strait-reed': '关海', 'canghai-eastdock12': '沧海' }
  for (const [id, region] of Object.entries(extra)) {
    if (ids.has(id)) continue
    const { coord, name, type, zone } = nodes[id]
    items.push({
      i: items.length, id, name, type, zone, region, kind: 'point', points: [coord],
      x: coord[0], y: coord[1], w: 6, h: 4, rank: 35, major: false, water: false,
    })
  }
  const supplemental = {
    'strait-adit': '11', 'strait-cages': '11', 'abyss-hoof': '06',
    '赤练火溪': '03', '东长城': '03', '西长城': '03',
  }
  for (const o of items) {
    if (o.kind === 'retired' || o.kind === 'area') continue
    // 地志只呈现地点介绍，不显示旧游历段落。
    delete o.explore
    const n = o.kind === 'point' && nodes[o.id]
    if (n) {
      o.worldId = n.id
      o.text = n.text
      if (n.alias || n.name !== o.name) o.alias = [o.alias, n.alias, n.name !== o.name && n.name].filter(Boolean).join(' ')
      o.art = n.art
    }
    const code = n ? n.id.split('_')[2] : supplemental[o.id] || supplemental[o.name]
    if (o.kind === 'line') {
      // 矿轨、垂笼索、踏潮径及锦州三条线状地物没有交通图编号。
      o.art = lore.routeArt[o.id] || (code && code+'_'+byCode.get(code).name+'/风物/'+o.name+'.webp')
    }
    o.domains = code ? [code] : routes[o.id] || (o.region === '沧海' ? ['07'] : [])
    o.domainCode = o.domains.length === 1 ? o.domains[0] : undefined
    o.domainName = byCode.get(o.domainCode)?.name || '跨州干线'
  }
  return domains
}

