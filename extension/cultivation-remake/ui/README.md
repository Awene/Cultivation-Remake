# 本格修仙界面

## 日夜显示

开局、楼层状态栏、行动栏和正文面板共用 [theme.js](theme.js)。这是界面偏好，不写进聊天或 MVU，也不改变游戏中的时辰、天气和剧情。日夜图标表示下一次切换的目标。

### 接入新面板

普通正文面板直接继承 TT 页面上的 `data-remake-theme="light"` 或 `"dark"`。在扩展的 `style.css` 中可复用 `--remake-paper`、`--remake-ink`、`--remake-soft`、`--remake-gold`、`--remake-edge`、`--remake-wash`、`--remake-jade`、`--remake-red`、`--remake-violet`。规则限定在面板自身的类名下，切换时无需重建楼层或重新读档。

```css
.remake-example { background:var(--remake-paper); color:var(--remake-ink) }
[data-remake-theme=dark] .remake-example img { filter:brightness(.86) }
```

独立试阅页在 `doc/美术/面板名/index.html` 的业务脚本前加载共享脚本。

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

[五行图鉴](../../../doc/美术/五行图鉴/index.html)可直接双击查看。开局、楼层状态栏和面板试阅只维护一份 [item-icons.js](item-icons.js)。相邻模块用 `import '../item-icons.js'` 引入。独立页面在首次绘制前按 theme.js 的方式载入同一路径下的 item-icons.js。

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
- 五行来自明确属性、成长五行或精华最大值。并列最高为混沌，缺失为中性。金、木、水、火、土、混沌依次用金黄、翠绿、湖蓝、朱红、赭石和紫色。级别由凡至天逐步加入镶边、双弧、星砂、阵轮和翼饰。文字保留品级与五行。空槽单独用浅金和青灰。
- 分类中的物件、列表、已装备位置和详情都使用同一套纹样。操作按钮、导航、单位符号和整幅角色画保留原有表现。界面资源只在显示时生成，不随预设、聊天或 MVU 保存。

### 给新面板接图标

[十二门技艺纹章](../../../doc/美术/五行图鉴/index.html#skills)按「技艺 + 名称」统一登记。用 `RemakeIcons.entries().filter(x=>x.kind==='技艺')` 列出十二门，按战斗类和生产类排列。同名功法仍传 `kind:'功法'`。研习回执没有五行和品阶时直接用默认墨青色，不把熟练度换算成物品品质。

列表或详情可以直接调用 `RemakeIcons.icon(def, {kind:'功法', size:36})`。需要先投影数据、稍后渲染时，用 `ref` 保留查图用的公开字段。面板无需维护名称对照表。

```js
const art = RemakeIcons.ref(unit, {kind:'灵兽', name:昵称})
// 可传给其他视图，或者在离线演示样本中序列化
const line = RemakeIcons.icon(art, {size:32})
const detail = RemakeIcons.icon(art, {size:80})
```

- `kind` 区分功法、灵兽、傀儡、装备、物品、典籍、配方等类别。“技能”与“功法”同类。名称相同的不同类别独立查找。
- 同类别内依次查显式 `key`、伙伴原型、名称。原型从 `成长.原型`、`原型` 或 `种族` 等公开字段读取，也可传入 `prototypeName`。无专属图时按形制或类别回退，例如霜隼用飞禽，未识别的灵兽用白狐，傀儡用提线木偶。空槽始终单独绘制。
- `describe` 的 `id` 仅表示本次命中的图案。跨面板传 `ref` 或原始定义，避免固化图案编号、图片地址或 HTML。原有只含编号的样本仍能显示旧图，缺少名称与原型时无法匹配专属图。游戏存档无需迁移。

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
