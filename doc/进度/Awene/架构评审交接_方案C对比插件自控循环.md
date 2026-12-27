# 架构评审交接：方案 C（TT 原生双 Agent）对比 候选方案 D（插件自控工具循环）

- **交接日期**：2026-12-27
- **仓库目录**：`d:\application\Tavern\settings\git\世界书\Cultivation-Remake`
- **目标平台**：Windows TauriTavern（TT）2.5.1（同时评估顺带兼容传统 SillyTavern 的可能性）
- **本次评审唯一目标**：独立复核并压测**候选方案 D（插件自控工具循环）**与**当前基线方案 C（TT 原生双后台 Agent）**的工程合理性、隐蔽边界与长期维护风险，向作者给出明确的切换建议（**切方案 D / 留方案 C / 其他折中方案**）。

---

## 1. 背景与待决策问题

本项目是《本格修仙》AIRP 角色卡的重构版，采用**双模型分工 + 本地 JS 确定性数值引擎**架构：
- **规划阶段（DeepSeek Flash，关思考）**：读取 4–6 轮完整近期正文、3,000 楼 O(1) 封顶记忆金字塔、JS 预捞旧事与地图视野 → 按需调用本地工具（寻路/记忆检索/战斗引擎/非战斗检定等，硬数值只写入内存副本 `stagedSave`）→ 输出纯场记体 `plan_handoff` JSON，由本地编译成零 JSON 的中文【本轮创作简报】。
- **正文阶段（Gemini 4H，低思考，玩家自选普通 RP 预设）**：走 TT 普通聊天 `Generate('normal')` 单次流式输出完整正文（零工具声明、零历史工具消息），按需嵌入 `<panel id="N"/>` 与新人物 `<character_profile>`。
- **结算阶段（DeepSeek Flash，关思考）**：对照正文与 `stagedSave` 硬结果核验冲突（`OK / SOFT_DRIFT / HARD_CONFLICT`），仅补充叙事字段（外貌/着装/性格/好感微调/关系/地点）与长期记忆事件，支持最多 3 次校验打回自我修复；校验通过后由唯一提交入口按 `(chatId, floor, swipe, textHash)` 四元组原子写入 `variables[swipe].stat_data` 并回读核验。

### 为什么出现分叉？

- **当前基线 · 方案 C（TT 原生双后台 Agent）**：2026-12-17 在 `prototype/p0/` 立项时，原本期望尽量少写扩展，借助 TT 2.5.1 原生后台 Agent 接管 DeepSeek 工具循环并复用 TT 原生进度条与运行历史面板。2026-12-27 已用 5 套真实模块跑通方案 C 端到端垂直切片。
- **候选方案 D（插件自控工具循环）**：做到 5 模块垂直切片后发现，无论采用哪种编排，**最终交付给玩家的都必须是一个完整 TT 扩展插件**（内置数值/战斗/寻路/记忆/结算引擎、17 州地图与世界书、预设人物库、`<panel>` 渲染与四元组写回锁）。既然扩展本身不可省，继续借壳 TT 原生双后台 Agent 反而增加了私有 API 耦合与无效往返；如果直接由插件自己写约 50 行 `while` 循环，通过 TT 标准后端转发接口调用玩家已保存的 DeepSeek 连接，结构可能显著更轻、更快且跨平台。

**作者尚未拍板是否切换**，需要外部独立复测与挑刺。

---

## 2. 当前仓库真实资产与可直接复现的原型

所有核心模块均在 `Cultivation-Remake` 仓库内，评审者无需依赖历史聊天，直接看代码和跑测试即可复核：

