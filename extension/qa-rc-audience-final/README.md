# 后续命令的契约私因核验

R9 基线 `f9dc9cea843eb7d0fb6f6ffd065b053b0b3825fa`。B9 原始证据 `d6d1294e30c04ac3558d880f17962c917716e5ff` 的 `extension/qa-gameplay-r9/cross-floor.json`。仅离线回放已有的脱敏规划、核验和固定正文。使用常规包的宿主控制器、模拟聊天与原 B 组静态数据装载方式，未在真实 TT 启动插件，未请求模型。

**复现。** 原包运行 B9 的 cross-floor.mjs，旧契约只对主角和韩映雪开放。厉无常看见韩把手放到桌上，下一轮却能从新事件 evt_f4_s0_1 调用“以蛊契之权”。新楼未再次施蛊，缺少首次施蛊的面板范围。权限错误发生在新事件提交时，重载与简报按错误的 knownBy 如实执行。

**修复。** 复用受蛊人 ID、所选分支中的有效契约事件和现有传达检查，不改当前行动、旧档、存档字段、重试次数或提示词。仅在新记忆涉及契约时查证。旧档缺少可确认的来源时没有可靠的历史名单，本次不推定权限或修复已写入的旧记录。

| 原始回包与对照 | 实际结果 |
|---|---|
| 保留第 24–33 笔以及原固定正文，再重复错误混合记录 | 第 33 笔被退回，重复错误仍未提交 |
| 首次补正即交 B9 现成拆分对照 | 保存，重载通过 |
| 第 33 笔后在同一轮按原重试次数提交拆分对照 | 保存，未重跑规划。两次成功路径均与 B9 拆分后的状态、正文、面板及下一轮 9 项逐人引用结果一致 |
| 三条记忆顺序为原契约、新私因、公开动作 | 厉无常仅能读第三条，主角和韩映雪均可读全部，耗时 0 秒、凝神 8 层、契约未变 |

父楼状态哈希 `60eee0e9bff027c1`，成功对照 `674b4481d1e5e872`。常规包 870 个文件，按 B9 文件清单口径 SHA-256 为 `53db43d8f4f0add08129ecfe16cbca32053cea1450eb12919cfd1b8bc872b18d`。专项测试 344 通过，0 跳过，含合法披露、公开契约、推测、错误对象与旧草稿对照。

### 复跑

从仓库根目录执行，下列两个参数均使用库外尚不存在的目录。脚本只读 B9 固定提交及既有 B 组夹具，不修改测试分支和包。已构建常规包时可跳过第一行。

```powershell
node extension/pack-tt.mjs $pack
node extension/qa-rc-audience-final/replay.mjs $lab $pack
node --test --test-concurrency=4 --test-reporter=spec "extension/*audience*.test.mjs" "extension/gu-*.test.mjs" "extension/*disclosure*.test.mjs" extension/memory.test.mjs extension/private-speech-r9.test.mjs extension/relics.test.mjs extension/relic-history.test.mjs extension/turn-consistency.test.mjs "extension/visibility*.test.mjs"
```
