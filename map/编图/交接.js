'use strict'
// JSON 是完整工程。原始 PNG 通过标准 iTXt 块附带同一份 UTF-8 数据，无需另交坐标。
const utf8 = new TextEncoder(),
  decoder = new TextDecoder('utf-8', { fatal: true }),
  tag = 'FanjieDraft'
function handoff() {
  const items = doc.items.map((o) => {
    const geo = o.geom
    if (!geo) return o
    const [x, y] = centerOf(geo)
    const meta = resolveWorldMeta(o)
    return {
      ...o,
      ...(meta ? {
        worldId: meta.worldId,
        domainId: meta.domainId,
        domainCode: meta.domainCode,
        domainName: meta.domainName,
        tier: meta.tier,
        hidden: meta.hidden,
      } : {}),
      reference: {
        centerG: [round(x), round(y)],
        landRegion: regionOf([x, y]) || null,
        tile: '8-' + Math.floor(((x + 44) * 8) / 1068) + '-' + Math.floor(((y + 44) * 8) / 1112),
        originalPixels: geo.points.map(([u, v]) => [round((u - 211) * 8), round((v - 39) * 8)]),
        ...(geo.radiusG ? { radiusPixels: round(geo.radiusG * 8) } : {}),
      },
    }
  })
  return {
    ...doc,
    items,
    atlas: {
      name: '凡界',
      realmId: 'w_fanjie',
      seed: 24547,
      area: 'world',
      focus: selectedDomain || selectedArea,
      domains: WORLD_DOMAINS,
      idRule: '大地域 dom_fj_01~17；节点 loc_fj_<域号>_<3位序>；圈地 area_fj_<域号>_<3位序>；路线 route_fj_<域号或00跨州>_<3位序>',
      ...(wanyaoActive() ? { wanyao: {
        overview:wanyaoView, regionIds:[20,24], source:wanyaoSheet.source, frameG:wanyaoSheet.frame, size:wanyaoSheet.size,
        guide:'二十区冰火梧桐岭（落凤族梧桐火庭）与二十四区万妖古域（银狼族霜月狼原、潜龙族潜龙镜泽与龙鳞叠池、霜豹族玄豹石城与浅绛九曲丘原、月兔族素月兔窟、灵猫族锦狸万舶港、梦蝶族霓裳蝶湾、白鹿族白鹿灵谷，及夹缝妖祖谷万妖朝祖殿）。北接十九区、东抗二十一区千形宗、东南直通二十五区云梦泽、南通二十九区、西出中央内海。'
      }} : {}),
      ...(yunmengActive() ? { yunmeng: {
        regionIds:[25], source:yunmengSheet.source, frameG:yunmengSheet.frame, size:yunmengSheet.size,
        guide:'二十五区云梦泽（云水回环轻霭、青碧大泽与灵渊主岛、西北九汊泽网、东北水下沉郢古都与云中蜃境、西麓武陵桃源秘谷）。全境以巫族部落联盟（九汊巫盟）为主，仅湖心灵渊主岛设唯一大宗湘灵阁。东接二十六区扶桑，东北接二十二区五毒教，北接二十四区，南通二十八区入海口。'
      }} : {}),
      ...(guanghanActive() ? { guanghan: {
        regionIds:[15], source:guanghanSheet.source, frameG:guanghanSheet.frame, size:guanghanSheet.size,
        guide:'十五区霜花岛与东北双离岛（广寒雪岳、霜华月湖、凝霜谷与晶蝶谷、寒桂雪谷与太阴冷泉、沉月渊霜眠玉棺、沉月孤屿与碎玉礁屿、南岸霜花城与寒月大港）。全境仅立唯一全女宗门广寒宫。西北直渡零五区北辰千帆港，北通零六区剪浪汀，东接二十四区海市浮礁，南连万舶主航与十四、十六区中央内海。'
      }} : {}),
      ...(linyuanActive() ? { linyuan: {
        overview:linyuanView, regionIds:[13,16], source:linyuanSheet.source, frameG:linyuanSheet.frame, size:linyuanSheet.size,
        guide:'十六区中部大岛（西翼穿岛碧渠与临渊自由港都、中拱绯桃温汤丘与合欢宗、南侧双潮暖湾与镇水古堰、东翼浑天罗盘岳与天衍楼万象神盘）及十三区西部碎岛（珠帘白砂潮汐海市与南段千苇鬼津、万舸沉泽）。全境仅立合欢宗、天衍楼两宗，北隔一峡对峙十五区广寒宫，为全凡界最繁忙的商业与情报枢纽。'
      }} : {}),
      ...(duanbiActive() ? { duanbi: {
        regionIds:[14],
        guide:'十四区双月断璧屿（西侧断璧主屿合璧古殿残垣、阴阳古镜潭、红尘故园，东侧合璧残屿封禁残阁与断璧碑林，南侧剑痕裂礁、情丝雾礁、论道孤礁）。广寒宫与合欢宗分家前的上古共祖山门遗址，不立宗门标，沿用原始宣纸水墨底图。'
      }} : {}),
      ...(canghaiActive() ? { canghai: {
        overview:canghaiView, regionIds:[11,12], source:canghaiSheet.source, frameG:canghaiSheet.frame, size:canghaiSheet.size,
        guide:'十一区碧落珊瑚国（纯海底阳光粉珊瑚高原，鱼人族碧落珊瑚庭、珠崖海市礁、鲛绡水织坊、卷藏书渊）与十二区沧渊星纱国（纯海底幽蓝深渊大裂谷，星纱水母族星纱幽庭、明珠蚌母渊、碧落沉祠、星纱灵母林）。全境零交叉水路五向通联 04 锦州、08 云梁、09 星渊、13 珠帘碎岛与 16 临渊海枢。'
      }} : {}),
      ...(danguActive() ? { dangu: {
        overview:danguView, regionIds:[28,29], source:danguSheet.source, frameG:danguSheet.frame, size:danguSheet.size,
        guide:'二十九区中南雪山（琉璃地火窟、雪莲天脊、丹火暖泉岭、丹隐古洞）与二十八区南部海岬（东中琉璃丹宗百草药王梯田、流芳药王城与流芳海港，西翼青鸟门瑶池连湖、三青鸟亭、桃源异兽境）。全境仅立琉璃丹宗、青鸟门两宗，零交叉陆海商航联通 24 万妖、25 云梦、26 扶桑与 30/33。'
      }} : {}),
      ...(yunvActive() ? { yunv: {
        overview:yunvView, regionIds:[33,34], source:yunvSheet.source, frameG:yunvSheet.frame, size:yunvSheet.size,
        guide:'三十三区南部针叶林（琥珀木城、千年灵琥珀林、雪鹿圣湖与白鹿古寨、西河界渡、寒松雪主峰与西海白鹿港、东湾琥珀港）与三十四区南端雪原（极光忘情雪原唯一宗门玉女宗、冰心湖、忘情殿、静思壁、忘尘崖、极光冰晶谷、观极台与冰湾泊客港）。东接二十八区琉璃丹宗与青鸟门、北通三十区菩提禅宗显宗凡国、西防三十二区血莲密教、西南通三十五区南方孤岛。'
      }} : {}),
      ...(xianmiActive() ? { xianmi: {
        overview:xianmiView, regionIds:[30,31,32,35], source:xianmiSheet.source, frameG:xianmiSheet.frame, size:xianmiSheet.size,
        guide:'三十区菩提禅宗与烟雨南朝凡国（千佛丹霞残丘、星宿莲泽、烟雨梵京、四百八十寺丘、镇密重关）、三十一区幽冥府（灰紫不死腐地、黑岩鬼火山、九幽熔岩泉、千棺腐地谷、炼尸黑坞城）、三十二区血莲密教与大祀王朝（旧藏大雪岭千骨陉血池、赤岩骨峡、大祀圣都、大祀血帆港）及三十五区海外断时孤岛秘境。'
      }} : {}),
      ...(fanzuActive() ? { fanzu: {
        regionIds:[17], source:fanzuSheet.source, frameG:fanzuSheet.frame, size:fanzuSheet.size,
        guide:'十七区南部海湾与岛群（截时返祖太古兽岛群：数个大劫前上古宗门布设截时避劫大阵失控畸变为万物返祖，人类久留退化为猿猴、妖兽永不能化形且退化为史前恐龙巨兽）。全境零宗门、零城市、零常驻村镇，含环形时渊潟湖截时大阵遗址、巨蕨沥青骨坑、玄武暴兽大岛与翼龙悬崖柱。'
      }} : {}),
      ...(xiluActive() ? { xilu: {
        overview:xiluView, regionIds:[1,2,3], sources:[xilu02Sheet.source, xilu03Sheet.source], framesG:[xilu02Sheet.frame, xilu03Sheet.frame],
        guide:'全新重绘的零二区槎州（北部倒木岭灵族与极北冬藏合荚雪原 + 南部彻底移除浮陆草海后的实陆塞外大草原、九曲金河、千年金胡杨林、穹庐金帐汗庭与狼居胥黑石山）、零一区落日群岛及零三区十日遗墟（西麓拜火坛与拜日金都月牙灵泉、中北干涸古海白骨盐原与听海螺宫、中腹坠日之环与琉璃千里、中东十日古文明无人区阶梯太阳金字塔群与金面干尸陵）。'
      }} : {}),
      ...(beichenActive() ? { beichen: {
        regionIds:[5], source:beichenSheet.source, frameG:beichenSheet.frame, size:beichenSheet.size,
        guide:'全新纯地形底图与高密度补密后的零五区北辰（天玄剑宗唯一宗门与剑麓迎仙镇、极昼寒原与北境霜林猎场、东北北辰陨坑与陨铁铸坊、西岭矿带与百里石林、中腹泠川金穗平原与万剑荒冢古战场、东南归帆风刀海岬与千帆港）。零交叉陆海脉络衔接 04 锦州、06 北辰东岬与 15 广寒宫。'
      }} : {}),
      ...(fusangActive() ? { fusang: {
        overview:fusangView, regionIds:[26,27], source:fusangSheet.source, frameG:fusangSheet.frame, size:fusangSheet.size,
        guide:'二十六区扶桑半岛（扶桑神木、坠霞云母原、三测日石柱、阳辰长昼与晦辰无昼岬）与二十七区蓬莱群岛（悬拱云台、闰海清境、三山鼎立），东受无尽海暘谷日浴金渊影响。北接二十二区五毒教与青丘，西接二十五、二十八区。'
      }} : {}),
      ...(abyssActive() ? { abyss: {
        overview:abyssView, regionIds:[9,10], source:abyssSheet.source, frameG:abyssSheet.frame, size:abyssSheet.size,
        guide:'甲丙合稿。星蚀宗在候潮山，星渊中央只留星空。南箬道与洗石涧续接北关，退潮徒步、涨潮行舟。沉星泽与候潮群岛分别记录设定，交界处沿用云梁。'
      }} : {}),
      ...(straitActive() ? { strait: {
        overview:straitView, regionIds:[6,19,21,22], source:'构想/关海地形/关海原幅.webp', frameG:straitSheet.artFrame, scale:16,
        guide:'北辰守西岬，渡梭口常年封航。前线为大型灵石矿，东岸长机坞兼海港。绫国海陆两线供军，千形宗收人和妖兽素材，改造后先北送再西运。22 区白练江流域属绫国，朱漆林以东为青丘，南林有五毒教。青丘与南林用原始 G 底图，北岛去留按作者批注。'
      }} : {}),
      ...(liangActive() ? { liang: { regionIds:[7,8], notesAt:8, source:'构想/七八区云梁/云梁原幅.webp', frameG:liangSheet.frame, scale:16,
        guide:'云梁为七、八合境。绝行岭禁开越岭通路，白螺澳绕西海通柔风港。西京掌政，玉津掌商。留天湖为治水凿成。机关、航道、南部火山与泉瀑均依标记绘制。' } } : {}),
      ...(doc.packs.includes(desertSheet.pack) ? { desert: {
        source:'构想/03区十日遗墟/十日遗墟原幅.webp', frameG:desertSheet.frame, scale:16,
        guide:'西漠底图与槎州、锦州同坐标。群岛为近岸航线终点，沙舟走沙面，骑虫线只在出沙处绘虫背和鞍具。',
      } } : {}),
      ...(doc.packs.includes(grassland.pack) ? {
        prairieView,
        prairie: { source:'构想/02区重构/南草原/南草原原幅.webp', frameG:grassland.frame, scale:16,
          guide:'南草原在槎州底图上层。按浮陆岸线安排桥与换装点，保留草地开阔处。' },
      } : {}),
      regions: ATLAS.regions.map(({ id, no }) => ({
        id,
        no,
        title: liangArea(id) ? liangName() : doc.areaNotes[id]?.title.trim() || ATLAS.regions[id - 1].title,
      })),
      axes: 'G 世界坐标，左上为原点，向右为东，向下为南',
      sheet: world,
      source: 'G/凡界-水墨原幅.png',
      ...(doc.packs.includes(fallenWood.pack) ? { overlay: {
        source:'构想/02区重构/倒木岭试绘/倒木岭原幅.webp', frameG:fallenWood.frame, scale:16,
        guide:'槎州底图已落景。通髓暗渡位于树腹内，地表只表现两个实际洞口。',
      } } : {}),
      size: [12800, 7552],
      pixelRule: '[(x-211)*8, (y-39)*8]',
      guide:
        'geom.points 为有序 G 坐标。point 为单点，line 为折线，area 首尾闭合。geom 为空的条目未落图。' +
        '点的 geom.radiusG 是作者指定的绘制半径，原幅半径为 reference.radiusPixels。以落点为圆心安排景物占地，成图不画圆线。缺省时大小自定。范围的 geom.locked 仅用于编辑防误触。' +
        'flow 缺省或 none 不标方向，forward 沿线、reverse 逆向、both 双向。state 为设计意向，note 为作者批注，areaNotes 以区号为键，0 为全图，其余为分区设定，含 title、intro 和 remark。',
    },
    exportedAt: new Date().toISOString(),
  }
}
// 旧稿与嵌入 PNG 的工程沿用原 ID。只为指定河段补名，保留其他河流、自定名及个人批注。
function northPlaceText(s) {
  return s.replaceAll('照雪剑宗', '天玄剑宗').replaceAll('照雪剑台', '天玄剑台').replaceAll('照雪河', '泠川')
    .replace(/照雪(?=弟子|剑阵|以守民|夺矿)/g, '天玄')
}
function validate(data) {
  const str = (s, n = 80000) => {
    if (typeof s !== 'string' || s.length > n) throw Error('文字字段缺失或过长')
    return s
  }
  if (
    ![format, legacyFormat].includes(data?.format) ||
    !Array.isArray(data.items) ||
    data.items.length > 5000
  )
    throw Error('请选凡界编辑器导出的工程或原始 PNG')
  const ids = new Set()
  const removedIslandNotes = new Set(['de85f519-c43d-49f7-bbb8-027fa9ba305f', '9e019010-67b8-4c62-aaec-01ed87378fdf'])
  const items = data.items.filter(d => !removedIslandNotes.has(d?.id)).map((d) => {
    if (!/^[a-zA-Z0-9_-]{1,100}$/.test(d.id) || typeof d.id !== 'string' || ids.has(d.id))
      throw Error('地点编号无效或重复')
    ids.add(d.id)
    const x = { id: d.id, geom: null }
    if (d.flow !== undefined) {
      if (!['none', 'forward', 'reverse', 'both'].includes(d.flow)) throw Error('未知货流方向')
      x.flow = d.flow
    }
    if (typeof d.worldId === 'string' && /^(loc|area|route|bar)_[a-z]{2}_\d{2}_\d{3}$/.test(d.worldId)) x.worldId = d.worldId
    if (typeof d.domainCode === 'string' && /^\d{2}$/.test(d.domainCode)) x.domainCode = d.domainCode
    if (d.tier !== undefined && ['高', '中', '低'].includes(d.tier)) x.tier = d.tier
    if (typeof d.hidden === 'boolean') x.hidden = d.hidden
    for (const k of fields) x[k] = str(d[k], k === 'name' ? 48 : 80000)
    if (x.id === 'ref0' && x.name === '照雪剑宗') x.name = '天玄剑宗'
    if (x.id === 'strait-sword' && x.name === '照雪剑台') x.name = '天玄剑台'
    if (x.id === 'c753c658-b6ba-484d-9d47-b343df9603f7' && ['河流', '照雪河'].includes(x.name)) x.name = '泠川'
    x.desc = northPlaceText(x.desc)
    x.zone = northPlaceText(x.zone)
    // 旧版秘境升级仍须辨认作者改写过的条目。比较完就丢弃已退役的列。
    if (oldRealms.has(d.id) && typeof d.play === 'string') x.play = d.play
    if (!Object.hasOwn(palette, x.type) || !['构想', '采用', '待改', '舍弃'].includes(x.state))
      throw Error('未知类型或意向')
    if (d.geom !== null) {
      const { kind, points, radiusG, locked } = d.geom
      if (
        typeof kind !== 'string' ||
        !Object.hasOwn(minimum, kind) ||
        !Array.isArray(points) ||
        points.length < minimum[kind] ||
        points.length > 8000 ||
        (kind === 'point' && points.length !== 1) ||
        points.some((p) => !Array.isArray(p) || p.length !== 2 || !p.every(Number.isFinite) || !inSheet(p))
      )
        throw Error('位置数据无效')
      x.geom = { kind, points }
      if (radiusG !== undefined) {
        if (kind !== 'point' || !Number.isFinite(radiusG) || radiusG < 0.01 || radiusG > radiusLimit)
          throw Error('地点绘制半径无效')
        x.geom.radiusG = round(radiusG)
      }
      if (locked !== undefined) {
        if (kind !== 'area' || typeof locked !== 'boolean') throw Error('范围锁定状态无效')
        if (locked) x.geom.locked = true
      }
    }
    return x
  })
  const areaNotes = {}
  if (data.format === legacyFormat) {
    areaNotes[5] = { title: '', intro: str(data.intro), remark: str(data.remark) }
  } else {
    if (!data.areaNotes || typeof data.areaNotes !== 'object' || Array.isArray(data.areaNotes))
      throw Error('区域设定缺失')
    for (const [key, entry] of Object.entries(data.areaNotes)) {
      if (!validArea(Number(key)) || String(Number(key)) !== key) throw Error('无效区号')
      areaNotes[key] = { title: str(entry.title, 26), intro: str(entry.intro), remark: str(entry.remark) }
    }
  }
  // 旧稿可能把原卷名写入了分区笔记。只更新同一区号的旧名，保留自定题名。
  for (const [id, old] of [[2, '倒木岭'], [4, '锦川']]) {
    if (areaNotes[id]?.title.trim() === old) areaNotes[id].title = ATLAS.regions[id - 1].title
  }
  for (const id of [6, 21]) {
    const entry = areaNotes[id]
    if (!entry) continue
    for (const key of ['intro', 'remark']) {
      if (northPlaceText(entry[key]) === straitNotes[id][key]) entry[key] = straitNotes[id][key]
    }
  }
  const draft = includeIdeas({ format, areaNotes, items }, data.packs)
  for (const d of draft.items) delete d.play
  return draft
}
function crc(bytes) {
  let c = -1
  for (const b of bytes) {
    c ^= b
    for (let i = 0; i < 8; i++) c = (c >>> 1) ^ (c & 1 ? 0xedb88320 : 0)
  }
  return (c ^ -1) >>> 0
}
function embed(image, json) {
  const content = utf8.encode('iTXt' + tag + '\0\0\0\0\0' + json),
    chunk = new Uint8Array(content.length + 8)
  const dv = new DataView(chunk.buffer)
  dv.setUint32(0, content.length - 4)
  chunk.set(content, 4)
  dv.setUint32(content.length + 4, crc(content))
  return new Blob([image.slice(0, -12), chunk, image.slice(-12)], { type: 'image/png' })
}
function unpack(buf) {
  const bytes = new Uint8Array(buf),
    v = new DataView(buf)
  if (bytes[0] !== 137) return JSON.parse(decoder.decode(bytes))
  if (v.getUint32(0) !== 0x89504e47) throw Error('无法识别图像')
  for (let a = 8; a + 12 <= bytes.length;) {
    const len = v.getUint32(a),
      e = a + 8 + len
    if (e + 4 > bytes.length) break
    if (
      v.getUint32(a + 4) === 0x69545874 &&
      len >= tag.length + 5 &&
      decoder.decode(bytes.subarray(a + 8, a + 8 + tag.length)) === tag
    ) {
      if (crc(bytes.subarray(a + 4, e)) !== v.getUint32(e)) throw Error('设计图附带的工程已损坏，请改用 JSON')
      return JSON.parse(decoder.decode(bytes.subarray(a + 8 + tag.length + 5, e)))
    }
    a = e + 4
  }
  throw Error('图片没有编辑数据，请用本编辑器导出的原始 PNG 或 JSON')
}
function download(blob, name) {
  const a = document.createElement('a'),
    url = URL.createObjectURL(blob)
  a.href = url
  a.download = name
  document.body.append(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 45000)
}
async function exportDesign(kind) {
  const json = JSON.stringify(handoff(), null, 2)
  const date = new Date(),
    stamp = [
      date.getFullYear(),
      date.getMonth() + 1,
      date.getDate(),
      date.getHours(),
      date.getMinutes(),
      date.getSeconds(),
    ]
      .map((n) => String(n).padStart(2, '0'))
      .join('')
  const name =
    '凡界-' +
    (kind === 'region' ? (xiluView ? '槎州西漠两区' : xianmiView ? '显密幽冥三区' : yunvView ? '玉女雪林两区' : danguView ? '丹谷瑶池两区' : canghaiView ? '沧海沉国两区' : linyuanView ? '临渊海枢两区' : wanyaoView ? '万妖古域两区' : fusangView ? '扶桑蓬莱两区' : abyssView ? '星渊两区' : straitView ? '关海四区' : prairieView ? '南草原' : liangArea(selectedArea) ? '07-08区' : String(selectedArea).padStart(2, '0') + '区') : kind === 'view' ? '视图' : '全图') +
    '-' +
    stamp
  if (kind === 'json') {
    download(new Blob([json], { type: 'application/json' }), name + '.json')
    return
  }
  await decoded
  if (!loaded) throw Error('底图不可用，仍可导出工程 JSON')
  const canvas = document.createElement('canvas'),
    c = canvas.getContext('2d')
  let v
  if (kind === 'all') {
    v = { w: 1600, h: 944, x: 1011, y: 511, s: 1 }
  } else if (kind === 'region') {
    const [l, t, r, b] = areaBox(),
      w = xiluView ? 2840 : xianmiView ? 2840 : yunvView ? 2560 : danguView ? 2560 : canghaiView ? 2560 : linyuanView ? 2840 : wanyaoView ? 2840 : fusangView ? 2760 : abyssView ? 2520 : straitView ? 3200 : liangArea(selectedArea) ? 2760 : (selectedArea === 25 && yunmengActive()) || (selectedArea === 15 && guanghanActive()) || (selectedArea === 17 && fanzuActive()) ? 2400 : 1600,
      h = Math.round(bounds((w * (b - t)) / (r - l), 860, 1700))
    v = rectView([l, t, r, b], w, h, 96, 87, 65)
  } else v = { ...view }
  const f = Math.min(1.85, 3200 / Math.max(v.w, v.h))
  canvas.width = Math.round(v.w * f)
  canvas.height = Math.round(v.h * f)
  c.scale(f, f)
  const prepared = await prepareTiles(v, f)
  const show = kind === 'all' ? { ...layers, numbers: manualNumbers ?? true } : layers
  render(c, v, kind, show, prepared)
  const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/png'))
  if (!blob) throw Error('生成图片失败，请改用工程文件')
  download(embed(blob, json), name + (kind === 'all' ? '-全稿' : '') + '.png')
}
function modal(title, html) {
  $('#modal h2').textContent = title
  $('#dialogBody').innerHTML = html
  popup.showModal()
}
$('#export').onclick = () => {
  if (mode !== 'pan') return toast('请先完成或取消正在放置的标记')
  const n = doc.items.filter((d) => d.geom).length,
    b = doc.items.filter((d) => d.note.trim()).length
  const button = (k, path, label, desc) =>
    '<button class="choice ' +
    (k === 'all' ? 'solid' : '') +
    '" data-out="' +
    k +
    '">' +
    icon(path) +
    '<span><b>' +
    label +
    '</b><small>' +
    desc +
    '</small></span></button>'
  modal(
    '导出设计',
    '<p>已落图 ' +
      n +
      ' 项，含批注的条目 ' +
      b +
      ' 项。未放置的灵感也会保留。</p>' +
      button('all', 'image', '凡界全图 · PNG', '全域总览，所有落点缩为彩点，附完整工程。') +
      (selectedArea
        ? button('region', 'fit', '所选区域 · PNG', '按所选区域取景，使用当前图层，附完整工程。')
        : '') +
      button('json', 'file', '编辑工程 · JSON', '保留坐标、范围、文字与意向，适合备份和继续编辑。') +
      button('view', 'target', '当前视图 · PNG', '按当前缩放和图层导出局部，附完整工程。') +
      '<p>两种格式都能导回。发送图片请保留原文件，压缩、截图或转存可能丢失批注和坐标。最稳妥的是把 JSON 放回工作目录。</p>',
  )
  $$('[data-out]').forEach(
    (b) =>
      (b.onclick = async () => {
        const buttons = $$('[data-out]')
        buttons.forEach((b) => (b.disabled = true))
        try {
          await exportDesign(b.dataset.out)
          popup.close()
          toast('已生成文件，请保留原件')
        } catch (e) {
          toast(e.message)
          popup.close()
        } finally {
          buttons.forEach((b) => (b.disabled = false))
        }
      }),
  )
}
$('#load').onclick = () => $('#file').click()
$('#file').onchange = async (e) => {
  const file = e.target.files[0]
  e.target.value = ''
  if (!file) return
  try {
    if (file.size > 60 * 1024 * 1024) throw Error('文件超过 60 MB')
    const raw = unpack(await file.arrayBuffer())
    const next = alignAtlas(withQingqiu(validate(raw)))
    if (
      !confirm('导入 ' + next.items.filter((d) => d.geom).length + ' 个落点？将替换全图草稿，本次可以撤销。')
    )
      return
    before()
    doc = next
    for (const key of ['names', 'point', 'line', 'area', 'comment']) layers[key] = true
    browse('map', true)
    chooseArea(validArea(raw.atlas?.focus) ? raw.atlas.focus : 5, raw.atlas?.prairieView === true, raw.atlas?.strait?.overview === true, raw.atlas?.abyss?.overview === true, raw.atlas?.fusang?.overview === true, raw.atlas?.wanyao?.overview === true, raw.atlas?.linyuan?.overview === true, raw.atlas?.canghai?.overview === true, raw.atlas?.dangu?.overview === true, raw.atlas?.yunv?.overview === true, raw.atlas?.xianmi?.overview === true, raw.atlas?.xilu?.overview === true)
    changed()
    toast('已载入完整设计')
  } catch (err) {
    toast('未导入 · ' + err.message)
  }
}
$('#help').onclick = () =>
  modal(
    '凡界编图指南',
    '<p><b>切换区域</b>　左上角选择分区或全图。所有落点共用一张图，拉远后显示为彩点。边界、编号可在图层里开关。切换区域后可单独取名、记录设定。</p>' +
      '<p><b>选地点</b>　把灵感拖到图上，或点开一条后选择放地点、画线或圈范围。手机上按住左侧图标拖动。已落图列表可定位，复制后能多次使用同一灵感。</p>' +
      '<p><b>绘制大小</b>　点选地点，按「添加绘制范围」。拖动圆周上的双箭头或输入半径。圈内仍可选别的标记。「移除」只去掉圆圈。可在图层里隐藏所有地点绘制圈。</p>' +
      '<p><b>锁定范围</b>　圈地完成后勾选「锁定范围」，地名、边线和内部都可穿透。点中心图标或从已落图列表进入，取消锁定即可再调形状。</p>' +
      '<p><b>改图</b>　拖标记可移动，拖空白平移，滚轮或双指缩放。按 Shift 可穿过范围平移。画线和圈地时点「＋」插入节点，也可直接拖出拐角。旧图形先点选再拖「＋」，右击白圆点删除。回车或双击完成绘制。</p>' +
      '<p><b>写意见</b>　打开地点修改文字和设计意向，或用批注工具在空白处留言。红点表示已有批注或待改。区域设定用于整片区域的说明。</p>' +
      '<p><b>保存</b>　修改自动保存在当前浏览器。Ctrl + Z 撤销，Ctrl + Y 重做，Esc 取消，Ctrl + S 导出。定期保存 JSON，换设备或交稿时用它导入。</p>',
  )
