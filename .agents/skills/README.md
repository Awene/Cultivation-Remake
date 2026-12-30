# 本格修仙 · 项目技能

技能随仓库放在本目录。各目录的 `SKILL.md` 是入口，`agents/openai.yaml` 提供中文名称与调用示例。

| 任务 | 技能 | 用法 |
| --- | --- | --- |
| 功能开发、跨系统联调、多会话接续 | [remake-integration](remake-integration/SKILL.md) | 先核对[并行范围和交接](remake-integration/references/多会话协作.md)，按[维护源和测试](remake-integration/references/接入与验收.md)追踪同一份数据。面板视觉和制图另按对应技能执行。 |
| 新面板、改版、视觉打磨、图标接入 | [frontend-design](frontend-design/SKILL.md) | 沿用项目画稿和交互习惯，按[图标接入规范](frontend-design/SKILL.md#本格修仙-remake-的图标接入)使用共享图鉴并验证补图。 |
| 交互与可用性验收 | [web-design-guidelines](web-design-guidelines/SKILL.md) | 按[本地规则](web-design-guidelines/references/command.md)核对改动文件，记录具体位置和复现条件。 |
| 凡界制图与查图 | [cultivation-region-map](cultivation-region-map/SKILL.md) | 按地图目录的说明操作。 |

## 开局页

在 `extension/cultivation-remake/ui/opening/` 比照相邻卷页。沿用「月下问道」的横竖构图、题签、纸色、朱印与原有字体回退。正文和数值要便于连续阅读。检查长人名、空列表、预算不足、未保存的改写、关闭弹窗和键盘焦点。在桌面和窄屏走一遍改动路径，涉及建档的内容从首楼读回验证。

## 上游快照

* [Anthropic · frontend-design](https://github.com/anthropics/skills/tree/719bc4d770751e89b8937629f83a2f87bcdef070/skills/frontend-design) 随附 [Apache 2.0](frontend-design/LICENSE.txt)。
* [Vercel Labs · web-design-guidelines](https://github.com/vercel-labs/agent-skills/tree/18e8440f8e9eebe072fe1617bf19af957e942a97/skills/web-design-guidelines) 的[仓库说明](https://github.com/vercel-labs/agent-skills/blob/18e8440f8e9eebe072fe1617bf19af957e942a97/README.md#license)声明 MIT。[规则快照](https://github.com/vercel-labs/web-interface-guidelines/tree/434b7f91364665f2f733b310ec54809bf8f37937)附[原许可](web-design-guidelines/references/LICENSE)，文件校验值见技能正文。

`frontend-design` 在上游正文前增加了本项目的图标接入规范，并使用本地技能描述。升级时保留该节、中文描述和调用示例，对照根目录 `AGENTS.md` 与 [UI 说明](../../extension/cultivation-remake/ui/README.md#五行彩绘)核对接口。`web-design-guidelines` 保留上游规则快照。更新上游版本时复核差异、来源链接及规则文件的 SHA-256。
