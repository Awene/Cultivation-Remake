// 只在首次打开西漠旧稿时比对原字段。后续拖动、改名、删点和手动导入均以作者为准。
const desertRevisionPack = 'sunfall-03-shores-v1'
function reviseDesert(source) {
  if (!source.packs.includes(desertTextPack) || source.packs.includes(desertRevisionPack)) return source
  const same = (a,b) => JSON.stringify(a) === JSON.stringify(b)
  const byId = new Map(source.items.map(p=>[p.id,p]))
  const oldSite = byId.get(retiredTerrace.id)
  const replaceTerrace = oldSite && !byId.has(dewCups.id) &&
    Object.keys(retiredTerrace).every(key=>same(retiredTerrace[key],oldSite[key]))
  const items = source.items.map(point=>{
    if (point === oldSite && replaceTerrace) return structuredClone(dewCups)
    const fields = desertRevisions[point.id]
    if (!fields) return point
    const next = {...point}
    for (const [key,[before,after]] of Object.entries(fields)) {
      if (same(point[key],before)) next[key] = structuredClone(after)
    }
    return next
  })
  return validate({...source,items,packs:[...source.packs,desertRevisionPack]})
}
function installDesertRevision(saved) {
  const next = reviseDesert(doc)
  if (next === doc) return false
  if (saved) {
    const key = STASH + '.beforeDesertShores'
    if (localStorage.getItem(key)) return false
    // 只备份修订涉及的旧行，避免多存一份整个工程占满本机存储。
    const oldRows = doc.items.filter(d=>d.id===retiredTerrace.id || Object.hasOwn(desertRevisions,d.id))
    localStorage.setItem(key,JSON.stringify(oldRows))
    try {
      localStorage.setItem(STASH,JSON.stringify(next))
    } catch (e) {
      localStorage.removeItem(key)
      throw e
    }
    before()
  }
  doc = next
  return true
}

