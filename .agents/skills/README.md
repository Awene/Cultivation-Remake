# 本格修仙 · 项目技能

技能随仓库放在本目录。各目录的 `SKILL.md` 是入口，`agents/openai.yaml` 提供中文名称与调用示例。

| 任务 | 技能 | 用法 |
| --- | --- | --- |
| 新页面、改版、视觉打磨 | [frontend-design](frontend-design/SKILL.md) | 先定视觉主次、字阶和留白，再实现与试读。 |
| 交互与可用性验收 | [web-design-guidelines](web-design-guidelines/SKILL.md) | 按[本地规则](web-design-guidelines/references/command.md)核对改动文件，记录具体位置和复现条件。 |
| 凡界制图与查图 | [cultivation-region-map](cultivation-region-map/SKILL.md) | 按地图目录的说明操作。 |

## 开局页

在 `extension/cultivation-remake/ui/opening/` 比照相邻卷页。沿用「月下问道」的横竖构图、题签、纸色、朱印与原有字体回退。正文和数值要便于连续阅读。检查长人名、空列表、预算不足、未保存的改写、关闭弹窗和键盘焦点。在桌面和窄屏走一遍改动路径，涉及建档的内容从首楼读回验证。

## 上游快照

* [Anthropic · frontend-design](https://github.com/anthropics/skills/tree/719bc4d770751e89b8937629f83a2f87bcdef070/skills/frontend-design) 随附 [Apache 2.0](frontend-design/LICENSE.txt)。
* [Vercel Labs · web-design-guidelines](https://github.com/vercel-labs/agent-skills/tree/18e8440f8e9eebe072fe1617bf19af957e942a97/skills/web-design-guidelines) 的[仓库说明](https://github.com/vercel-labs/agent-skills/blob/18e8440f8e9eebe072fe1617bf19af957e942a97/README.md#license)声明 MIT。[规则快照](https://github.com/vercel-labs/web-interface-guidelines/tree/434b7f91364665f2f733b310ec54809bf8f37937)附[原许可](web-design-guidelines/references/LICENSE)，文件校验值见技能正文。

两个上游技能正文保持原样，项目约定放在这里和根目录 `AGENTS.md`。升级时对照上游提交复核差异，保留中文入口，更新来源链接并重新验证规则文件的 SHA-256。
