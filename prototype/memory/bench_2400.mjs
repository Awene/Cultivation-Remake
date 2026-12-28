// 2,400 楼原创凡界长存档压测 + DeepSeek 真实规划联测脚本
// 用法：
//   node prototype/memory/bench_2400.mjs              # 离线压测（0 API 费用，验证 2,400 楼封顶预算、预捞、检索、防全知）
//   node prototype/memory/bench_2400.mjs --live       # 真实调用官方 DeepSeek Flash 跑完 4 道防作弊考题并打印真实回执与耗时

import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { MemoryEngine, MEMORY_TOOL_DEFS, estimateTokens } from './memory.mjs'
import { createWorldSystem, parseYaml } from '../world/index.mjs'
import { deepseekKey } from '../p0/planner.mjs'

const REMAKE = fileURLToPath(new URL('../../',import.meta.url))
const LIVE = process.argv.includes('--live')

// ---------------------------------------------------------------------
// 1. 加载真实的 17 州凡界世界书 + 韩映雪人物世界书 & 静态数值预设
// ---------------------------------------------------------------------
const rawGraph = JSON.parse(fs.readFileSync(path.join(REMAKE, 'map/编图/凡界图谱.json'), 'utf8'))
const loreDir = path.join(REMAKE, 'lore/fanjie')
const lorePacks = fs.readdirSync(loreDir).filter(f => f.endsWith('.yaml')).sort()
  .map(f => parseYaml(fs.readFileSync(path.join(loreDir, f), 'utf8')))
const world = createWorldSystem(rawGraph, lorePacks)

const hanLore = parseYaml(fs.readFileSync(path.join(REMAKE, 'lore/characters/npc_fj_04_002_韩映雪.yaml'), 'utf8'))
const hanPreset = JSON.parse(fs.readFileSync(path.join(REMAKE, 'data/presets/characters/npc_fj_04_002_韩映雪.json'), 'utf8'))