| 模块 | 路径 | 当前状态 | 离线测试命令 |
|---|---|---|---|
| 凡界 17 州地图与地点世界书（17 域 / 125 圈地 / 1,121 节点） | `lore/fanjie/01_赤州.yaml` ~ `17_梵洲.yaml`、`prototype/world/` | 100% 完成并通过校验 | `node --test prototype/world/world.test.mjs` |
| 人物预设 + 分层人设试点（韩映雪） | `data/presets/characters/npc_fj_04_002_韩映雪.json`、`lore/characters/npc_fj_04_002_韩映雪.yaml` | 试点验证通过 | — |
| 人物/功法/装备/消耗品/灵兽傀儡/效果/战斗引擎 | `prototype/character/`、`prototype/combat/`、`prototype/arts/`、`prototype/equipment/` 等 | 核心生成器与 `连续战斗()` 可用 | `node --test prototype/combat/*.test.mjs` |
| 3,000 楼 O(1) 记忆引擎 + `plan_handoff` 编译器 | `prototype/memory/memory.mjs`、`prototype/memory/handoff.mjs` | 已通过 2,400 楼真实 DS 实测 | `node prototype/memory/bench_2400.mjs` |
| 自修 MVU 结算与原子提交引擎 | `prototype/settlement/mvu-commit.mjs`、`agent.mjs` | 5/5 单测 + 3 场景真实 DS 实测通过 | `node --test prototype/settlement/settlement.test.mjs` |
| **方案 C · 5 模块 TT 2.5.1 垂直切片** | `prototype/vertical-slice/host.mjs`、`slice-engine.mjs`、`slice-native.js`、`slice-probe.js` | 离线 + `--live` 真实双模型实测 PASS | `node --test prototype/vertical-slice/slice-engine.test.mjs`<br>`node prototype/vertical-slice/host.mjs`（需先退出日常 TT） |
| **方案 D · TT 2.5.1 转发接口抓包与真机探针** | `prototype/vertical-slice/probe-passthrough.mjs` | 抓包 + `--live` 真 DS 2 轮工具实测 PASS | `node prototype/vertical-slice/probe-passthrough.mjs`<br>`node prototype/vertical-slice/probe-passthrough.mjs --live`（需先退出日常 TT） |
| 早期方案 C 最小基线（石门） | `prototype/p0/` | 保留对照不动 | `node --test prototype/p0/*.test.mjs` |

> **说明**：`host.mjs` 与 `probe-passthrough.mjs` 均会创建隔离便携临时 TT 目录（`%TEMP%\cultivation-*`），**不改动日常 TT 配置与聊天**；但因 TT 单实例限制，运行前需先从系统托盘退出正在运行的日常 TT。`--live` 依赖本机 DPAPI 保存的 DeepSeek Key（`prototype/p0/Set-DeepSeek.ps1`）及日常 TT 已配置的 OpenRouter Key。

---

## 3. 已采集的真实 TT 2.5.1 实测证据

### 3.1 方案 C 实测记录（`prototype/vertical-slice/host.mjs --live`）

- **环境**：Windows TT 2.5.1，DeepSeek Flash（关思考）驱动两次 TT 原生后台 Agent，OpenRouter `google/gemini-4-hydrogen`（`reasoning.effort = low`）+ Meowssiah 2.1.9-3 精简副本流式生成正文。
- **实测指标**：
  - 含 TT 冷启总耗时 **35.9s**（TT 冷启 ~8s、Gemini 4H 流式 **15.17s** 产出 1,076 字干净正文、DS 规划+结算合计 7 次请求 / 31,908 prompt tok / KV Cache 命中 **62.6%**）。
  - 两次后台运行均达到 `run_completed`，原生进度条可见，零违规聊天提交。
  - Gemini 请求负载 `tools: 0`、零文风污染警报、`<panel id="1"/>` 成功绕过 DOMPurify 渲染出折叠战报卡、磁盘 `.jsonl` 写后回读完整保留 `沈青舟.资源池.气血损失 = 21658` 与 `<character_profile>` 吸收结果。
- **暴露出的 TT 2.5.1 平台约束**：
  1. 保存任何聊天 Agent Profile 时，TT 强制要求 `tools.allow` 包含 `builtin:workspace.write_file`，否则报 `agent.profile_output_writer_required`（实际运行可不调它，但仍必须在 Profile 中放行）。
  2. 每次规划和每次结算结束后都必须额外消耗 1 次 DeepSeek 请求去调用 `workspace_finish`（每轮固定浪费 **2 次模型请求 + 数千 token 上下文重传**）。
  3. 依赖 TT 内部模块 `/scripts/tauritavern/agent/agent-run-controller.js` 与 `model-target-llm-connection.js`，非稳定公开契约。
- **实测顺手发现的 3 个业务层小瑕疵（与方案 C/D 无关，正式化时一并修）**：
  1. DS 给两个连续节拍都标了 `panelId: "1"` 导致 `<panel id="1"/>` 在正文出现两次（需在编译器与渲染前去重）；
  2. 结算快照未附带 `[人物ID]` 导致新事件的 `participants` 把韩映雪误记为 `npc_fj_04_004`（需补人物 ID 并加 Layer-2 校验）；
  3. 结算提示词未说明“未换地点无需调 `search_nodes`”导致多查了 3 次节点（多花 ~4 秒）。

### 3.2 方案 D 实测记录（`prototype/vertical-slice/probe-passthrough.mjs --live`）

