# R9 问名后指代本人

从 R8 运行提交 `110f79837c27ef2a5c34a2ff7126f8f0075c5d28` 独立修复。原始轨迹在 `bb8de349b822a399baa5cd5868d03952304de722` 的 `extension/qa-story-r8/reveal.json`。[本地样本](reveal.json)只保留合成输入、正文、工具批次、请求摘要及原来的拒绝结果。[回放](replay.mjs)逐项与原提交比较，复用 `45cefd6af019452a65d02a52e9d583244127f05f` 的模拟宿主与文件观察器。复跑需要本地有上述 Git 对象。

## 原因和修改

旧楼已见过蒙面女医，本轮只有一名重逢角色。作者简报已包含本名。实际正文先说“正是上回在药铺避雨时见过的那位女医”，玩家向她拱手问名，她闻言开口，音色描写后紧接“白秋禾。”。提问句没有“问”字，旧短答路径未启动。只改为显式问句仍缺少说话人证据。

- [身份范围](../cultivation-remake/src/identity.mjs)从玩家允许本人通名的意愿、旧档称呼与人物 ID、起点和楼末名单、交接引用、当拍事实及可见范围提取唯一候选。场末可以离开，不拿场末缺席反推没有交谈。此候选仅供核验，不会直接公开本名。
- [本人证据](../../prototype/npc/evidence.mjs)核对前句已知称呼、当面向同一人询名、紧接的开口动作与答词。问答双方的代词需要一致。先确认说话人，再比对本名与原文偏移，不能追认前句已泄露的姓名。声线不能单独证明发言人。旧的显式问答路径仍保留。
- [回合会话](../cultivation-remake/src/slice-session.mjs)和[人物结算](../../prototype/npc/turn.mjs)让预览、本地核验与正式提交使用相同候选条件。候选在当前会话内部计算，不向模型增加字段，不改存档格式。没有放宽匿名保护、修改提示词或增加玩家操作。

## 验证

原始四组工具请求和第五次作者响应均来自 A 组历史记录，作者请求 SHA-256 为 `d09a84d4a35852bcf24542b3cb5ea7960601a85a356d63437357c787def0b666`。R8 在结算调用前返回 `PAUSED_HARD_CONFLICT`，磁盘只有待核记录，没有正式快照或本名。原实测没有第六次模型返回，本轮所有后续结算均为固定响应。以下结果只说明程序行为。

| 检查 | 结果 |
| --- | --- |
| 原文及三种合法对照 | 4 次均提交。冷读前楼仍为蒙面女医，当前楼、名册、重逢面板均为白秋禾，只有一个 ID 并保留旧称。下一楼可继续，改选匿名兄弟不公开 |
| 14 种错误正文 | 全部在本地核验暂停，无结算请求，未写入正式档。包含抢答、代读、玩家自报、第三人、错问、主体切换、无先行词、提前泄名等 |
| [身份专项](../identity-r9.test.mjs) | 另测不同名字、性别、第一人称、换行、多人、规划授权、可见范围及错误归属。连同原身份测试共 57/57。旧 R8 回放保留七次原响应及既有匿名断言 |
| 完整离线 | 原 2339 项加新增 5 项，共 2344/2344。试阅另计 8/8，原型镜像 152 项一致，文档检查无问题 |

## 仍需单独处理的离场问题

原文末尾写“白秋禾微微颔首，算作应下，随后便错身而过，踩着石道上的积雪继续往前走去。”下一句再写玩家走向另一头，两人分别隐入风雪。三次对照的实际结果如下。

1. 固定提交仅含 `verdict: OK` 时，身份能够落档，名册仍将女医列为在场，和文末分别有偏差。
2. 对同一篇正文明确提交离场并引用上述原句，现有[在场校验](../../prototype/npc/absence.mjs)返回引文缺实际离场动作。连续提交相同故障回包得到 `PAUSED_VALIDATION_FAILED`，没有正式落档。此为单独的固定提议探针，原模型未实际进入结算。
3. 仅将离开动作改成“白秋禾转身离开了。”并如实补录，身份和离场都能提交，重读时人物不在场。

建议另按原文复核 `presenceEvidence` 和 `finalDepartures`。需要区分短暂擦身、仍在同行、相背走远、随后折返及多人的场景。此分支没有改动出入场判定，也没有把上述偏差记为通过。缺少明确先行词、多人无法唯一确定、第三人称旁白仅直呼玩家名等结构，仍不靠猜测放行。

## 复跑

在 Remake 根目录执行。基线开关从 Git 只读装入冻结的四个产品模块，不改工作树。测试使用固定回包、模拟宿主与临时合成文件，未启动真实酒馆，未请求模型，费用及预留均为零。

```powershell
node extension/qa-rc-identity-r9/replay.mjs --expect-baseline
node extension/qa-rc-identity-r9/replay.mjs
node extension/qa-rc-identity-r8/replay.mjs
node --test extension/identity-r9.test.mjs extension/identity-r8.test.mjs extension/identity-r7.test.mjs extension/identity.test.mjs
node .agents/skills/remake-integration/scripts/check-mirrors.mjs
node .agents/skills/remake-integration/scripts/check-docs.mjs
node extension/art/控制面板/生成底稿.mjs
node --test "extension/art/控制面板/试阅.test.mjs"
node --test --test-concurrency=2 "extension/art/**/*.test.mjs" "extension/*.test.mjs" "extension/qa-live/*.test.mjs" "prototype/**/*.test.mjs"
```
