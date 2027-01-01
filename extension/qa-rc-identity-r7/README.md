# R7 短答通名与非战斗盗取授权

独立修复分支 `remake/rc-identity-r7`，父版本 `8bc2794958c1a7983da0ee02f8e5213830a42bca`。仅 Node 离线，Gemini $0、DeepSeek ¥0。实际规划、正文和工具参数沿用 R6 脱敏证据 `903f84f0e5416cedbdc1ed8de2038ba173dcb17e` 下的 `extension/qa-story-r6`，保留该提交和全部原断言。没有联网验证模型会不会自行补正，没有启动真实酒馆或接触玩家档。

## 两条原始失败及对照

- **重逢答名**　R6 原回放 `reveal-original` 停在 `PAUSED_HARD_CONFLICT`。对话中先问女医怎么称呼，回答只有“白秋禾。”，局部称呼“女医”也比旧称短。原判据只收明确自称等句式。R7 保留原输入、13 次规划工具回包和 Gemini 原文，原来没有发生的最后一次核验用固定 OK。实际重逢面板改成白秋禾，旧称蒙面女医保留，冷读与次轮均为同一 ID、一份档案。前楼和同父另一条未通名候选仍只显示蒙面女医。原轨迹中的远途移动不在本次修复范围。
- **隐身翻匾**　玩家要求把林弦脚边的空竹匾翻面。R6 规划调用 `noncombat_check(step=1,scene=盗取,actorName=谢云桥,targetName=林弦)`，面板写成盗取失败。该次未实际转移任何财物。R7 重放原选组和该批两项工具，退回原错误调用，原因为未确认盗取意图。实际模型请求构造器收到拒绝回执。未耗时、没有判定面板，草稿除导出时间外完全相同。此后固定补正为普通翻匾、现身、招呼，完成存储和冷读，资产和技艺未变。另测原步骤号可重提隐匿，魔戒按原规则成功，普通人面对相同的极难障碍失败。
- **合法盗取**　分开核对谁在做、在什么语境做、向谁取得。测试包含独立的第二项行动、同时声明两次、改口、取消、曾用称呼、同称呼冲突、只借阅、查看、替人转述、NPC 主动方和普通隐匿。[原灵宝数值对照](../relics.test.mjs)里主角盗取一项补上明确盗取指令，仍比较有无魔戒两份判定的全部结果。原来的单句“我借魔戒隐身。”作为[不授权盗取的反例](../identity-r7.test.mjs)保留。

## 合并接口与限制

- [人物证据](../../prototype/npc/evidence.mjs)与浏览器副本同步。`publicIntroductions` 接口未变，预览、姓名校验和正式提交共用同一个答名位置。先定位当面询名的对象与紧邻发言者，再比对该人的存档主键。只接受有明确说话证据的短答，不用报出的名字选择人、不创设新别名。引述、替人回答、插话、问别人的名字、保密约束和提前旁白继续保护。复杂跨段、省略说话提示或指代不清的场景可能仍需重写。
- [非战斗授权](../cultivation-remake/src/noncombat-intent.mjs)在 [turn-requirements](../cultivation-remake/src/turn-requirements.mjs) 的 `claims` 上增加 `authorize`，接入现有的工具执行前检查，复用行动分句、语气、人物 ID 与别名。只管主角主动盗取，正常 NPC 行动及隐匿改判维持原路。工具没有物品 ID，无法据此证明同一人物名下的具体物品获得授权，转移仍须走持有工具。自然口语存在未覆盖的缩略或隐喻。无新增工具、判定种类、存档字段或授权后的数值加成。
- [灵宝提示](../cultivation-remake/src/relic-actions.mjs)仅改 `ringRule`，58 字改为 63 字，说明隐身随意愿、能力常驻且不穿脱。原“摘戒现身”属于自由正文偏差，没有据此卸下物品或改存档。未改宿主、`disclosure`、`prose-visibility`、蛊、时长或生死模块。魔戒隐身原因及私语受众仍由其他分支处理，合并后需另验，不可用这两条回放代替。

## 验收与复跑

源码全量 2286/2286，控制面板底稿另 8/8，无跳过。新专项 35 项。tt 874 个文件、regular 853 个、full 6248 个。各包关键专项 329/329，无跳过。三份离线回放结果逐字节一致。[包清单](packages.json)核对独立分支的实际模块、原型、发行标识和全文件摘要。三包各自运行 [R6 回放及固定补正](replay.mjs)，[结果](result.json)记录退回回执、面板、当前和旧楼可见性。验证命令依赖本地 map/node_modules 和历史 QA 提交，先在本分支根目录运行。

```powershell
node extension/build-control.mjs
node extension/art/控制面板/生成底稿.mjs
node extension/build.mjs --check
node .agents/skills/remake-integration/scripts/check-mirrors.mjs
node .agents/skills/remake-integration/scripts/check-docs.mjs
node --test --test-reporter=spec 'extension/art/控制面板/试阅.test.mjs'
node --test --test-concurrency=3 --test-reporter=spec 'extension/art/**/*.test.mjs' 'extension/*.test.mjs' 'extension/qa-live/*.test.mjs' 'prototype/**/*.test.mjs'
$out = Join-Path 'F:/Cultivation-Remake-ReleaseQA' ('verify-id-r7-' + [guid]::NewGuid())
pwsh -NoProfile -File extension/qa-rc-identity-r7/check.ps1 -Out $out
```

[打包脚本](check.ps1)仅写入新建的库外目录。[准备脚本](prepare.mjs)按精确提交读取 R6 原始记录，不改动旧 QA 工作树。正式成包的标识反映本修复支自身的运行代码，其他分支合入后需要重新构建。
