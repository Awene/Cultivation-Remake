# Cultivation-Remake

查找设计依据、编写或整理开发文档、做跨会话交接时，先按 [文档入口与写作规则](doc/README.md) 定位主题，只读相关段落。已有主题改原处，临时进度用协作板或本次回复。新增或迁移长期说明时同步登记并运行 `node .agents/skills/remake-integration/scripts/check-docs.mjs`。作者目录 `doc/进度/Awene/` 只在作者明确指定时更新。专项任务仍按下方入口处理。

开发或审查 Remake 功能、接通面板与游戏数据、改规则或存档、排查跨系统问题、接续其他会话时，先读 [remake-integration](.agents/skills/remake-integration/SKILL.md)。按本次行为核对维护源、写入和消费方，准备改共享接口前查看同一工作树的协作记录。没有自动发现技能的会话也直接读取此文件。纯视觉、制图和文案任务沿用下面的专项入口。跨系统任务同时遵守相关专项规范。

独立试阅、构建用画稿与正文组件源放在 `extension/art/`，对应说明、提取和打包入口查[美术与试阅](doc/美术/README.md)。新建或调整面板、页面及独立试阅时，先读 [frontend-design](.agents/skills/frontend-design/SKILL.md)，涉及图标时按其中的接入规范实现并验收。沿用所在界面的画稿、字阶、配色和交互习惯。验收时读 `.agents/skills/web-design-guidelines/SKILL.md` 及其 `references/command.md`，结合实际窗口检查日夜模式、键盘操作、窄屏和内容溢出。来源和项目用法见 `.agents/skills/README.md`。

日夜显示由 `extension/cultivation-remake/ui/theme.js` 的 `RemakeTheme` 统一管理。新增面板、状态栏和独立试阅页的接入示例见 `extension/cultivation-remake/ui/README.md`。普通楼层直接继承主题变量，日夜切换无需重读 MVU。

开局、楼层状态栏与独立试阅中的功法、物品、装备、随行和空槽共用 `extension/cultivation-remake/ui/item-icons.js`。新面板用 `RemakeIcons.icon` 传入原始定义或 `RemakeIcons.ref` 生成的引用，保留类别、名称、伙伴原型、五行和品质。补专属图只在共享库按类别与原型或名称登记一次。接法与[五行图鉴](extension/art/五行图鉴/index.html)见 [UI 说明](extension/cultivation-remake/ui/README.md)。图标不写进 MVU。

处理 `map` 的新绘、旧区重绘、精修、只读检查、验收或分享任务时，先读 `.agents/skills/cultivation-region-map/SKILL.md` 和地图目录下的 `README.md`。沿用凡界舆图的多级瓦片和多卷共图结构，以当前正式阅图页加载的图籍与图层为准。仅查图时保留现场，不重建或改写正式文件。可编辑工程优先采用作者最新的导出文件或本机草稿，保留设计坐标、批注和区域锁定。
