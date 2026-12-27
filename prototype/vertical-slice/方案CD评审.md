# 方案 C / D 评审与隔离复测

2026-12-27 · Windows · TauriTavern 2.5.1 · Node 24.13.0 · [评审问题](../../doc/进度/Awene/架构评审交接_方案C对比插件自控循环.md) · [基线设计](../../doc/进度/Awene/架构设计.md)

## 1. 明确推荐

**切换到方案 D 开发，方案 C 留作对照，正式默认切换以第 4 节验收为准。** 首版限定 TT 2.5.1、单人绑定卡、已验证的连接类型。规划与核验由插件持有，正文继续走普通聊天。运行失败就暂停该阶段，不自动换 C 再走一遍。

理由是本项目最终必须自己掌管行动回执、结算上限和迟到结果。D 让本地程序在受理最终工具后直接封口，避开 C 的写文件授权和后台运行控制器。当前 C 的两次 finish 是现有提示词和样本的观测值，不能承诺每轮恰好省两次。C 的 35.9 秒含冷启动、正文和五模块，D 的 1.24 秒只覆盖短工具往返，无法据此比较整轮延迟。D 仍需维护连接适配、工具协议、恢复与诊断，工作量远超一个 while。

## 2. 七项证据与限制

新探针 [probe-isolation.mjs](probe-isolation.mjs) 只复制 TT 程序和默认文件。在主连接设置为 A、A 密钥活跃时，由临时扩展注入两条 Profile，分别指向随机本机端口。用合成请求和随机假密钥，只比较收到的标签。没有调用付费模型、访问日常存档或实测公网中转。测试覆盖请求层，未在真实日常聊天中切换 Profile。

### ① 双 custom 隔离有前提

| 路径 | 实测 |
|---|---|
| sendRequest 选 A、选 B 和六对 A/B 并发 | 14/14 端点、模型和密钥一致。每次完成检查主源、URL、模型与所选连接未变，收尾时磁盘活跃项仍为 A |
| B 缺少 secret-id | 请求到 B，使用 A 的密钥，仍可返回成功 |
| B 指定不存在的非空 ID | 抛错，模拟上游未收到请求 |
| 直接请求 B 的 status 与 generate | 只给 URL 均带 A 的密钥。明确带 B 的 secret_id 后两者均带 B |