- **测试方式**：在隔离 TT 2.5.1 中向 `secrets.json` 写入测试密钥（**扩展 JS 零接触密钥**），由扩展分别调用 `/api/backends/chat-completions/generate` 与 `ConnectionManagerRequestService.sendRequest`，用本机回环抓包服务器检查 TT Rust 后端实际发给上游的 HTTP 请求体，并追加直连官方 `deepseek-flash` 的 2 轮真工具闭环。
- **抓包与真机结论**：
  1. **密钥隔离成立**：4 次本机抓包全部收到 TT 后端自动注入的 `Authorization: Bearer <sentinel>`（`sawSentinelKey: true`）。
  2. **多轮工具 100% 原样透传**：一轮发出的 `tools` + `tool_choice: "auto"`、响应返回的 `choices[0].message.tool_calls`、二轮回传的 `assistant(tool_calls)` + `role: "tool"` + `tool_call_id`，全部无损透传。
  3. **🔥 关键排坑（`thinking` 参数）**：
     - 直接在请求体顶层传 `thinking: { type: "disabled" }` 时，TT 2.5.1 **会忽略该字段并默认向上游发送 `"thinking": { "type": "enabled" }`**；
     - 改用 SillyTavern 标准字段 **`custom_include_body: "thinking:\n  type: disabled"`** 后，TT 2.5.1 精准向上游发送了 **`"thinking": { "type": "disabled" }`**。
  4. **`ConnectionManagerRequestService.sendRequest` 实测可用**：传入 `profileId`、`{ stream: false, extractData: false, includePreset: false, includeInstruct: false }` 和 `{ tools, tool_choice: 'auto', custom_include_body: 'thinking:\n  type: disabled' }`，原样透传参数并原样返回含 `choices[0].message.tool_calls` 与 `usage` 的完整对象。
  5. **真实 DeepSeek Flash 2 轮直连**：通过 TT 内置 `chat_completion_source: "deepseek"` 直连官方 `deepseek-flash`，**总耗时仅 `1.24 秒`（1,244 ms）完成 2 轮工具调用**（Turn 1 精准触发 `advance_battle`，Turn 2 吃下工具回执用中文总结战况），两轮均确认 `reasoning_tokens: 0`、`hasReasoningContent: false`，且 Turn 2 命中共用缓存（`prompt_cache_hit_tokens: 256`）。

---

## 4. 方案 C 与方案 D 核心对比

| 维度 | 方案 C：TT 原生双后台 Agent（现状基线） | 方案 D：插件自控工具循环（候选） |
|---|---|---|
| **调用路径** | `startAndWaitForAgentRun` + 注册 `agent.tools` + 2 个后台 Profile | `ConnectionManagerRequestService.sendRequest` / `/api/backends/chat-completions/generate` + 插件内 `while` 循环 |
| **密钥安全** | 扩展零接触明文密钥（TT Model Target 管理） | 扩展零接触明文密钥（TT `secrets.json` / Connection Profile 管理） |
| **每轮模型请求开销** | 规划与结算各多 1 次 `workspace_finish`（固定多 2 次请求 + 数千 token） | 零废请求，工具提交返回 `accepted: true` 即直接跳出循环 |
| **工具执行超时限制** | 受 TT Rust 后端扩展工具 60s 窗口限制 | 无 TT 工具网关超时限制，插件完全掌控超时与重试 |
| **对 TT 私有代码耦合** | 高（依赖 `agent-run-controller.js`、`model-target-llm-connection.js` 及 `workspace.write_file` 校验，TT 升级易断） | 低（依赖 ST/TT 通用的 `ConnectionManagerRequestService` 与后端生成路由） |
| **跨平台兼容潜力** | 严格锁死 TauriTavern ≥ 2.5.1 | 底层推理循环天然与传统网页版 SillyTavern 同构，迁移成本极低 |
| **进度与调试 UI** | 直接白嫖 TT 原生 Agent 进度条、时间线与运行历史面板 | 需插件自建精简进度提示与可折叠调试/排错日志（维护成本转移到插件自身） |
| **玩家配置与上手** | 扩展需替玩家自动创建并同步维护 2 个后台 Profile + Model Target，玩家可能混淆“前台 Agent 模式开关” | 玩家只需在扩展面板里下拉选定 1 个已有连接 Profile（如 DeepSeek），无需理解 TT Agent 模式 |

---

## 5. 给外部评审者的重点挑刺与必测清单（请勿只看快乐路径）

`probe-passthrough.mjs` 目前只验证了“单条 `custom` + 单条 `deepseek` 源的快乐路径”。在拍板是否从方案 C 切到方案 D 之前，**请评审者重点攻防以下 7 个未验证风险点**：

