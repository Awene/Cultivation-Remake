'use strict'
// 02、03 之间的草原是一处地理视野。分区和作者原有的落点都保持原状。
// 下列坐标来自南草原/核对/全貌.jpg，1 G 对应 4 像素，转换后与其他地点一样自由编辑。
const grassland = {
  pack: 'south-prairie-v1',
  frame: [454,193,288,176],
  box: [466,193,750,356],
  empty: new Set(['16-0-0','16-3-2','16-4-2','8-2-1']),
  places: [
    ['court','百锚王庭','城市',[535,409],'浮陆主洲',
      '三块厚草洲以索桥相接，正中的毡殿下悬着一口朝水里开的天井。各家把锁链的一头拴在自家门前，另一头坠入根床。每逢换锚，连王帐也须拆下，让出一条贯通全洲的绞盘道。',
      '低矮的骨架穹帐依草坡错落。主帐、绞盘和岸边入水的粗链最醒目。两侧小洲分放牧圈与货栈，保留南岸外露的根须。',12],
    ['sails','千帆石','山川',[120,393],'西湾外礁',
      '层岩迎着海风斜立，潮起时远看像一队白帆。领船人从北向南数帆尖，数到第三片才敢把船头转向崖下，少一片便是潮水已漫过栈脚。',
      '沿用原画白色帆形海柱，近岸仅留碎浪。'],
    ['wharf','提潮栈','港口',[228,402],'草崖与河口',
      '海船泊在石帆背后，舱货用双轮绞架提到崖顶，换上吃水极浅的草舟。下行的盐包恰好能把上行的铁锚吊起，外海来船常要候足一车盐。',
      '崖脚浮栈与崖顶吊架一上一下，淡水船留在瀑口上游。'],
    ['worm','缝地蚕','妖兽',[377,474],'西南离洲',
      '百节青白，头尾各有一枚弯钩。夜里分居裂隙两岸的雌雄蚕彼此引丝，天亮便把两洲缝在一起。锚地人见草岸新裂，就往两边各移一簇它爱吃的苦苇。',
      '一小段露岸的节身，丝束横牵两岸。'],
    ['breath','嘘天窍','洞穴',[766,327],'浮陆东侧天坑',
      '草皮塌穿，露出一段悬根垂入深潭的旧木腔。每天两次，白雾从坑底直升。王庭下锚的人凭雾柱倾斜的方向推算暗流，近年偶尔会等到第三次。',
      '留住现有天坑和水面，薄雾从根缝升起。地下水域只记入口。'],
    ['shell','听海螺宫','秘境',[292,565],'古海床中央',
      '半埋的石螺已有半座山高。晴日从缺口进去，只见一层层盐壳。西岸潮水漫过第三片石帆时，壳中才多出一道向下的湿阶。阶底有成排系舟孔，高低各异。',
      '利用现有螺壳，入口贴地，内部不画剖面。'],
    ['salt','照夜盐花','物产',[431,593],'盐弯东滩',
      '浅卤一夜退尽，盐面便开出薄如蝉翼的六瓣晶花。采花人只在天亮前下滩，日头一照，花便碎成寻常盐粒。用它熏过的锚绳浸水也不易生霉。',
      '淡白晶簇沿浅水线间断分布。'],
    ['kite','牧云蜉','妖兽',[797,232],'东原上风口',
      '薄膜兜起云气，腹下数十缕长须扫过草梢。幼蜉总在母蜉的阴影下腾落，远看像云下另生一层小云。它们一旦收须，草场上的人便赶紧撤绳收帐。',
      '只画一大两小的透明伞体与投影，留下大片草地。'],
    ['cloth','落帆坡','聚落',[929,249],'东原旧水道',
      '牧户以牧云蜉脱下的薄衣覆车，支起时作帐，放倒便能借风走车。草下有一段摸不着底的软地，空车走在前面，重车须沿前车留下的两道辙印走。',
      '两三架收帆车、几顶毡帐和一道浅车辙。'],
  ],
  zones: [
    ['bluff','风蚀草崖','山川',[[69,398],[106,367],[167,348],[227,345],[253,375],[261,409],[226,436],[157,456],[88,440]],
      '草皮铺到崖边，崖腹被潮水蚀出拱洞。海风把坡顶的树冠一律压向内陆。草海的水由崖侧跌入西湾。',
      '草厚崖薄，海柱聚在浅湾，风向从海吹向内陆。'],
    ['sea','浮陆草海','水域',[[270,389],[323,358],[404,350],[494,338],[574,352],[654,365],[721,378],[799,398],[776,449],[691,465],[568,502],[460,496],[356,477],[305,443]],
      '古根朽空，泉水在地底连成一片。草甸靠纠结的细根托住浮在水面，冬季挤拢，夏季分离。王庭的牧场、渡口和草舟都随水位换地方。',
      '保留主洲与两侧水道，根须垂入水中，远处仍是平缓草甸。'],
    ['saltbed','白骨旱原','山川',[[107,541],[143,502],[227,491],[331,511],[423,505],[493,526],[555,566],[518,607],[443,628],[341,637],[209,616],[127,581]],
      '退海留下的盐脊一道道没入草下。露白的骨枝多是石化珊瑚，雨后卤水在旧潮沟里存上半月，南坡便逐渐换成流沙。',
      '盐脊之间沿用原画的古螺、白珊瑚和干涸盐弯。'],
  ],
  routes: [
    ['haul','换锚道','商路',[[228,402],[233,410],[263,405],[276,396],[282,388],[289,392],[299,402],[333,407],[361,404],[394,393],[408,383],[424,372],[444,372],[476,383],[511,402],[535,409],[598,410],[643,413],[675,423],[704,432],[741,427],[767,412],[781.76,405.32],[796.24,401.88],[823.12,395.92],[840.12,396.36],[850.72,403.64],[856.08,414.52],[855.8,427.04],[864.36,442],[843.8,442.44]],
      '提潮栈换草舟，经西汊到百锚王庭。东岸借小浮洲作桥头，过了浮桥才换车，沿硬草脊折向南，从北门直入月泉城。盐花东去，熟铁与锚链西来。',
      '西段为舟行虚线，中段上洲，东汊以短索桥衔接小洲。上岸后再画车辙。'],
    ['water','引灯水路','水域',[[680,131],[677,135],[682,139],[675,144],[687,149],[685,154],[698,162],[721,168],[747,173],[770,178],[793,184],[804,188],[809,194],[805,199],[779,207],[751,211],[731,212],[714,214],[710,217],[708,225],[674,230],[657,235],[646,241],[647,245],[656,250],[654,255],[646,260],[629,264],[592,270],[569,275],[564,278],[558,289],[563,291],[589,295],[602,301],[599,306],[584,314],[552,320],[541,325],[540,329],[549,335],[547,338],[502,345],[494,348],[491,356],[511,362],[521,372],[533,384],[535,409]],
      '从木脊南麓经走灯原下行。夜潮芝的孢子顺水入泽，沿岸一节节亮起。灵族用叶舟送种，遇到三处石坎便将舟叶折起，沿岸绕下，再入水抵王庭。',
      '沿现有河床标示水运方向，瀑布旁有短牵道，末段靠主洲北岸。'],
  ],
  // 仅改变范围徽标的落点，避开中央的王庭和螺宫，拖动或重画仍跟随范围。
  badge: {'prairie-bluff':[.44,.83],'prairie-sea':[.48,.88],'prairie-saltbed':[.21,.48]},
}
// 只筛选当前侧栏，不改 02、03 的正式边界。按圈线收录作者后加的点。
function inPrairie([x,y]) {
  const p = [[465,318],[479,302],[506,284],[555,276],[597,263],[640,236],[690,209],
    [725,201],[744,222],[742,261],[709,282],[665,310],[643,332],[612,353],[493,357],[473,346]]
  let inside=false
  for(let i=0,j=p.length-1;i<p.length;j=i++){
    const [a,b]=p[i],[c,d]=p[j]
    if((b>y)!==(d>y) && x < a+(c-a)*(y-b)/(d-b))inside=!inside
  }
  return inside
}
function addPrairie(previous) {
  const toG = ([x,y]) => [round(454+x/4),round(193+y/4)]
  const entries=[]
  for (const [key,name,type,at,zone,desc,note,radiusG] of grassland.places)
    entries.push({...makeItem('prairie-'+key,name,type,zone,desc+'\n\n'+note),
      geom:{kind:'point',points:[toG(at)],...(radiusG ? {radiusG} : {})}})
  for (const [kind,rows] of [['area',grassland.zones],['line',grassland.routes]]) {
    for(const [key,name,type,pts,desc,note] of rows) {
      entries.push({...makeItem('prairie-'+key,name,type,'南草原',desc+'\n\n'+note),
        ...(kind==='line'? {flow:key==='water'?'forward':'both'}:{}),
        geom:{kind,points:pts.map(toG),...(kind==='area'?{locked:true}:{})}})
    }
  }
  return {...previous,packs:[...previous.packs,grassland.pack],items:entries.concat(previous.items)}
}
function installPrairie() {
  const key=STASH+'.prairieV1'
  if (!doc.packs.includes(fallenWood.pack) || localStorage.getItem(key)) return false
  if (doc.packs.includes(grassland.pack) || doc.items.some(d=>d.id.startsWith('prairie-'))) {
    localStorage.setItem(key,'1')
    return false
  }
  const next=validate(addPrairie(doc))
  if (!localStorage.getItem(STASH+'.beforePrairie')) localStorage.setItem(STASH+'.beforePrairie',JSON.stringify(doc))
  localStorage.setItem(STASH,JSON.stringify(next))
  before()
  doc=next
  localStorage.setItem(key,'1')
  return true
}

