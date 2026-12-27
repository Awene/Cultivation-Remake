'use strict'
// 十四区「双月断璧屿」沿用原始宣纸水墨底图，直接以精确 G 坐标落点（无独立新底图瓦片）。
const duanbiNotes = {
  14: {
    title: '双月断璧屿 · 旧祖庭遗址',
    intro: '横卧于北辰、锦州、广寒、临渊四域十字海心的两座孤岛与三枚裂礁，正是广寒宫与合欢宗尚未因双修法门决裂前的上古共祖山门遗址。\n传说当年两位先祖因大道之争斗法，一式太阴冰剑、一式红尘炽掌将完整的祖岛生生劈裂为西侧蜂腰主屿（断璧主屿）、东侧圆润伴屿（合璧残屿）与南侧三枚踏脚裂礁。西主岛半寒半暖，留有合璧古殿残垣、阴阳古镜潭与霜梅绯桃同株并开的红尘故园；东伴屿封存着半禁闭的合璧残阁与断璧碑林。如今广寒、合欢与天衍楼达成默契，此区严禁任何一方立宗驻军，仅作中立遗址、秘境与朔望论道之所。',
    remark: '14 区不改绘底图、不立宗门标，以 15 处遗址/秘境/渡口/裂礁标点缝合 15 广寒宫与 16 合欢宗的分家前史。东经双月合璧渡衔接 15 广寒西岬望月港与北峡寒暖官航，西经西峡寻古航直连 04 锦州万帆港并穿南侧裂礁汇入 16 临渊海枢。'
  }
}

