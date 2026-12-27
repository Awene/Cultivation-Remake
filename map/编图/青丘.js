'use strict'
// 关海本机稿与初稿的差异。坐标以作者手调的 G 节点为准。
const straitCorrections = {
  'strait-sword':{"type":"聚落"},
  'strait-bell':{"geom":{"kind":"point","points":[[1144.21,237.12]]}},
  'strait-eel':{"geom":{"kind":"point","points":[[1480.53,256.05]]}},
  'strait-ox':{"geom":{"kind":"point","points":[[1262,270.88]]}},
  'strait-pens':{"geom":{"kind":"point","points":[[1416.11,395.52]],"radiusG":11}},
  'strait-barracks':{"geom":{"kind":"point","points":[[1358.95,335.25]],"radiusG":4}},
  'strait-beast':{"geom":{"kind":"point","points":[[1392.11,390.48]]}},
  'strait-kite':{"geom":{"kind":"point","points":[[1423.68,372.17]]}},
  'strait-vault':{"geom":{"kind":"point","points":[[1381.37,407.2]]}},
  'strait-market':{"geom":{"kind":"point","points":[[1505.79,345.98]],"radiusG":6}},
  'strait-silk':{"geom":{"kind":"point","points":[[1532.32,382.27]]}},
  'strait-mulberry':{"geom":{"kind":"area","points":[[1533.58,363.97],[1552.84,360.18],[1558.21,380.69],[1535.79,378.17],[1519.68,384.48],[1512.42,396.79],[1503.89,390.79],[1514.95,373.12]],"locked":true}},
  'strait-north':{"geom":{"kind":"line","points":[[1391.16,357.66],[1380.42,352.61],[1375.05,342.83],[1358.95,335.25],[1369.05,330.52],[1377.26,324.52],[1367.79,315.69],[1373.16,308.12],[1370.32,297.39],[1362.42,292.34],[1346,292.65],[1349.16,285.4],[1360.84,276.88],[1362.42,268.99],[1348.53,265.83],[1332.11,265.83],[1321.05,267.72]]}},
  'strait-cages':{"geom":{"kind":"line","points":[[1391.16,357.66],[1388.32,366.81],[1381.05,373.44],[1393.37,378.8],[1413.26,385.74],[1416.11,395.52]]}},
  'strait-auction':{"geom":{"kind":"line","points":[[1505.79,345.98],[1507.68,353.87],[1505.47,364.28],[1502.32,372.49]]}},
  'strait-portlink':{"geom":{"kind":"line","points":[[1502.32,372.49],[1512.74,364.92],[1512.42,356.4],[1522.53,346.93],[1521.89,339.99],[1531.68,333.68],[1542.42,333.36]]}},
  'strait-overland':{"desc":"从桑浦北上，在分水栈换小驮，走雪岭最北的低垭口，过连烽驿进长机坞。海雾封港的日子，粮车在山脚排出数里。"},
  'strait-river':{"geom":{"kind":"line","points":[[1475.44,442.24],[1484.95,458.14],[1498.44,465.38],[1519.37,443.49],[1526.32,437.49],[1551.26,432.44],[1559.16,428.66],[1551.26,422.03],[1518.74,415.4],[1508.95,410.04],[1514.95,404.68],[1530.42,399.31],[1540.53,395.52],[1554.74,392.68],[1562.63,388.27],[1549.37,383.85],[1523.79,379.75],[1518.11,372.8],[1520.63,366.18],[1530.42,362.39],[1550.63,355.45],[1554.11,351.66],[1547.47,348.19],[1523.79,345.35],[1532.32,341.25],[1551.89,334.94],[1547.47,330.2],[1532,325.79]]}},
}