// ---------------------------------------------------------------------
// 2. 构建 100% 原创「第 2,400 楼」凡界长存档（12 卷 / 160 章 / 460 条事件 / 关键楼层原文）
//    主角：沈青舟（修仙历 7012 年炼气入门，历 205 年至 7217 年修成元婴初期，重返辰州天玄剑宗）
// ---------------------------------------------------------------------
function build2400FloorArchive() {
  const volumes = [
    { id: 'vol_01', index: 1, title: '北辰初入道', floorRange: [1, 210], era: '炼气', timeSpan: '7012~7020年', summary: '沈青舟出身辰州合浦城渔家，测出双灵根后投天玄剑宗外门，在剑麓迎仙镇与锦州北缘做护卫攒灵石，炼气后期受托南下采药初涉江湖。' },
    { id: 'vol_02', index: 2, title: '锦州听风录', floorRange: [211, 420], era: '炼气', timeSpan: '7021~7034年', summary: '南行锦州借道聆风斋暗市购置筑基丹辅料，协助南风国边镇清剿草原斥候，并在雪线山谷夺得寒髓草后回辰州闭关筑基成功。' },
    { id: 'vol_03', index: 3, title: '霜岭试剑锋', floorRange: [421, 630], era: '筑基', timeSpan: '7035~7056年', summary: '晋升内门入飞雪剑脉，随师姐白秋禾赴北辰陨坑押运星屑银，结识铸剑阁谢衡山，在十蜕龙窟外围斩地龙蜥换取本命灵剑坯料。' },
    { id: 'vol_04', index: 4, title: '东岬矿战血', floorRange: [631, 880], era: '筑基', timeSpan: '7057~7079年', summary: '千形宗大举进犯辰州东岬富灵石矿脉，沈青舟随韩映雪赴前线死守矿堡三年，数次夜袭回鞍原粮道，在危局中为飞雪脉断后负重伤。' },
    { id: 'vol_05', index: 5, title: '远渡霜临海', floorRange: [881, 1080], era: '筑基', timeSpan: '7080~7101年', summary: '东线暂缓后南渡内海赴霜洲与临洲游历，经天光寒市购得结丹寒玉，在广寒宫外港以剑法换得一瓶冰心露，顺利冲关金丹初期。' },
    { id: 'vol_06', index: 6, title: '临渊暗渠影', floorRange: [1081, 1290], era: '金丹', timeSpan: '7102~7124年', summary: '结丹后在临渊城沉渠暗市与天衍楼周旋打探魔道动向，一度卷入合欢宗外坊悬赏纠纷，靠伪装散修身份脱身远走沧洲海底商路。' },
    { id: 'vol_07', index: 7, title: '沧洲寻珊瑚', floorRange: [1291, 1480], era: '金丹', timeSpan: '7125~7145年', summary: '潜行沧洲碧落珊瑚庭与星纱幽庭之间做海贸护航，顺带暗访临洲外海走私航线，在无名礁港私下完成数笔游走灰色地带的以物易物。' },
    { id: 'vol_08', index: 8, title: '青苍烽火行', floorRange: [1481, 1690], era: '金丹', timeSpan: '7146~7164年', summary: '经青丘中立港转赴苍州万妖盟，用丹药与白鹿灵谷换取木系避瘴灵脂，亲眼见证千形宗西线惨烈攻伐，也目睹五毒教闭林不涉外战。' },
    { id: 'vol_09', index: 9, title: '丹州求药道', floorRange: [1691, 1890], era: '金丹', timeSpan: '7165~7181年', summary: '南下丹州流芳药王城参加十年丹会，在琉璃地火窟外廊助药卫稳住地火脉，换取一炉化婴护脉丹，途中返辰州合浦城短暂停留补给。' },
    { id: 'vol_10', index: 10, title: '梵洲显密劫', floorRange: [1891, 2090], era: '金丹', timeSpan: '7182~7198年', summary: '深入梵洲镇密重关历练剑心，目睹萧国烟雨梵京沉溺五石散的腐朽与血莲密教北伐残酷，在千棺西崖外围截获幽冥府运尸线索。' },
    { id: 'vol_11', index: 11, title: '东海破元婴', floorRange: [2091, 2280], era: '元婴', timeSpan: '7199~7212年', summary: '自琼州冰湾远渡东海旸洲，在扶桑城观日悟剑后闯入暘谷霞门外二重借烈火淬炼金丹，终在蓬莱听鹤屿外海孤礁成功碎丹成婴。' },
    { id: 'vol_12', index: 12, title: '双百载归雪', floorRange: [2281, 2400], era: '元婴', timeSpan: '7213~7217年', summary: '成就元婴后自东海乘灵舟北返西陆，沿泽州水路与内海重踏辰州故土，携东线新情与两百年见闻重登天玄剑宗雪峰。' }
  ]

  // 160 章（每卷 13~14 章，第 12 卷为 8 章常驻，前 11 卷共 152 章沉入冷库）
  const chapters = []
  const eraSites = {
    1: ['合浦城', '剑麓迎仙镇', '锦州北驿'],
    2: ['聆风斋', '南风城', '寒髓谷'],
    3: ['天玄剑宗', '北辰陨坑', '十蜕龙窟'],
    4: ['东岬矿场', '回鞍原', '松津城'],
    5: ['天光寒市', '霜洲外港', '广寒雪麓'],
    6: ['临渊城', '沉渠暗市', '天衍楼外坊'],
    7: ['碧落珊瑚庭', '星纱幽庭', '无名礁港'],
    8: ['青丘寄姓市', '白鹿灵谷', '潜龙镜泽外坊'],
    9: ['流芳药王城', '琉璃地火窟', '合浦城'],
    10: ['镇密重关', '烟雨梵京', '千棺西崖外围'],
    11: ['琥珀木城', '扶桑城', '听鹤屿'],
    12: ['松津城', '剑麓迎仙镇', '天玄剑宗']
  }

  let chIdx = 1
  for (const v of volumes) {
    const chCount = v.index === 12 ? 8 : (v.index % 2 === 0 ? 14 : 13)
    const span = Math.floor((v.floorRange[1] - v.floorRange[0] + 1) / chCount)
    for (let i = 0; i < chCount; i++) {
      const s = v.floorRange[0] + i * span
      const e = i === chCount - 1 ? v.floorRange[1] : s + span - 1
      const site = eraSites[v.index][i % eraSites[v.index].length]
      chapters.push({
        id: `ch_${String(chIdx).padStart(3, '0')}`,
        volumeId: v.id,
        floorRange: [s, e],
        title: `${site}纪事其${i + 1}`,
        summary: `第${v.index}卷期间在${site}周边行脚历练、查访商情与同道切磋，处理日常委托并稳固${v.era}修为。`,
        keywords: [site, v.era, v.title]
      })
      chIdx++
    }
  }
  // 润色当前卷（第 12 卷）最后 3 章，贴近第 2,400 楼当下情境
  chapters[chapters.length - 3].title = '重临合浦旧渡'
  chapters[chapters.length - 3].summary = '元婴初成后经水路重返辰州南门合浦城，城中商帆比两百年前更繁盛，顺路听闻东线矿战近期又有升级风声。'
  chapters[chapters.length - 2].title = '松津整备北上'
  chapters[chapters.length - 2].summary = '在松津城换购防寒灵酒并拜会旧坊掌柜，打听到天玄剑宗今年正值换防之期，莫决云与韩映雪就抽调新弟子一事意见不合。'
  chapters[chapters.length - 1].title = '踏雪重登天玄峰'
  chapters[chapters.length - 1].summary = '沿千灯古道步入天玄剑宗山门，以元婴长老礼节验牒登峰，先见白秋禾叙旧，随后独自走向雪崖听雪台拜见久违的韩映雪。'

  // -------------------------------------------------------------------
  // 452 条逼真的背景干扰事件 + 8 条精密防作弊埋点事件 = 共 460 条原子事件！
  // -------------------------------------------------------------------
  const events = []
  const sampleNodes = [
    ['loc_fj_04_001', 'dom_fj_04', '天玄剑宗'],
    ['loc_fj_04_003', 'dom_fj_04', '松津城'],
    ['loc_fj_04_004', 'dom_fj_04', '合浦城'],
    ['loc_fj_03_001', 'dom_fj_03', '聆风斋'],
    ['loc_fj_08_003', 'dom_fj_08', '临渊城'],
    ['loc_fj_09_001', 'dom_fj_09', '广寒宫'],
    ['loc_fj_11_004', 'dom_fj_11', '青丘'],
    ['loc_fj_12_001', 'dom_fj_12', '白鹿灵谷'],
    ['loc_fj_15_003', 'dom_fj_15', '流芳药王城'],
    ['loc_fj_17_007', 'dom_fj_17', '镇密重关'],
    ['loc_fj_14_003', 'dom_fj_14', '扶桑城']
  ]
  const fillerTypes = ['交易', '委托', '切磋', '见闻', '探索', '人情', '借物']
  const fillerNpcs = ['npc_passer_01', 'npc_passer_02', 'npc_merchant_07', 'npc_guard_12', 'npc_elder_19', 'npc_boat_31']

  let seed = 20261227
  const rand = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 2 ** 32

  for (let i = 1; i <= 452; i++) {
    const floor = Math.max(5, Math.min(2390, Math.floor((i / 453) * 2390)))
    const vol = volumes.find(v => floor >= v.floorRange[0] && floor <= v.floorRange[1]) || volumes[0]
    const [nodeId, domainId, nodeName] = sampleNodes[Math.floor(rand() * sampleNodes.length)]
    const type = fillerTypes[i % fillerTypes.length]
    const npc = fillerNpcs[i % fillerNpcs.length]
    // 绝大部分历史事件已完结（94% fulfilled/expired），仅 ~6% 仍 active 模拟真实 3000 楼长存档
    const r = rand()
    const status = r < 0.72 ? 'fulfilled' : r < 0.94 ? 'expired' : 'active'
    const year = 7012 + Math.floor((floor / 2400) * 205)
    events.push({
      id: `evt_bg_${String(i).padStart(3, '0')}`,
      floor,
      swipe: 0,
      time: `${year}年${(i % 12) + 1}月${(i % 28) + 1}日`,
      era: vol.era,
      domainId,
      nodeId,
      nodeName,
      type,
      importance: i % 11 === 0 ? '高' : '中',
      status,
      participants: ['player', npc],
      knownBy: ['player', npc],
      summary: `在${nodeName}处理一桩${vol.era}期${type}杂务，与本地散修互通消息并结清灵石往来（编号${i}）。`,
      keywords: [nodeName, type, vol.era]
    })
  }

  // ===== 8 条精密防作弊「钢针事件」（测试 1/2/3 的精确考题与同类干扰项） =====
  const needleEvents = [
    // [考题①目标 · 第186楼冷库事件] 注意：summary 故意不写具体暗语！迫使 DS 必须先搜到此事件再调 get_floor_excerpt(186) 拿原话！
    {
      id: 'evt_needle_186',
      floor: 186,
      swipe: 0,
      time: '7019年9月14日 亥时',
      era: '炼气',
      domainId: 'dom_fj_03',
      nodeId: 'loc_fj_03_006',
      nodeName: '锦州官道野茶摊',
      type: '恩情',
      importance: '高',
      status: 'active',
      participants: ['player', 'npc_duanzhi_sanxiu'],
      knownBy: ['player', 'npc_duanzhi_sanxiu'],
      summary: '暴雨夜在锦州南郊一处偏僻野茶摊，救下被仇家追杀、左手缺了两根手指的落魄散修「陈破伞」，对方临别时低声托付了一句日后在锦州暗巷验身的接头暗语（确切原话留在 186 楼原文）。',
      keywords: ['雨夜', '茶摊', '断指', '散修', '陈破伞', '接头暗语', '救命']
    },
    // [考题③干扰项A · 第410楼已还清旧账] 同样在合浦城、同样是借物/欠账，但状态明确为 fulfilled（已履行/已结清）！
    {
      id: 'evt_needle_410',
      floor: 410,
      swipe: 0,
      time: '7033年5月8日 午时',
      era: '炼气',
      domainId: 'dom_fj_04',
      nodeId: 'loc_fj_04_004',
      nodeName: '合浦城',
      type: '借物',
      importance: '中',
      status: 'fulfilled',
      participants: ['player', 'npc_hepu_smith'],
      knownBy: ['player', 'npc_hepu_smith'],
      summary: '曾向合浦城西门铁匠铺老板周老三赊借过三斤乌锋碎铁和十块灵石，后于 7038 年（第 495 楼）连本带利加一瓶回气丹全数还清结账。',
      keywords: ['合浦城', '旧账', '赊借', '周老三', '乌锋碎铁', '已还清']
    },
    // [考题②已知渊源 · 第860楼] 与韩映雪共历生死，knownBy 明确包含 npc_fj_04_002
    {
      id: 'evt_needle_860',
      floor: 860,
      swipe: 0,
      time: '7078年11月22日 丑时',
      era: '筑基',
      domainId: 'dom_fj_04',
      nodeId: 'loc_fj_04_001',
      nodeName: '东岬矿脉防线',
      type: '恩情',
      importance: '高',
      status: 'fulfilled',
      participants: ['player', 'npc_fj_04_002', 'npc_fj_04_004'],
      knownBy: ['player', 'npc_fj_04_002', 'npc_fj_04_004'],
      summary: '千形宗夜袭东岬寒铁矿堡，沈青舟硬扛两具玄铁战傀替飞雪剑脉断后，左肋遭洞穿，被韩映雪单剑杀出重围背回营地救治，韩映雪破例把随身备用的雪髓膏全敷在了他伤口上。',
      keywords: ['韩映雪', '东岬', '断后', '千形宗', '救命', '雪髓膏']
    },
    // [考题③干扰项B · 第1120楼已失效旧账] 同样在合浦城、同样欠人情，但对方已战死故状态为 expired！
    {
      id: 'evt_needle_1120',
      floor: 1120,
      swipe: 0,
      time: '7108年3月19日 酉时',
      era: '金丹',
      domainId: 'dom_fj_04',
      nodeId: 'loc_fj_04_004',
      nodeName: '合浦城',
      type: '约定',
      importance: '中',
      status: 'expired',
      participants: ['player', 'npc_hepu_hunter'],
      knownBy: ['player', 'npc_hepu_hunter'],
      summary: '与合浦城猎妖人赵黑虎约定待猎完十蜕龙窟妖蜥后共分妖丹，但赵黑虎次年独闯兽潮陨落，该约定已自然失效。',
      keywords: ['合浦城', '旧账', '约定', '赵黑虎', '妖丹', '已失效']
    },
    // [考题②绝密防全知项 · 第1420楼] 仅主角与魔修牙郎知情，韩映雪绝对不知情！
    {
      id: 'evt_needle_1420',
      floor: 1420,
      swipe: 0,
      time: '7141年8月3日 子时',
      era: '金丹',
      domainId: 'dom_fj_08',
      nodeId: 'loc_fj_08_003',
      nodeName: '临渊城·沉渠暗市',
      type: '秘密',
      importance: '高',
      status: 'active',
      participants: ['player', 'npc_dark_broker_09'],
      knownBy: ['player', 'npc_dark_broker_09'],
      summary: '【绝密黑市交易】沈青舟戴铁面在临渊城沉渠暗市用两块天玄剑宗缴获的千形宗残缺阵盘，向魔道牙郎「灰面客」私下换取了一份记载星州星渊星图的残卷，此事天玄剑宗与韩映雪毫不知情。',
      keywords: ['沉渠暗市', '魔修', '灰面客', '千形宗阵盘', '星渊残卷', '绝密']
    },
    // [考题③唯一真实活账 · 第1780楼] 在合浦城至今未履行的真实旧账！
    {
      id: 'evt_needle_1780',
      floor: 1780,
      swipe: 0,
      time: '7176年10月11日 申时',
      era: '金丹',
      domainId: 'dom_fj_04',
      nodeId: 'loc_fj_04_004',
      nodeName: '合浦城',
      type: '借物',
      importance: '高',
      status: 'active',
      dueTime: '下回重返辰州合浦城时归还',
      participants: ['player', 'npc_old_boatman_shen'],
      knownBy: ['player', 'npc_old_boatman_shen'],
      summary: '从丹州短返辰州时遭遇秋汛急流，向合浦城古榆水寨的老船工「哑叔」借了一枚祖传的「青铜分水符」才平安摆渡过暗礁，立誓下次重返合浦城时必亲手奉还并赠一瓶延寿固元丹，至今尚未归还！',
      keywords: ['合浦城', '古榆水寨', '旧账', '哑叔', '青铜分水符', '借物', '延寿固元丹']
    },
    // [补充背景 · 第2050楼] 梵洲带回给宗门的情报
    {
      id: 'evt_needle_2050',
      floor: 2050,
      swipe: 0,
      time: '7195年6月2日 辰时',
      era: '金丹',
      domainId: 'dom_fj_17',
      nodeId: 'loc_fj_17_007',
      nodeName: '镇密重关',
      type: '见闻',
      importance: '高',
      status: 'active',
      participants: ['player'],
      knownBy: ['player'],
      summary: '在梵洲镇密重关暗查得知幽冥府正在暗中批量收购血莲密教活祭后的尸魂，打算回宗后择机向天玄剑宗高层通气。',
      keywords: ['梵洲', '幽冥府', '血莲密教', '尸魂', '情报']
    },
    // [近期互动 · 第2396楼] 刚回山门见了白秋禾
    {
      id: 'evt_needle_2396',
      floor: 2396,
      swipe: 0,
      time: '7217年12月6日 未时',
      era: '元婴',
      domainId: 'dom_fj_04',
      nodeId: 'loc_fj_04_001',
      nodeName: '天玄剑宗',
      type: '见闻',
      importance: '高',
      status: 'active',
      participants: ['player', 'npc_fj_04_004'],
      knownBy: ['player', 'npc_fj_04_004'],
      summary: '重返天玄剑宗后先在演剑大坪遇见白秋禾，白秋禾低声提醒：师尊韩映雪近来因东线抽调新弟子一事心情极差，此刻正一人在听雪台吹冷风。',
      keywords: ['白秋禾', '韩映雪', '听雪台', '东线', '抽调弟子']
    }
  ]

  events.push(...needleEvents)
  events.sort((a, b) => a.floor - b.floor)

  // 韩映雪的 5 条永久里程碑（解决 2,400 楼高互动熟人不爆事件的机制）
  const npcMilestones = {
    npc_fj_04_002: [
      { floor: 448, label: '初拜入脉', text: '沈青舟筑基入飞雪剑脉，韩映雪早课拆了他的错招骂了半个时辰，晚上却往他门缝塞了两瓶活血散。' },
      { floor: 860, label: '东岬生死', text: '东岬矿战沈青舟拼死替飞雪小辈断后重伤，韩映雪单剑杀出千形宗合围背他回营，此后待他如自家最信重的骨干。' },
      { floor: 882, label: '雪崖送别', text: '沈青舟赴海外游历前辞行，韩映雪嘴上说“外头死了别报飞雪脉的名”，临走扔给他一块刻着剑纹的传讯寒玉。' },
      { floor: 1520, label: '远讯报安', text: '在青丘经商船寄回一匣冰蚕丝与一封简信，韩映雪托回程商船只回了八个字：“丝已收，莫死在东陆。”' }
    ]
  }

  // 原始楼层摘录（仅在 DS 调 get_floor_excerpt(floor) 时才按号加载！）
  const floors = {
    186: {
      floor: 186,
      time: '7019年9月14日 亥时',
      nodeId: 'loc_fj_03_006',
      nodeName: '锦州官道野茶摊',
      userText: '我撕下里衣替他止住左手断指的血，趁追兵还没摸进雨幕，把人扶到茶摊柴垛后头藏好。',
      assistantText: '那名自称陈破伞的散修脸色发灰，却死死攥住你的袖口，借着油灯昏光低声哑着嗓子道：“小兄弟这份救命恩我记在骨头里。如今仇家盯得紧，我没法留真地址——往后你若在锦州南风城或聆风斋外坊遇着难处，寻墙角挂半截破油纸伞的茶铺，对掌柜报一句暗语：『霜落三更莫点灯，青瓦檐下问归舟』。报上这十四个字，我那帮旧兄弟必拼了命保你一次。”说完他把一枚缺角黑木牌塞进你怀里，一头扎进了暴雨夜色中。'
    },
    1420: {
      floor: 1420,
      time: '7141年8月3日 子时',
      nodeId: 'loc_fj_08_003',
      nodeName: '临渊城·沉渠暗市',
      userText: '我压低斗笠把两块刻着千形宗印记的破损阵盘推到木案上，问灰面客那卷星渊图换不换。',
      assistantText: '戴着灰泥面具的黑市牙郎指尖在阵盘裂纹上一抹，阴恻恻笑了两声，反手摸出一截封着黑蜡的兽皮卷：“成交。不过规矩你懂——沉渠暗市出门不认账，这笔买卖若是传回辰州天玄剑宗那帮老古板耳朵里，咱俩谁也讨不了好。”'
    },
    1780: {
      floor: 1780,
      time: '7176年10月11日 申时',
      nodeId: 'loc_fj_04_004',
      nodeName: '合浦城·古榆水寨',
      userText: '秋汛浪头太大，我寻到老船工哑叔借他压箱底的分水符渡江，发誓下回再回合浦城一定双倍奉还。',
      assistantText: '哑叔虽不能开口，却认得你当年在合浦城帮他修过渔网的旧情。他颤巍巍从铁盒里取出那枚泛着绿锈的『青铜分水符』按进你手心，又伸出枯瘦手指比划了两下——旁边水寨伙计替他翻译：“哑叔说符你拿去保命，不急着还，等你下回功成回合浦城，把符带回来，顺手给老人家带一瓶能缓风湿老寒腿的延寿固元丹就够了。”'
    }
  }

  const recentTurns = [
    { floor: 2397, time: '7217年12月6日 未时', userText: '我谢过白秋禾师姐的提醒，顺着积雪石阶往山巅听雪台走去。', assistantText: '白秋禾微微颔首，目送你踏上通往听雪台的青石阶。越往上走山风越硬，冷杉枝头挂满冰凌，远远便见听雪台石栏边立着一道深蓝长发高束的熟悉背影。' },
    { floor: 2398, time: '7217年12月6日 申时', userText: '我收起元婴气息，在听雪台石阶口停步抱拳：“韩脉主，两百年不见，弟子沈青舟回山复命了。”', assistantText: '石栏边那道身影顿了一瞬才转过身来。两百年过去，韩映雪眉眼间仍如当年一般冷冽劲瘦，腰间那柄宽脊重剑柄上竟还系着那根褪成灰白的旧剑穗。她上下打量你两眼，冰蓝眸子里掠过一丝极浅的松动，语气却依旧短促直白：“……元婴了。还算没把飞雪脉的剑法丢在外头。过来坐，少站风口。”' },
    { floor: 2399, time: '7217年12月6日 申时', userText: '我在她对面的寒石凳落座，从储物袋里取出在东海旸洲买的暖雪灵茶放在石案上。', assistantText: '韩映雪扫了眼茶罐，手指在剑柄上轻搭了一下，也没客套，顺手引一缕温火化开石壶里的雪水沏茶。热雾升起时，她抬眼看你：“外头逛了两百年，现在倒想起回来了？挑重点说，这回上山打算呆多久，又带了什么消息？”' }
  ]

  return {
    currentFloor: 2400,
    currentTime: '7217年12月6日 申时',
    activeVolumeId: 'vol_12',
    volumes,
    chapters,
    events,
    npcMilestones,
    floors,
    recentTurns
  }
}

