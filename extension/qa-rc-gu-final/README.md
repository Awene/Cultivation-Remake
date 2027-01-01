# 问心蛊收尾复核

基线 `f9dc9cea843eb7d0fb6f6ffd065b053b0b3825fa`。原始证据取自 A 组 `c46ed06501315c8445c73aa37488f42ced254cb3` 的 `extension/qa-story-r9/gu.json` 和 `bind.json`。保留原始断言。只调整动词和术名之间的“一次／1次”及单字“解”与术名的关系，未改常驻提示词、次数、听众、存档字段或结算流程。原施蛊动词匹配也供回执查验使用，防止加上次数就绕过错误对象核对。

- gu 的五次原规划回包全部保留。原先正确选中周砚、第一份交接带 mvu 被退回，第二份把“周砚依本心作答，不因蛊契而矫饰见解”误判为解契。复现后用两处修复重新加载，原文可通过。
- bind 的原玩家输入和首份 step 1 对周砚施蛊原样核对。原先只有去掉“一次”才通过。修复后两者结果相同。后续模型基于失败才生成的错误步骤和未成契叙述不再适用，改用明确标记的固定交接。错人、并列、已用尽再施仍拒绝。
- 两例后续均用固定盘绳正文和 OK 核验。控制器提交、重载后只绑定周砚，摘要均为 `b0f321f2b8405299`，下一楼保留自由意识和服从约束。原件是 R9 regular 的只读副本，仅在内存换入两个源模块。47 项针对性测试通过。没有真实模型、TT 或新包验收。本分支从 R9 直接分出，合并时保留 core 在 gu-receipts 后半部新增的旧契约权限处理。

在分支根目录、已准备的 R9 regular 和历史 QA 夹具上运行。需要本地有上述 A 组提交和 B 组 `d6d1294e30c04ac3558d880f17962c917716e5ff`。

```powershell
$area='F:/Cultivation-Remake-ReleaseQA'
$env:REMAKE_B_PACK="$area/gameplay-r9-f9dc9ce/regular"
$env:REMAKE_B_FIXTURES="$area/gameplay-r9-f9dc9ce/f/extension/qa-gameplay"
$b="$area/Cultivation-Remake-qa-gameplay-r9/extension/qa-gameplay-r9"
node extension/qa-rc-gu-final/replay.mjs "$b" --baseline
node extension/qa-rc-gu-final/replay.mjs "$b"
node --test extension/gu-final.test.mjs extension/gu-intent.test.mjs extension/gu-events.test.mjs extension/status-claims.test.mjs extension/turn-facts.test.mjs extension/relics.test.mjs extension/relic-battle.test.mjs extension/fact-audience.test.mjs
```
