// node prototype/world/build-preview.mjs
// 将凡界图谱、宣纸水墨高清底图与 prototype/world 核心引擎内联打包为单文件离线试算台：doc/变量/地图视野与寻路预览.html
import fs from 'node:fs'
import { createRequire } from 'node:module'
import { fileURLToPath } from 'node:url'

process.chdir(fileURLToPath(new URL('../..', import.meta.url)))
const require = createRequire(new URL('../../map/package.json', import.meta.url))
const { createCanvas, loadImage } = require('@napi-rs/canvas')

const rawGraph = JSON.parse(fs.readFileSync('map/编图/凡界图谱.json', 'utf8'))
const fanjieDir = 'lore/fanjie'
const loadedLoreYamls = fs.existsSync(fanjieDir)
  ? fs.readdirSync(fanjieDir).filter(f => f.endsWith('.yaml')).sort().map(f => fs.readFileSync(`${fanjieDir}/${f}`, 'utf8'))
  : (fs.existsSync('doc/世界书/样板_04_辰州.yaml') ? [fs.readFileSync('doc/世界书/样板_04_辰州.yaml', 'utf8')] : [])

// 生成 1600x944 轻量化高清凡界水墨底图（等比不拉伸，约 200KB）
const baseIm = await loadImage('map/G/宣纸水墨.png')
const bgC = createCanvas(1600, 944)
const bgCtx = bgC.getContext('2d')
bgCtx.imageSmoothingQuality = 'high'
bgCtx.drawImage(baseIm, 0, 0, 1600, 944)
const mapBackdropUrl = 'data:image/webp;base64,' + (await bgC.encode('webp', 82)).toString('base64')

function stripModule(code) {
  return code
    .replace(/^import\s+.*$/gm, '')
    .replace(/^export\s+(?=(const|function|let|var)\s)/gm, '')
}

const engineBundle = [
  stripModule(fs.readFileSync('prototype/world/yaml-lite.mjs', 'utf8')),
  stripModule(fs.readFileSync('prototype/world/graph.mjs', 'utf8')),
  stripModule(fs.readFileSync('prototype/world/lore.mjs', 'utf8')),
  stripModule(fs.readFileSync('prototype/world/tools.mjs', 'utf8')),
  stripModule(fs.readFileSync('prototype/world/vision.mjs', 'utf8'))
].join('\n\n')