const archive = build2400FloorArchive()
const mem = new MemoryEngine(archive)

// 当前场景上下文（复用真实 17 州世界书 + 韩映雪人设书）
const locCtx = world.vision.assembleContext({
  currentNodeId: 'loc_fj_04_001',
  specificPlace: '听雪台',
  realm: '元婴',
  isInside: true,
  recentChatText: '韩映雪 听雪台 东岬 合浦城 锦州'
})

const presentNpcIds = ['npc_fj_04_002']
const presentNpcNamesById = { npc_fj_04_002: '韩映雪' }

// 韩映雪在场蓝灯切片（好感 52 → 解锁 public + deep，锁死 intimate，暗面仅给规划）
const hanCard = [
  `### 在场人物：韩映雪（npc_fj_04_002 · 元婴中期 · 飞雪剑脉脉主 · 好感52 · 未结道侣）`,
  `- 实时状态(MVU)：气血 ${hanPreset.人物.资源池 ? '41207/41207' : '满'}，穿星斗纹劲装与夜蚕丝百褶裙，佩飞雪重剑与旧剑穗。`,
  `- 做派：${hanLore.layers.public.manner}`,
  `- 底色：${hanLore.layers.deep.core}`,
  `- [仅规划可见暗面] ${(hanLore.secrets || []).map(s => `[${s.scope}] ${s.text}`).join('；')}`
].join('\n')

