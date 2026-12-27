'use strict'
// 定位依据是「返祖兽岛底图」全幅（1248×832，G 坐标 [850, 482, 330, 220]）。
// 只在建稿时换算一次，编辑后沿用每项自身的 G 坐标。
const fanzuNotes = {
  17: {
    title: '截时返祖 · 太古兽岛群',
    intro: '横卧中央内海南部咽喉的绝对禁地，全境零宗门、零城市、零常驻凡人村镇，唯有无法化形的太古洪荒恐龙巨兽与遮天蔽日的原始巨蕨、苏铁丛林。\n相传早在数个大劫之前，一座上古宗门为躲避天地定期大劫，曾在此群岛布下足以冻结时间、切割空间的「截时避劫大阵」。然历经太多纪元后大阵老化失控，截时之能畸变为恐怖的「万物返祖」——妖兽退化为灵智未开、永远无法化形的太古巨兽，人类久留其中更会毛发丛生、神智混沌，逐渐退化回猿猴猩猩！\n因此纵然紧邻全世最繁华的十六区临渊海枢与三十区烟雨南朝，千年来依旧生人勿近，南北陆颈由三十区拒返北峡砦与三十一区封峡鬼堡死守，唯有极少数高阶猎妖客与幽冥盗骨舟敢在最外围荒礁短暂停靠、入夜前急遁。',
    remark: '17 区严格保持“零宗门、零城市、零常驻聚落”的原始蛮荒纯度，共 26 处史前妖兽、秘境、遗迹、物产、矿藏、山川洞穴及仅 2 处外围无人临时险礁泊点，配合 3 处锁定生态圈与 2 条安全绕避主岛核心的外海通航线。'
  }
}