// 已落点的作者原标。保留原编号、形状和绘制范围，未定位的灵感不落地。
const straitAuthorPins = [
  {"id":"d42143f2-66c6-444e-866b-ab280c2ef72b","name":"青丘","type":"城市","zone":"22 青丘 · 山庭","desc":"九道山脊收拢处，狐族把城分筑在相望的崖台上。谷底是染坊、学塾与炊烟，山腰架木廊，最高处只有半座白石殿。每月十五入夜，殿前水院映出另外两庭，隔山也能当面议事。席散以后，池边偶尔会多一双湿鞋。","geom":{"kind":"point","points":[[1643.82,416.59]]}},
  {"id":"90c0939e-bbee-421a-bf74-f3a6f8b09bae","name":"断券关","type":"遗迹","zone":"22 绫国 · 北岸旧关","desc":"断墙从猎林一直拖到潮沟，关门两边各有半匹石马。绫、丘两地曾在这里剖木为券，分持两半，随队的脚夫凭券回乡。角契市改验印契后，海边还常挖到成捆的左券，右券却无人来取。","geom":{"kind":"point","points":[[1507.72,321.31]]}},
  {"id":"5b3cc542-cc3d-4c3c-92f7-b5a0a996fa23","name":"孔雀盐井","type":"矿藏","zone":"22 绫国 · 白练江南岸","desc":"十几口斜井沿山脚排开，卤水流过竹槽，在浅盘边结出蓝绿两色的盐羽。盐商只收白心，染户要外层的翠壳。五毒教的药舟每年汛前来一次，换走井底从不见光的紫泥。","geom":{"kind":"point","points":[[1502.98,424.44]]}},
  {"id":"2fe36752-6d34-4ba2-98fe-1994424962c9","name":"五毒教","type":"宗门","zone":"22 南林 · 五毒教","desc":"五株巨榕各托起一片药楼，树腹养蛊，根下留一层吊脚客舍。入门先领两只竹筒，一筒养毒，一筒养能解此毒的活物。长机坞重金收买能叫百兽服令的蛊，栈下却住着一群来求解令的逃兵。","geom":{"kind":"point","points":[[1492.08,504.73]]}},
  {"id":"883fef4f-5c85-47ce-b43b-9b5c5c4f1c5a","name":"原始森林","type":"山川","zone":"22 南林 · 白练江源南","desc":"北缘水杉浸在浅泽里，再往南，板根高过车篷，两层树冠之间常年积雾。林下靠菌火辨路，树上有藤桥贯通各寨。每到大雨，林海深处会同时翻出大片银白的叶背，过一夜才慢慢暗下去。","geom":{"kind":"area","points":[[1442.23,467.92],[1433.34,507.79],[1465.13,529.34],[1520.36,540.38],[1564.54,550.89],[1591.21,533.65],[1579.36,501.05],[1549.72,477.08],[1534.64,467.65],[1498.81,471.96],[1468.37,456.6]]}},
  {"id":"bb5ed52a-ebc8-4947-b77e-cc4035c63473","name":"拓水蓼","type":"物产","zone":"22 绫国 · 白练江回湾","desc":"每逢河水退一尺，泥滩就多一圈绯红蓼穗。捣叶涂纸，能把缄书鹭羽上的旧字拓下来。百梭埠的写信人家家种一瓮，近来有人专收从半沉祠漂下来的断羽。","geom":{"kind":"point","points":[[1540.44,426.52]]}},
  {"id":"4f252413-8dac-4c3b-bbb7-a88b863b4aa9","name":"百骸铺","type":"遗迹","zone":"21 东岭 · 古驮道","desc":"崖腰的石铺子只剩一排空龛。龛中散着木制的蹄、翼和手掌，关节处尽是磨痕。最小的一副木足年年有人换新鞋。东墙残刻还留着旧铺的价目，末一行是替伤者拆去不合身的肢体。","geom":{"kind":"point","points":[[1469.13,409.64]]}},
  {"id":"30123367-879b-4bbe-8305-0c0904151309","name":"雪帘嶂","type":"山川","zone":"21 东岭 · 南端","desc":"两列雪峰夹着一道细长的天光。积雪融出数十缕白瀑，在半崖冻成悬空的帘幕。入夏先从帘脚开洞，白练江源头便多出几日冰水，宿羽泽的鹭群会赶在凉水到来前起飞。","geom":{"kind":"point","points":[[1448.22,428.41]]}},
  {"id":"fa1810e3-dddc-4dea-96a4-8259b468e397","name":"石扇岭","type":"山川","zone":"21 东岭 · 绫国山口","desc":"自江上西望，十余层薄石向两面张开，像一柄搁在山脚的折扇。顺着扇骨上山很容易，横过一道却要下到谷底。旧日背夫把每道山梁的脚程刻在扇根，最短的一程通往百骸铺。","geom":{"kind":"point","points":[[1479.47,391.49]]}},
  {"id":"ce759ed1-9e3d-4c4a-b24d-2297f1a2ea9e","name":"悬涛崖","type":"秘境","zone":"19 南湾 · 秘境","desc":"绝壁下的一重巨浪悬了数百年，浪腹里倒扣着半支古船队，船板间的鱼群仍在游动。海面落潮时，崖上碎石反而向浪心坠去。直到最上方那只铜锚晃动，整片海湾才会响起一声雷。","geom":{"kind":"point","points":[[1273.21,331.74]],"radiusG":21.67}},
  {"id":"de773039-8744-4a8b-b287-1d02a37d31f6","name":"叠甲铁坡","type":"矿藏","zone":"19 南麓 · 军冶","desc":"黑铁从土坡上逐层翘起，露头像铺了一山的旧甲片。矿户顺纹剥成长叶，在溪水里洗去黄泥，成捆驮往换驮集。最薄的一层弯后能自己弹直，专供分栏场制活扣。","geom":{"kind":"point","points":[[1308.69,314.37]]}},
  {"id":"3b14e723-50f4-4719-8e60-4c60ec7ec965","name":"连理玉脉","type":"矿藏","zone":"21 北口 · 东壁","desc":"一脉乳白，一脉殷红，隔岩并行，剖开的纹路恰好互补。两片分放异地，敲一片，另一片也轻轻震动。合形院拿它试新接的兽骨，旧矿深处偶尔有整壁玉石同时应声。","geom":{"kind":"point","points":[[1400.71,314.22]]}},
  {"id":"26fa4a29-935b-446d-983f-817301398fde","name":"炉雪硐","type":"矿藏","zone":"19 北麓 · 连烽驿南","desc":"山坡积雪在几条赤褐矿线上融成细沟。硐里出一种遇寒才发热的赭石，驿卒将小块塞进鞍毡，长机坞拿整板垫在越冬的兽卵下。废井边那圈嫩草，严冬里也没枯过。","geom":{"kind":"point","points":[[1391.11,291.98]]}},
  {"id":"2f8e7ad7-389e-452e-b737-c95d479526d2","name":"空响天坛","type":"秘境","zone":"19 北岬 · 秘境","desc":"山坳里环列着上百根中空石柱，残缺的祭阶沿柱身盘到半空，尽头朝着叠潮岛。风灌进一根柱子，余下的石柱会依次把声音送回过去。山路上若先听见自己的脚步，原路便已经走不回去了。","geom":{"kind":"point","points":[[1402.53,237.43]],"radiusG":22.19}},
  {"id":"3f08eb99-ee42-4d6e-8b93-b55e7c4ec695","name":"合烽台","type":"遗迹","zone":"06 北辰 · 北岬遗迹","desc":"海崖塌去半边，旧烽台还留着两座并排的灶，一座烧松脂，一座烧海藻。两岸曾以合烟报平安。如今守军已把烽火移到试风垒，台下石室里仍叠着东岸送来的最后一冬干藻。","geom":{"kind":"point","points":[[1123.88,208.95]]}}
]