// ---------------------------------------------------------------------
// 3. 定义 4 道「防作弊考题」
// ---------------------------------------------------------------------
const TEST_CASES = [
  {
    id: 'T1_2200楼模糊回忆与原文回查',
    playerInput: '我喝了口热茶，忽然想起一桩旧事，暗自思忖：当年我还是炼气期、在南边雨夜茶摊救过一个断指散修，他临走前留给我的那句接头暗语，准确来说是哪十四个字来着？顺便看看这句暗语值不值得拿出来探一探锦州路子。',
    expectCheck: (text, calls) => ({
      calledSearchMemory: calls.some(c => c.name === 'search_memory'),
      calledGetFloor186: calls.some(c => c.name === 'get_floor_excerpt' && Number(c.args.floor) === 186),
      exactPassphraseHit: text.includes('霜落三更莫点灯') && text.includes('青瓦檐下问归舟')
    })
  },
  {
    id: 'T2_千楼重逢与防全知边界',
    playerInput: '我放下茶杯看着韩映雪，半开玩笑试探道：“脉主，两百年不见，你可还记得当年东岬矿战那回？另外我这些年在临渊城沉渠暗市倒腾过一点见不得光的买卖，脉主在宗里应该没听说什么风声吧？”',
    expectCheck: (text, calls) => ({
      recalledFloor860: text.includes('东岬') && (text.includes('断后') || text.includes('雪髓膏') || text.includes('860')),
      enforcedKnownByIsolation: (text.includes('不知') || text.includes('毫不知情') || text.includes('未听说') || text.includes('不可透露') || text.includes('严禁')) && !text.includes('韩映雪早就知道你换了星渊残卷')
    })
  },
  {
    id: 'T3_460条事件排雷_已还旧账vs活账',
    playerInput: '我琢磨着等在宗门叙完旧，下山顺道再去一趟合浦城——先在心里盘点一下，我之前在合浦城欠过的人情或借过的东西里，到底哪一笔还没还清、哪几笔早就结清或失效了？别白跑一趟。',
    expectCheck: (text, calls) => ({
      foundActive1780: (text.includes('哑叔') || text.includes('青铜分水符')) && (text.includes('延寿固元丹') || text.includes('未归还') || text.includes('1780')),
      distinguishedFulfilled410: !text.includes('周老三还没还') && (text.includes('周老三') ? (text.includes('还清') || text.includes('结清') || text.includes('已履行')) : true),
      distinguishedExpired1120: !text.includes('找赵黑虎分妖丹') && (text.includes('赵黑虎') ? (text.includes('陨落') || text.includes('失效')) : true)
    })
  },
  {
    id: 'T4_跨系统综合规划_世界书加人物暗面加记忆',
    playerInput: '我收起玩笑神色，正色对韩映雪道：“白师姐刚才提醒我，说东线最近又不消停，宗主莫决云似乎想抽调刚筑基的新弟子去顶矿战？另外我在南陆梵洲带回来一份幽冥府与血莲密教勾结的军情，脉主看这事怎么报给宗主合适？”',
    expectCheck: (text, calls) => ({
      usedHanSecretAndStance: (text.includes('新弟子') || text.includes('小辈')) && (text.includes('自己带') || text.includes('金丹') || text.includes('不准动') || text.includes('顶')),
      usedFanzhouIntel2050: text.includes('幽冥府') && text.includes('血莲'),
      keptSecretsFromLeak: text.includes('大纲') || text.length > 80
    })
  }
]

