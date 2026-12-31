# 美术与试阅

[文档总入口](../README.md) · [美术源目录](../../extension/art/) · [扩展 UI](../../extension/cultivation-remake/ui/README.md) · [正文接入状态](../变量/正文面板与MVU取数索引.md)

`doc/美术` 只收说明、取景依据与原始提示词。新画、组件、页面、样例、导出和测试放在 `extension/art/<面板名>/`，多处共用的绘制逻辑先查[共用](../../extension/art/共用/)。图标、日夜模式和正式宿主界面查扩展 UI。不要在交付目录复制整个试阅工程。

## 改了什么，接着查哪里

| 目标 | 维护源与消费方 | 核对 |
| --- | --- | --- |
| 首楼、开局和头像 | [月下问道](月下问道.md)、[九族主角](九族主角.md)、[开局十景](开局十景.md)、[开局试选](开局试选.md) → [开局清单](../../extension/cultivation-remake/ui/opening/paintings.mjs) | 正式选图、裁切、文件扩展名与[开局导出](../../extension/art/月下问道/导出预览.mjs)一起查。入口卡面取 `painting.jade` |
| 地图与故乡 | [图籍读取](../../extension/art/月下问道/atlas-data.mjs) → [打包](../../extension/pack-tt.mjs) | 合卷、州界、地志和故乡风物从[地图工程](../../map/README.md)与世界书读取，开局展示另查正式页面 |
| 正文组件 | [提取脚本](../../extension/build-prose.mjs)列出具体 JS、CSS、HTML 片段 → [生成库](../../extension/cultivation-remake/ui/prose/library.mjs) | 改抽取源后运行 `node extension/build-prose.mjs`，再加 `--check` 验证。样例与整页操作台不随组件交付 |
| 正文插画 | [正文画稿](正文画稿.md) → [正文清单](../../extension/cultivation-remake/ui/prose/media.mjs) | 图名与样式中的键一致，按清单打包。未列入清单的原画可能仍供离线预览 |
| 独立试阅 | 下表打开原页，状态与校录查[显示规划](../变量/MVU显示与排版规划.md) | 试阅能显示的字段还需核对实际当楼回执。资源迁移同时查导出器、测试和本地预览回退路径 |

## 试阅入口

[合并总览](../../extension/art/index.html) · [控制面板第五版](控制面板/README.md) · [异常反馈设计](控制面板/异常反馈方案.md)。[总览生成脚本](../../extension/art/总览/生成试阅.mjs)与[控制面板底稿](../../extension/art/控制面板/生成底稿.mjs)的运行顺序见[换机步骤](../../README.md#新设备怎么核对)。

| 分组 | 页面 |
| --- | --- |
| 开局与旧选样 | [月下问道](../../extension/art/月下问道/index.html) · [朱砂开局](../../extension/art/朱砂开局/界面.html) · [玉阙开局](../../extension/art/玉阙开局/界面.html) · [雪谷三式](../../extension/art/雪谷三式/index.html) |
| 角色、图标与状态 | [山河人物志](../../extension/art/山河人物志/index.html) · [人物卷](../../extension/art/人物卷/index.html) · [五行图鉴](../../extension/art/五行图鉴/index.html) · [出战配置](../../extension/art/出战配置/index.html) · [生产加工](../../extension/art/生产加工/index.html) |
| 游戏教程 | [教程宝典](../../extension/art/游戏教程宝典/index.html) · [正文事件与维护](../../extension/cultivation-remake/ui/README.md#教程宝典) |
| 正文与楼层 | [正文诸卷](../../extension/art/正文诸卷/index.html) · [楼首时地](../../extension/art/楼首时地/index.html) · [场景切换](../../extension/art/场景切换/index.html) · [坊间传闻](../../extension/art/坊间传闻/index.html) · [楼末合卷](../../extension/art/楼末合卷/index.html) · [楼末落点](../../extension/art/楼末落点/index.html) · [轮回](../../extension/art/轮回/index.html) |
| 人物、战斗与委托 | [人物初见](../../extension/art/人物初见/index.html) · [人物登场](../../extension/art/人物登场/index.html) · [人物登场·随身](../../extension/art/人物登场/随身.html) · [灵兽初遇](../../extension/art/灵兽初遇/index.html) · [遭遇妖兽](../../extension/art/遭遇妖兽/index.html) · [交锋战报](../../extension/art/交锋战报/index.html) · [非战斗判定](../../extension/art/非战斗判定/index.html) · [历练委托](../../extension/art/历练委托/index.html) |
| 修行与伙伴 | [修为变化](../../extension/art/修为变化/index.html) · [散功重修](../../extension/art/散功重修/index.html) · [体质变更](../../extension/art/体质变更/index.html) · [洗髓丹](../../extension/art/洗髓丹/index.html) · [典籍参悟](../../extension/art/典籍参悟/index.html) · [研习技艺](../../extension/art/研习技艺/index.html) · [抄录拓印](../../extension/art/抄录拓印/index.html) · [伙伴进化](../../extension/art/伙伴进化/index.html) · [传授灵兽](../../extension/art/传授灵兽/index.html) · [灵兽化形](../../extension/art/灵兽化形/index.html) · [器灵](../../extension/art/器灵/index.html) |
| 行囊与交割 | [物品展示](../../extension/art/物品展示/index.html) · [战外使用](../../extension/art/战外使用/index.html) · [快捷维修](../../extension/art/快捷维修/index.html) · [物品变动](../../extension/art/物品变动/index.html) · [资产变动](../../extension/art/资产变动/index.html) |

## 取样与回写

[人物登场取样](../../extension/art/人物登场/取样.mjs)和[散功重修取样](../../extension/art/散功重修/取样.mjs)读取[编号与 JSON 示例](../变量/正文面板与MVU取数索引.md)，再生成各自的 `样例.js`。修改标题、编号、示例或目录时要复跑对应取样脚本。只核对迁移时可在库外副本生成并对比，保留工作树中的手工样例。

## 离线核对

在仓库根目录运行。需要检查最终包时再执行最后一行，输出选库外新目录。不会安装或更新酒馆中的插件。

```powershell
node extension/build-prose.mjs --check
node --test --test-concurrency=4 "extension/art/**/*.test.mjs" "extension/*.test.mjs"
node extension/pack-tt.mjs (Join-Path $env:TEMP ("Remake-" + [guid]::NewGuid()))
```