[TT 连接服务](https://github.com/Darkatse/TauriTavern/blob/v2.5.1/src/scripts/extensions/shared.js#L336-L376) 传递 secret_id，最后展开 overridePayload，调用方仍可能覆盖路由。状态探测本身就是一次带凭据的请求。[C 的连接初始化](slice-native.js#L25-L45) 和[旧 D 探针](probe-passthrough.mjs#L235-L240) 都只给 status 传 URL，不能照搬。这里只验证了模拟端点的错配，未发现真实凭据泄露的证据。

### ② 按源和模型决定关思考方式

以下为 deepseek-flash 最终上游报文中的 thinking.type。custom 走连接服务，内置 deepseek、openai 通过 TT 的 reverse_proxy 路由到本机模拟服务，只测请求体。三种源的九组请求均带一个工具和 tool_choice=auto。

| TT 源 | 顶层 thinking disabled | include_reasoning=false | YAML 覆盖 thinking disabled |
|---|---|---|---|
| custom，OpenAI 兼容格式 | enabled | disabled | disabled |
| deepseek | enabled | disabled | disabled |
| openai | 未发送 | 未发送 | disabled |

[TT 的 DeepSeek 逻辑](https://github.com/Darkatse/TauriTavern/blob/v2.5.1/src-tauri/crates/tt-application/src/services/chat_completion_service/payload/deepseek.rs#L26-L116) 在模型识别后处理开关。优先对已测两条 Flash 路径用 include_reasoning=false。[TT 先构造厂商请求再覆盖 YAML](https://github.com/Darkatse/TauriTavern/blob/v2.5.1/src-tauri/crates/tt-application/src/services/chat_completion_service/mod.rs#L489-L510)，覆盖末端字段无法撤回之前对采样参数和消息的转换。其他兼容站默认不附加私有字段，按已验证端点显式启用。区分供应商参数与 TT 入参，见 [DeepSeek 协议](https://api-docs.deepseek.com/guides/thinking_mode)。

**OpenRouter 仅核对源码与协议。** [TT 2.5.1 此源不支持反代](https://github.com/Darkatse/TauriTavern/blob/v2.5.1/src-tauri/crates/tt-domain/src/models/chat_completion_source.rs#L208-L221)，未把 custom 代测当成 OpenRouter。对明确支持关闭的模型，优先验证 TT 的 reasoning_effort='none' 到 [reasoning.effort](https://github.com/Darkatse/TauriTavern/blob/v2.5.1/src-tauri/crates/tt-application/src/services/chat_completion_service/payload/openrouter.rs#L144-L160) 的映射和实际返回用量。隐藏思考文本不能证明停止推理。参考 [OpenRouter 说明](https://openrouter.ai/docs/guides/best-practices/reasoning-tokens)。没有证据表明该站一定返回 400。

模拟严格网关拒绝 thinking 并返回 400 时，连接服务抛错；直接 fetch 观察到 HTTP 200、finish_reason=stop、缺少工具调用。不能仅凭 HTTP 状态或结束原因认定规划成功。每阶段都必须看到本地受理的终止工具。

### ③ 取消与并发

先等本机上游确认收到，再等约 180 ms 发出 abort，服务端原定 3.2 秒后作答。sendRequest 第四参传 signal、直接 fetch 传 signal，两路均在答复前观察到连接关闭。服务层外层为 Error，cause 为 AbortError；fetch 直接 AbortError。预先取消没有上游请求，同时在途的 B 和之后的 A 均完成。按 signal.aborted 和运行代次判定失效，不依赖外层异常名。这不证明远端停止计费，也不代表发送键、换聊天或 TT 全局锁已通过实测。

[现有 writeTurn](../p0/turn.mjs) 在正文开始才监听，规划调用未传 signal。[C 工具回调](slice-native.js#L55-L67) 只在进入时检查取消。[C 的订阅](slice-native.js#L150-L164) 直接采纳 activeRun.runId，没在该处检查所属聊天和 Profile。正式流程在规划之前获取独占权，停发、切聊天、换候选和超时先撤销提交权，再取消；每个 await 后核对，旧 finally 只释放自己的锁。

### ④ 长等待与流式工具

本地非流式等待 65 秒首包成功，只证明这一段链路。模拟单工具两段 JSON 参数经 raw fetch 收到三帧、tool_calls 终止与 DONE。探针整段读完才解析，未验证公网代理、并行多工具乱序、半包重连或 2,400 token 实际生成。[连接服务的流式包装](https://github.com/Darkatse/TauriTavern/blob/v2.5.1/src/scripts/custom-request.js#L513-L544) 产出 text、swipes、state，不能假定可获取每个原始 delta。

首版非流式，设单请求和全回合期限。只对实测超时的路由另做 SSE。按 choice 与 tool index 聚合、保留调用 ID，完整结束并通过参数校验后才执行。截断、重复 ID、混合终止与副作用工具均不可直接执行。切 raw fetch 必须重新验密钥绑定。

### ⑤ 前台 Agent 共存

[TT 发送入口](https://github.com/Darkatse/TauriTavern/blob/v2.5.1/src/script.js#L2429-L2466) 在 Generate 之前决定是否走 Agent，另有重生成和切候选入口。[路由器](https://github.com/Darkatse/TauriTavern/blob/v2.5.1/src/scripts/tauritavern/agent/agent-generation-router.js#L7-L38) 读取全局开关。[切片](slice-probe.js#L98-L150) 只拦一次合成点击，还改动全局模型参数和 function_calling；仅证明该路径可运行。

按稳定角色标识与聊天显式绑定。首版先做独立「本格行动」入口，已绑定聊天若无法确保原生入口不并发，暂停接管并明确提示。保留其他卡、群聊和斜杠命令的原路由。禁止全局切 Agent 开关。正文生成前后检查工具声明、历史工具消息和简报注入次数，普通 Generate 仍可能附加其他扩展工具。验收覆盖 Agent 开关两态、回车、连点、重生成、切候选、换卡、换聊天和停止，观察每次只创建预期楼层。

### ⑥ 诊断与恢复的真实成本

C 保留更完整的宿主时间线。D 首版只做阶段、耗时、重试次数、失败类别、可展开的行动摘要和「仅重试结算」。日志按聊天和回合限量保存，默认不记录密钥、请求头、完整提示词和隐藏设定。要能恢复还需持久化目标、基线版本、规则版本、行动回执和待提交包，单靠 UI 日志无法恢复。

本次另做三项内存故障注入，范围限于当前原型。

- [战斗回执](slice-engine.mjs#L537-L539) 先传三轮死斗，再传一轮切磋，返回同一回执。要分别定义同一行动重放和变更行动重算。
- [结算次数](slice-engine.mjs#L758-L787) 四次无效提案后第五次有效提案仍受理。返回剩余次数不能替代程序硬停。建议明确为总计三次提交，若作者定义为初次加三次修复则上限取四。
- [atomicCommit](../settlement/mvu-commit.mjs#L308-L350) 用内存 store 模拟 stat_data 成功、记忆写入抛错，数值已改变。保持四元组不变再调用两次均返回成功，共三次写数值、三次进入记忆接口。实际账本是否重复取决于 store。四元组不能发现同楼同正文的数值版本变更。[切片](slice-probe.js#L154-L180) 直接替换 variables[swipe]，另由 [Node 测试宿主](host.mjs#L393-L417) 事后核对 JSONL，不能证明插件能在中断后恢复。建议合并保留无关字段，把记忆增量和提交标识与数值放入同一候选包，保存后按标识回读，外部索引按标识幂等重建。回读未知应先查证，禁止直接重演战斗。

### ⑦ 传统 SillyTavern

本机 ST 1.16.0 静态核对。public/scripts/extensions/shared.js:411 的五参形式接近 TT，转发 signal，却未见传 Profile 的 secret-id。src/endpoints/backends/chat-completions.js:2156–2172 的 custom 分支按 CUSTOM 读取密钥，仅在此分支合并 custom_include_body。TT 在构造厂商报文之后统一覆盖。ST 的多 custom、MVU 分支持久化、面板刷新、切聊天与取消均须独立验收。首版不承诺 ST，抽出模型请求、宿主事件、存档及渲染接口即可。

## 3. 先避开的三个坑

1. **路由必须绑定到底。** 预检与生成共用已确认的源、端点、模型、格式和密钥 ID。多 custom 缺 ID 时连 status 都不发。只允许明确的工具及推理参数覆盖，禁止用户或模型任意 YAML 覆盖消息和路由。运行中配置变化立即停。代理另验认证策略，不能类推 custom。
2. **终止工具是协议边界。** D 移除工具说明、提示词和回执中的 workspace_finish。程序硬控轮数、用时和修复次数，拒绝终止工具与副作用工具混批。区分受理交接、同意提交和 HARD_CONFLICT 暂停；accepted 不能直接授权写盘。
3. **传输取消和业务撤销分开。** 取消之后即使回包仍到达，也没有写权限。保存已发出则进入核对，检查原聊天与候选的提交版本。恢复只重跑必要的核验，禁止重复扣血或重掷骰子。再次请求模型可能产生费用。

## 4. 开发顺序与切换验收

1. 先搭免 Node 的 TT 扩展骨架，把 fs、Node 加载器和测试宿主移到离线打包侧。只接现有五模块雪谷场景。复用普通正文，插件自己驱动规划和结算。冻结 C 作为回归基准。
2. 先在内存与临时 TT 测停发、配置变化、无效 ID、重复工具、写前换候选、写后断开、重载恢复和仅重结算。要求非目标卡零接管、过期回包零落盘、同一回执只生效一次、旧字段不丢。连接检查与生成均不得错发密钥。
3. 同场景、同模型、同工具和上下文对照 C/D，分别记录请求数、输入用量、首字与总耗时、失败恢复和终态。公网验证另行安排。达标后设 D 默认，再扩非战斗检定、修炼、交易。未达标时继续使用 C 测试基线，不在同一回合自动回退。

### 复现

在 Remake 根目录，先退出日常 TT。探针会打印两个随机本机地址，只确认匹配的临时端点。默认安装目录为 D:/application/TauriTavern，可用 TT_ROOT 指定。--slow 增加一次 65 秒延迟。程序退出后清理测试实例。

~~~powershell
node prototype/vertical-slice/probe-isolation.mjs --slow
node --test prototype/p0/turn.test.mjs prototype/settlement/settlement.test.mjs prototype/vertical-slice/slice-engine.test.mjs prototype/world/world.test.mjs
~~~

本轮 9 项正向契约检查和 30 项已有离线测试通过。另列的 unsafeFallbacks 是有意省略 ID 的负对照，出现 status、rawB、missing 三项。两条取消请求的连接各自在收到请求约 192 ms 后关闭，包含主动等待时间。B 的并发请求正常完成。慢请求 65,007 ms 返回。探针只验证传输边界，没有执行完整 D 回合或实际生产存档。
