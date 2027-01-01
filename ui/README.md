# 本格修仙界面

## 行动栏与正文阅读

[宿主入口](../src/ui.mjs)只给已绑定的单人卡显示聊天顶部状态与输入框上方的行动栏。创建人物后隐藏自定义开局。人物志、当前局与恢复、诊断日志从控制面板访问。[阅读工具](reader/index.mjs)的「教程宝典」向当前 `document` 派发一次 `CustomEvent('remake:open-tutorial')`，由教程模块监听。

顶部按 Agent 规划、正文生成、Agent 结算显示进度和恢复操作。开局已存时保留末楼设定，配置好模型后从原行动补回复。同一页面的「重试正文」沿用原规划会话与工具回执。已有残文、聊天或候选已变、父楼或授权核对失败时，不显示续写重试。结算依照本地草稿恢复，已核验时只核对回执或补存。写入后失去确认时，重新打开原聊天再核对。[固定回包测试](../../memory.test.mjs)覆盖扣款、时间、历史与陈旧按钮。

绑定的单人聊天通过 `#chat[data-remake-reader]` 读取[正文样式](reader/reader.css)。保留酒馆生成的正文节点，流式替换、切候选和滚回旧楼自然继承样式。系统消息、编辑框与开局封面除外。旧卡的 `<now_plot>` 只作为显示参考，新卡无须补标签或另加正则。面板仍由当楼回执挂载。字体与字号只保存在浏览器的 `cultivation-remake.reading`，默认宋体 17 px，可选 11 至 24 px。日夜共用下文的 RemakeTheme。

展开「快速回复」时才加载[回复组件](reader/replies.mjs)和[旧卡 v6 预设](reader/phrases.mjs)。角色取末楼所选候选中的主角和人物志公开称呼，切聊天清空选角。四类内置预设共 644 条，均按原顺序展示。此处不读写私密人物档案，`allowNsfw` 只用于保护标记为私密的自定义条目及其编辑、导出。点选仅追加到 `#send_textarea` 并触发一次 `input`，发送仍由玩家操作。自定义条目存在本机 `cultivation-remake.quick-replies.v1`，可手动导入旧卡导出的 JSON，同名不同内容并存，不自动读取旧卡存储。

局部验收用 `node --test extension/reader-replies.test.mjs` 和 `node extension/reader-preview.mjs`。后者使用隔离的 Edge、模拟聊天和第 16 号打坐样例。追加 `--html` 可用 map 的 esbuild 导出 `.agents/remake-work/输入与正文/正文与快速回复.html`，供直接双击试阅。试阅页的快捷回复修改仅在本页有效，本格行动和教程入口只提示操作结果。

## 正文事件

