# R9 问名后指代本人及玩家自报归属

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
| [身份专项](../identity-r9.test.mjs) | 另测不同名字、性别、第一人称、换行、多人、规划授权、可见范围及错误归属。第一检查点连同原身份测试共 57/57。补入听者归属、隐名和旧称对照后共 120/120。旧 R8 回放保留七次原响应及既有匿名断言 |
| 完整离线 | 原 2339 项加先行词 5 项、发话人 3 项，共 2347/2347。试阅另计 8/8，原型镜像 152 项一致，文档检查无问题 |

## 玩家自报与 NPC 称呼错写

[四楼复跑](share.mjs)使用 A 组 `2ec21253a5dc92d6a86df26121d3f5cc08f9201d` 的 `extension/qa-story-r8/{field,follow,share,check,evidence}.json`。固定播放原始输入、规划和核验参数、正文，未补造通过回包。首楼有一次未保存原字串的损坏 JSON，沿用 A 组离线复现方式注入 `{`，保留原模型随后的正确重提。仅观察器跳过解析坏参数，产品仍实际处理。四楼共 23 次固定响应。

- 正文写“我转过脸，对身旁的许砚说道：‘我叫柳南枝。下雨天总来这里避雨，有劳照应。’”。核验只提交主角报出姓名、许砚听到但未报姓名的记忆。旧 [publicIntroductions](../../prototype/npc/evidence.mjs) 只找本句唯一有姓名的 NPC，把受话人当成自报者，直接改写 `npc信息.称呼`，人物志、在场名单及下一楼作者简报都受影响。
- 当前在姓名写入之前核对主语和受话人，分开发言段，给预览与正式提交提供同一份玩家姓名及校录称呼。不能用玩家真名、化名更新被点名的听者，也不把 NPC 向玩家自报的正常外号当成玩家发言。无新字段、提示或清档处理。未给旧错档做猜测性改名。
- 每楼重新读取模拟宿主写出的 JSON，核对 ID `npc_new_05b85b951e385dd3`、主角、NPC 称呼、人物志、名单、好感、原消息与候选摘要，最终再回看前楼。实际记忆摘要和知情人列表与原核验一致。

| 第几楼 | 固定回包 | R8 人物志和名册 | R9 人物志和名册 | 好感度 |
| --- | --- | --- | --- | --- |
| 避雨 | 6 | 许砚 | 许砚 | 20 |
| 确认未报姓名 | 5 | 许砚 | 许砚 | 21 |
| 玩家自报 | 6 | 柳南枝 | 许砚 | 21 |
| 再次问名 | 6 | 柳南枝 | 许砚 | 23 |

R8 四次正文请求的 SHA-256 均与原始记录相同。R9 前三次完全相同，第四次从 `62f75ae329bc65e862b341a72020eef132965e7ad3589864d58357477086eb78` 改为 `ce5d9a47ddfa1f95c7cfd57f5c03dd5370649c6ceac9332082b1d95835e79c3f`。差异只在“主角与许砚的共同经历”“许砚此前公开资料”两处抬头。脚本在比较副本中只还原这两处，再与旧请求完整摘要比对。没有购买新的模型响应，不据此推断模型下一轮自然发挥。

原四条短句分别覆盖玩家报本名、玩家用化名、省略听者、许砚自称小砚。另从第二楼分别固定模拟玩家化名、向多位听者自报、NPC 报外号及连续互报，4/4 正确提交并从文件读回，前楼称呼不变。另以改名玩家、雪谷旧档、同时向多人发言、连续换人、旧称、匿名听者及正常别名做正反对照。复杂倒装或无法确认发言者时保留原称呼，未公开本名仍需原有身份核验。

## 楼末离场补充

### 原身份提交 `a273cefa5c69609f994460c7fd8bf42438e2bc37` 的固定探针

原文末尾写“白秋禾微微颔首，算作应下，随后便错身而过，踩着石道上的积雪继续往前走去。”下一句再写玩家走向另一头，两人分别隐入风雪。三次对照的实际结果如下。

1. 固定提交仅含 `verdict: OK` 时，身份能够落档，名册仍将女医列为在场，和文末分别有偏差。
2. 对同一篇正文明确提交离场并引用上述原句，当时的[在场校验](../../prototype/npc/absence.mjs)返回引文缺实际离场动作。连续提交相同故障回包得到 `PAUSED_VALIDATION_FAILED`，没有正式落档。此为单独的固定提议探针，原模型未实际进入结算。
3. 仅将离开动作改成“白秋禾转身离开了。”并如实补录，身份和离场都能提交，重读时人物不在场。

### 本次离场修复与验证