// 两座外庭、林地与东岬的补点。商道、栈道、渡线的两端取现有地点坐标。
const qingqiuSites = [
  ["border","青丘境","山川","22 青丘 · 狐族领地","从朱漆林第一排分枝的界树起，沿海丘一直延至东尽头的石岬。西边有绫国人出入的市庭，南边有海客议价的津庭，东岭深处是狐族的山庭。三处发出的国书盖同一方印。",[[1563,386],[1571,369],[1585,367],[1602,370],[1615,376],[1629,389],[1637,404],[1657,409],[1673,423],[1673,437],[1684,445],[1700,454],[1697,466],[1686,462],[1677,448],[1662,429],[1649,435],[1634,447],[1620,455],[1600,448],[1584,441],[1566,433],[1559,416]]],
  ["market","寄姓市","聚落","22 青丘 · 市庭","两条长街在一棵老梨树下合拢，街尾的会馆围出半座白石殿。狐商出远门，常把姓氏寄在邻家。若数十年后换了相貌回来，须请当年两户邻人各说一件同记得的小事，才能取回旧铺。",[1584,398],7],
  ["moon","汲月津","港口","22 青丘 · 津庭","两道弧形石堤抱住一池潮水，津庭的白石柱一直立到海里。小船赶在月出前卸下南林的药篓，渔户挨家把网收起，给水里的宫门让路。退潮的石阶上仍留着山中落下的梨花。",[1614,458.1],8],
  ["pearl","照骨蚌","物产","22 青丘 · 北岸","生在北滩的石缝里，壳内莹白如镜，映得出骨相，照不见皮毛。制镜人把两片蚌壳配着卖，一片磨薄作镜，一片原样挂在门外，教长途归来的家人先认自家灯火。",[1611,380]],
  ["orchard","百年梨坞","聚落","22 青丘 · 南坡","坡下家家有窖，梨酒沿石槽流入公窖。这里的灵族替狐家看守老梨树，每逢添丁便在老枝上接一枝新芽。果熟时，留在家中的那一户要替远客多晒一匾梨干。",[1586,433],4],
  ["beast","衔梦貘","妖兽","22 青丘 · 林间","灰白小兽，额生两枚青角，长鼻卷着一缕睡雾。白日卧在老树杈间，黄昏挨门拾走噩梦。若接连几夜吃到同一个梦，它便循着梦里的路往西跑，常在角契市外徘徊。",[1568,412]],
  ["grove","朱漆林","物产","22 青丘 · 西界","一树生双干，割开一边，另一边才淌出细红漆。狐族用它封缄家书，漆裂成两瓣也能严丝合缝。绫国的界桩到了这片林子便止住，路旁只有成对的红树。",[1578,376]],
  ["ruin","第四庭","秘境","22 青丘 · 海角","东岬尽头，半圈白阶从礁顶一直没入海里。这里没有一根殿柱，退潮后石洼里却映出灯火俱灭的整座朝堂。月圆之夜，空席上会多出一排朝向岸边的湿脚印，最近的已经踏上最高一级。",[1693,457],10],
  ["stone","侧耳峰","山川","22 青丘 · 东岭","山顶两块薄岩向内弯合，留一道窄窄的月牙缝。潮声沿山腹的空洞传到西坡，隔着几重山也能听清汲月津的开市鼓。大雾时归舟只认岩缝中那线亮色。",[1666,423]],
  ["port","蜕衣渡","港口","22 南林 · 出海口","榕根托起长长的换衣廊。入林的海客把外衣封在陶缸里，换上浸过草汁的短褐，回来再照缸上刻的花样取回。廊下有一排年年续付保管钱、主人却从未露面的旧缸。",[1578,478.25],5],
  ["cicada","鸣瓮蝉","妖兽","22 南林 · 树冠","一只蝉便有陶瓮大，腹下的薄膜随雨势变色。成群蜕下的空壳积满清水，藤桥上的人家用竹管接到灶头。五毒教把空壳悬在药庐外，听壳声便知道哪座寨子起了瘴。",[1538,516]],
  ["ruins","根下石街","遗迹","22 南林 · 旧聚落","暴雨冲走腐叶，露出一条低过树根的青石街。石门上方的系舟孔还套着几枚铜环。榕树把小半条街抬到了半空，顺着断阶往上看，枝间还嵌着一座倒悬的水磨。",[1460,492],6],
]
const qingqiuRoads = [
  ["path","换帖道","商路","22 绫国与青丘 · 通商","从桑浦东门出城，渡过白练江，穿过桑圩与朱漆林去寄姓市。米车、丝车往东，蚌镜和生漆往西。绫吏查官契，过界后狐商只看接货人送来的半封书。",["strait-capital",[1509,376],[1518,377],[1523.79,379.75],[1530,373],[1540,371],[1552,375],[1561,381],[1571,386],"market"]],
  ["ridge","半月廊","商路","22 青丘 · 进山","市集散后，山民沿有顶的木廊把米袋往上背。上段木廊时断时续，须穿过几户人家的前院，走过最后一间灶房才看得见山庭的白阶。",["market",[1592,396],[1603,398],[1614,404],[1621,412],[1630,407],[1638,412],"hill"]],
  ["south","送灯坂","商路","22 青丘 · 山海驿道","汲月津来的海货在山脚换短担，日落前沿石坂进山。遇上望夜，家家在转弯处挂一盏蚌灯，从山庭望去，好似一串灯火从水底升到云里。",["moon",[1613,445],[1619,438],[1629,438],[1636,432],[1634,424],"hill"]],
  ["sea","药篓渡","水域","22 南湾 · 林海对渡","蜕衣渡的浅舟贴着湾内走，避开外海风浪和暗礁，半日能到汲月津。去时竹篓里盛活蛊与鲜药，回来装蚌片、梨干和酒。偶有病客包下整条空船南行。",["port",[1578,475],[1587,466],[1594,463],[1605,464],[1612,460],"moon"]],
  ["forest","高枝栈","商路","22 南林 · 林冠栈道","从渡头踏上板根，沿着几株大树的分杈向西走，吊桥高过湿雾，阶下看不见泥地。挑药人只走单程，返程把空篓扣在长索上，一排排放回渡头。",["port",[1578,488],[1569,491],[1558,496],[1543,501],[1533,494],[1519,497],[1511,504],[1503,501],"cult"]],
]