const duanbiPack = 'duanbi-14-v1'
const duanbiDraft = (() => {
  const items = [], primary = new Set(), badges = {}, sites = new Map()
  function at(p) {
    if (typeof p !== 'string') return p.slice()
    if (!sites.has(p)) throw Error('双月断璧屿地名未落位 ' + p)
    return sites.get(p).slice()
  }
  function add(key, name, type, zone, desc, geom, flow) {
    const id = 'duanbi-' + key.replace('*', '')
    if (key.startsWith('*')) primary.add(id)
    items.push({ ...makeItem(id, name, type, zone, desc), geom, ...(flow ? { flow } : {}) })
    return id
  }
  function pins(zone, rows) {
    for (const [key, name, type, x, y, radiusG, desc] of rows) {
      sites.set(name, [x, y])
      add(key, name, type, zone, desc, { kind: 'point', points: [[x, y]], ...(radiusG ? { radiusG } : {}) })
    }
  }
  function land(key, name, type, zone, desc, pts, pos) {
    const id = add(key, name, type, zone, desc, { kind: 'area', points: pts.map(at), locked: true })
    badges[id] = pos
  }
  function line(key, name, type, zone, flow, desc, pts) {
    add(key, name, type, zone, desc, { kind: 'line', points: pts.map(at) }, flow)
  }

  // 一、14 断璧主屿（西林翼 + 蜂腰峡 + 东镜翼，9 处）
  pins('14 断璧主屿 · 共祖旧庭', [
    ['*oldhall', '合璧古殿残垣', '遗迹', 906, 432, 4.4, '断璧主屿东翼平丘上的宏大上古殿墟，正是广寒宫与合欢宗尚未分家时的共祖山门。殿心半截太阴玉柱与半截绯石朱梁并峙，千年寒暖灵气交缠不息。'],
    ['*mirrorpool', '阴阳古镜潭', '秘境', 905, 424, 4.0, '祖庭北坡一汪天然半寒半暖的深色镜潭，北半潭面凝薄霜、南半潭水冒暖雾。朔望之夜映照修士前尘道心，广寒与合欢两宗弟子常借此试心悟道。'],
    ['*mainferry', '断璧古渡', '港口', 914, 427, 3.6, '断璧主屿东岸正对合璧残屿的石湾泊埠，渡口立有天衍楼公证的“三方停战界桩”，凡登岛探古或论道者皆须在此系舟验令。'],
    ['oldgarden', '红尘故园', '遗迹', 891, 425, 3.8, '断璧主屿西林翼茂密古林深处的旧祖庭药苑遗址，至今可见霜白寒梅与淡绯春桃同根并蒂、四季同绽的奇景。'],
    ['*westferry', '西岬古林渡', '港口', 879, 425, 3.4, '断璧主屿最西端林岬下的隐蔽旧渡口，西望零四区锦州万帆港与十三区百货免税礁，西陆散修与拾古学者多由此登岛。'],
    ['twinblossom', '一树寒暖林', '物产', 886, 429, 3.2, '西林翼南坡受阴阳地脉滋养的奇林，盛产罕见的“阴阳并蒂花”与“冷暖沉香”，广寒与合欢两派暗中皆以重金收购。'],
    ['isthmus', '裂峡石桥颈', '山川', 898, 429, 3.0, '连接断璧主屿东西两翼的纤细蜂腰地峡，传为先祖斗法剑气劈残所留；大潮时海浪拍岸欲漫，为全岛唯一实陆通道。'],
    ['swordcape', '望南剑尖岬', '山川', 911, 442, 3.2, '主岛正南如剑锋般刺向十六区北岸的尖峭石岬，与海峡对岸十六区北角隔峡亭的半截“合璧旧碑”遥遥相望。'],
    ['northrock', '北湾听雪石', '山川', 903, 418, 3.0, '主岛北端面向零五区北辰海域的孤峭白石岬，北眺北辰千帆港与风刀峡，是北来商船辨认双月断璧屿的首要自然航标。']
  ])

  // 二、14 合璧残屿（东伴屿，3 处）
  pins('14 合璧残屿 · 封禁残阁', [
    ['*sealedpavilion', '合璧残阁', '秘境', 935, 423, 4.6, '当年广寒、合欢先祖决裂震裂祖岛时，封存太古原初双修总纲的藏经阁随之裂落东屿。阁外半覆太阴冰禁、半缠红尘情阵，唯朔望潮平之刻偶开一线机缘。'],
    ['steleforest', '断璧碑林', '遗迹', 931, 428, 3.4, '合璧残屿西南坡上斜立的数十通残碑，半面刻守贞清修之训、半面刻红尘交融之论，碑面犹存先祖论道的剑气与掌痕。'],
    ['*eastdock', '东屿候潮坞', '港口', 940, 431.5, 3.4, '合璧残屿东南小湾的简朴玄石泊坞，东望十五区广寒西岬望月港、南瞰十六区北角隔峡亭，两宗巡海弟子每逢朔望在此驻舟守望。']
  ])

  // 三、14 南侧三枚踏脚裂礁（3 处）
  pins('14 裂礁带 · 朔望论道', [
    ['*swordreef', '剑痕裂礁', '遗迹', 928, 437, 3.6, '介于断璧主屿、合璧残屿与十六区北角之间的孤礁，礁身一道笔直深裂传为太阴冰剑余威所斩，退潮时礁缝间偶可拾得上古玉简残片。'],
    ['miragereef', '情丝雾礁', '妖兽', 906, 450, 0, '主岛剑尖岬南侧终年萦绕冷暖海雾的小岩礁，礁穴栖息擅吐幻彩海雾的“双色海蜃”，误入礁间的夜舟常闻上古祖庭钟磬幻音。'],
    ['*duelreef', '论道孤礁', '聚落', 915, 456, 3.6, '紧邻十六区北岸的翠木小礁，礁顶辟有无主青石圆坪与茶亭。广寒与合欢两宗青年弟子若在海峡狭路相逢、不愿惊动长老，便常约于此礁切磋论道。']
  ])

  // 四、2 个锁定区域范围圈
  land('*ancestralzone', '双月断璧祖域', '遗迹', '14 祖庭 · 断璧双屿', '广寒宫与合欢宗分家前的上古共祖山门遗址群，含西侧断璧主屿、东侧合璧残屿及中裂海峡，三方共约严禁立宗驻军。', [
    [876, 420], [898, 413], [938, 413], [945, 426], [938, 434],
    [916, 444], [895, 436], [877, 431]
  ], [.52, .16])

  land('reefbelt', '裂礁论道海峡', '水域', '14/16 南峡 · 三礁界带', '散落于双月断璧屿与十六区北岸之间的剑痕裂礁、情丝雾礁与论道孤礁，常有两宗弟子朔望之夜于此切磋寻宝。', [
    [900, 446], [928, 432], [935, 441], [920, 461], [902, 456]
  ], [.52, .76])

  // 五、3 条规整陆海连线（1 陆 2 水；绝不与 16 区北峡寒暖官航重叠，精准对接 04/15/16）
  sites.set('04锦州万帆港', [827.52, 431.46])
  sites.set('北峡官航汇点', [925.1, 447.5])

  line('*ancestralpath', '合璧祖庭旧径', '商路', '14 主屿 · 穿峡石径', 'both', '自西岬古林渡穿红尘故园、过裂峡石桥颈直抵合璧古殿残垣与断璧古渡，乃贯穿断璧主屿东西两翼的唯一古石径。', [
    '西岬古林渡', '红尘故园', '裂峡石桥颈', '合璧古殿残垣', '断璧古渡'
  ])
  line('*splitferry', '双月合璧渡', '水域', '14 双屿 · 跨裂渡口', 'both', '横渡断璧主屿与合璧残屿之间的古裂海峡，东端于东屿候潮坞无缝汇入北峡寒暖官航，通往十五区广寒宫与十六区临渊海枢。', [
    '断璧古渡', [922, 432], [931, 433.5], '东屿候潮坞'
  ])
  line('*westreliclane', '西峡寻古航', '水域', '14/04/16 西峡 · 探古航道', 'both', '西接零四区锦州万帆港抵西岬古林渡，再绕情丝雾礁北侧水道直抵论道孤礁与北峡寒暖官航汇流，全程零交叉串联锦州、断璧祖庭与临渊海枢。', [
    '04锦州万帆港', [864, 423], '西岬古林渡', [876, 440], [895, 446], [912, 447], '论道孤礁'
  ])

  return { items, primary, badges, ids: new Set(items.map(d => d.id)) }
})()