- [在场核对](../../prototype/npc/absence.mjs)从同一处原文确认暂时离开听觉范围、退让和折返。截短引文不能把临时走远变成离场，也不能拿折返前的离开当作楼末事实。再次独自离开可以另报。只有明确与玩家分道，或本人擦身后再往前走且玩家紧接着走向另一头，才新增必须核对离场的证据。仅擦身、假设、第三人分开、转述和方向不明都不作此推定。
- [女医原文](replay.mjs)沿用原正文和原工具历史。R8 在身份核验处停止，`a273cef` 的两个偏差均能复现。新代码对固定 `OK` 漏报先返回原句提示，第二次固定补录提交。首次给足本人原句时一次提交。冷读保留本名与旧称并确认本人离场。下一楼用重逢面板确认同一 ID 正常归队，前楼和未公开的候选保持独立。明确转身离开的原对照仍一次通过。这里的结算提议均为离线构造，尚无新自然模型结果。
- [私语复跑](presence.mjs)取 `2ec21253a5dc92d6a86df26121d3f5cc08f9201d` 的 `whisper.json` 实际正文、末次规划、原在场 ID 及三次提议中的出入场部分。以原句和“沈青舟趁着厉无常走远”的具名变体分别核对，旧代码均错误催补，修复后均保留两名 NPC。四份截短或错报离场的引文均被拒绝。只换成“走到前头”的对照仍在场。
- [离场专项](../absence-r9.test.mjs)新增 5 项，连同原有离场、行动范围和可见性对照共 70/70。全库 2352/2352，控制面板试阅 8/8，镜像 152 项一致。没有更改已验收的身份实现。
- 此提交没有叠加私语修复，未在此分支对跨模块记忆作通过声明。整合时由 C 组运行 `extension/qa-rc-private-speech-r9/replay.mjs` 的 `--integrated` 模式，另验说话人、接收者和下一楼权限。

## 复跑

在 Remake 根目录执行。基线开关从 Git 只读装入冻结的产品模块。`--before-presence` 仅回读身份修复时的出入场模块，不改工作树。测试使用固定回包、模拟宿主与临时合成文件，未启动真实酒馆，未请求模型，费用及预留均为零。

```powershell
node extension/qa-rc-identity-r9/share.mjs --expect-baseline
node extension/qa-rc-identity-r9/share.mjs
node extension/qa-rc-identity-r9/presence.mjs --before-presence
node extension/qa-rc-identity-r9/presence.mjs
node extension/qa-rc-identity-r9/replay.mjs --expect-baseline
node extension/qa-rc-identity-r9/replay.mjs --before-presence
node --test extension/absence-r9.test.mjs extension/absence.test.mjs extension/action-scope.test.mjs extension/visibility-r5.test.mjs
node extension/qa-rc-identity-r9/replay.mjs
node extension/qa-rc-identity-r8/replay.mjs
node --test extension/identity-r9.test.mjs extension/identity-r8.test.mjs extension/identity-r7.test.mjs extension/identity.test.mjs extension/visibility-r4.test.mjs extension/visibility-r5.test.mjs extension/person-alias.test.mjs extension/person-evidence.test.mjs
node .agents/skills/remake-integration/scripts/check-mirrors.mjs
node .agents/skills/remake-integration/scripts/check-docs.mjs
node extension/art/控制面板/生成底稿.mjs
node --test "extension/art/控制面板/试阅.test.mjs"
node --test --test-concurrency=2 "extension/art/**/*.test.mjs" "extension/*.test.mjs" "extension/qa-live/*.test.mjs" "prototype/**/*.test.mjs"
```

## R9 收尾的两条问答

从 `f9dc9cea843eb7d0fb6f6ffd065b053b0b3825fa` 分出。用 [dialogue.mjs](dialogue.mjs) 读取 `c46ed06501315c8445c73aa37488f42ced254cb3` 的脱敏记录和 `e0dba1f23659f89e2401f9c7053624104ed6e02f` 的两楼前情。仅离线模拟，零模型费用。旧记录中未保留的畸形参数沿用原 QA 的坏 JSON 占位，原模型自行重提的有效参数逐项回放。share、nickname、alias 和 reveal 的作者请求摘要分别与原始实测一致。

- 玩家自报后，许砚仍为许砚。两条后续从该楼分别出发。介绍熟人叫法保留原称，明确自报并请求改称的原句在冻结版写对记忆但没改称。修复后按玩家同意的发话、计划中的对象、问话与连续动作、答语及引号后的发言提示确认同一人。原核验回包直接提交，冷读人物志和名册为小砚，原人物 ID、知情者和前楼保留。
- 蒙面女医原始正文在冻结版被本地拒绝，只有待核。现在将注视动作的对象限定为刚刚发问的玩家，仍须本人明确开口。原模型当时没有进入结算，成功读回用一次固定 OK，原楼继续匿名。没有改动提示词、模型接口、存档字段或玩家流程。
- 原例反面检查包含说话人换成玩家、他人抢答、不同听者、多人、未授权和提前泄名。复杂倒装和语义不明确的句子不靠姓名倒推人选。若未识别，可把本人称呼及发言动作写在引号前。只做两例对照、既有身份相关 120 项及历史身份回放，本次未跑全库和真酒馆。

```powershell
node extension/qa-rc-identity-r9/dialogue.mjs --frozen-r9
node extension/qa-rc-identity-r9/dialogue.mjs
```