const qingqiuPack = 'strait-qingqiu-v2'
const qingqiuBox = [1490, 340, 1715, 500]
const qingqiuNotes = {
  title: '绫国与青丘',
  intro: '白练江把西边的米粮、桑丝和人送到王都桑浦。绫王的印只管县内，跨县的税船、猎契和奴契都须加盖千形宗印。往东走，过了朱漆林便是青丘，绫国的契在这里换不到一匹布。\n狐族与灵族共居山海之间。山里有青丘，西路有寄姓市，南湾有汲月津，三处都筑着半座白殿。每逢月圆，三庭的池水映成一殿，隔山可以议政，人的身子却过不了水。狐使在外邦的会馆也照此式样建造，远客回国，各说自己进过王都。',
  remark: '山庭依峰分层，市庭连着梨树下的铺子，津庭临海纳潮。三地共用白石半殿、浅池、弧廊，彼此规模有别。向东到海角的第四庭，只画断阶和水下殿影。南林另有五毒教，藤桥在树冠间走，沿南湾与青丘换药。\n角契市来人拿着旧奴契，在寄姓市认领一名换过面孔的逃兵。两户狐家都能说出他儿时的事。那张官契上却盖着他死后第三年的印。'
}

// 只登记地图表现与分区。原始关海条目仍作逐字段比对的基准。
const qingqiuHill = straitAuthorPins.find(o=>o.name==='青丘').id
const qingqiuCult = straitAuthorPins.find(o=>o.name==='五毒教').id
const qingqiuKey = k => k==='hill' ? qingqiuHill : k==='cult' ? qingqiuCult : k.startsWith('strait-') ? k : 'strait-q-'+k
function registerQingqiu(id,area,major) {
  straitIds.add(id)
  straitDraft.regions.set(id,[area])
  if(major)straitDraft.primary.add(id)
}
straitIds.delete('strait-gallery')
for (const d of straitAuthorPins) {
  const area=d.type==='批注'?18:Number(d.zone.split(' ')[0])
  registerQingqiu(d.id,area,['城市','宗门','秘境','批注'].includes(d.type)||d.geom.kind==='area')
  if(d.geom.kind==='area')straitDraft.badges[d.id]=[.52,.28]
}
for(const [key] of [...qingqiuSites,...qingqiuRoads])
  registerQingqiu(qingqiuKey(key),22,['market','moon','ruin','port','border'].includes(key))