const retiredTerrace = {
  "id": "f47bb860-c377-4dc7-90f4-cea7f5744212",
  "geom": {
    "kind": "point",
    "points": [
      [
        613.1,
        332.97
      ]
    ]
  },
  "name": "晾影台",
  "type": "遗迹",
  "state": "构想",
  "zone": "无影城北荒台",
  "desc": "数列石架顺坡排开，架间的青铜网早已锈断。日过中天，空架下偶尔垂出一道道人影，衣袖随风翻动。最末一架刻着领还的年月，城名所在的那一行被凿得很深。",
  "note": ""
}
const dewCups = {
  "id": "sun03-dew-cups",
  "geom": {
    "kind": "point",
    "points": [
      [
        644.55,
        319.05
      ]
    ]
  },
  "name": "承露金盏",
  "type": "物产",
  "state": "构想",
  "zone": "背阴驼道东段南坡",
  "desc": "驼道南坡的石缝里，厚叶入夜便翻出金黄的内面，合成浅盏。天亮前，每盏能收一颗清露。驼夫拿空芦管一滴滴引进瓷胆，专给叫热风吹哑了嗓子的人润喉。若掐下整朵带走，刚离根，那点露水就渗回叶脉里去了。",
  "note": ""
}
const desertRevisions = {
  "8527a33b-d9b2-4355-bc4f-61dbea62cfd9": {
    "desc": [
      "每月大潮过后，北汊有一湾海水悬在半空。沿着露出的珊瑚长阶往里走，头顶便是游鱼和过船的船底。宫门外系着几百条垂直向上的锚索，近年已有十余条垂落在地。",
      "每月大潮退去，北汊总有一湾海水悬在半空。游鱼的影子掠过白石长阶，空廊里积了几尺深的碎珊瑚。宫门外，几百条锚索垂直向上，近年已有十余条垂落在地。潮头回转时，铁环从殿深处挨个砸响。末一声响过，整片海便落了下来。"
    ]
  },
  "d06f82df-2ef1-457a-81ea-b60944338f92": {
    "name": [
      "系霞楼",
      "千穹蜃阙"
    ],
    "desc": [
      "行商走到这里，常见一座半悬在热浪里的朱楼，楼下的茶幌甚至能拂过驼背。循着楼梯迈步，人却从楼影里穿了过去。修士须趁四角飞檐同时显露，施定蜃诀，以暮熔金丝将四处檐影钉在沙上。等风吹过，只有茶幌在动，第一阶才踩得实。",
      "鸣沙虫路上，领驼人见沙地浮出一畦畦水渠的影子，便知该抬头了。天上碧瓦金穹，一重尖拱里还套着一重，几百座空殿望不到头。曾有修士施定蜃诀，用暮熔金丝钉住四角殿影。待他御剑直上，驼队早已小得看不见，那座琉璃门仍在头顶。至今无人入内。"
    ]
  },
  "fdd6a838-1a30-45e2-ac52-e052943dd756": {
    "desc": [
      "虫师在织风埠擂鼓唤出负楼虬。乘客坐进背甲上的藤鞍，眼前只见沙浪向两侧分开。沿途绕过大沙暴，晴日能望见北边的系霞楼。将到收帆坞，地鼓改敲短拍，虬背便贴上卸客的石台。",
      "虫师在织风埠擂鼓唤出负楼虬。乘客坐进背甲上的藤鞍，眼前只见沙浪向两侧分开。沿途绕过大沙暴，晴日能望见北边的千穹蜃阙。将到收帆坞，地鼓改敲短拍，虬背便贴上卸客的石台。"
    ]
  },
  "40e81340-69bd-4351-b888-560ccda6b1e7": {
    "zone": [
      "金都东郊与白骨旱原之间",
      "白骨旱原西南缘的古河床"
    ],
    "desc": [
      "半埋的街巷里，几乎家家院中都有一口井。西头还能汲出清水，往东十几步，井壁上便结满白盐。最深的一口枯井下，几层旧井栏一层套着一层。",
      "白骨旱原西南缘，退水留下的盐纹穿过半埋的城门，沿着古河床一直伸进街巷。这里几乎家家院中都有一口井。西头还能汲出清水，往东十几步，井壁上便结满白盐。最深的一口枯井下，几层旧井栏一层套着一层。"
    ],
    "geom": [
      {
        "kind": "point",
        "points": [
          [
            470.93,
            348.51
          ]
        ]
      },
      {
        "kind": "point",
        "points": [
          [
            497.2,
            337.2
          ]
        ]
      }
    ]
  },
  "plain05-P24": {
    "geom": [
      null,
      {
        "kind": "point",
        "points": [
          [
            362.93,
            259.53
          ]
        ]
      }
    ]
  },
  "sun03-shadow": {
    "geom": [
      {
        "kind": "point",
        "points": [
          [
            397.25,
            247.25
          ]
        ],
        "radiusG": 5
      },
      null
    ]
  },
  "sun03-camel": {
    "geom": [
      {
        "kind": "line",
        "points": [
          [
            435.25,
            346.5
          ],
          [
            449.25,
            337.5
          ],
          [
            465.5,
            329.5
          ],
          [
            483.25,
            321.75
          ],
          [
            514.5,
            319.25
          ],
          [
            545,
            321.25
          ],
          [
            568.75,
            318.75
          ],
          [
            593.75,
            322.75
          ],
          [
            620.5,
            317.5
          ],
          [
            646.5,
            314.5
          ],
          [
            664.95,
            303.61
          ]
        ]
      },
      {
        "kind": "line",
        "points": [
          [
            452.25,
            343.5
          ],
          [
            456.56,
            343.56
          ],
          [
            463.69,
            340.56
          ],
          [
            462.19,
            337.63
          ],
          [
            463.94,
            335.25
          ],
          [
            458.75,
            332.69
          ],
          [
            455.94,
            331
          ],
          [
            466.81,
            327.38
          ],
          [
            476.25,
            325
          ],
          [
            483.7,
            325.4
          ],
          [
            514.5,
            319.25
          ],
          [
            545,
            321.25
          ],
          [
            568.75,
            318.75
          ],
          [
            593.75,
            322.75
          ],
          [
            620.5,
            317.5
          ],
          [
            646.5,
            314.5
          ],
          [
            664.95,
            303.61
          ]
        ]
      }
    ]
  }
}

// 第二次修订只同步沿用原稿的路线介绍，保留作者编辑过的字段和折线。
function installSandSail(saved) {
  const pack = 'sunfall-03-sail-v1'
  if (!doc.packs.includes(desertRevisionPack) || doc.packs.includes(pack)) return false
  const route = doc.items.find(p => p.id === 'fdd6a838-1a30-45e2-ac52-e052943dd756')
  const changed = route?.desc === '虫师在织风埠擂鼓唤出负楼虬。乘客坐进背甲上的藤鞍，眼前只见沙浪向两侧分开。沿途绕过大沙暴，晴日能望见北边的千穹蜃阙。将到收帆坞，地鼓改敲短拍，虬背便贴上卸客的石台。'
  const items = changed ? doc.items.map(p => p === route ? {...p,desc:'织风埠东行只有一条鸣沙路。起风时，沙舟张帆，船底两道橇痕直指收帆坞。风歇了，虫师擂鼓唤出负楼虬，客商便换坐甲背的藤鞍。舟手最怕沙脊下传来三声闷响，须赶紧偏帆，把路心让给换气的虬。晴日里，走哪一种都能看见千穹蜃阙悬在头顶。'} : p) : doc.items
  const next = validate({...doc,items,packs:[...doc.packs,pack]})
  if (saved) localStorage.setItem(STASH, JSON.stringify(next))
  doc = next
  return changed
}
