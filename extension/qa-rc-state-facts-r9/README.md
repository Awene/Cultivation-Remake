# R9 状态消退与问心蛊核对

修复分支 `remake/rc-state-facts-r9` 从 R8 运行提交 `110f79837c27ef2a5c34a2ff7126f8f0075c5d28` 直接建立。原 QA 证据与断言未改。

## 真实记录与复现实验的区别

- B 组 `4c3f43614610af0dd682463573de3788c5a0a548` 的 `extension/qa-gameplay-r8/natural.ndjson` 记录了实际 DeepSeek 选组、规划及到达的核验，写作使用本地固定正文。same 的第一个交接申请 60 秒，被退回且没有推进。第二次改为 0 秒，却把“沈青舟此前的凝神状态已散去。”等内容交给写作。**原回合没有把这条假事实写入正文或记忆。** 重载后仍有 8 层，状态摘要 `3f9a42330f93a8fc`。R8 错写只在离线实验中复现。正文注入不改变状态摘要，记忆注入后摘要为 `2cb8f1a8cd7cf52c`，下一轮可读到错误。
- 同一轨迹里的 change 已正确改投厉无常。原样回包还涉及越权知情和不逐字的引语。单独保留末次核验的第一条私密事件，才复现“原拟”误判。R8 原候选后来通过只重试核验恢复，详细数据见上述 QA 提交的 README。
- A 组 `e0dba1f23659f89e2401f9c7053624104ed6e02f` 的 `extension/qa-story-r8/gu.json` 记录了 6 次真实规划相关请求。第一份交接带非法 mvu，第二份写周砚“未拒绝命令”，在写作前被误拦。该例实际未调用 Gemini，也没有正式结契。修复前用 B 组模拟宿主和相同 6 份回包重现了这次拒绝。

## 接口和核验边界

1. 普通剧情计时被退回时，预测只放进 `试算`，包含申请秒数、预计经过秒数、变化及可能的中断原因。既有 `panelIds` 顺序、补等待参数、交接次数不变。没有增加常驻提示词或模型调用。
2. [状态核对](../cultivation-remake/src/status-claims.mjs)按人物 ID 对照已执行动作前后的状态池、名称、来源、显示名、正层数与实际结束记录。凭据仅存于本轮草稿，保留相关人物、状态显示名、必要的面板范围及同名歧义标记。没有新增长期人物字段。旧凭据缺少状态信息时不推断历史。交接节拍、新事实和锁定事实、停笔点、正文及事件增改的摘要、引语和附注共用核对。
3. 只拦截能确定主体和作用范围、与持续生效矛盾的明确消退断言。没有明示面板时要求整轮依据。不会从终值推定战斗内部过程，不核对所有层数变化、所有动词或任意代词。试算、往事、传闻、引语、预测、同名多来源及确实到期的对照均保留。多步中途变化仅按可定位面板检查。历史回顾和模糊指代仍有自然语言边界。
4. [意向切分](../cultivation-remake/src/action-intent.mjs)将旧意与明确改选分开，叙事可以承接同一问心蛊动作。玩家的提议不授权执行，实际施蛊对象继续与唯一回执核对。受蛊者是否抗命、是否丧失意识按各自谓语的肯否核对。前一个否定不保护后面的真实抗命。继续沿用当前人物归属和明确命令判断，不从对白推断复杂命令已被执行，不改变知情或姓名规则。

## 离线结果

Node 24.13.0，模拟宿主进入 `runFullTurn`，使用合成人物、小猫之神和已归档回包。[加载器](overlay.mjs)只在内存换入本分支六个源模块。复核 R8 regular 副本仍为 869 个文件，清单 SHA256 `40e3a90894f72b52be5f963e2c8b7b94c9a8ee3543bb1bb39c4951388bfa7c06`。合成档沿用测试夹具的开发版本绑定。没有重新构建正式包、启动真实 TT 或发起真实模型请求。

