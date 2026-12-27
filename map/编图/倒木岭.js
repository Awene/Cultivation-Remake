'use strict'
// 仅首次换稿。按旧交卷的对象编号撤下落点，保留原条目，避免误伤邻区。
const fallenWood = {
  pack: 'fallen-wood-02-v1',
  frame: [454,112,288,160],
  tunnel: 'wood02-passage',
  retired: new Set([
    '452d1263-fd10-4f25-8dc8-7ebbaa7998fd',
    'a5ef0406-a777-4dd5-ae1b-31dc94dbac1f',
    '3ab27355-43eb-435c-953d-b4fa5365d65d',
    '66ec2928-8638-49e4-9dd0-90ea35c76462',
    '5cfa4c28-14bb-4f5c-b69b-8a3829bbb122',
    'd8d4e4f3-9e0d-4765-955e-1b47fc290056',
    'ed955ff2-6837-4612-bed4-f18c374b280c',
    '3fa2850d-8e8e-4def-a65f-7432920bd0cb',
    '7befeec1-e30a-4f05-918e-27818adfa40f',
    '5d4ce4d2-34ca-4614-a2c3-97e417505f7b',
    '36015918-98a1-481f-a359-ba37ddef6914',
    'a6afc2b4-a20d-4ddd-bedd-51ef9841bcf1',
    'b10300cc-e83d-4a3f-b722-259ba51468e7',
    'bcd322e1-3ae3-490a-a3e9-46fe43fd54c7',
    '83f6285d-b96b-439e-bee6-a92d6ba163dc',
    'c1cbe87d-3046-49ae-8bb9-06b892db3ebb',
    '9f283b6e-ca85-4c34-8a6b-01354d644f7b',
    '7b7d5acb-282b-493a-a164-8e687222e3c6',
    'ce4a6215-cd48-4c24-98ed-afa325e54f6d',
    '6d4e2771-0ace-419f-a45a-3f5a45a76d74',
    '93e76bbd-3146-44f2-8e32-185bdae2ee64',
    'fa99f2a4-79bb-47c1-b2e4-06e0cb75e476',
    'acfd321e-a946-4d45-a7d9-9860ac7c788d',
    '2647385d-80cb-4504-99a6-733304a3af74',
    '7753308e-433c-46ce-b300-aca92b47c96e',
    'c03fb1c0-8b1d-498f-ae05-06c61642a84b',
    'b5985fe0-19bf-402a-97a1-13d3e349cab5',
    'c38dc8b3-6963-4c1d-b2a6-64d133b0d555',
    'b00290d6-5454-4c88-bd8b-487c95a143be',
    '5d5b98b4-0f83-4ad1-836a-c2c0926b525a',
    '6df83ad1-298e-4d06-9f26-99013bf9ee99',
    '91c01f1b-f400-4e4d-9b6c-63b303436919',
    '1d488dc2-f885-432e-b275-97ed54e56d5c',
    'f3bf95ad-0005-497e-8474-623702675c5f',
    'd6ae5a7c-4674-4364-a007-415a8d8a416a',
    'idea3',
    'idea15',
    'idea18',
    'idea45',
    'idea54',
    'plain05-S03',
    'plain05-S18',
    'plain05-S20',
    'plain05-S36',
    'plain05-S42',
    'plain05-C08',
    'plain05-N14',
    'plain05-P11',
    'plain05-P15',
    'plain05-P16',
    'plain05-P22',
    'plain05-M18',
    'west04-C03',
    'west04-C08',
    'west04-D10',
    'west04-E06',
    'wild02-B05',
    'wild02-C04',
    'wild02-C05',
    'wild02-D07',
    'wild02-E07',
    'wild02-F03',
    'wild02-F05',
    'wild02-F09',
    'wild02-G04',
    'wild02-H01',
    'wild02-H02',
    'oldLand-02',
    'oldLand-07',
    'oldLand-13',
    'oldLand-14',
    'oldLand-17',
    'oldRuins-18',
    'workGame-G05',
    'beasts-04',
    'beasts-05',
    'beasts-18',
    'beasts-20',
    'marsh02-A01',
    'marsh02-A04',
    'marsh02-B04',
    'marsh02-C04',
    'marsh02-D05',
    'marsh02-E04',
    'marsh02-E05',
    'flora02-B01',
    'flora02-C01',
    'flora02-E01',
    'flora02-A05',
    'flora02-B02',
    'flora02-B07',
    'flora02-B08',
    'steppe-A01',
    'steppe-A02',
    'steppe-A04',
    'steppe-A05',
    'steppe-B03',
    'steppe-C01',
    'steppe-C04',
    'steppe-D01',
    'steppe-D03',
    'steppe-E01',
    'steppe-E03'
  ]),
  notes: {
    title: '槎州',
    intro: '巨木横卧，旧根至今仍有潮汐。根泽的灵族将幼灵养在浮巢里，木脊上的同族替整片林泽保存种子。每年初雪，高拱与根庭各带半枚荚壳，在噤声隘合荚，送往极北的冬藏海。近年潮声一年比一年轻，北方归还的空壳里却偶尔粘着新鲜的木屑。',
    remark: '树腹的通路藏在木质层中，只露两端洞口。保留断枝、年轮与瀑布的原形。灵族以花萼、根须和果壳为居所，聚落随树木生长。极北冰室、巨蜕和木屑之间的关系留白。',
  },
  places: [
    ["seed","冬藏海","秘境","极北海岬","每逢极夜，退潮后的黑沙上会露出一排青白的冰室。每室只封一粒种子，有些已在冰中生出根须，根须竟向海底更冷处钻去。灵族每年送一粒新籽来，取走的却总是空壳。",572.93,117.99],
    ["wind","噤声隘","山川","极北分水岭","两壁尽是薄如蝉翼的冰片。风过隘口，山南万籁俱寂，山北冰下却能听见南麓的落水声。送种的灵族用草绳将彼此系在一起，以免在雪雾中走散。",602.19,132.19],
    ["frost","卧春洼","水域","雪岭南麓","雪下三尺有一层暖水，开春时整块积雪会浮起，底面挂满倒生的小花。水落后花影留在冰底，一直到入冬也不褪色。",634.19,149.99],
    ["shell","雪中蜕","遗迹","冰碛石滩","冰碛间卧着一具半透明的巨蜕，远看像失了顶的长殿。内壁有无数纤细的啃痕，和南麓蛀道的纹路相似。最深处至今温热。",560.1,148.79],
    ["lotus","抱子汀","聚落","西泽北根","一支活根在浅湾里连拱成环。未能离土的幼灵在浮巢中扎根，长者用鲜苇把巢系在拱下。每年初雪，最长的根须会松开一只巢，任它漂往下游。",520.22,172.58],
    ["isle","衔汀","妖兽","西泽外湾","形似一张倒扣的青铜伞，背被水草，腹下白须能探到水底。旱时潜伏如岛，涨水便驮着草洲换湾。偶有幼灵把它当作浮巢，一觉醒来已在陌生水域。",497.81,191.06],
    ["hearth","千萼庭","聚落","西根主聚落","树皮层层向外张开，灵族在裂唇间引种大萼花，花瓣晨开作台，夜合为室。族中无门第，来客在根下轻触垂须，认得他气息的那一朵便会张开。",551.54,217.24],
    ["west","纳潮窍","洞穴","树腹西口","根冠折裂处有一口朝西的深窍。退潮时浮木全被吸进去，风向一转，洞顶垂须便齐齐向外扬起。引路的灵族在这里等风，逆风时不入。",538.02,198.93],
    ["amber","凝魄泪滩","物产","南根回水弯","尚未枯死的细根被水冲伤，渗出的淡蜜色汁液沿浅滩滚成珠子。珠中常裹着花粉和细小的虫蜕，灵族只收离根的旧珠，留新脂替伤口封痂。",526.04,239.14],
    ["mould","夜潮芝床","物产","南根朽木","长在朽根背阴面的白芝薄如桑皮，一层压着一层。夜里水位上升，芝层从下往上依次泛青光。灵族凭最亮的一层，推算树腹里还能行船多久。",586.62,231.79],
    ["arch","天弓上苑","聚落","木脊高拱","朽枝拱起如反弓，木上另长出一片小松林。花木化形的灵族在迎风处养羽籽，栖身于枝叶织成的巢囊。第一场北风到来以前，须选出送往冬藏海的种子。",605.61,165.56],
    ["rings","失年轮","秘境","木脊木节","俯看木节，最里几重年轮总比昨日少一圈。沿纹路向内走，沿途会反复遇见同一株尚未开花的小树。灵族拿去丈量的藤尺，回来时结满了果实。",626.32,180.45],
    ["bug","蠹岁母","妖兽","树脊朽层","成虫像一串相互咬合的白玉环，足生在环内。幼虫钻过朽层，身后留下筒形空腔。母虫只啃尚有生气的木纹，啃断一条，远处便有一脉树泉断流。",575.5,187.98],
    ["water","返香瀑","水域","南侧悬根","雪水渗入朽木，出崖时已带一股隔年的花香。每逢树腹换风，水帘会向内卷起，露出崖壁上成排的圆孔。孔内白屑落尽，山下便接连几日无水。",615.37,204.06],
    ["east","东虚门","洞穴","树腹东口","断面向东豁开，层层木质薄片围成露天环台。最下一层深入空心树腹，能靠舟，最上一层只听得到风。两层之间隔着数十丈，涨水时仍能看见旧时系舟的痕迹。",671.33,172.24],
    ["salt","悬盐枝","矿藏","东边断枝","海风把盐雾送上枯枝，霜后析出半透明的长棱，空心处能蓄风。灵族把整段盐棱悬在东虚门听音，低声一起，树腹的水就要倒流了。",706.06,156.15],
    ["ferry","候风坞","港口","东南河湾","沿海舟客在背风湾等树腹换气。栈岸以盐棱记水，西风时卸下内陆运来的脂珠，东风时把空船拖上高滩。坞里有条禁忌，活木不许入炉。",702.45,190.36],
    ["plain","走灯原","山川","南部河曲","洪水把夜潮芝的孢子送入草根。每逢夜雨，旧河道一段段亮起来，从远处看像有人提灯逆流而上。沿着光走，能找到已经埋进草下的深潭。",627.18,256.6],
    ["bird","裁霞螟","妖兽","南部疏林","薄翼长过身躯数十倍，暮色里舒展如一幅霞绡。它顺风剪下枯叶，卷成筒巢，随夏末的水漂回根泽。灵族用它蜕下的翼衣裹住过冬的种子。",556.16,279.19]
  ],
  path: [[538.02,198.93],[552.57,199.96],[563.69,199.27],[577.89,195.34],[590.39,192.09],[601.51,188.49],[616.91,185.75],[633.68,183.19],[647.2,178.22],[660.03,174.63],[671.33,172.24]]
}
function startWoodDraft(previous) {
  const {pack, tunnel, retired, places, notes, path} = fallenWood
  const old = previous.items.map(d => retired.has(d.id) && d.geom ? {...d, geom:null} : d)
  const sites = places.map(([id,name,type,zone,text,x,y]) => ({
    ...makeItem('wood02-'+id,name,type,zone,text),
    geom:{kind:'point',points:[[x,y]]},
  }))
  sites.push({
    ...makeItem(tunnel,'通髓暗渡','洞穴','树腹内道 · 纳潮窍至东虚门',
      '旧虫道逐层相接，从西根的纳潮窍通到东面断口。低处行舟，高处沿干燥的木筋负货步行。每次换风前，两端的盐棱会先后发声。中段有一处回声比两头都早，载种的船到此一律熄灯。'),
    geom:{kind:'line',points:path},flow:'both',
  })
  const prior = previous.areaNotes[2]
  return {
    ...previous,
    packs: [...previous.packs,pack],
    areaNotes: {...previous.areaNotes,2:{
      title: prior?.title || notes.title,
      intro: [notes.intro,prior?.intro].filter(Boolean).join('\n\n'),
      remark: [notes.remark,prior?.remark].filter(Boolean).join('\n\n'),
    }},
    items:[...sites,...old],
  }
}
// 保留手动导入的旧工程、首次换稿的撤销快照和作者后续的移动、增删。
function installWoodDraft(raw) {
  const key = STASH + '.fallenWoodV1'
  if (raw && localStorage.getItem(key)) return false
  if (doc.packs.includes(fallenWood.pack) || doc.items.some(d=>d.id.startsWith('wood02-'))) {
    localStorage.setItem(key,'1')
    return false
  }
  const next = validate(startWoodDraft(doc))
  if (raw) {
    const backup = STASH + '.beforeFallenWood'
    if (!localStorage.getItem(backup)) localStorage.setItem(backup,raw)
  }
  localStorage.setItem(STASH,JSON.stringify(next))
  if (raw) before()
  doc = next
  localStorage.setItem(key,'1')
  return true
}