const fanzuDraft = (() => {
  const items = [], primary = new Set(), regions = new Map(), badges = {}, sites = new Map()
  const [l, t, w, h] = fanzuSheet.frame, [W, H] = fanzuSheet.size
  const g = ([x, y]) => [+(l + x * w / W).toFixed(2), +(t + y * h / H).toFixed(2)]
  function at(p) {
    if (typeof p !== 'string') return g(p)
    if (!sites.has(p)) throw Error('返祖兽岛地名未落位 ' + p)
    return sites.get(p).slice()
  }
  function add(key, name, type, zone, desc, geom, flow, belong) {
    const id = 'fanzu-' + key.replace('*', '')
    if (key.startsWith('*')) primary.add(id)
    regions.set(id, belong)
    items.push({ ...makeItem(id, name, type, zone, desc), geom, ...(flow ? { flow } : {}) })
    return id
  }
  function pins(zone, belong, rows) {
    for (const [key, name, type, x, y, radiusG, desc] of rows) {
      sites.set(name, g([x, y]))
      add(key, name, type, zone, desc, { kind: 'point', points: [at(name)], ...(radiusG ? { radiusG } : {}) }, null, belong)
    }
  }
  function land(key, name, type, zone, belong, desc, pts, pos) {
    const id = add(key, name, type, zone, desc, { kind: 'area', points: pts.map(at), locked: true }, null, belong)
    badges[id] = pos
  }
  function line(key, name, type, zone, belong, flow, desc, pts) {
    add(key, name, type, zone, desc, { kind: 'line', points: pts.map(at) }, flow, belong)
  }

  // 一、环形时渊潟湖 · 截时避劫大阵失控核心（6 处）
  pins('17 中核 · 环形时渊潟湖', [17], [
    ['*timearraycore', '截时大阵遗址', '秘境', 604, 416, 5.8, '环形时渊潟湖中心迷雾水底的超古宗门阵眼！数个大劫前的上古修士为逃避周期性天地大劫布下截时隔空大阵，历经漫长纪元后大阵故障失控，时间静止畸变为恐怖的万物返祖禁域。'],
    ['*timelagoon', '时渊环湖', '水域', 558, 434, 5.2, '被天然海蚀岩环死死合抱的青靛深水潟湖，湖面漂浮极淡失控时雾丝，水下巡游着体型如山、永不能化形的太古沧龙与蛇颈巨兽。'],
    ['*regressionwoods', '返祖猿化林', '秘境', 636, 486, 4.6, '潟湖南颈湿热密林，失控返祖法则最狂烈的核心陆带；曾有元婴散修误入三日，竟体生浓毛、口不能言、险些彻底退化为古猿猩猩。'],
    ['*ancientruin17', '断晷古宗残殿', '遗迹', 604, 344, 4.4, '环湖北岸被巨蕨缠裂的上古宗门残石大殿与碎裂日晷柱，静默见证数个大劫前那座妄图跳出时间长河的宗门最终崩塌。'],
    ['crocbay17', '环崖巨鳄潭', '妖兽', 506, 484, 0, '潟湖西南缺口湿热岩湾，栖息身长十丈、披覆玄铁骨甲的太古帝鳄巨兽。'],
    ['timecrystalvein', '碎时古晶脉', '矿藏', 704, 366, 3.8, '环湖东北岩岬裂隙受失控时序法则浸润万载生成的淡金空明晶矿，偶有顶尖炼器师冒返祖之险采掘。']
  ])

  // 二、南部弯月主半岛 · 桫椤巨蕨古沼与沥青骨坑（8 处）
  pins('17 南岛 · 巨蕨沥青古沼', [17], [
    ['*tarpitbone', '太古沥青骨坑', '秘境', 562, 616, 5.0, '弯月主半岛西腹翻涌气泡的深墨色万年沥青沼坑，吞噬过无数太古恐龙巨兽与误闯古修，泥底完好封存着连三十一区幽冥府都垂涎欲滴的太古巨龙全骸。'],
    ['*tarfossilmire', '焦油化石沼', '遗迹', 648, 594, 4.4, '主半岛东腹另一口漆黑焦油骨沼，沼沿半露巨型剑背龙骨与石化巨蕨茎干，硫磺热气袅袅。'],
    ['*giantfernmire', '桫椤巨蕨泽', '物产', 526, 580, 4.6, '铺满弯月主半岛的参天太古桫椤巨蕨与古苔湿地，盛产蕴含原始洪荒血气的太古血蕨与万年返祖果。'],
    ['armoredherd17', '披甲龙兽原', '妖兽', 696, 558, 0, '弯月半岛中东蕨林沼原，成群背生骨板、尾挂骨锤的太古披甲植食巨兽缓缓穿行，无灵智却体魄堪比金丹体修。'],
    ['primalapes17', '蛮猿古谷', '妖兽', 606, 540, 0, '主半岛北颈隐蔽林谷，盘踞着成群目光奇异的银背巨猿与古猩猩——传闻它们正是历代闯岛失败后彻底返祖退化的修士后裔。'],
    ['westneckstele', '西颈封阵碑', '遗迹', 454, 672, 3.8, '西南陆颈山丘上的残破石阵界碑，南望三十一区封峡鬼堡，原为上古宗门外围警示石碑。'],
    ['banyancave17', '东沼古榕洞', '洞穴', 766, 616, 3.8, '主半岛东南盘根错节的深邃湿洞，洞内阴凉微隔返祖雾气，偶有亡命猎妖客藏身避过兽潮。'],
    ['poisonfernflat', '毒雾箭蕨滩', '物产', 696, 618, 3.8, '主半岛南岸面朝大内海湾的锋利箭蕨泥滩，草汁含麻痹剧毒，天然阻绝普通船队从南岸靠滩。']
  ])

  // 三、东北大圆岛 · 玄武苏铁暴兽高地（7 处）
  pins('17 东岛 · 玄武苏铁暴兽岛', [17], [
    ['*tyrantpeak17', '暴龙玄武峰', '山川', 876, 356, 5.2, '东北大圆岛中央巍峨峭立的黑褐玄武岩主峰，山势如古兽脊背，俯瞰整片太古苏铁密林。'],
    ['*tyrantnest17', '太古暴兽巢', '妖兽', 898, 412, 0, '玄武峰南麓巨骨堆积如山的血腥巢谷，数头体型如丘、永远无法化形却能生撕元婴护盾的太古霸王暴兽称霸全岛。'],
    ['*cycadbloodwood', '苏铁龙血林', '物产', 836, 314, 4.4, '大圆岛西北郁郁葱葱的原始苏铁与太古红杉林，树干渗出浓稠赤红的太古龙血树脂，在十六区临渊城拍卖场价值连城。'],
    ['basaltiron17', '玄武赤晶矿', '矿藏', 952, 344, 3.8, '大圆岛东麓黑褐火山岩裂隙露出的赤炎龙纹矿脉，质地坚不可摧。'],
    ['*eastreefanchor', '断缆险礁澳', '港口', 982, 404, 4.0, '东北大圆岛东缘无人居住的极险临时泊礁，仅有来自十六区临渊城与三十区北岸的亡命猎妖船敢趁白日短暂系缆登岸采血，入夜前必急遁离岛。'],
    ['bonecave17', '巨禽骸骨洞', '洞穴', 824, 416, 3.8, '大圆岛西南岩坡下的幽暗兽窟，堆满被巨兽拖回洞内的海龙巨骨与遇难修士残破遗物。'],
    ['graveyardslope', '古兽蜕骨坡', '遗迹', 906, 466, 3.8, '大圆岛南麓一片白骨错落的太古巨兽自然葬骨坡，无数万年巨骸交织如林。']
  ])

  // 四、西侧三礁与北侧五岛 · 翼兽悬崖与外海险礁（5 处）
  pins('17 外礁 · 翼兽悬崖与沉船滩', [17], [
    ['*wreckbeach17', '西礁沉船滩', '港口', 386, 466, 4.0, '西侧较大岩岛北端无人居住的荒凉沉船乱礁滩，满滩历代失事猎兽船与三十一区幽冥府偷渡盗骨舟残骸，正对西海干航。'],
    ['*pterosaurcliff', '翼龙悬崖柱', '妖兽', 392, 514, 0, '西侧岩岛南峰陡峭石崖，翼展数丈、钢喙铁爪的太古翼兽成群盘旋，专袭低空御剑越海的修士。'],
    ['twinreef17', '双牙望海礁', '山川', 272, 566, 3.8, '最西端两座尖耸如太古兽牙的荒芜岩礁，海流急湍，乃西海商船远离十七区返祖禁岛的警示航标。'],
    ['northbirdcliff', '北岛始祖禽崖', '妖兽', 942, 204, 0, '东北外围绿岛密林峭壁，栖息彩羽钢爪、凶性狂烈的太古始祖巨禽群。'],
    ['mistislets17', '碎礁迷雾群', '山川', 796, 152, 4.2, '散布于十六区与大圆岛之间海峡的四座嶙峋碎礁，常年弥散外泄的淡薄返祖迷雾，商船皆须远绕。']
  ])

  // 五、3 个锁定生态区域范围圈
  land('*timecorezone17', '截时返祖核心湾', '秘境', '17 中核 · 截时失控带', [17], '环形时渊潟湖与周边绝壁带，涵括截时大阵遗址、时渊环湖、返祖猿化林、断晷古宗残殿与碎时古晶脉。', [
    [474, 376], [626, 314], [748, 356], [708, 496], [568, 516], [462, 462]
  ], [.52, .22])

  land('*fernmirezone17', '巨蕨沥青古沼', '物产', '17 南岛 · 巨蕨与骨坑', [17], '南部弯月主半岛太古巨蕨湿地与万年沥青骨坑带，涵括太古沥青骨坑、焦油化石沼、桫椤巨蕨泽、披甲龙兽原与蛮猿古谷。', [
    [438, 636], [546, 518], [728, 524], [818, 632], [682, 654], [476, 688]
  ], [.48, .78])

  land('*tyrantislezone17', '玄武暴兽大岛', '山川', '17 东岛 · 暴龙与苏铁林', [17], '东北大圆岛与外围北岛太古掠食生态带，涵括暴龙玄武峰、太古暴兽巢、苏铁龙血林、断缆险礁澳与北岛始祖禽崖。', [
    [784, 286], [964, 168], [1024, 344], [978, 488], [824, 476], [774, 378]
  ], [.50, .18])

  // 六、2 条零交叉外海绕行与险礁登岸航道（100% 走外海、严格避开禁岛腹地并双向接通 16 临渊与 30 北岸！）
  sites.set('16东南离岬港', [1008.15, 532.31])
  sites.set('30北岸烟雨港', [1112.64, 650.53])
  sites.set('16暖湾西海汇点', [918, 608])

  line('*eastavoidlane17', '避禁东海通临渊航', '水域', '16/17/30 东海 · 绕禁主航', [17, 30], 'both', '南起三十区北岸烟雨港，经十七区最外缘断缆险礁澳东侧深海绕北岛海峡南翼，直抵十六区东南离岬港，既打通南朝佛国北上临渊海枢的海上动脉，亦供猎妖快船白日短暂靠礁。', [
    '30北岸烟雨港', [1082, 512], '断缆险礁澳', [1054, 244], [898, 244], [744, 264], [692, 234], [648, 202], '16东南离岬港'
  ])
  line('*westwrecksneak', '西礁盗骨偷渡航', '水域', '17/16/31 西海 · 险礁暗渡', [17], 'both', '自十六区暖湾内港通海干航西海汇点东拐短渡至西礁沉船滩，乃幽冥府盗骨鬼舟与临渊黑市探险船冒险靠礁偷渡的极险支线。', [
    '16暖湾西海汇点', '西礁沉船滩'
  ])

  return { items, primary, badges, regions, ids: new Set(regions.keys()) }
})()

