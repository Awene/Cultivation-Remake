# R7 首次施蛊知情范围及工序时间修复

独立分支 `remake/rc-facts-r8`，直接基于 R7 冻结 `9a4d6dfe5d55f2e4673d2f259223e950dfc72cbf`。原始证据在独立 QA 提交 `983eb16f90c57936a79ee9bea357b1c532d57922` 的 `extension/qa-gameplay-r7/`。原断言和候选均保持不变。

## 证据口径

- R7 的 change 是 DeepSeek 实际规划与核验，写作固定。玩家说“我原打算对韩映雪使用问心蛊。等等，换成厉无常，只对厉无常施蛊。”执行对象正确。规划同拍可见者有韩，却明示“术名与蛊契规则不自动为韩映雪所知”。核验把韩写入含术名和规则的事件，下一轮仍列为知情。见原始 `natural.ndjson` 第 1 行、`readback.json` 的 change.next。
- R7 的 forge 实际规划把 7200 秒、3600 秒各写成两倍，交接被退回，未写入。**仅离线**纠正第二道，第一道保留“锤声与炉火在雪谷间响过两个时辰”，错误可以分别进入交接、正文、记忆。见原始 `probes.json` 的 forge 系列。原工具扣料和时钟均正确。
- 下述修复验收完全离线，未发付费请求，未开 TT，不能据此宣称真实模型已会自行纠正。

## 改动与边界

- `guClaims` 从实际成功动作取得目标和面板号。答复的见闻上限用同一面板的 `observableBy`，有明确指名的私因限制时再缩小，并保留在该次回合凭据。只在相关结算补一行提示。未增加动作、永久存档字段、调用或重试。早期凭据没有此范围时兼容原行为。
- `fact-audience.mjs` 用事实标识核对整条记忆、引语、关键词、更新附注和人物里程碑。旁观后果与私因分别记忆。有新增传达则复查说话人、收件人、内容及玩家拒绝。公开动作、明确猜测、分开的可见后果仍可保留。简单施蛊转述可按同一动作与实际目标换称。复杂转述缺证据时可退回补报。没有从自由文本全面推断隐含秘密，未对无标识的任意转述或其他系统强行套用。
- `slice-session.mjs` 仅在结算及最终取候选两个 check 入口补入本轮玩家原话及记忆来源，供实际传达和更新附注核对。原有魔戒、私语、身份与其他检查继续运行。
- `elapsed-claims.mjs` 使用实际动作秒数。规划和正文优先按面板，单条记忆的相邻成品句可给省略主语的工序定位。多候选只能用真实时辰起止消歧。未提供足够依据时不按事件顺序猜工序。每炉、整批、合计、历史、计划、其他人的动作分别对待。记忆更新附注也走事实检查。
- 范围限于上述两项。R7 真实 command 的虚构离场硬事实、same 遗漏 refs.characters 未在此改变。仅确认纠正字段后能继续。既有错档未迁移。

## 验证

- 本次重建的 regular 位于 `F:/Cultivation-Remake-ReleaseQA/gameplay-r7-9a4d6df/facts-final-regular`，858 文件，清单 SHA256 `d2d8d29837c7996813c65fb400528d5ddd97b3eafc6f45ddd5805363b7587fca`，版本 `official/b7c1b38e76a5bfceb436dce19de7293e546f166f91037cc0ddb9e58888504ba2`。准备脚本逐份核对本次 5 个运行模块和包内对应文件，以该次实际整包建立本地校验清单。
- Node 正式控制器、模拟宿主与合成档共 18/18。正确提交 9，明确拒绝 6，硬冲突 3。核对前楼、候选、真实回执、JSON 重载、下一轮时钟与事件。工具已成功时只重交描述或核验。错误回包反复提交用于确认不落档，非新增自然模型尝试。
- R7 原错误核验退回，拆分重提只对厉无常施蛊一次。缩小拍受众及只写停步的两个变体均拒绝泄密。工序错误在交接、正文、两种记忆表达均被拒。更正后累计 10800 秒，得天品刀剑 2、地品丹 6，三种材料各扣 2 或 3，技艺 +9、+14，下一轮戌时内 3000 秒。
- 旧 QA 的 `controls.mjs` 原样运行在新包会于首个 change 例报回包耗尽。该例给仅 player 的私密拍配了韩知情的固定结算，没有提供下一次结算。保留这个差异，不将中断计通过。独立回放 R6 两份原交接，分别重复原有错误受众和仅修正受众的结算，确认错误被拒绝、正确可以提交。
- 复核覆盖 extension 顶层、qa-live 和 prototype 的 Node 测试，2202/2202 通过。另校对文档（60 份）、镜像（152 项）与静态依赖，均通过。没有重建美术底稿、浏览器或其他包，候选合并后仍需独立验收。

## 离线复跑

在有上述 QA 历史对象和构建依赖的仓库，从根目录运行。指定全新独立的 F 盘目录。当前机器的 esbuild 可用现有候选检出的依赖路径。脚本仅读脱敏回包和合成夹具，禁用网络发送。

```powershell
$work = 'F:/Cultivation-Remake-ReleaseQA/facts-r8-fresh'
$env:REMAKE_ESBUILD = 'F:/Cultivation-Remake-ReleaseQA/candidate-r7-verify-8bc2794/rc-5ce254d/checkout/map/node_modules/esbuild'
node --test --test-concurrency=2 --test-reporter=spec 'extension/*.test.mjs' 'extension/qa-live/*.test.mjs' 'prototype/**/*.test.mjs'
$env:REMAKE_B_PACK = "$work/regular"
$env:REMAKE_B_FIXTURES = "$work/fixtures/extension/qa-gameplay"
node extension/pack-tt.mjs $env:REMAKE_B_PACK
node extension/qa-rc-facts-r8/prepare.mjs "$work/fixtures" $env:REMAKE_B_PACK
node extension/qa-rc-facts-r8/replay.mjs "$work/fixtures/extension/qa-gameplay-r7"
```