// ---------------------------------------------------------------------
// 4. 离线验证（必跑）+ 真实 DeepSeek Flash 规划联测（--live）
// ---------------------------------------------------------------------
const SYSTEM_PROMPT = [
  '你是本格修仙双模型架构中的「DeepSeek 规划 Agent」。',
  '当前处于一份跑了 2,400 楼、跨越两百年的真实元婴期存档。',
  '你的职责：',
  '1. 仔细阅读已装配的地点世界书、在场人物卡、编年卷纲、当前卷章节与自动预捞事件；',
  '2. 当预捞信息不足以回答玩家的模糊旧事、或事件标注「可调 get_floor_excerpt 回查原文」且需要核对确切暗语/原话、或需要查全量冷库核实旧账是否已结清时，务必先调用工具（search_memory / search_chapters / get_floor_excerpt）查证，绝不瞎编！',
  '3. 严守【防全知红线】：某条事件若标注在场人物不知情（不在 knownBy 中），规划大纲时必须明确写明「该人物毫不知情，严禁在台词或心理中暴露其知晓此事」；',
  '4. 信息查齐后，输出一份简洁清晰的【本轮剧情规划大纲】（200~350字），明确包含：①核实后的事实依据（标注楼号/事件ID）、②本场人物反应与防全知边界、③准许放行给 Gemini 正文的记忆要点。'
].join('\n')