const fanzuIds = fanzuDraft.ids
const fanzuActive = () => doc.packs.includes(fanzuSheet.pack)
const fanzuHash = location.hash === '#' + encodeURIComponent('返祖兽岛') ||
  location.hash === '#' + encodeURIComponent('截时大阵') ||
  location.hash === '#17'
const fanzuBox = [892, 500, 1142, 682]
const fanzuMid = new Set(['crocbay17', 'timecrystalvein', 'armoredherd17', 'primalapes17', 'westneckstele', 'banyancave17', 'poisonfernflat', 'basaltiron17', 'bonecave17', 'graveyardslope', 'twinreef17', 'northbirdcliff', 'mistislets17', 'eastavoidlane17', 'westwrecksneak'].map(k => 'fanzu-' + k))
function fanzuMinor(o, scale, output) {
  if (output || !fanzuIds.has(o.id)) return false
  if (!fanzuDraft.primary.has(o.id)) return scale < 4.2
  return scale < 2.4 && fanzuMid.has(o.id)
}
function withFanzu(source) {
  if (source.packs.includes(fanzuSheet.pack)) return source
  const fixedRouteIds = new Set(['fusang-northsea', 'fusang-westsea', 'yunmeng-xishandao', 'wanyao-southsea24', 'guanghan-southinnersealane', 'linyuan-warmbaylane', 'canghai-westabysslane', 'canghai-southouterlane', 'xianmi-westghostlane31'])
  const latestRoutes = new Map(
    [...fusangDraft.items, ...yunmengDraft.items, ...wanyaoDraft.items, ...guanghanDraft.items, ...linyuanDraft.items, ...canghaiDraft.items, ...xianmiDraft.items]
      .filter(d => fixedRouteIds.has(d.id))
      .map(d => [d.id, d])
  )
  const items = source.items.map(d => {
    const upd = latestRoutes.get(d.id)
    return upd ? { ...d, desc: upd.desc, geom: structuredClone(upd.geom) } : d
  })
  const byKey = new Map(items.map(d => [d.id, d]))
  const extras = structuredClone(fanzuDraft.items.filter(d => !byKey.has(d.id)))
  const areaNotes = { ...source.areaNotes }
  for (const [id, fields] of Object.entries(fanzuNotes)) {
    const old = areaNotes[id]
    areaNotes[id] = { ...fields }
    for (const k in fields) if (old?.[k]?.trim()) areaNotes[id][k] = old[k]
  }
  return validate({ ...source, items: items.concat(extras), areaNotes, packs: [...source.packs, fanzuSheet.pack] })
}
function installFanzu(saved) {
  if (doc.packs.includes(fanzuSheet.pack)) return false
  const next = withFanzu(doc)
  if (saved) {
    const backup = STASH + '.beforeFanzuV1'
    try {
      if (localStorage.getItem(backup) === null) localStorage.setItem(backup, saved)
      localStorage.setItem(STASH, JSON.stringify(next))
    } catch {
      doc = next
      $('#save').className = 'warn'
      $('#save').textContent = '返祖兽岛已更新，请导出'
      toast('本机存储不足，返祖兽岛新稿暂在内存中，请导出设计')
      return true
    }
  }
  doc = next
  $('#save').textContent = '已载入返祖兽岛初稿'
  return true
}