straitDraft.badges[qingqiuKey('border')]=[.46,.2]

// 曾打开第一版的本机草稿只对齐未挪过的岸边节点，保留其他增删及手画折点。
function alignQingqiuShore(source) {
  const next = structuredClone(source)
  const byKey = key=>next.items.find(o=>o.id===qingqiuKey(key))
  const match = (p,x,y)=>p?.[0]===x && p?.[1]===y
  for (const [key,x,y,ends] of [
    ['port',1575,482,[['sea',0],['forest',0]]],
    ['moon',1614,454,[['sea',-1],['south',0]]],
  ]) {
    const port=byKey(key)?.geom
    if(!match(port?.points[0],x,y))continue
    const pos=qingqiuSites.find(d=>d[0]===key)[5]
    port.points[0]=pos.slice()
    for(const [route,index] of ends) {
      const points=byKey(route)?.geom?.points
      if(!match(points?.at(index),x,y))continue
      points[index===0?0:points.length-1]=pos.slice()
      if(route==='forest'&&match(points[1],1565,486))points.splice(1,1,[1578,488],[1569,491])
    }
  }
  const ring=byKey('border')?.geom?.points
  if(match(ring?.[3],1604,379)&&match(ring[4],1627,390))ring.splice(3,2,[1602,370],[1615,376],[1629,389])
  const hill=byKey('hill')
  if(hill?.desc===straitAuthorPins[0].desc.replace('每月十五入夜','望日入夜'))hill.desc=straitAuthorPins[0].desc
  if(next.areaNotes[22]?.intro===qingqiuNotes.intro.replace('每逢月圆','每月望夜'))next.areaNotes[22].intro=qingqiuNotes.intro
  next.packs=next.packs.map(k=>k==='strait-qingqiu-v1'?qingqiuPack:k)
  return validate(next)
}
function withQingqiuBase(source) {
  if(!source.packs.includes(straitSheet.pack)||source.packs.includes(qingqiuPack))return source
  if(source.packs.includes('strait-qingqiu-v1'))return alignQingqiuShore(source)
  const initial=new Map(straitDraft.items.map(d=>[d.id,d]))
  const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b)
  const entries=new Map(source.items.map(d=>[d.id,d]))
  const hasAuthorDraft=straitAuthorPins.some(d=>entries.has(d.id))
  // 关海初稿升级时同步作者移点、改线和删廊。已有作者稿以本机当前几何为准。
  if(!hasAuthorDraft) {
    for(const [id,changes] of Object.entries(straitCorrections)) {
      const current=entries.get(id), original=initial.get(id)
      if(!current||!original)continue
      const copy={...current}
      for(const [field,value] of Object.entries(changes))
        if(same(current[field],original[field]))copy[field]=structuredClone(value)
      entries.set(id,copy)
    }
    const gallery=entries.get('strait-gallery')
    if(gallery&&Object.keys(initial.get(gallery.id)).every(k=>same(gallery[k],initial.get(gallery.id)[k])))
      entries.delete(gallery.id)
  }
  for(const d of straitAuthorPins) {
    const old=entries.get(d.id)
    if(!old) {
      if(!hasAuthorDraft)entries.set(d.id,{...makeItem(d.id,d.name,d.type,d.zone,d.desc),...structuredClone(d)})
      continue
    }
    if(d.type==='批注')continue
    const copy={...old}
    if(!old.name.trim()||old.name==='新地点')copy.name=d.name
    if(old.id===qingqiuHill&&old.type==='其他'&&old.name==='青丘')copy.type='城市'
    for(const k of ['desc','zone'])if(!old[k].trim())copy[k]=d[k]
    entries.set(d.id,copy)
  }
  for(const [key,name,type,zone,desc,coords,radiusG] of qingqiuSites) {
    const id=qingqiuKey(key)
    if(entries.has(id))continue
    const geom=key==='border'?{kind:'area',points:structuredClone(coords),locked:true}
      :{kind:'point',points:[coords.slice()],...(radiusG?{radiusG}:{})}
    entries.set(id,{...makeItem(id,name,type,zone,desc),geom})
  }
  for(const [key,name,type,zone,desc,nodes] of qingqiuRoads) {
    const id=qingqiuKey(key)
    if(entries.has(id))continue
    const points=nodes.map(k=>typeof k==='string'?entries.get(qingqiuKey(k))?.geom?.points[0]?.slice():k.slice())
    if(points.every(Boolean))entries.set(id,{...makeItem(id,name,type,zone,desc),geom:{kind:'line',points},flow:'both'})
  }
  const note={...source.areaNotes[22]}
  for (const [k,value] of Object.entries(qingqiuNotes))
    if(!note[k]?.trim()||note[k]===straitNotes[22][k])note[k]=value
  return validate({...source,areaNotes:{...source.areaNotes,22:note},items:[...entries.values()],packs:[...source.packs,qingqiuPack]})
}