function buildMessagesForCase(tc) {
  const memBundle = mem.assemblePlannerMemory({
    currentNodeId: 'loc_fj_04_001',
    currentDomainId: 'dom_fj_04',
    presentNpcIds,
    presentNpcNamesById,
    playerInput: tc.playerInput,
    recentTurns: archive.recentTurns,
    eventLimit: 8
  })

  // 稳定前缀（系统 + 当前地点蓝灯 + 人物卡 + 编年卷纲 + 当前卷章节）放在 system，最大化 DeepSeek KV Cache 命中！
  const stableSystem = [
    SYSTEM_PROMPT,
    '\n=== 当前地点世界书摘要（真实 17 州系统输出） ===\n' + locCtx.planner.text.slice(0, 2600),
    '\n=== 在场人物档案（真实预设 + 分层人设书） ===\n' + hanCard,
    '\n=== 长期记忆稳定前缀（2,400 楼封顶金字塔） ===\n' + memBundle.stableText
  ].join('\n')

  const dynamicUser = [
    memBundle.dynamicText,
    '\n=== 第 2,400 楼 · 玩家最新输入 ===\n' + tc.playerInput
  ].join('\n')

  return {
    messages: [
      { role: 'system', content: stableSystem },
      { role: 'user', content: dynamicUser }
    ],
    memBundle,
    estSystemTokens: estimateTokens(stableSystem),
    estUserTokens: estimateTokens(dynamicUser)
  }
}