popup.addEventListener('click', (e) => {
  if (e.target === popup && e.offsetX < 0) popup.close()
})
doc = validate(openingDraft)
let woodInstalled = false
let prairieInstalled = false
let desertInstalled = false
let liangInstalled = false
let straitInstalled = false
let abyssInstalled = false
let fusangInstalled = false
let yunmengInstalled = false
let wanyaoInstalled = false
let guanghanInstalled = false
let linyuanInstalled = false
let duanbiInstalled = false
let canghaiInstalled = false
let danguInstalled = false
let yunvInstalled = false
let xianmiInstalled = false
let fanzuInstalled = false
let xiluInstalled = false
let beichenInstalled = false
$('#save').textContent = '已载入初稿'
try {
  const s = localStorage.getItem(STASH)
  if (s) {
    const old = JSON.parse(s)
    doc = validate(old)
    const backup = old.format === legacyFormat ? '.backup' : old.items.some(d => 'play' in d) ? '.beforeRanges' : ''
    if (backup && !localStorage.getItem(STASH + backup)) {
      try {
        localStorage.setItem(STASH + backup, s)
      } catch {
        toast('旧稿未能备份，请及时导出 JSON')
      }
    }
    $('#save').textContent = '已恢复本机草稿'
  }
  try {
    woodInstalled = installWoodDraft(s)
    if (woodInstalled) $('#save').textContent = '已载入槎州初稿'
    prairieInstalled = installPrairie()
    if (prairieInstalled) $('#save').textContent = '已添南草原 14 项'
    if (installTidalShore()) $('#save').textContent = '已同步西泽与南草原'
    desertInstalled = installDesert(s)
    if (desertInstalled) $('#save').textContent = '已添西漠初稿'
    if (installDesertNotes(s)) $('#save').textContent = '已补西漠设定'
    if (installDesertRevision(s)) $('#save').textContent = '已同步西漠修订'
    if (installSandSail(s)) $('#save').textContent = '已同步鸣沙虫路'
    liangInstalled = installLiang(s)
    if (liangInstalled) $('#save').textContent = s ? '已同步云梁新稿' : '已载入云梁新稿'
  } catch (error) {
    console.error('地形初稿切换失败', error)
    toast('无法保存地形初稿，请检查本机存储空间')
  }
  // 他卷的本机备份写入失败时，仍可单独载入关海。
  try {
    straitInstalled = installStrait(s)
    installStraitExpand(s)
  } catch (error) {
    console.error('关海初稿未能载入', error)
    toast('关海未能载入，保留现有草稿')
  }
  try {
    abyssInstalled = installAbyss(s)
  } catch (error) {
    console.error('星渊初稿未能载入', error)
    toast('星渊未能载入，保留现有草稿')
  }
  try {
    fusangInstalled = installFusang(s)
  } catch (error) {
    console.error('扶桑蓬莱初稿未能载入', error)
    toast('扶桑蓬莱未能载入，保留现有草稿')
  }
  try {
    yunmengInstalled = installYunmeng(s)
  } catch (error) {
    console.error('云梦泽初稿未能载入', error)
    toast('云梦泽未能载入，保留现有草稿')
  }
  try {
    wanyaoInstalled = installWanyao(s)
  } catch (error) {
    console.error('万妖古域初稿未能载入', error)
    toast('万妖古域未能载入，保留现有草稿')
  }
  try {
    guanghanInstalled = installGuanghan(s)
  } catch (error) {
    console.error('霜花广寒初稿未能载入', error)
    toast('霜花广寒未能载入，保留现有草稿')
  }
  try {
    linyuanInstalled = installLinyuan(s)
  } catch (error) {
    console.error('临渊海枢初稿未能载入', error)
    toast('临渊海枢未能载入，保留现有草稿')
  }
  try {
    duanbiInstalled = installDuanbi(s)
  } catch (error) {
    console.error('双月断璧屿初稿未能载入', error)
    toast('双月断璧屿未能载入，保留现有草稿')
  }
  try {
    canghaiInstalled = installCanghai(s)
  } catch (error) {
    console.error('沧海沉国初稿未能载入', error)
    toast('沧海沉国未能载入，保留现有草稿')
  }
  try {
    danguInstalled = installDangu(s)
  } catch (error) {
    console.error('丹谷瑶池初稿未能载入', error)
    toast('丹谷瑶池未能载入，保留现有草稿')
  }
  try {
    yunvInstalled = installYunv(s)
  } catch (error) {
    console.error('玉女雪林初稿未能载入', error)
    toast('玉女雪林未能载入，保留现有草稿')
  }
  try {
    xianmiInstalled = installXianmi(s)
  } catch (error) {
    console.error('显密幽冥初稿未能载入', error)
    toast('显密幽冥未能载入，保留现有草稿')
  }
  try {
    fanzuInstalled = installFanzu(s)
  } catch (error) {
    console.error('返祖兽岛初稿未能载入', error)
    toast('返祖兽岛未能载入，保留现有草稿')
  }
  try {
    xiluInstalled = installXilu(s)
  } catch (error) {
    console.error('西陆 02·03 新稿未能载入', error)
    toast('西陆 02·03 未能载入，保留现有草稿')
  }
  try {
    beichenInstalled = installBeichen(s)
  } catch (error) {
    console.error('北辰 05 区补密未能载入', error)
    toast('北辰 05 区未能载入，保留现有草稿')
  }
  try {
    // 03 锦州北岸镜霜湖入海口补置小渔渡，闭合全凡界最后 1 处入海口水路
    const mouthPack = 'jinzhou-mouth-v1'
    if (!doc.packs.includes(mouthPack)) {
      const hasMouth = doc.items.some(d => d.id === 'jinzhou-mouth-ferry')
      const nextItems = hasMouth ? doc.items : doc.items.concat([{
        ...makeItem(
          'jinzhou-mouth-ferry',
          '镜水渔渡',
          '港口',
          '03 锦州 · 镜霜入海口',
          '镜霜湖北流入海的砾石河口小渔渡。渔民乘平底冰舟顺河出入镜霜湖与北海近岸，偶有往来槎州与辰州松津城的寒海小艇在此避风添水。'
        ),
        geom: { kind: 'point', points: [[743, 212]], radiusG: 3.8 }
      }])
      doc = validate({ ...doc, items: nextItems, packs: [...new Set([...doc.packs, mouthPack])] })
      if (s) { try { localStorage.setItem(STASH, JSON.stringify(doc)) } catch {} }
    }
    // 预置「绝行岭天堑屏障」（赤州沙漠 ↔ 梁州北境不可直接陆地翻越）
    const barrierPack = 'barrier-juexingling-v1'
    if (!doc.packs.includes(barrierPack)) {
      const hasBar = doc.items.some(d => d.id === 'barrier-juexingling')
      const nextItems = hasBar ? doc.items : doc.items.concat([{
        ...makeItem(
          'barrier-juexingling',
          '绝行岭天堑屏障',
          '屏障',
          '01 赤州 / 05 梁州界',
          '隔绝赤州西漠与梁州北境的万里罡风绝壁天堑。凡人及不能飞行者绝不可直接翻越，陆海绕行须西由柔风港经白螺澳，或东绕锦州白瓷府官道南下；可御空飞行者（筑基及以上）可直接飞越。'
        ),
        geom: { kind: 'line', points: [[400, 412], [558, 412], [722, 412]] }
      }])
      doc = validate({ ...doc, items: nextItems, packs: [...new Set([...doc.packs, barrierPack])] })
      if (s) { try { localStorage.setItem(STASH, JSON.stringify(doc)) } catch {} }
    }
  } catch (error) {
    console.error('镜水渔渡补点未能载入', error)
  }
  if (!doc.packs.includes(atlasAlignmentPack)) {
    const aligned = alignAtlas(doc)
    if (s) {
      try {
        const key = STASH + '.beforeAtlas17'
        if (!localStorage.getItem(key)) localStorage.setItem(key, s)
        localStorage.setItem(STASH, JSON.stringify(aligned))
        $('#save').textContent = '已同步十七州标点'
      } catch {
        $('#save').textContent = '已校正，存储不足，请导出'
        $('#save').className = 'warn'
      }
    }
    doc = aligned
  }
} catch {
  // 保留读取失败的原始数据，避免首次修改覆盖无法识别的工程。
  try {
    const raw = localStorage.getItem(STASH)
    if (raw) localStorage.setItem(STASH + '.unreadable', raw)
  } catch {}
  toast('无法恢复本机草稿，当前显示初稿，请导入已有设计文件')
  $('#save').textContent = '请使用文件备份'
  $('#save').className = 'warn'
}
const restoredView = loadViewOptions()
if (beichenInstalled && !location.hash && !restoredView) {
  selectedArea = 5
  xiluView = prairieView = straitView = abyssView = fusangView = wanyaoView = linyuanView = canghaiView = danguView = yunvView = xianmiView = false
} else if (xiluInstalled && !location.hash && !restoredView) {
  selectedArea = 2
  xiluView = true
  prairieView = straitView = abyssView = fusangView = wanyaoView = linyuanView = canghaiView = danguView = yunvView = xianmiView = false
} else if (fanzuInstalled && !location.hash && !restoredView) {
  selectedArea = 17
  prairieView = straitView = abyssView = fusangView = wanyaoView = linyuanView = canghaiView = danguView = yunvView = xianmiView = false
} else if (xianmiInstalled && !location.hash && !restoredView) {
  selectedArea = 30
  xianmiView = true
  prairieView = straitView = abyssView = fusangView = wanyaoView = linyuanView = canghaiView = danguView = yunvView = false
} else if (yunvInstalled && !location.hash && !restoredView) {
  selectedArea = 33
  yunvView = true
  prairieView = straitView = abyssView = fusangView = wanyaoView = linyuanView = canghaiView = danguView = false
} else if (danguInstalled && !location.hash && !restoredView) {
  selectedArea = 28
  danguView = true
  prairieView = straitView = abyssView = fusangView = wanyaoView = linyuanView = canghaiView = false
} else if (canghaiInstalled && !location.hash && !restoredView) {
  selectedArea = 11
  canghaiView = true
  prairieView = straitView = abyssView = fusangView = wanyaoView = linyuanView = false
} else if (duanbiInstalled && !location.hash && !restoredView) {
  selectedArea = 14
  prairieView = straitView = abyssView = fusangView = wanyaoView = linyuanView = false
} else if (linyuanInstalled && !location.hash && !restoredView) {
  selectedArea = 16
  linyuanView = true
  prairieView = straitView = abyssView = fusangView = wanyaoView = false
} else if (guanghanInstalled && !location.hash && !restoredView) {
  selectedArea = 15
  prairieView = straitView = abyssView = fusangView = wanyaoView = false
} else if (wanyaoInstalled && !location.hash && !restoredView) {
  selectedArea = 24
  wanyaoView = true
  prairieView = straitView = abyssView = fusangView = false
} else if (yunmengInstalled && !location.hash && !restoredView) {
  selectedArea = 25
  prairieView = straitView = abyssView = fusangView = false
} else if (fusangInstalled && !location.hash && !restoredView) {
  selectedArea = 26
  fusangView = true
  prairieView = straitView = abyssView = false
} else if (abyssInstalled && !location.hash && !restoredView) {
  selectedArea = 9
  abyssView = true
  prairieView = straitView = false
} else if (straitInstalled && !location.hash && !restoredView) {
  selectedArea = 19
  prairieView = false
  straitView = true
} else if (liangInstalled && !location.hash) {
  selectedArea = 8
  prairieView = false
} else if (desertInstalled && !location.hash) {
  selectedArea = 3
  prairieView = false
} else if (woodInstalled && !location.hash) selectedArea = 2
resize()
// 分区链接定位地图。灵族和灵植共用 02 区西部沼泽视野，其余灵感链接只筛选侧栏。
const requestedArea = /^#(\d{2})$/.exec(location.hash)
const matchesHash = name => location.hash === '#' + encodeURIComponent(name)
if (matchesHash('妖兽')) filter = '妖兽'
if (matchesHash('草原妖兽')) {
  filter = '妖兽'
  $('#ideaPack').value = 'steppe'
}
for (const [key, , short] of collections) {
  if (matchesHash(short)) $('#ideaPack').value = key
}
const requestedWork = [...themeTags.values()].find(topic => topic.work && matchesHash(topic.work.title))
if (requestedWork) $('#ideaPack').value = requestedWork.source
const focusFlora = matchesHash('灵植') || matchesHash('灵草')
const focusMarsh = matchesHash('灵族') || focusFlora
if (focusMarsh) $('#ideaPack').value = focusFlora ? 'flora02' : 'marsh02'
if (focusFlora) filter = '物产'
listWorks($('#ideaWork'), ideaScope(), requestedWork?.work.title)
const requestedDomain = WORLD_DOMAINS.find(d => matchesHash(d.name) || matchesHash(d.id))
if (requestedDomain) {
  chooseDomain(requestedDomain.id)
} else if (focusMarsh) {
  chooseArea(2)
  fitted = false
  view = rectView([493, 155, 628, 254], view.w, view.h, 24, 55, 40)
  paintSoon()
} else if (beichenActive() && matchesHash('北辰')) {
  chooseArea(5)
} else if (xiluActive() && (xiluHash || (!location.hash && xiluView))) {
  chooseArea(2,false,false,false,false,false,false,false,false,false,false,true)
} else if (fanzuActive() && fanzuHash) {
  chooseArea(17)
} else if (xianmiActive() && (xianmiHash || (!location.hash && xianmiView))) {
  chooseArea(30,false,false,false,false,false,false,false,false,false,true)
} else if (yunvActive() && (yunvHash || (!location.hash && yunvView))) {
  chooseArea(33,false,false,false,false,false,false,false,false,true)
} else if (danguActive() && (danguHash || (!location.hash && danguView))) {
  chooseArea(28,false,false,false,false,false,false,false,true)
} else if (canghaiActive() && (canghaiHash || (!location.hash && canghaiView))) {
  chooseArea(11,false,false,false,false,false,false,true)
} else if (duanbiActive() && duanbiHash) {
  chooseArea(14)
} else if (linyuanActive() && (linyuanHash || (!location.hash && linyuanView))) {
  chooseArea(16,false,false,false,false,false,true)
} else if (guanghanActive() && guanghanHash) {
  chooseArea(15)
} else if (wanyaoActive() && (wanyaoHash || (!location.hash && wanyaoView))) {
  chooseArea(24,false,false,false,false,true)
} else if (yunmengActive() && yunmengHash) {
  chooseArea(25)
} else if (fusangActive() && (fusangHash || (!location.hash && fusangView))) {
  chooseArea(26,false,false,false,true)
} else if (abyssActive() && (abyssHash || (!location.hash && abyssView))) {
  chooseArea(9,false,false,true)
} else if (straitActive() && matchesHash('青丘')) {
  chooseArea(22)
  fitted = false
  view = rectView(qingqiuBox, view.w, view.h, 30, 58, 44)
  paintSoon()
} else if (straitActive() && (straitHash || (!location.hash && straitView))) {
  chooseArea(19,false,true)
} else if (matchesHash('云梁') || location.hash === '#07-08') {
  chooseArea(8)
} else if (matchesHash('南草原') || (!location.hash && !desertInstalled && (prairieInstalled || prairieView))) {
  chooseArea(2,true)
} else chooseArea(requestedArea && validArea(+requestedArea[1]) ? +requestedArea[1] : selectedArea)
new ResizeObserver(resize).observe(stage)
if (xiluGroup(selectedArea) || xianmiGroup(selectedArea) || yunvGroup(selectedArea) || danguGroup(selectedArea) || canghaiGroup(selectedArea) || linyuanGroup(selectedArea) || wanyaoGroup(selectedArea) || (selectedArea === 25 && yunmengActive()) || (selectedArea === 17 && fanzuActive()) || (selectedArea === 15 && guanghanActive()) || (selectedArea === 14 && duanbiActive()) || fusangGroup(selectedArea) || abyssGroup(selectedArea) || straitGroup(selectedArea) || liangArea(selectedArea) || (selectedArea === 2 && (prairieView || requestedArea || !location.hash) && doc.packs.includes(fallenWood.pack)) ||
    (selectedArea === 3 && doc.packs.includes(desertSheet.pack))) {
  $('#localOnly').checked = true
  browse('map')
} else browse()
historyButtons()
// 表格与侧栏共用同一份工程和撤销记录。
const roster = $('#roster'),
  tbody = $('#grid tbody')