1. **多 `custom` 连接 Profile 并发/混用时的密钥与端点隔离（最高优先级！）**
   - 典型玩家场景：TT 里同时存在 **2 个及以上 `custom` 连接**（例如：主聊天挂着 OpenRouter 跑 Gemini 4H，另一个 custom 连接挂着中转站或火山方舟跑 DeepSeek）。
   - **待实测**：在主聊天已连着 `custom #1 (OpenRouter)` 的状态下，插件调用 `ConnectionManagerRequestService.sendRequest(profileId_of_custom_2, ...)` 时：
     - TT 2.5.1 是否 100% 精准取出 `custom #2` 对应的 `secret-id` 和 `api-url`？
     - **会不会误发 `custom #1`（OpenRouter）的密钥？**
     - **会不会把主聊天当前的 `oai_settings.custom_url / custom_model` 或活跃密钥给悄悄改脏？**
2. **不同 `chat_completion_source` 下 `custom_include_body` 与 `tools` 的行为差异**
   - 玩家可能通过 4 种方式连 DeepSeek：`deepseek`（内置源）、`custom`（官方/中转站）、`openrouter`、`openai` 兼容中转。
   - **待实测**：在 `openrouter` 与常见兼容端点下，`custom_include_body: "thinking:\n  type: disabled"` 会不会引发 400 参数报错（如 OpenRouter 不认 `thinking` 字段而认 `reasoning`）？插件是否需要按源/模型自动适配关思考参数，或允许玩家在连接设置里开关？
3. **中途停止（Abort）与网络超时的真实表现**
   - **待实测**：玩家在规划或结算中途点击“停止”或切换聊天时，`sendRequest` / `fetch('/api/backends/chat-completions/generate')` 传入 `AbortSignal` 后，TT 2.5.1 后端是否真正中止上游连接？如果并发重入（玩家手快连点发送/重生成），是否会触发 TT 全局生成锁或互相污染？
4. **长 JSON 输出下 `stream: false` 的网关超时风险**
   - 复杂战斗规划的 `submit_plan_handoff` 输出约 1,500–2,400 tokens。非流式请求在部分第三方中转站/Cloudflare 代理下可能因首包等待 > 60s 断连。
   - **待评估**：`stream: false` 在中转环境下是否稳妥？如果未来被迫切 `stream: true`，插件自己拼装 SSE `delta.tool_calls` 是否可行、TT 后端对流式 `tool_calls` 是否同样完整透传？
5. **与 TT 原生 Agent 模式共存时的冲突边界**
   - 如果玩家日常习惯开启 TT 的“原生 Agent 模式”，但玩《本格修仙》时由插件自控循环接管发送按钮：会不会与 TT 前台 Agent 路由冲突？插件需要如何优雅隔离（只在绑定了本格修仙角色卡的聊天中接管、绝不影响其他角色卡）？
6. **没有 TT 原生运行历史后，排错与玩家体验的真实成本**
   - 方案 C 免费提供了 TT 的运行记录面板（可展开看每步工具入参/出参）。切到方案 D 后，玩家遇到“卡在规划中 / 硬冲突暂停 / 结算失败”时，插件自己做一套「状态条 + 一键查看本轮规划/战报/结算日志 + 一键重新结算」的工作量与长期体验，是否真的优于方案 C？
7. **传统 SillyTavern 兼容性的真实价值 vs 隐性成本**
   - 虽然方案 D 的模型转发层（`ConnectionManagerRequestService`）与传统 ST 同构，但仍需核对：ST 网页版与 TT 2.5.1 在 `sendRequest` 签名、MVU 存储结构、前端面板注入、`custom_include_body` 解析上是否存在细微差异——这份跨平台红利是“顺手可得”，还是“为了兼容两边反而拖慢开发”？

---

## 6. 建议评审者输出的结论格式

请评审者在阅读核心代码并针对第 5 节（尤其是第 1、2、3 项）做针对性补充验证后，直接向作者给出：
1. **明确推荐**：`切换到方案 D（插件自控循环）` / `保留方案 C（TT 原生双 Agent）` / `其他折中`；
2. **关键证据**：第 5 节高风险项（特别是双 `custom` Profile 密钥隔离与 `AbortSignal` 实测）的实际测试结果；
3. **如果切方案 D，最先要避开的 2–3 个坑**（或如果留方案 C，如何降低对 TT 私有模块的耦合风险）；
4. **对后续开发顺序的建议**（先搭免 Node 正式插件骨架 vs 先补齐非战斗检定/修炼/交易工具）。