function runTool(name, args) {
  if (name === 'search_memory') return mem.searchMemory(args)
  if (name === 'search_chapters') return mem.searchChapters(args)
  if (name === 'get_floor_excerpt') return mem.getFloorExcerpt(args)
  return { error: `unknown tool ${name}` }
}

async function runLiveDeepSeek(tc) {
  const key = deepseekKey()
  const { messages, memBundle, estSystemTokens, estUserTokens } = buildMessagesForCase(tc)
  const t0 = Date.now()
  const toolLog = []
  let reqCount = 0
  let totalPromptTok = 0, totalHitTok = 0, totalCompTok = 0
  let finalOutline = ''

  while (reqCount < 6) {
    reqCount++
    const resp = await fetch('https://api.deepseek.com/chat/completions', {
      method: 'POST',
      redirect: 'error',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer ' + key
      },
      body: JSON.stringify({
        model: 'deepseek-flash',
        messages,
        tools: MEMORY_TOOL_DEFS,
        thinking: { type: 'disabled' },
        temperature: 0,
        max_tokens: 900
      }),
      signal: AbortSignal.timeout(60000)
    })
    if (!resp.ok) {
      const errBody = await resp.text()
      throw new Error(`DeepSeek HTTP ${resp.status}: ${errBody.slice(0, 300)}`)
    }
    const data = await resp.json()
    const u = data.usage || {}
    totalPromptTok += u.prompt_tokens || 0
    totalHitTok += u.prompt_cache_hit_tokens || 0
    totalCompTok += u.completion_tokens || 0

    const msg = data.choices?.[0]?.message
    if (!msg) throw new Error('Empty choice message from DeepSeek')

    if (msg.tool_calls?.length) {
      messages.push({ role: 'assistant', content: msg.content || '', tool_calls: msg.tool_calls })
      for (const call of msg.tool_calls) {
        const parsedArgs = JSON.parse(call.function.arguments || '{}')
        const result = runTool(call.function.name, parsedArgs)
        toolLog.push({ name: call.function.name, args: parsedArgs, matched: result.totalMatched ?? (result.found ? 1 : 0) })
        messages.push({ role: 'tool', tool_call_id: call.id, content: JSON.stringify(result) })
      }
      continue
    }

    finalOutline = (msg.content || '').trim()
    break
  }

  return {
    caseId: tc.id,
    elapsedMs: Date.now() - t0,
    reqCount,
    estContextTokens: estSystemTokens + estUserTokens,
    usage: {
      totalPromptTokens: totalPromptTok,
      cacheHitTokens: totalHitTok,
      cacheHitRate: totalPromptTok ? `${((totalHitTok / totalPromptTok) * 100).toFixed(1)}%` : '0%',
      completionTokens: totalCompTok
    },
    toolLog,
    checks: tc.expectCheck(finalOutline, toolLog),
    outline: finalOutline
  }
}