// 旧稿仅合入本次改动的字段。保留另行移动的点、手绘线路和作者批注。
const tidalPatch = 'tidal-shores-v1'
const previousShore = [
  {"id":"3650c7b4-89e7-401a-b769-9369efda1d30","geom":{"kind":"point","points":[[704.4,231.93]]}},
  {"id":"bbf9a996-02cd-43c2-b37b-d0bb05f429b9","geom":{"kind":"point","points":[[720.14,211.23]]}},
  {"id":"28d684d1-049c-4079-ac31-d2bd2a13bb98","geom":{"kind":"point","points":[[685.99,269.98]]}},
  {"id":"prairie-trade","geom":{"kind":"point","points":[[686.75,285.25]]},"name":"解鞍互市","type":"聚落","state":"构想","zone":"西长城外","desc":"锚地人带盐花和旧蚕丝来，关内商队换给他们熟铁与麻布。市地正压在一道枯水沟上，白日两边各占一岸，傍晚把厚毡铺过浅沟，才算开市。\n\n在关外平地留出换牲口的空场，不另起城墙。","note":""},
  {"id":"prairie-haul","geom":{"kind":"line","points":[[511,293.5],[512.25,295.5],[519.75,294.25],[523,292],[524.5,290],[526.25,291],[528.75,293.5],[537.25,294.75],[544.25,294],[552.5,291.25],[556,288.75],[560,286],[565,286],[573,288.75],[581.75,293.5],[587.75,295.25],[603.5,295.5],[614.75,296.25],[622.75,298.75],[630,301],[639.25,299.75],[645.75,296],[650.25,292.75],[659.25,286.5],[671.25,288.5],[679.5,286],[686.75,285.25]]},"desc":"提潮栈换草舟，经西汊到百锚王庭。东岸借小浮洲作桥头，过了浮桥才换车，沿硬草脊抵解鞍互市。盐花东去，熟铁与锚链西来。\n\n西段为舟行虚线，中段上洲，东汊以短索桥衔接小洲。上岸后再画车辙。"},
  {"id":"wood02-plain","geom":{"kind":"point","points":[[627.18,256.6]]}},
  {"id":"idea16","geom":{"kind":"point","points":[[729.56,256]]},"zone":"西北湿地","desc":"泥炭完整保存了古人衣物、木简与尸身。"},
  {"id":"idea58","geom":{"kind":"point","points":[[729.38,234.14]]},"zone":"中南部草原","desc":"踏云驹在季风来临前沿草场迁徙。"},
  {"id":"flora02-D02","geom":{"kind":"point","points":[[608.63,276.83]]},"desc":"朱红色的气根扎入地下暗河"},
  {"id":"steppe-C01","geom":{"kind":"point","points":[[692.94,209.48]]}}
]
function installTidalShore() {
  if (!openingDraft.packs?.includes(tidalPatch) || !doc.packs.includes(grassland.pack) ||
      doc.packs.includes(tidalPatch)) return false
  const current = new Map(openingDraft.items.map(p => [p.id,p]))
  const previous = new Map(previousShore.map(p => [p.id,p]))
  const same = (a,b) => JSON.stringify(a) === JSON.stringify(b)
  const next = []
  for (const p of doc.items) {
    const old = previous.get(p.id)
    if (!old) { next.push(p); continue }
    if (p.id === 'prairie-trade') {
      // 旧市集已撤。改写过的条目留在灵感库，原位置保存在同步前的本机备份。
      if (Object.keys(old).some(k => !same(old[k],p[k]))) next.push({...p,geom:null})
      continue
    }
    const target = current.get(p.id)
    const item = {...p}
    for (const k of Object.keys(old)) {
      if (k !== 'id' && target && same(old[k],p[k])) item[k] = target[k]
    }
    next.push(item)
  }
  for (const id of ['tidal-ferry','tidal-mirror','tidal-spring']) {
    if (!next.some(p=>p.id===id)) next.push(current.get(id))
  }
  const result = validate({...doc,items:next,packs:[...doc.packs,tidalPatch]})
  const key = STASH+'.beforeTidal'
  if (!localStorage.getItem(key)) localStorage.setItem(key,JSON.stringify(doc))
  localStorage.setItem(STASH,JSON.stringify(result))
  before()
  doc = result
  return true
}