for (const group of Object.keys(groups))
  $('#tableCategory').add(new Option(group === '全部' ? '全部类别' : group, group))
function displayTable() {
  const q = $('#searchAll').value.trim().toLowerCase(),
    filter = $('#tableMode').value
  const inFilter = (d) =>
    filter === '全部' ||
    (filter === '已落图'
      ? !!d.geom
      : filter === '未落图'
        ? !d.geom
        : filter === '有批注'
          ? d.note.trim()
          : d.state === filter)
  const category = $('#tableCategory').value,
    scope = $('#tableScope').value
  const work = $('#tableWork').value
  const rows = doc.items.filter((d) => inFilter(d) && matchesIdea(d, category, scope, q, work))
  const options = (k, d) =>
    '<select aria-label="' +
    (k === 'state' ? '意向' : '类型') +
    '" data-key="' +
    k +
    '">' +
    Array.from(
      $('#' + k).options,
      (opt) => '<option ' + (opt.value === d[k] ? 'selected' : '') + '>' + opt.value + '</option>',
    ).join('') +
    '</select>'
  const cell = (k, txt, d) =>
    '<textarea data-key="' + k + '" aria-label="' + txt + '" rows="3">' + esc(d[k]) + '</textarea>'
  $('#total').textContent = rows.length + ' 项'
  tbody.innerHTML =
    rows
      .map(
        (d) =>
          '<tr data-id="' +
          d.id +
          '"><td><input aria-label="地点" maxlength="48" data-key="name" value="' +
          esc(d.name) +
          '"><button class="jump">' +
          icon(d.geom ? 'target' : 'pin') +
          (d.geom ? '定位' : '去放置') +
          '</button></td><td>' +
          options('type', d) +
          '<input data-key="zone" aria-label="建议地带" value="' +
          esc(d.zone) +
          '"></td><td>' +
          cell('desc', '设定', d) +
          '</td><td>' +
          cell('note', '批注', d) +
          '</td><td>' +
          options('state', d) +
          '</td></tr>',
      )
      .join('') || '<tr><td colspan="5" class="empty">没有匹配的地点</td></tr>'
  $('#grid').scrollTop = 0
}
$('#table').onclick = () => {
  $('#tableCategory').value = filter
  $('#tableScope').value = ideaScope()
  listWorks($('#tableWork'), ideaScope(), $('#ideaWork').value)
  $('#searchAll').value = $('#query').value
  $('#tableMode').value = $('#noted').checked ? '有批注' : '全部'
  displayTable()
  roster.showModal()
  $('#searchAll').focus()
}
$('#searchAll').oninput = displayTable
$('#tableMode').onchange = displayTable
$('#tableCategory').onchange = displayTable
$('#tableWork').onchange = displayTable
$('#tableScope').onchange = () => {
  listWorks($('#tableWork'), $('#tableScope').value, $('#tableWork').value)
  displayTable()
}
tbody.oninput = (e) => {
  const key = e.target.dataset.key,
    entry = byId(e.target.closest('tr').dataset.id)
  if (!fields.includes(key) || !entry) return
  before(entry.id + key)
  entry[key] = e.target.value
  save()
  paintSoon()
}
tbody.onfocusout = () => (merge = '')
tbody.onclick = (e) => {
  const b = e.target.closest('button')
  if (!b) return
  const d = byId(b.closest('tr').dataset.id)
  roster.close()
  edit(d.id)
  if (!d.geom) setTool(d.type === '商路' ? 'line' : 'point', d.id)
}
roster.onclose = () => {
  merge = ''
  renderList()
}