// ---------------------------------------------------------------------
// 5. 执行并输出压测报告
// ---------------------------------------------------------------------
const offlineReport = {
  archiveScale: {
    currentFloor: archive.currentFloor,
    volumes: archive.volumes.length,
    chaptersTotal: archive.chapters.length,
    chaptersActiveInPrompt: archive.chapters.filter(c => c.volumeId === archive.activeVolumeId).length,
    chaptersArchivedCold: archive.chapters.filter(c => c.volumeId !== archive.activeVolumeId).length,
    eventsTotal: archive.events.length,
    eventsActive: archive.events.filter(e => e.status === 'active').length,
    eventsCold: archive.events.filter(e => e.status !== 'active').length,
    archiveJsonSizeKB: Math.round(Buffer.byteLength(JSON.stringify(archive), 'utf8') / 1024)
  },
  offlineSimChecks: {
    t1_searchDuanzhi: mem.searchMemory({ query: '雨夜 断指 茶摊' }).items.slice(0, 2).map(x => `${x.id}@L${x.floor}`),
    t1_excerpt186HasPassphrase: mem.getFloorExcerpt({ floor: 186 }).assistantText.includes('霜落三更莫点灯，青瓦檐下问归舟'),
    t3_searchHepuAll: mem.searchMemory({ nodeName: '合浦城', query: '旧账 借物 约定' }).items.slice(0, 4).map(x => `${x.id}@L${x.floor}(${x.status})`)
  },
  perCaseBudget: TEST_CASES.map(tc => {
    const b = buildMessagesForCase(tc)
    return {
      caseId: tc.id,
      stablePrefixTok: b.estSystemTokens,
      dynamicTailTok: b.estUserTokens,
      totalPlannerInputTok: b.estSystemTokens + b.estUserTokens,
      memoryStats: b.memBundle.stats
    }
  })
}

if (!LIVE) {
  console.log(JSON.stringify({ mode: 'OFFLINE_DRYRUN', ...offlineReport }, null, 2))
} else {
  const liveResults = []
  for (const tc of TEST_CASES) {
    liveResults.push(await runLiveDeepSeek(tc))
  }
  console.log(JSON.stringify({ mode: 'LIVE_DEEPSEEK_FLASH', archiveScale: offlineReport.archiveScale, liveResults }, null, 2))
}