const html = `<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width,initial-scale=1" />
<title>凡界空间视野与寻路试算台 · Cultivation Remake</title>
<style>
  :root {
    --bg: #f4efe4;
    --panel: #fbf8f1;
    --ink: #24211c;
    --muted: #696054;
    --line: #ddd2be;
    --accent: #1a5443;
    --accent-soft: #e0efe8;
    --gold: #9a661e;
    --gold-soft: #f7ebd2;
    --warn: #a6342c;
    --warn-soft: #fae7e5;
  }
  * { box-sizing: border-box; }
  body {
    margin: 0;
    font-family: "Microsoft YaHei", "PingFang SC", system-ui, sans-serif;
    background: var(--bg);
    color: var(--ink);
    font-size: 13.5px;
    line-height: 1.5;
  }
  header {
    background: #17382e;
    color: #f6eedb;
    padding: 11px 20px;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 16px;
    flex-wrap: wrap;
  }
  header h1 { margin: 0; font-size: 17px; letter-spacing: .5px; }
  header .sub { font-size: 12px; opacity: .84; }
  .tabs { display: flex; gap: 6px; flex-wrap: wrap; }
  .tabs button {
    background: rgba(255,255,255,.12);
    color: #f6eedb;
    border: 1px solid rgba(255,255,255,.22);
    border-radius: 7px;
    padding: 6px 13px;
    cursor: pointer;
    font-size: 13px;
  }
  .tabs button.on {
    background: #e9c983;
    color: #1f2a24;
    border-color: #e9c983;
    font-weight: 700;
  }
  .page {
    max-width: 1620px;
    margin: 12px auto 28px;
    padding: 0 16px;
    display: flex;
    flex-direction: column;
    gap: 12px;
  }
  .card {
    background: var(--panel);
    border: 1px solid var(--line);
    border-radius: 10px;
    padding: 12px 15px;
    box-shadow: 0 2px 8px rgba(45,35,20,.04);
  }
  .card h2 {
    margin: 0 0 9px;
    font-size: 14.5px;
    color: var(--accent);
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    flex-wrap: wrap;
  }
  /* 宽屏高清可缩放地图舞台 */
  .mapStageWrap {
    position: relative;
    width: 100%;
    height: 460px;
    border: 1px solid #cfc0a2;
    border-radius: 8px;
    overflow: hidden;
    background: #efe5cf;
    transition: height .2s ease;
  }
  .mapStageWrap.tall { height: 720px; }
  canvas#worldCanvas {
    width: 100%;
    height: 100%;
    display: block;
    cursor: grab;
  }
  canvas#worldCanvas.dragging { cursor: grabbing; }
  .mapFloatBar {
    position: absolute;
    top: 10px;
    right: 10px;
    display: flex;
    align-items: center;
    gap: 5px;
    background: rgba(251, 248, 241, 0.94);
    border: 1px solid #d5c7ab;
    border-radius: 8px;
    padding: 4px 7px;
    box-shadow: 0 2px 8px rgba(30,24,14,.12);
    font-size: 12px;
  }
  .mapFloatBar button {
    border: 1px solid #cfc2ab;
    background: #f5eee0;
    color: #2f281f;
    border-radius: 5px;
    padding: 3px 8px;
    cursor: pointer;
    font-size: 12px;
  }
  .mapFloatBar button:hover { background: #e8dcc4; }
  .mapFloatBar button.on { background: var(--accent); color: #fff; border-color: var(--accent); }
  .mapZoomBadge { min-width: 44px; text-align: center; font-weight: 700; color: var(--accent); font-family: ui-monospace, Consolas, monospace; }
  .mapHoverTip {
    position: absolute;
    pointer-events: none;
    background: rgba(23, 56, 46, 0.94);
    color: #fbf5e6;
    padding: 5px 9px;
    border-radius: 6px;
    font-size: 12px;
    white-space: nowrap;
    box-shadow: 0 2px 10px rgba(0,0,0,.22);
    z-index: 5;
  }
  .mapLegend {
    margin-top: 7px;
    font-size: 12px;
    color: var(--muted);
    display: flex;
    justify-content: space-between;
    align-items: center;
    flex-wrap: wrap;
    gap: 10px;
  }
  .mapLegend .items { display: flex; gap: 14px; flex-wrap: wrap; align-items: center; }
  .ctrlGrid {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(185px, 1fr));
    gap: 9px;
    align-items: end;
  }
  .row { display: flex; gap: 8px; align-items: center; flex-wrap: wrap; }
  label.field { display: flex; flex-direction: column; gap: 3px; font-size: 12px; color: var(--muted); }
  select, input[type="text"], input[type="search"], input[type="number"] {
    width: 100%;
    padding: 6px 8px;
    border: 1px solid #cfc2ab;
    border-radius: 6px;
    background: #fffdf8;
    color: var(--ink);
    font-size: 13px;
  }
  input[type="range"] { width: 100%; accent-color: var(--accent); }
  .btn {
    padding: 5px 11px;
    border-radius: 6px;
    border: 1px solid #c7b99e;
    background: #f2ead8;
    color: #362e24;
    cursor: pointer;
    font-size: 12.5px;
  }
  .btn:hover { background: #e8dcc4; }
  .btn.primary { background: var(--accent); color: #fff; border-color: var(--accent); }
  .btn.primary:hover { background: #144335; }
  .pill {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    padding: 2px 8px;
    border-radius: 99px;
    font-size: 11.5px;
    font-weight: 600;
    background: var(--accent-soft);
    color: var(--accent);
  }
  .pill.gold { background: var(--gold-soft); color: var(--gold); }
  .pill.warn { background: var(--warn-soft); color: var(--warn); }
  .mono { font-family: ui-monospace, SFMono-Regular, Consolas, monospace; font-size: 12px; }
  .split { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; }
  @media (max-width: 960px) { .split { grid-template-columns: 1fr; } }
  pre.promptBox {
    margin: 8px 0 0;
    padding: 11px 12px;
    background: #fffdf8;
    border: 1px solid var(--line);
    border-radius: 8px;
    white-space: pre-wrap;
    word-break: break-word;
    font-family: "Microsoft YaHei", ui-monospace, monospace;
    font-size: 12.4px;
    line-height: 1.58;
    max-height: 580px;
    overflow: auto;
  }
  .statBar { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 4px; }
  .checkRow { display: flex; gap: 14px; flex-wrap: wrap; font-size: 12.5px; color: #3c362e; margin-top: 8px; align-items: center; }
  .checkRow label { display: inline-flex; align-items: center; gap: 5px; cursor: pointer; }
  table.resTable { width: 100%; border-collapse: collapse; margin-top: 8px; font-size: 12.5px; }
  table.resTable th, table.resTable td { text-align: left; padding: 6px 8px; border-bottom: 1px solid #e6dcc8; vertical-align: top; }
  table.resTable th { background: #f2ead8; color: #4a4033; font-weight: 600; }
  .legItem {
    padding: 7px 10px;
    border-left: 3px solid var(--accent);
    background: #fffdf7;
    margin-bottom: 6px;
    border-radius: 0 6px 6px 0;
  }
  .legItem.restricted { border-left-color: var(--warn); background: #fff7f6; }
  .legItem.overland { border-left-color: #b06f24; background: #fdf8ee; }
  .hidden { display: none !important; }
</style>
</head>
<body>
<header>
  <div>
    <h1>凡界空间视野与寻路试算台</h1>
    <div class="sub">${rawGraph.domains.length} 大地域 · ${rawGraph.nodes.length.toLocaleString('zh-CN')} 节点 · ${rawGraph.areas.length} 圈地 · ${rawGraph.routes.length} 路线 · 含天堑屏障与同陆越野混行｜高清等比可缩放视图</div>
  </div>
  <div class="tabs" id="tabBar">
    <button class="on" data-tab="vision">① 空间视野（L0–L3 双模型）</button>
    <button data-tab="travel">② 寻路与飞遁参考</button>
    <button data-tab="tools">③ 节点检索与 MVU 校验</button>
  </div>
</header>

<div class="page">
  <!-- 顶部通栏：等比高清可缩放拖拽凡界空间图 -->
  <section class="card">
    <h2>
      <span>凡界空间交互图（滚轮缩放 · 拖拽平移 · 单击设当前 · Shift+单击设目标）</span>
      <span class="row" style="gap:10px;font-weight:400;font-size:12px">
        <label style="cursor:pointer"><input type="checkbox" id="visNet" checked /> 商路底网</label>
        <label style="cursor:pointer"><input type="checkbox" id="visBarriers" checked /> 天堑屏障</label>
        <label style="cursor:pointer"><input type="checkbox" id="visNames" checked /> 节点地名</label>
      </span>
    </h2>
    <div class="mapStageWrap" id="mapStageWrap">
      <canvas id="worldCanvas"></canvas>
      <div class="mapFloatBar">
        <button id="btnZoomOut" title="缩小">−</button>
        <span class="mapZoomBadge" id="zoomLabel">100%</span>
        <button id="btnZoomIn" title="放大">＋</button>
        <button id="btnFitWorld" title="显示凡界全图">全图</button>
        <button id="btnFitRoute" title="聚焦当前起终点与视野">聚焦行程</button>
        <button id="btnTallMap" title="切换大屏高度">展开大图</button>
      </div>
      <div class="mapHoverTip hidden" id="hoverTip"></div>
    </div>
    <div class="mapLegend">
      <div class="items">
        <span><b style="color:#1a5443">●</b> 当前节点 &amp; L1视野圆</span>
        <span><b style="color:#c43e2c">●</b> 目标节点</span>
        <span><b style="color:#c47a12">┄</b> 直线飞遁</span>
        <span><b style="color:#14788c">━</b> 正式商路/海航</span>
        <span><b style="color:#9e591c">╍</b> 同陆越野穿行</span>
        <span><b style="color:#8b1e24">▬</b> 地面屏障（禁陆行/可飞越）</span>
      </div>
      <span class="mono" id="cursorCoords">G: —</span>
    </div>
  </section>

  <!-- 中部紧凑控制条 -->
  <section class="card">
    <div class="ctrlGrid">
      <label class="field">所在大地域<select id="curDomain"></select></label>
      <label class="field">当前节点<select id="curNode"></select></label>
      <label class="field">具体地点（匹配地标自动展开）<input type="text" id="specificPlace" value="寒渊闭关洞" /></label>
      <label class="field">玩家境界<select id="realmSelect"></select></label>
      <label class="field">远方任务 / 行程目标域<select id="targetDomain"></select></label>
      <label class="field">目标节点<select id="targetNode"></select></label>
      <label class="field">L1 视野半径：<b id="l1RadVal"></b><input type="range" id="l1Radius" min="15" max="220" step="2" value="34" /></label>
      <div class="row" style="gap:6px">
        <label class="field" style="flex:1">秘境层<select id="secretLayer"><option value="0">0·门外</option><option value="1">第1层</option><option value="2">第2层</option><option value="3">第3层</option></select></label>
        <label class="field" style="flex:1">L1/L2限<div class="row" style="gap:4px"><input type="number" id="l1Max" min="4" max="35" value="16" style="width:52px" /><input type="number" id="l2Max" min="0" max="40" value="15" style="width:52px" /></div></label>
      </div>
    </div>
    <div class="row" style="margin-top:9px;gap:10px;align-items:end">
      <label class="field" style="flex:2;min-width:260px">对话输入 / 近几轮提及（测试软绿灯：默认只喂 DeepSeek，点下方命中标签可模拟「规划批准放行给 Gemini」）
        <input type="text" id="chatMention" value="师尊，听说极昼寒原有个天光之门，还有赤州绝行岭和蓬莱仙宗那边什么情况？" />
      </label>
      <div class="row" id="softGreenChips" style="flex:1.4;min-width:220px;align-items:center;padding-bottom:3px"></div>
    </div>
    <div class="checkRow">
      <label><input type="checkbox" id="optIsInside" checked /> 门内视角（展开宗门/城内日常地标）</label>
      <label><input type="checkbox" id="optDynRumors" checked /> 启用动态传闻池（含防复读）</label>
      <label><input type="checkbox" id="optL1Low" checked /> L1含低重要度</label>
      <label><input type="checkbox" id="optL2Mid" checked /> L2含中重要度</label>
      <label><input type="checkbox" id="optAttachQuest" checked /> 挂载远方任务</label>
      <label><input type="checkbox" id="optAttachTravel" /> 附带本轮行程单</label>
      <label><input type="checkbox" id="optSimHidden" checked /> 模拟最近1处为隐蔽点</label>
    </div>
    <div class="row" style="margin-top:8px;gap:6px">
      <span style="font-size:12px;color:var(--muted)">辰州正式样板：</span>
      <button class="btn primary" data-preset="pilot_tianxuan">⚔️ 天玄剑宗（门内+蓝图+软绿灯）</button>
      <button class="btn primary" data-preset="pilot_qianfan">⚓ 千帆港（坊市+子时鬼市）</button>
      <button class="btn primary" data-preset="pilot_tianguang">✨ 天光之门（秘境第2层防剧透）</button>
      <span style="flex:1"></span>
      <button class="btn" data-preset="barrier_detour">⛔ 屏障绕行：赤州→梁州</button>
      <button class="btn" data-preset="offroad_both">不在路上：巨兽→扶桑</button>
      <button class="btn" data-preset="fusang_shortcut">同陆抄近：扶桑东↔西</button>
      <button class="btn" data-preset="songjin_penglai">跨界：松津→蓬莱</button>
      <button class="btn" data-preset="tianxuan_fanzu">无海航孤岛：天玄→荒洲</button>
    </div>
  </section>

  <!-- 底部三页签主工作区 -->
  <main>
    <section id="pane-vision">
      <div class="split">
        <div class="card">
          <h2>喂给 DeepSeek · 规划 <span class="pill" id="pTotalBadge"></span></h2>
          <div class="statBar" id="pLayerStats"></div>
          <pre class="promptBox" id="plannerOut"></pre>
        </div>
        <div class="card">
          <h2>喂给 Gemini · 正文 <span class="pill gold" id="wTotalBadge"></span></h2>
          <div class="statBar" id="wLayerStats"></div>
          <pre class="promptBox" id="writerOut"></pre>
        </div>
      </div>
    </section>

    <section id="pane-travel" class="hidden">
      <div class="card">
        <h2>query_travel 双模式结果（直线飞遁 + 混合商路/越野 + 屏障阻断）</h2>
        <div class="statBar" id="travelStats"></div>
        <pre class="promptBox" id="travelSummary" style="max-height:240px"></pre>
      </div>
      <div class="split" style="margin-top:12px">
        <div class="card">
          <h2>直线飞越走廊（高阶御空参考）</h2>
          <div id="straightDetails"></div>
        </div>
        <div class="card">
          <h2>常规商路与同陆越野衔接链</h2>
          <div id="commercialDetails"></div>
        </div>
      </div>
    </section>

    <section id="pane-tools" class="hidden">
      <div class="card">
        <h2>① search_nodes 节点检索（供规划 &amp; 结算 AI 查有效 ID）</h2>
        <div class="row">
          <label class="field" style="flex:2">关键词 / 编号<input type="search" id="sQuery" placeholder="如：剑宗、黑市、蓬莱、loc_fj_04" /></label>
          <label class="field" style="max-width:150px">大地域<select id="sDomain"><option value="">全部大地域</option></select></label>
          <label class="field" style="max-width:110px">重要度<select id="sTier"><option value="">全部</option><option value="高">高</option><option value="中">中</option><option value="低">低</option></select></label>
          <button class="btn primary" id="sRun" style="margin-top:16px">检索</button>
        </div>
        <div id="sCount" style="font-size:12px;color:var(--muted);margin-top:6px"></div>
        <table class="resTable">
          <thead><tr><th>正式ID</th><th>名称</th><th>大地域</th><th>类型/重要度</th><th>距当前</th><th>简述</th></tr></thead>
          <tbody id="sBody"></tbody>
        </table>
      </div>

      <div class="card" style="margin-top:12px">
        <h2>② validate_location_update MVU 写入三层校验台</h2>
        <div class="row">
          <label class="field" style="flex:1">待写入 节点ID / 地名<input type="text" id="vNode" value="loc_fj_04_001" /></label>
          <label class="field" style="flex:1">待写入 地域<input type="text" id="vDomain" value="03 · 锦州" /></label>
          <label class="field" style="flex:1">待写入 具体地点<input type="text" id="vPlace" value="天玄剑宗 · 凌云殿" /></label>
          <button class="btn primary" id="vRun" style="margin-top:16px">执行校验</button>
        </div>
        <div class="row" style="margin-top:8px">
          <button class="btn" id="vCase1">测：合法ID但写错地域</button>
          <button class="btn" id="vCase2">测：AI误填中文地名</button>
          <button class="btn" id="vCase3">测：AI编造假ID拦截</button>
        </div>
        <pre class="promptBox" id="vOut" style="max-height:240px"></pre>
      </div>
    </section>
  </main>
</div>

<script>
'use strict'
const WORLD_GRAPH_RAW = ${JSON.stringify(rawGraph)}
const LOADED_LORE_YAMLS = ${JSON.stringify(loadedLoreYamls)}
const MAP_BACKDROP_SRC = ${JSON.stringify(mapBackdropUrl)}
${engineBundle}

const graph = createWorldGraph(WORLD_GRAPH_RAW)
const lore = createLoreProvider(graph, LOADED_LORE_YAMLS)
const tools = createWorldTools(graph, lore)
const vision = createVisionEngine(graph, lore, tools)
const approvedCitedIds = new Set()

const SAMPLE_DYNAMIC_RUMORS = [
  { id: 'dyn_1', originNodeId: 'loc_fj_04_004', domainId: 'dom_fj_04', spreadScope: '本州', status: '流传中', heardByPlayer: false, text: '半月前千帆港东岬暗礁夜间有陌生黑帆快船靠岸，巡港剑卫怀疑是外域魔修走私客。' },
  { id: 'dyn_2', originNodeId: 'loc_fj_04_008', domainId: 'dom_fj_04', spreadScope: '本州', status: '流传中', heardByPlayer: false, text: '极昼寒原近日极光异动提前，已有数队筑基散修自松津城北上，打算趁天光之门开启搏一搏机缘。' },
  { id: 'dyn_3', originNodeId: 'loc_fj_04_001', domainId: 'dom_fj_04', spreadScope: '本地', status: '流传中', heardByPlayer: true, text: '【已听闻·应自动跳过】上月外门试剑大会一名散修连赢三场。' }
]

const $ = s => document.querySelector(s)
const $$ = s => Array.from(document.querySelectorAll(s))

const WORLD_RECT = { x: 211, y: 39, w: 1600, h: 944 }
const backdropImg = new Image()
let backdropReady = false
backdropImg.onload = () => { backdropReady = true; drawMap() }
backdropImg.src = MAP_BACKDROP_SRC

// 填充下拉框
for (const r of Object.keys(REALM_PROFILES)) $('#realmSelect').add(new Option(REALM_PROFILES[r].label, r))
$('#realmSelect').value = '炼气'
for (const d of graph.domains) {
  const txt = d.code + ' · ' + d.name + '（' + d.group + '）'
  $('#curDomain').add(new Option(txt, d.id))
  $('#targetDomain').add(new Option(txt, d.id))
  $('#sDomain').add(new Option(d.code + ' · ' + d.name, d.id))
}

function populateNodes(domSel, nodeSel, preferredId) {
  const list = (graph.nodesByDomain.get(domSel.value) || []).slice().sort((a, b) =>
    (TIER_RANK[a.tier] - TIER_RANK[b.tier]) || a.id.localeCompare(b.id)
  )
  nodeSel.replaceChildren(...list.map(n => new Option('[' + n.tier + '] ' + n.name + ' (' + n.id + ')', n.id)))
  if (preferredId && list.some(n => n.id === preferredId)) nodeSel.value = preferredId
}

// 初始默认：展示 绝行岭屏障绕行 样例（收帆驼坞 -> 凿湖埠）或 辰州 -> 蓬莱
const penglaiNode = tools.searchNodes({ query: '蓬莱仙宗' }).items[0]
$('#curDomain').value = 'dom_fj_04'
populateNodes($('#curDomain'), $('#curNode'), 'loc_fj_04_001')
$('#targetDomain').value = penglaiNode ? penglaiNode.domainId : 'dom_fj_14'
populateNodes($('#targetDomain'), $('#targetNode'), penglaiNode?.id)

// =========================================================================
// 等比高清可缩放拖拽地图引擎（绝不拉伸变形！）
// =========================================================================
const canvas = $('#worldCanvas')
const ctx = canvas.getContext('2d')
let cssW = 1200, cssH = 460
let cam = { x: WORLD_RECT.x + WORLD_RECT.w / 2, y: WORLD_RECT.y + WORLD_RECT.h / 2, s: 0.5 }
let baseFitScale = 0.5
let lastCtxResult = null
let lastTravelResult = null
let hoveredNode = null

function worldToScreen([gx, gy]) {
  return [(gx - cam.x) * cam.s + cssW / 2, (gy - cam.y) * cam.s + cssH / 2]
}
function screenToWorld([sx, sy]) {
  return [cam.x + (sx - cssW / 2) / cam.s, cam.y + (sy - cssH / 2) / cam.s]
}
function resizeCanvas(keepView = true) {
  const rect = canvas.getBoundingClientRect()
  if (!rect.width || !rect.height) return
  const dpr = Math.min(2, window.devicePixelRatio || 1)
  cssW = rect.width
  cssH = rect.height
  canvas.width = Math.round(cssW * dpr)
  canvas.height = Math.round(cssH * dpr)
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
  baseFitScale = Math.min((cssW - 24) / WORLD_RECT.w, (cssH - 24) / WORLD_RECT.h)
  if (!keepView) fitWorld()
  else drawMap()
}
function fitBox([x0, y0, x1, y1], pad = 42) {
  const bw = Math.max(80, x1 - x0), bh = Math.max(60, y1 - y0)
  cam.x = (x0 + x1) / 2
  cam.y = (y0 + y1) / 2
  cam.s = Math.min(Math.max(baseFitScale * 0.85, Math.min((cssW - pad * 2) / bw, (cssH - pad * 2) / bh)), baseFitScale * 9)
  drawMap()
}
function fitWorld() {
  cam.x = WORLD_RECT.x + WORLD_RECT.w / 2
  cam.y = WORLD_RECT.y + WORLD_RECT.h / 2
  cam.s = baseFitScale
  drawMap()
}
function fitRoute() {
  const pts = []
  const cur = graph.nodeById.get($('#curNode').value)
  const tgt = graph.nodeById.get($('#targetNode').value)
  if (cur) pts.push(cur.coord)
  if (tgt) pts.push(tgt.coord)
  for (const leg of lastTravelResult?.commercial?.legs || []) {
    for (const id of leg.via || []) {
      const c = graph.pointCoordOf(id)
      if (c) pts.push(c)
    }
  }
  if (!pts.length) return fitWorld()
  const xs = pts.map(p => p[0]), ys = pts.map(p => p[1])
  fitBox([Math.min(...xs) - 35, Math.min(...ys) - 35, Math.max(...xs) + 35, Math.max(...ys) + 35], 50)
}

function drawMap() {
  ctx.clearRect(0, 0, cssW, cssH)
  ctx.fillStyle = '#ede3cc'
  ctx.fillRect(0, 0, cssW, cssH)

  const zoomPct = Math.round((cam.s / Math.max(0.01, baseFitScale)) * 100)
  $('#zoomLabel').textContent = zoomPct + '%'

  // 1. 等比绘制真实宣纸水墨凡界底图
  const [bl, bt] = worldToScreen([WORLD_RECT.x, WORLD_RECT.y])
  const bw = WORLD_RECT.w * cam.s, bh = WORLD_RECT.h * cam.s
  if (backdropReady) {
    ctx.save()
    ctx.globalAlpha = 0.92
    ctx.drawImage(backdropImg, bl, bt, bw, bh)
    ctx.restore()
  }

  // 2. 商路底网（可选）
  if ($('#visNet').checked) {
    ctx.save()
    ctx.strokeStyle = 'rgba(115, 92, 62, 0.34)'
    ctx.lineWidth = Math.max(1, Math.min(2.2, cam.s * 0.9))
    for (const r of graph.routes) {
      const seq = (r.via || []).map(id => graph.pointCoordOf(id)).filter(Boolean)
      if (seq.length < 2) continue
      ctx.beginPath()
      seq.forEach((coord, i) => {
        const [x, y] = worldToScreen(coord)
        if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y)
      })
      ctx.stroke()
    }
    ctx.restore()
  }

  // 3. 不可通行天堑屏障（暗绯粗双线 + 斜纹警示）
  if ($('#visBarriers').checked) {
    ctx.save()
    ctx.lineCap = 'round'
    for (const bar of graph.barriers || []) {
      if (!bar.points || bar.points.length < 2) continue
      const ppts = bar.points.map(worldToScreen)
      ctx.beginPath()
      ppts.forEach(([x, y], i) => i ? ctx.lineTo(x, y) : ctx.moveTo(x, y))
      if (bar.kind === 'area') {
        ctx.closePath()
        ctx.fillStyle = 'rgba(139, 30, 36, 0.2)'
        ctx.fill()
      }
      ctx.strokeStyle = 'rgba(255, 248, 236, 0.92)'
      ctx.lineWidth = Math.max(6, Math.min(10, cam.s * 3.8))
      ctx.stroke()
      ctx.strokeStyle = '#8b1e24'
      ctx.lineWidth = Math.max(3, Math.min(5.5, cam.s * 2.1))
      ctx.stroke()
      ctx.setLineDash([5, 7])
      ctx.strokeStyle = '#f8d7ce'
      ctx.lineWidth = 1.6
      ctx.stroke()
      ctx.setLineDash([])
      // 屏障中点铭牌
      const mid = ppts[Math.floor(ppts.length / 2)]
      ctx.font = 'bold 11.5px "Microsoft YaHei", sans-serif'
      const tw = ctx.measureText('⛔ ' + bar.name).width + 10
      ctx.fillStyle = 'rgba(139, 30, 36, 0.9)'
      ctx.beginPath(); ctx.roundRect(mid[0] - tw / 2, mid[1] - 22, tw, 18, 5); ctx.fill()
      ctx.fillStyle = '#fff'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'
      ctx.fillText('⛔ ' + bar.name, mid[0], mid[1] - 13)
    }
    ctx.restore()
  }

  // 4. 全部节点点阵
  const nodeRHigh = Math.max(2.6, Math.min(5.5, cam.s * 2.0))
  const nodeRMid = Math.max(1.7, Math.min(4.0, cam.s * 1.4))
  const nodeRLow = Math.max(1.2, Math.min(3.0, cam.s * 1.0))
  for (const n of graph.nodes) {
    const [x, y] = worldToScreen(n.coord)
    if (x < -12 || x > cssW + 12 || y < -12 || y > cssH + 12) continue
    ctx.fillStyle = n.tier === '高' ? '#8c4b18' : n.tier === '中' ? '#2e6b54' : 'rgba(95, 86, 72, 0.55)'
    ctx.beginPath()
    ctx.arc(x, y, n.tier === '高' ? nodeRHigh : n.tier === '中' ? nodeRMid : nodeRLow, 0, Math.PI * 2)
    ctx.fill()
  }

  // 5. 17 大地域名（低倍率时清晰显示）
  if (cam.s < baseFitScale * 2.6) {
    ctx.save()
    ctx.font = 'bold ' + Math.round(Math.max(12, Math.min(16, cam.s * 18))) + 'px "Microsoft YaHei", sans-serif'
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle'
    ctx.lineWidth = 3.5; ctx.strokeStyle = 'rgba(255, 249, 235, 0.92)'; ctx.fillStyle = '#52341a'
    for (const d of graph.domains) {
      const [x, y] = worldToScreen(d.label)
      ctx.strokeText(d.code + ' ' + d.name, x, y)
      ctx.fillText(d.code + ' ' + d.name, x, y)
    }
    ctx.restore()
  }

  const cur = graph.nodeById.get($('#curNode').value)
  const tgt = graph.nodeById.get($('#targetNode').value)

  // 6. 当前 L1 视野圆（精确等比圆！）
  if (cur) {
    const [cx, cy] = worldToScreen(cur.coord)
    const rPx = Number($('#l1Radius').value) * cam.s
    ctx.save()
    ctx.fillStyle = 'rgba(26, 84, 67, 0.14)'
    ctx.strokeStyle = '#1a5443'
    ctx.lineWidth = 2
    ctx.setLineDash([6, 4])
    ctx.beginPath(); ctx.arc(cx, cy, rPx, 0, Math.PI * 2); ctx.fill(); ctx.stroke()
    ctx.restore()
  }

  // 7. 混合行程链（青蓝实线=商路/海航，暖棕虚线=同陆越野）
  const routeLabelNodes = new Set()
  if (lastTravelResult?.ok && lastTravelResult.commercial.legs?.length) {
    ctx.save()
    ctx.lineCap = 'round'; ctx.lineJoin = 'round'
    for (const leg of lastTravelResult.commercial.legs) {
      const pts = leg.via.map(id => graph.pointCoordOf(id)).filter(Boolean)
      if (pts.length < 2) continue
      if (graph.nodeById.has(leg.from)) routeLabelNodes.add(leg.from)
      if (graph.nodeById.has(leg.to)) routeLabelNodes.add(leg.to)
      ctx.beginPath()
      pts.forEach((coord, i) => {
        const [x, y] = worldToScreen(coord)
        if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y)
      })
      ctx.setLineDash([])
      ctx.strokeStyle = 'rgba(255, 251, 238, 0.88)'
      ctx.lineWidth = 6.2
      ctx.stroke()
      ctx.strokeStyle = leg.isOverland ? '#9e591c' : '#14788c'
      ctx.lineWidth = leg.isOverland ? 3.2 : 3.6
      ctx.setLineDash(leg.isOverland ? [6, 5] : [])
      ctx.stroke()
    }
    ctx.restore()
  }

  // 8. 金色直线飞遁线
  if (cur && tgt && cur.id !== tgt.id) {
    const [cx, cy] = worldToScreen(cur.coord)
    const [tx, ty] = worldToScreen(tgt.coord)
    ctx.save()
    ctx.strokeStyle = '#c47a12'
    ctx.lineWidth = 2.4
    ctx.setLineDash([8, 5])
    ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(tx, ty); ctx.stroke()
    ctx.restore()
  }

  // 9. 高倍缩放下显示周边节点地名 + 必显当前/目标/换乘点地名
  if ($('#visNames').checked) {
    ctx.save()
    ctx.font = 'bold 11.5px "Microsoft YaHei", sans-serif'
    ctx.textAlign = 'center'; ctx.textBaseline = 'bottom'
    const drawTag = (n, bg, fg) => {
      const [x, y] = worldToScreen(n.coord)
      if (x < -40 || x > cssW + 40 || y < -20 || y > cssH + 20) return
      const tw = ctx.measureText(n.name).width + 10
      ctx.fillStyle = bg
      ctx.beginPath(); ctx.roundRect(x - tw / 2, y - 24, tw, 17, 4); ctx.fill()
      ctx.fillStyle = fg
      ctx.fillText(n.name, x, y - 10)
    }
    if (cam.s >= baseFitScale * 2.1) {
      for (const n of graph.nodes) {
        if (n.tier === '低' && cam.s < baseFitScale * 4.2) continue
        if (n.id === cur?.id || n.id === tgt?.id || routeLabelNodes.has(n.id)) continue
        const [x, y] = worldToScreen(n.coord)
        if (x < 0 || x > cssW || y < 0 || y > cssH) continue
        ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(255,250,238,0.9)'; ctx.fillStyle = '#2d251d'
        ctx.strokeText(n.name, x, y - 6)
        ctx.fillText(n.name, x, y - 6)
      }
    }
    if (cam.s >= baseFitScale * 1.4) {
      for (const id of routeLabelNodes) {
        if (id === cur?.id || id === tgt?.id) continue
        const n = graph.nodeById.get(id)
        if (n) drawTag(n, 'rgba(20, 120, 140, 0.88)', '#fff')
      }
    }
    if (tgt) drawTag(tgt, 'rgba(196, 62, 44, 0.94)', '#fff')
    if (cur) drawTag(cur, 'rgba(26, 84, 67, 0.95)', '#fff')
    ctx.restore()
  }

  // 10. 起终点醒目圆点 + 悬停高光
  if (hoveredNode) {
    const [hx, hy] = worldToScreen(hoveredNode.coord)
    ctx.save()
    ctx.strokeStyle = '#1a5443'; ctx.lineWidth = 2.5
    ctx.beginPath(); ctx.arc(hx, hy, 9, 0, Math.PI * 2); ctx.stroke()
    ctx.restore()
  }
  if (tgt && tgt.id !== cur?.id) {
    const [tx, ty] = worldToScreen(tgt.coord)
    ctx.fillStyle = '#c43e2c'; ctx.beginPath(); ctx.arc(tx, ty, 6.8, 0, Math.PI * 2); ctx.fill()
    ctx.strokeStyle = '#fff'; ctx.lineWidth = 2.2; ctx.stroke()
  }
  if (cur) {
    const [cx, cy] = worldToScreen(cur.coord)
    ctx.fillStyle = '#1a5443'; ctx.beginPath(); ctx.arc(cx, cy, 7.2, 0, Math.PI * 2); ctx.fill()
    ctx.strokeStyle = '#fff'; ctx.lineWidth = 2.2; ctx.stroke()
  }
}

// 滚轮缩放（以鼠标为中心）
canvas.addEventListener('wheel', e => {
  e.preventDefault()
  const rect = canvas.getBoundingClientRect()
  const sx = e.clientX - rect.left, sy = e.clientY - rect.top
  const before = screenToWorld([sx, sy])
  const factor = Math.exp(-Math.max(-240, Math.min(240, e.deltaY)) * 0.0018)
  cam.s = Math.max(baseFitScale * 0.75, Math.min(baseFitScale * 10, cam.s * factor))
  cam.x = before[0] - (sx - cssW / 2) / cam.s
  cam.y = before[1] - (sy - cssH / 2) / cam.s
  drawMap()
}, { passive: false })

// 鼠标拖拽平移 + 悬停浮窗 + 单击选点
let drag = null
function pickNodeAt(sx, sy) {
  let best = null, bestPx = 14
  for (const n of graph.nodes) {
    const [x, y] = worldToScreen(n.coord)
    const d = Math.hypot(x - sx, y - sy)
    if (d < bestPx) { bestPx = d; best = n }
  }
  return best
}
canvas.addEventListener('pointerdown', e => {
  if (e.button !== 0) return
  canvas.setPointerCapture(e.pointerId)
  drag = { sx: e.clientX, sy: e.clientY, cx: cam.x, cy: cam.y, moved: false }
  canvas.classList.add('dragging')
})
canvas.addEventListener('pointermove', e => {
  const rect = canvas.getBoundingClientRect()
  const sx = e.clientX - rect.left, sy = e.clientY - rect.top
  const [wx, wy] = screenToWorld([sx, sy])
  $('#cursorCoords').textContent = 'G: ' + wx.toFixed(1) + ' , ' + wy.toFixed(1)

  if (drag) {
    const dx = e.clientX - drag.sx, dy = e.clientY - drag.sy
    if (Math.hypot(dx, dy) > 4) drag.moved = true
    cam.x = drag.cx - dx / cam.s
    cam.y = drag.cy - dy / cam.s
    drawMap()
    return
  }
  const hit = pickNodeAt(sx, sy)
  if (hit !== hoveredNode) { hoveredNode = hit; drawMap() }
  const tip = $('#hoverTip')
  if (hit) {
    tip.textContent = hit.name + ' (' + hit.id + ') · ' + hit.domain + ' · ' + hit.type + ' · 重要度:' + hit.tier
    tip.style.left = Math.min(cssW - 260, Math.max(8, sx + 14)) + 'px'
    tip.style.top = Math.max(8, sy - 30) + 'px'
    tip.classList.remove('hidden')
  } else {
    tip.classList.add('hidden')
  }
})
canvas.addEventListener('pointerup', e => {
  if (!drag) return
  const wasMoved = drag.moved
  drag = null
  canvas.classList.remove('dragging')
  if (wasMoved) return
  const rect = canvas.getBoundingClientRect()
  const hit = pickNodeAt(e.clientX - rect.left, e.clientY - rect.top)
  if (!hit) return
  if (e.shiftKey) {
    $('#targetDomain').value = hit.domainId
    populateNodes($('#targetDomain'), $('#targetNode'), hit.id)
  } else {
    $('#curDomain').value = hit.domainId
    populateNodes($('#curDomain'), $('#curNode'), hit.id)
  }
  updateAll()
})
canvas.addEventListener('pointerleave', () => { $('#hoverTip').classList.add('hidden') })

$('#btnZoomIn').onclick = () => { cam.s = Math.min(baseFitScale * 10, cam.s * 1.35); drawMap() }
$('#btnZoomOut').onclick = () => { cam.s = Math.max(baseFitScale * 0.75, cam.s / 1.35); drawMap() }
$('#btnFitWorld').onclick = fitWorld
$('#btnFitRoute').onclick = fitRoute
$('#btnTallMap').onclick = () => {
  const tall = $('#mapStageWrap').classList.toggle('tall')
  $('#btnTallMap').textContent = tall ? '收起高度' : '展开大图'
  $('#btnTallMap').classList.toggle('on', tall)
  setTimeout(() => resizeCanvas(true), 220)
}
for (const id of ['#visNet', '#visBarriers', '#visNames']) $(id).onchange = drawMap
window.addEventListener('resize', () => resizeCanvas(true))

function updateAll(autoFocus = false) {
  const curId = $('#curNode').value
  const tgtId = $('#targetNode').value
  const realm = $('#realmSelect').value
  const l1Rad = Number($('#l1Radius').value)
  $('#l1RadVal').textContent = l1Rad + 'G（约 ' + formatDistance(l1Rad) + '）'

  const overrides = { nodes: {} }
  if ($('#optSimHidden').checked) {
    const near = tools.searchNodes({ nearNodeId: curId, limit: 3 }).items.find(x => x.id !== curId)
    if (near) overrides.nodes[near.id] = { hidden: true }
  }
  const activeQuests = ($('#optAttachQuest').checked && tgtId && tgtId !== curId)
    ? [{ title: '远行历练', targetNodeId: tgtId }]
    : []

  const res = vision.assembleContext({
    currentNodeId: curId,
    specificPlace: $('#specificPlace').value.trim(),
    realm,
    isInside: $('#optIsInside').checked,
    secretLayer: Number($('#secretLayer').value) || 0,
    recentChatText: $('#chatMention').value,
    dynamicRumors: $('#optDynRumors').checked ? SAMPLE_DYNAMIC_RUMORS : [],
    citedNodeIds: [...approvedCitedIds],
    activeQuests,
    travelTargetId: $('#optAttachTravel').checked ? tgtId : '',
    overrides,
    config: {
      l1RadiusG: l1Rad,
      l1MaxNodes: Number($('#l1Max').value) || 16,
      l2MaxNodes: Number($('#l2Max').value) || 15,
      l1IncludeLow: $('#optL1Low').checked,
      l2IncludeMid: $('#optL2Mid').checked
    }
  })
  lastCtxResult = res

  // 渲染软绿灯命中芯片（点击可模拟「DeepSeek 批准放行给 Gemini」）
  const sgHits = res.layers.softGreen || []
  const sgBox = $('#softGreenChips')
  if (sgHits.length) {
    sgBox.innerHTML = sgHits.map(h => {
      const canCite = graph.nodeById.has(h.id)
      const isCited = approvedCitedIds.has(h.id)
      return '<button type="button" class="btn ' + (isCited ? 'primary' : '') + '" data-cite="' + h.id + '" ' +
        (canCite ? 'title="点击切换：模拟 DeepSeek 是否将此节点公开层放行给 Gemini"' : 'disabled title="域/圈地/屏障索引（仅喂 DeepSeek）"') +
        ' style="padding:3px 8px;font-size:11.5px">' + (isCited ? '✓已放行 ' : '🟢 ') + h.name + '</button>'
    }).join('')
    $$('#softGreenChips [data-cite]').forEach(b => b.onclick = () => {
      const id = b.dataset.cite
      if (!graph.nodeById.has(id)) return
      if (approvedCitedIds.has(id)) approvedCitedIds.delete(id)
      else approvedCitedIds.add(id)
      updateAll(false)
    })
  } else {
    sgBox.innerHTML = '<span style="font-size:12px;color:var(--muted)">未命中远方软绿灯（仅空间蓝灯生效）</span>'
  }

  $('#pTotalBadge').textContent = res.planner.chars + ' 字 · 约 ' + res.planner.tokens + ' tokens'
  $('#wTotalBadge').textContent = res.writer.chars + ' 字 · 约 ' + res.writer.tokens + ' tokens'
  $('#pLayerStats').innerHTML =
    '<span class="pill ' + (res.meta.isCustomLore ? '' : 'gold') + '">' + (res.meta.isCustomLore ? '正式世界书' : '占位兜底') + '</span>' +
    '<span class="pill">灵气 ' + (res.meta.qi?.level ?? 1) + 'x·' + (res.meta.qi?.element || '均衡') + '</span>' +
    Object.entries(res.planner.byLayerTokens)
      .filter(([, v]) => v > 0).map(([k, v]) => '<span class="pill">' + k + ': ' + v + ' tok</span>').join('')
  $('#wLayerStats').innerHTML = Object.entries(res.writer.byLayerTokens)
    .filter(([, v]) => v > 0).map(([k, v]) => '<span class="pill gold">' + k + ': ' + v + ' tok</span>').join('') +
    (res.meta.hiddenFilteredForWriter ? '<span class="pill warn">已隔离隐蔽点: ' + res.meta.hiddenFilteredForWriter + ' 处</span>' : '') +
    (sgHits.length && !approvedCitedIds.size ? '<span class="pill">软绿灯已拦截(未直通正文): ' + sgHits.length + ' 条</span>' : '')
  $('#plannerOut').textContent = res.planner.text
  $('#writerOut').textContent = res.writer.text

  const tr = tools.queryTravel({ fromNodeId: curId, toNodeId: tgtId, realm })
  lastTravelResult = tr
  if (tr.ok) {
    $('#travelSummary').textContent = tr.summaryText
    $('#travelStats').innerHTML =
      '<span class="pill">方位：' + tr.straight.direction + '</span>' +
      '<span class="pill">直线：' + tr.straight.distanceText + '</span>' +
      '<span class="pill gold">飞遁：' + tr.straight.estimatedFlyText + '</span>' +
      (tr.straight.barriers?.length
        ? (tr.straight.canFly
            ? '<span class="pill gold">ℹ️ 地面屏障（可飞越）：' + tr.straight.barriers.map(b => b.name).join('、') + '</span>'
            : '<span class="pill warn">⛔ 屏障阻断（须绕行）：' + tr.straight.barriers.map(b => b.name).join('、') + '</span>')
        : '') +
      '<span class="pill ' + (tr.commercial.reachable ? '' : 'warn') + '">陆海/越野：' + (tr.commercial.legs?.length ? tr.commercial.distanceText + ' / ' + tr.commercial.estimatedText : '无陆路') + '</span>'

    $('#straightDetails').innerHTML =
      '<p><b>飞越大地域：</b>' + tr.straight.domains.map(d => d.code + '·' + d.name).join(' → ') + '</p>' +
      '<p><b>地面屏障判定：</b>' + (tr.straight.barriers?.length
        ? tr.straight.barriers.map(b => '<span class="pill ' + (tr.straight.canFly ? 'gold' : 'warn') + '">' + b.name + (tr.straight.canFly ? ' · 可直接飞越' : ' · 不可飞/陆路阻断') + '</span>').join(' ')
        : '无') + '</p>' +
      '<p><b>沿线险地/禁区：</b>' + (tr.straight.hazards.length ? tr.straight.hazards.map(h => '<span class="pill warn">' + h.domain + '·' + h.name + '</span>').join(' ') : '无显著禁区') + '</p>' +
      '<p><b>顺路可落脚要地：</b>' + (tr.straight.highWaypoints.length ? tr.straight.highWaypoints.map(w => w.domain + '·' + w.name + '(<span class="mono">' + w.id + '</span>)').join('、') : '无') + '</p>'

    if (tr.commercial.legs?.length) {
      $('#commercialDetails').innerHTML = tr.commercial.legs.map((l, i) =>
        '<div class="legItem ' + (l.restricted ? 'restricted' : l.isOverland ? 'overland' : '') + '">' +
        '<b>第 ' + (i + 1) + ' 段：' + l.fromName + ' → ' + l.toName + '</b> ' +
        (l.isOverland ? '<span class="pill gold">同陆越野穿行</span>' : '<span class="pill">' + l.modeTag + '</span>') + '<br/>' +
        (l.isOverland ? '沿实陆小径/荒野直抵（约 ' + formatDistance(l.lengthG) + '）' : '<span class="mono">' + l.routeId + '</span> ' + l.routeName + '（约 ' + formatDistance(l.lengthG) + '）') +
        (l.restricted ? ' <span class="pill warn">' + l.restrictionReason + '</span>' : '') +
        '</div>'
      ).join('') + (tr.commercial.seaGap
        ? '<div class="legItem restricted"><b>⚠️ 末段跨海：</b>抵 ' + tr.commercial.seaGap.embarkDomain + '·' + tr.commercial.seaGap.embarkNodeName + '(<span class="mono">' + tr.commercial.seaGap.embarkNodeId + '</span>) 后尚隔无航线海域约 ' + formatDistance(tr.commercial.seaGap.gapG) + '，须雇船或御空渡海。</div>'
        : '')
    } else if (tr.commercial.seaGap) {
      $('#commercialDetails').innerHTML = '<div class="legItem restricted"><b>⚠️ 无定期商船直达：</b>距目标尚隔海域约 ' + formatDistance(tr.commercial.seaGap.gapG) + '，可自 ' + tr.commercial.seaGap.embarkDomain + '·' + tr.commercial.seaGap.embarkNodeName + ' 雇船或御空渡海。</div>'
    } else {
      $('#commercialDetails').innerHTML = '<p style="color:var(--muted)">起终点位于同一位置。</p>'
    }
  }
  if (autoFocus) fitRoute()
  else drawMap()
}

$('#curDomain').onchange = () => { populateNodes($('#curDomain'), $('#curNode')); updateAll() }
$('#targetDomain').onchange = () => { populateNodes($('#targetDomain'), $('#targetNode')); updateAll() }
$('#realmSelect').onchange = () => {
  const p = getRealmProfile($('#realmSelect').value)
  $('#l1Radius').value = p.l1RadiusG
  $('#l2Max').value = p.l2MaxNodes
  updateAll()
}
for (const id of ['#curNode', '#targetNode', '#specificPlace', '#chatMention', '#secretLayer', '#optIsInside', '#optDynRumors', '#l1Radius', '#l1Max', '#l2Max', '#optL1Low', '#optL2Mid', '#optAttachQuest', '#optAttachTravel', '#optSimHidden']) {
  $(id).addEventListener('input', () => updateAll(false))
  $(id).addEventListener('change', () => updateAll(false))
}

$$('[data-preset]').forEach(btn => btn.onclick = () => {
  const pick = (q, dom) => tools.searchNodes({ query: q, domain: dom, limit: 1 }).items[0]
  let a, b, r = '炼气', place = '', inside = true, layer = 0, chat = ''
  if (btn.dataset.preset === 'pilot_tianxuan') {
    a = pick('天玄剑宗', '辰州'); b = pick('蓬莱仙宗', '旸洲'); r = '筑基'; place = '寒渊闭关洞'; inside = true; layer = 0
    chat = '师尊，听说极昼寒原有个天光之门，还有赤州绝行岭和千帆港那边什么情况？'
  }
  if (btn.dataset.preset === 'pilot_qianfan') {
    a = pick('千帆港', '辰州'); b = pick('临渊城', '临洲'); r = '炼气'; place = '断礁鬼市'; inside = true; layer = 0
    chat = '老板，北辰陨坑的陨铁怎么收？天玄剑宗那边最近风声紧不紧？'
  }
  if (btn.dataset.preset === 'pilot_tianguang') {
    a = pick('天光之门', '辰州'); b = pick('天玄剑宗', '辰州'); r = '金丹'; place = '碎云天街'; inside = true; layer = 2
    chat = '这第二层碎云天街的残星傀儡不好对付，不知道天玄剑宗有没有记载。'
  }
  if (btn.dataset.preset === 'barrier_detour') { a = pick('收帆驼坞', '赤州'); b = pick('凿湖埠', '梁州'); r = '炼气'; place = '驼坞客棚'; inside = false }
  if (btn.dataset.preset === 'songjin_penglai') { a = pick('松津城', '辰州'); b = pick('蓬莱仙宗', '旸洲'); r = '金丹'; place = '松津北码头'; inside = false }
  if (btn.dataset.preset === 'offroad_both') { a = pick('巨兽墓场', '辰州'); b = pick('扶桑神木', '旸洲'); r = '炼气'; place = '霜骨坡'; inside = false }
  if (btn.dataset.preset === 'fusang_shortcut') { a = pick('扶曜大社', '旸洲'); b = pick('东鞍巫寨', '泽州'); r = '炼气'; place = '大社石阶'; inside = false }
  if (btn.dataset.preset === 'tianxuan_fanzu') { a = pick('天玄剑宗', '辰州'); b = tools.searchNodes({ domain: '荒洲', limit: 20 }).items.find(x => (graph.adj.get(x.id)?.length || 0) === 0); r = '元婴'; place = '万剑坪'; inside = true }
  if (!a || !b) return
  approvedCitedIds.clear()
  $('#curDomain').value = a.domainId; populateNodes($('#curDomain'), $('#curNode'), a.id)
  $('#targetDomain').value = b.domainId; populateNodes($('#targetDomain'), $('#targetNode'), b.id)
  $('#realmSelect').value = r
  $('#l1Radius').value = getRealmProfile(r).l1RadiusG
  $('#specificPlace').value = place
  $('#optIsInside').checked = inside
  $('#secretLayer').value = String(layer)
  if (chat !== '') $('#chatMention').value = chat
  updateAll(true)
})

$$('#tabBar button').forEach(btn => btn.onclick = () => {
  $$('#tabBar button').forEach(b => b.classList.toggle('on', b === btn))
  for (const name of ['vision', 'travel', 'tools']) $('#pane-' + name).classList.toggle('hidden', name !== btn.dataset.tab)
})

function runSearch() {
  const res = tools.searchNodes({ query: $('#sQuery').value, domain: $('#sDomain').value, tier: $('#sTier').value, nearNodeId: $('#curNode').value, limit: 20 })
  $('#sCount').textContent = '共匹配 ' + res.total + ' 处节点（显示前 ' + res.items.length + ' 条）'
  $('#sBody').innerHTML = res.items.map(it =>
    '<tr><td class="mono">' + it.id + '</td><td><b>' + it.name + '</b></td><td>' + it.domain + '</td><td>' + it.type + ' / ' + it.tier + '</td><td>' + (it.direction ? it.direction + it.distanceText : '-') + '</td><td>' + it.summary + '</td></tr>'
  ).join('')
}
$('#sRun').onclick = runSearch; $('#sQuery').oninput = runSearch; $('#sDomain').onchange = runSearch; $('#sTier').onchange = runSearch

function runValidate() {
  $('#vOut').textContent = JSON.stringify(tools.validateLocationUpdate({
    nodeId: $('#vNode').value, domain: $('#vDomain').value, specificPlace: $('#vPlace').value
  }), null, 2)
}
$('#vRun').onclick = runValidate
$('#vCase1').onclick = () => { $('#vNode').value = 'loc_fj_04_001'; $('#vDomain').value = '03 · 锦州'; $('#vPlace').value = '天玄剑宗 · 试剑坪'; runValidate() }
$('#vCase2').onclick = () => { $('#vNode').value = '临渊城'; $('#vDomain').value = ''; $('#vPlace').value = '临渊城 · 流金坊'; runValidate() }
$('#vCase3').onclick = () => { $('#vNode').value = 'loc_fj_99_不存在'; $('#vDomain').value = '辰州'; $('#vPlace').value = '某假村落'; runValidate() }

resizeCanvas(false)
updateAll(false)
runSearch()
runValidate()
</script>
</body>
</html>
`

fs.writeFileSync('doc/变量/地图视野与寻路预览.html', html, 'utf8')
console.log('Built doc/变量/地图视野与寻路预览.html (' + Math.round(html.length / 1024) + ' KB)')