| 验证 | 观察到的结果 |
|---|---|
| [B 组回放](replay.mjs) 12/12 | 6 次正确提交，3 次规划退回，3 次硬冲突待核。原 same 在第二次交接退回，写作和保存均未发生。先纠正规划后分别注入错误正文、错误记忆，均只有一次草稿保存，没有候选提交。 |
| 零秒和真实等待 | 0 秒更正以及先退回错误状态再更正的摘要都是 `3f9a42330f93a8fc`，只有韩映雪结契，第二次施蛊仍被拒绝。原 command 的实际 60 秒等待正常结束凝神，摘要 `7b5a871d9d7d2a98`。给正文和记忆补写真实消退后也能正常回读。 |
| 旧意和最终对象 | 保留原 change 和单独核对引语的退回。隔离私密事件后“原拟”“本欲”都按厉无常提交，主角与厉可调用，韩不可调用。最终改写成韩则被拦截。成功例检查选中候选摘要、父链、历史、下一轮规划和逐人调用。 |
| [A 组回放](command.mjs) 3/3 | 使用同一开局、原玩家输入及分组回包，保留非法 mvu 的退回。“未拒绝命令”和“并未拒绝命令”均进入固定正文与固定 OK 核验，重载都只有周砚结契，摘要 `b554521fd89407e7`。改为“拒绝命令”则写作前退回，无保存。补齐部分不算真实续玩。 |
| R8 原断言 18/18 | 含 R6、R7 知情、工序时长与合法补正。没有改变炉工序换算规则，也没有验证新模型会自行纠正。 |
| 源码关联测试 | 53 个文件 957/957，含[新增六组测试](../status-claims.test.mjs)。首次精简检出缺 26 张画稿，按同一冻结提交补齐后重跑。静态依赖通过，原型镜像 152 项一致。按需检出索引引用的原件后，文档 60 份、2011 处链接与章节均通过。 |

## 费用

本分支零付费。R8 B 组费用已独立记录在 `4c3f436` 的 `usage.ndjson`，本轮只读复核。DeepSeek 共 35 次，输入 404728，缓存命中 374016，输出 9194，推理 0。按当时服务时段和返回用量推算 ¥0.07496832，未读取账户账单。保守计入 ¥0.971322，原 ¥5 上限余 ¥4.028678，无未核销预留。Gemini $0。A 组账本独立。

## 复跑

从本分支根目录执行。需本地已有上述 QA 对象和按 B 组 R8 的 README 准备的独立 regular 副本、夹具和对应 QA 工作树。下列命令只读历史证据。单测需要原仓库画稿。

```powershell
$area='F:/Cultivation-Remake-ReleaseQA'
$env:B8_LAB="$area/gameplay-r8-9a4d6df"
$env:REMAKE_B_PACK="$env:B8_LAB/regular"
$env:REMAKE_B_FIXTURES="$env:B8_LAB/f/extension/qa-gameplay"
$b8="$area/Cultivation-Remake-qa-gameplay-r8/extension/qa-gameplay-r8"
$qa='extension/qa-rc-state-facts-r9'
node "$b8/fees.mjs"
node "$qa/replay.mjs" "$b8"
node "$qa/command.mjs"
node --import "./$qa/overlay.mjs" extension/qa-rc-facts-r8/replay.mjs extension/qa-gameplay-r7
$suites=Get-ChildItem -LiteralPath 'extension' -Filter '*.test.mjs'| Where-Object Name -match '^(action-|battle|batch-|companion-|crafting|disclosure|event-|fact-|gameplay|gu-|history|identity|intent-|memory|milestones|plan-|planner-|production-|prose|quest|r4-|r5-|recovery|reincarnation|relic|scene|settlement|status|trade-|transfer-|turn-|visibility|writer)'| ForEach-Object FullName
node --test --test-concurrency=3 --test-reporter=spec @suites
node extension/build.mjs --check
node .agents/skills/remake-integration/scripts/check-mirrors.mjs
node .agents/skills/remake-integration/scripts/check-docs.mjs
```