[第二批范围](../../../doc/变量/正文面板与MVU取数索引.md#tt-正文第二批接入)的时地、历练、修行、伙伴与钱物回执见 [receipts.mjs](prose/receipts.mjs)。[selection.mjs](prose/selection.mjs)按展示引用和遗留原序号维护临时清单，只在确认时填写输入栏。当前分支只参与可用性判断，回看内容取自原楼。末尾连续的明确交割由合卷列账。

[第一批范围](../../../doc/变量/正文面板与MVU取数索引.md#tt-正文第一批接入)按当楼候选绘制。[present.mjs](prose/present.mjs)按类型和同类回执的明确标题分流。[volume.mjs](prose/volume.mjs)把落点、近况、传闻和轮回排入楼末合卷。原始标记、结算记录、候选和 MVU 不随翻页或折叠而修改。旧格式无法解析时仍可读取原卡。

共享画稿由 [media.mjs](prose/media.mjs)列出，随 `extension/pack-tt.mjs` 复制。每张面板使用独立的开放 Shadow DOM，同类组件共用样式表。日夜跟随 RemakeTheme，补图由 RemakeIcons 刷新。虚拟滚动回收前记住当前候选的开合和阅读位置，换候选后重置。

修改独立试阅的共用绘制组件、模板或样式后，从仓库根目录运行 `node extension/build-prose.mjs`，更新生成文件 `ui/prose/library.mjs`。该文件不含试阅数据。离线验收命令如下。

```sh
node extension/build-prose.mjs --check
node --test extension/prose.test.mjs extension/item-icons.test.mjs
node extension/check-prose-ui.mjs
node extension/check-prose-two.mjs
node extension/check-history-ui.mjs
```

后三项用本机 Edge 和仓库已有的 Playwright，网络请求仅从本机文件应答。`check-prose-ui.mjs` 和 `check-prose-two.mjs` 均可追加 `<已打包的扩展目录> [截图目录]` 检查安装文件和画稿。

## 教程宝典

正文工具栏在绑定卡上点击「教程宝典」时调用 `document.dispatchEvent(new CustomEvent('remake:open-tutorial'))`。事件无需载荷。[模块入口](tutorial/index.mjs)只注册监听，开卷时才创建独立弹窗。重复点击只保留一本。合卷释放弹窗内的监听并回到入口。日夜沿用 RemakeTheme，翻页和示例不读写回合、输入框或存档。

[书稿与翻页](tutorial/book.js)的 `volumes` 每卷先放两页指引，首卷左页自动生成卷目。其后成对拼入公式页。页码、卷目、索引由书稿生成，宽屏翻一对，窄屏翻一页。点「本卷公式」只查本卷，点「查公式」查全书。可搜标题、常用叫法、算式、步骤和算例。按回车跳到首个匹配项。按 Esc 先退出索引，再合卷。

[术语释义](tutorial/terms.js)与两种入口共用。日读用轻纹白纸，夜读用深色纸面，纸纹随翻页共用同一 CSS 底图。青色虚线标明可查词，每页最多五处，相同词只标一次。鼠标悬停或键盘聚焦可读注，点击、轻触或按回车可固定，再次激活、点空白或按 Esc 可收起。翻页与进入检索会清除浮注。

添加术语时写短释义，多义词用默认解释和对应书页标题区分（如装备、傀儡、典籍的完整度）。改标题时同步检查这些释义。标注只处理书稿的公式、步骤正文和算例。自动检查会核对书页原文、术语覆盖与两种入口的一致性。

| 章节 | 计算书稿 | 核对位置 |
| --- | --- | --- |
| 一、七、九、十 | [基础、战外、随行、远行和离场](tutorial/fundamentals.js) | `lib/growth`、`noncombat`、`companions`、`npc`、`quests` 和 `src/companion-actions.mjs` |
| 二至四 | [修炼、丹药和破境](tutorial/cultivation.js) | `lib/growth` 和 `lib/consumables` |
| 五、六 | [战斗与托管](tutorial/combat.js) | `lib/combat`，同时核对实际结算和托管预估 |
| 八 | [买卖与制造](tutorial/crafting.js) | `lib/economy`、`lib/crafting` 和 `lib/equipment` |

每篇写明 `title`、`formula`、`steps`、`example`，可用 `keywords` 补充常用检索词。示例为独立固定场景。规则变化时核对取整、上限、平分、失败或中断的结果，在[算例测试](../../tutorial-math.test.mjs)里直接用正式函数验证关键数字。勿在界面复制一套结算逻辑。新增公式书稿文件要同时注册到模块入口与[离线试阅](../../art/游戏教程宝典/index.html)，并更新两个检查脚本的导入。

改行动说明时核对 `src/planner-groups.mjs`、对应规则和 `extension/folio/` 的实际按钮，区分保存配置和填写草稿。插画复用正文与开局画稿，换图须同步离线试阅的源图对应表。

双击试阅页，点卷目跳转。可从页边、插画、正文、公式、算例或关键词起拖翻页，向左翻到下一页，向右翻回上一页。松手前可拖回或按 Esc 取消。书页文字禁用框选，关键词仍可悬停、点击和键盘查看，检索输入框仍可选字。触屏纵向滚动读长页。减弱动效模式只在松手后换页。下方按钮和左右键仍可翻页。

从仓库根目录运行 `node --test extension/tutorial-math.test.mjs` 核对书稿结构和代表性算例，再运行 `node extension/check-tutorial-ui.mjs` 用本地 Edge 逐页比对试阅版与正式监听模块，使用下文人物志相同的 Playwright 依赖。此检查用模拟入口发出事件，不启动酒馆。

## 日夜显示

开局、楼层状态栏、行动栏和正文面板共用 [theme.js](theme.js)。这是界面偏好，不写进聊天或 MVU，也不改变游戏中的时辰、天气和剧情。日夜图标表示下一次切换的目标。

### 接入新面板

普通正文面板直接继承 TT 页面上的 `data-remake-theme="light"` 或 `"dark"`。在扩展的 `style.css` 中可复用 `--remake-paper`、`--remake-ink`、`--remake-soft`、`--remake-gold`、`--remake-edge`、`--remake-wash`、`--remake-jade`、`--remake-red`、`--remake-violet`。规则限定在面板自身的类名下，切换时无需重建楼层或重新读档。

```css
.remake-example { background:var(--remake-paper); color:var(--remake-ink) }
[data-remake-theme=dark] .remake-example img { filter:brightness(.86) }
```

独立试阅页在 `extension/art/面板名/index.html` 的业务脚本前加载共享脚本。

```html
<script data-remake-preview src="../../../extension/cultivation-remake/ui/theme.js"></script>
```

扩展模块可用相对路径导入同一文件，例如 `ui/status/index.mjs` 内的 `import '../theme.js'`。需要同步图标、画布或 Shadow DOM 时，在界面入口订阅一次，销毁时调用返回的函数。使用已有的日夜样式名称即可。

```js
const unsubscribe = RemakeTheme.subscribe(dark => {
  panel.dataset.theme = dark ? 'night' : 'day'
  button.setAttribute('aria-pressed', String(dark))
})
button.onclick = RemakeTheme.toggle
```

- `RemakeTheme.dark` 是布尔值，`RemakeTheme.value` 为 `light` 或 `dark`。
- `subscribe(fn)` 会立即执行一次。已有初始化逻辑的页面可用 `onChange(fn)` 只接收后续更新。两者都返回取消订阅函数。
- 用户主动切换时调用 `toggle()` 或 `set('light' | 'dark')`。初始化与收取通知时只读取偏好，不回写。不要为每个历史楼单独订阅。
- 首次使用沿用旧开局选择，否则跟随系统。独立试阅在没有个人偏好时也可通过链接中的 `night` 或 `theme` 指定本页初始显示。手动选择后由共享脚本保存到 `cultivation-remake.theme`。
- TT 开局窗口通过 `frame.remakeOpening.theme` 与外层共用实例。相同来源的标签页经浏览器存储事件同步。TT 和外部浏览器的存储相互独立。单独双击本地 HTML 时，不同文件能否共享取决于浏览器的文件隔离规则。

## 五行彩绘

[五行图鉴](../../../extension/art/五行图鉴/index.html)可直接双击查看。相邻的开局、正文和楼层模块用 `import '../item-icons.mjs'` 一次加载彩绘与 [RemakeIcons](item-icons.js)。独立 HTML 按 [图鉴页](../../art/五行图鉴/index.html) 的顺序加载 `ui/icons/base.js`、`ui/icons/collection.js` 和 `ui/item-icons.js`，三者使用相同的 defer 设置。两个资产与战场遗留单页样例只内嵌所需的基础画心与绘图脚本。单独加载绘图脚本仍可显示旧 SVG。

```js
// def 是本次已经公开的物品定义，skill 是功法定义。返回的 img 是装饰图，文字和按钮名称由所在行提供。
RemakeIcons.icon(def, {kind:'装备', size:40})
RemakeIcons.icon(skill, {kind:'功法', size:36})
RemakeIcons.icon({名称:'阵法'}, {kind:'技艺', size:40})
RemakeIcons.icon(unit, {kind:'傀儡', size:42})
RemakeIcons.icon(null, {empty:true, type:'下装', size:36})
// 在楼层投影阶段只取小对象，展开后按需绘图。已有的 SVG image 节点可绑定同一个引用。
const art = RemakeIcons.ref(def, {kind:'物品'})
RemakeIcons.icon(art, {size:32})
RemakeIcons.bindImage(imageNode, art)
```

《山河人物志》的随行名册有自定义头像时，用 `RemakeIcons.icon(unit, {kind:'灵兽', portraitFrame:true})` 生成中心透明的方框，叠在方形取景上。傀儡传入对应类别。方框沿用当次五行和品阶，无头像的图标位照常使用原图标。立绘和单独的头像位缺图时用剪影。图像、取景和剪影由试阅页管理，图鉴只接收物件定义。

- 传递整件开局资材，或传类型、子类、形式、名称、五行、品质与五行精华。灵兽保留种族或成长原型。可用 `kind`、`type`、`name`、`element`、`rank` 指定当前显示字段。只读回执没有公开的属性保持留空，避免从未来楼层借值。
- 五行来自明确属性、成长五行或精华最大值。并列最高为混沌，缺失为中性。金、木、水、火、土、混沌依次用金黄、翠绿、湖蓝、朱红、赭石和紫色。画心与品质框分别存放。凡、黄、玄、地、天分别叠加素铜、赤铜、银蓝、鎏金和朱漆框。文字保留品级与五行。空槽单独用浅金和青灰。
- 分类中的物件、列表、已装备位置和详情都使用同一套纹样。操作按钮、导航、单位符号和整幅角色画保留原有表现。界面资源只在显示时生成，不随预设、聊天或 MVU 保存。

### 给新面板接图标

[十二门技艺纹章](../../../extension/art/五行图鉴/index.html#skills)按「技艺 + 名称」统一登记。用 `RemakeIcons.entries().filter(x=>x.kind==='技艺')` 列出十二门，按战斗类和生产类排列。同名功法仍传 `kind:'功法'`。研习回执没有五行和品阶时直接用默认墨青色，不把熟练度换算成物品品质。

列表或详情可以直接调用 `RemakeIcons.icon(def, {kind:'功法', size:36})`。需要先投影数据、稍后渲染时，用 `ref` 保留查图用的公开字段。面板无需维护名称对照表。

```js
const art = RemakeIcons.ref(unit, {kind:'灵兽', name:昵称})
// 可传给其他视图，或者在离线演示样本中序列化
const line = RemakeIcons.icon(art, {size:32})
const detail = RemakeIcons.icon(art, {size:80})
```

- `kind` 区分功法、灵兽、傀儡、装备、物品、典籍、配方等类别。“技能”与“功法”同类。名称相同的不同类别独立查找。
- 同类别内依次查显式 `key`、伙伴原型、名称。原型从 `成长.原型`、`原型` 或 `种族` 等公开字段读取，也可传入 `prototypeName`。灵兽和傀儡依据当楼原型选图，万魂幡与百鬼幡共用残幡，万魂幡魂群独立画鬼魂。未识别的伙伴按同类回退。装备按部位和子类选图，器具与火焰读生产特长。素材缺子类时按材料尾词辨形，无法判断时用通用草药图。空槽、十二艺纹章、自定义头像框和只有旧图案编号的样例沿用独立 SVG。
- `describe` 的 `id` 仅表示本次命中的图案。跨面板传 `ref` 或原始定义，避免固化图案编号、图片地址或 HTML。原有只含编号的样本仍能显示旧图，缺少名称与原型时无法匹配专属图。游戏存档无需迁移。

### 彩绘维护

146 个条目共用 145 款画心。134 款按五行、混沌、缺属性墨青取图。功法传本与配方跟随所载功法和产物，缺属性时保留墨青。杂物、灵石、技艺典籍、六种生产器具和两种生产火焰固定原色。`data-paint` 只供显示核查，不能用于保存或匹配游戏对象。

资源已随源码交付。仅在更换整套画稿时，以包含配色目录、成品、缺属性和品质框的原始成品包为输入，运行 `node extension/art/五行图鉴/生成彩绘.mjs <解压目录>`。转换依赖 map 的 @napi-rs/canvas，输出 144 像素 WebP 画心与 160 像素透明边框。更新后重建 prototype/inventory/preview 下 assets、loot 的两个单页以及本地试阅，运行 `node --test extension/item-icons.test.mjs`。正式打包直接复制 ui/icons，无需原始 PNG。

### 以后补一张图

在 [item-icons.js](item-icons.js) 的专属图区追加一次 `define`。使用现有图案名时可以直接分配，绘制新图时可参考文件里的“九尾天狐”。以下为两种写法示例。

```js
define('功法','飞雪穿云式','sword-rain')
define('灵兽','月照貂',(body,edge,gold,dark,hi)=>
  path(body,'M12 12L44 30H56L88 12 77 63 50 88 23 63Z',dark,2)+
  dual(path(edge,'M25 44L43 51 41 56Z'))+jewel(50,36,6,gold))
```

画稿使用 100 × 100 坐标，返回可信的 SVG 片段。五行填色、品阶边框和大小由共享库处理。不要把聊天正文或玩家题名拼进画稿。更新共享库后重新加载页面，五行图鉴的“更多图案”会列出新登记的专属图。已导出的离线单页和 TT 安装副本需要同步更新。

在已打开页面里试画时可用 `RemakeIcons.register(kind, name, art)`，参数与 `define` 相同，当前页面重载后试画失效。此操作会原地更新普通图片、楼层状态栏与同源开局窗口。自建开放式 Shadow DOM 的宿主可标记 `data-remake-icons`，也可调用 `RemakeIcons.refresh(root)`。用 `bindImage` 的 SVG 节点同步换图。自取 `src` 的画布在下次绘制时取新图。

运行 `node --test extension/item-icons.test.mjs` 检查跨面板引用、补图、回退、五行和品阶。

## 山河人物志

正式入口在 [status/index.mjs](status/index.mjs)。每个已展开的楼层使用独立文档，沿用当前窗口的 RemakeTheme 和 RemakeIcons，最多保持三处展开。换日夜不读档。旧楼可切换最新和本楼，始终只读。

[readSnapshot](status/read.mjs) 校验并解码当前选中的候选，[projectFolio](../src/folio.mjs) 只解析当局已经记录的人物和持有，界面不会载入试阅存档。开局画像可沿用聊天附件。换画和取景存入浏览器的 IndexedDB，按宿主提供的账号、角色卡、聊天和人物或伙伴标识隔离。未提供账号时受当前浏览器来源范围限制。图片与最近访问记录不进入 MVU。

版本管理决定该局采用的内容组合，世界书和共用定义提供初始资料。楼层校录只修改已实例化的当局记录。主角改名记录于该人物的「本局校录.称呼」，原姓名键保留以维持历史引用。装备、物品和功法的本局描述按持有编号保存，伙伴按类别与持有名保存。当前气血、灵气折算成资源损失，程序词条和计算上限只读。地点按公开节点核对，赶路中锁定时地。

下一轮由 [folio-context.mjs](../src/folio-context.mjs) 将当前分支的称呼和持有描述提供给规划、正文和结算。模型查询沿用原人物表键和持有编号，同名装备按实例区分。体质叙述沿用开局的「叙述效果」，兼容早期校录的「叙述词条」。校录文字不参与属性计算。

- 关注、校录、战外穿卸、功法配置和伙伴出战由 [host-tt.mjs](../src/host-tt.mjs) 提交至末楼所选的已结算候选。保存前核对聊天、候选、修订、正文和状态，写盘失败恢复原候选。战斗中只读配装和资料。旧档缺少「停用功法」时默认均可选，停用只影响托管，手动指令保留。
- 加点、调级与锁定、用物、读书、制造、喂养、授技、维修、联络及战斗指令只填入酒馆输入框。发送后由正常回合结算。编辑取消或撤销只丢弃未保存的表单内容。

正式楼层交互由 [folio](../../folio/) 维护，复用 [山河人物志试阅](../../art/山河人物志/index.html) 中的共用样式、纹印和状态组件。独立试阅和正式楼层的校录、战况、配置与调级接口各自演进。改共用部分须同时回归两端。用 [build-folio.mjs](../../build-folio.mjs) 生成交付副本 status/book/volume.js 和 volume.css，禁止手改生成物。

~~~powershell
node extension/build-folio.mjs
node extension/build-folio.mjs --check
node extension/build.mjs --check
node --test extension/folio.test.mjs extension/status.test.mjs extension/memory.test.mjs
node extension/check-folio.mjs
~~~

浏览器验收使用 Edge 和 playwright-core。可通过环境变量 REMAKE_PLAYWRIGHT 指定模块的文件 URL。设置 REMAKE_FOLIO_PACKAGE 为库外生成的 cultivation-remake 目录，可用同一测试核对安装包，页面只读取该目录的运行资源。

打包使用 [开局的安装说明](opening/README.md#tt-建档)。常规包包含人物志画稿、各卷图籍、地志，复用开局的卷底与州名。给打包命令追加 --full-map 可一并复制多级瓦片、潮海贴片和风物原图，约额外 900 MB。开发树直接引用地图原件。

人物志全图和[凡界舆图](../../../map/README.md)共用[云水留白](../../../map/云水/绘制.js)。[人物志绘图](../../art/山河人物志/绘图.js)负责全图和此地近景，正式楼层与试阅共用，近景不叠远海。两张低倍图随常规包放在 `ui/status/book/map/云水/`，随倍率淡出。只有完整地图包携带青潮与行卷瓦片。改图后同步执行上面的构建与验收，分别在常规和完整包检查全图、放大与地志搜索。