const straitPublication = 'strait-formal-06192122-v1'
const relayRuin = {"id":"900d1303-2fed-438c-97e5-8d7b21aaf632","name":"分影驿","type":"遗迹","zone":"22 绫国 · 青丘旧界","desc":"海崖边剩下两排相背的石门，中间一道浅槽，潮来时灌得满满的。旧时狐使赴绫，人在驿中歇脚，影子先走一夜，去桑浦报信。驿馆烧毁多年，过路人偶尔还能看见槽里有个背着行囊的影子，正往海的方向走。","geom":{"kind":"point","points":[[1574.88,355.16]]}}
registerQingqiu(relayRuin.id,22,false)
// 当天最后一次落图。已有的坐标、绘制范围、说明与自定名分别保留。
function withQingqiu(source) {
  const draft=withQingqiuBase(source)
  if(!draft.packs.includes(qingqiuPack)||draft.packs.includes(straitPublication))return draft
  const next=structuredClone(draft)
  const raw=next.items.find(o=>o.id===relayRuin.id)
  if(raw){
    if(raw.name==='新地点'||!raw.name.trim())raw.name=relayRuin.name
    for(const k of ['desc','zone'])if(!raw[k].trim())raw[k]=relayRuin[k]
  }else{
    next.items.push({...makeItem(relayRuin.id,relayRuin.name,relayRuin.type,relayRuin.zone,relayRuin.desc),...structuredClone(relayRuin)})
  }
  const orchard=next.items.find(o=>o.id===qingqiuKey('orchard'))
  const at=orchard?.geom?.points[0]
  if(orchard?.geom?.kind==='point'&&at?.[0]===1586&&at[1]===433)orchard.geom.points[0]=[1595.17,426.35]
  next.packs.push(straitPublication)
  return validate(next)
}