const duanbiIds = duanbiDraft.ids
const duanbiActive = () => doc.packs.includes(duanbiPack)
const duanbiHash = location.hash === '#' + encodeURIComponent('双月断璧屿') ||
  location.hash === '#' + encodeURIComponent('双月断璧') ||
  location.hash === '#' + encodeURIComponent('断璧屿') ||
  location.hash === '#14'
const duanbiBox = [868, 408, 954, 464]
const duanbiMid = new Set(['mainferry', 'westferry', 'eastdock', 'swordreef', 'duelreef', 'ancestralpath', 'splitferry', 'westreliclane'].map(k => 'duanbi-' + k))
function duanbiMinor(o, scale, output) {
  if (output || !duanbiIds.has(o.id)) return false
  if (!duanbiDraft.primary.has(o.id)) return scale < 5.0
  return scale < 3.0 && duanbiMid.has(o.id)
}
function withDuanbi(source) {
  if (source.packs.includes(duanbiPack)) return source
  const byKey = new Map(source.items.map(d => [d.id, d]))
  const extras = structuredClone(duanbiDraft.items.filter(d => !byKey.has(d.id)))
  const areaNotes = { ...source.areaNotes }
  for (const [id, fields] of Object.entries(duanbiNotes)) {
    const old = areaNotes[id]
    areaNotes[id] = { ...fields }
    for (const k in fields) if (old?.[k]?.trim()) areaNotes[id][k] = old[k]
  }
  return validate({ ...source, items: source.items.concat(extras), areaNotes, packs: [...source.packs, duanbiPack] })
}
function installDuanbi(saved) {
  if (doc.packs.includes(duanbiPack)) return false
  const next = withDuanbi(doc)
  if (saved) {
    const backup = STASH + '.beforeDuanbiV1'
    try {
      if (localStorage.getItem(backup) === null) localStorage.setItem(backup, saved)
      localStorage.setItem(STASH, JSON.stringify(next))
    } catch {
      doc = next
      $('#save').className = 'warn'
      $('#save').textContent = '双月断璧屿已更新，请导出'
      toast('本机存储不足，双月断璧屿新稿暂在内存中，请导出设计')
      return true
    }
  }
  doc = next
  $('#save').textContent = '已载入双月断璧屿初稿'
  return true
}
