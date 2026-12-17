# TT 双模型回合原型

本目录验证 DeepSeek 规划、TT 普通聊天生成、DeepSeek 核验、单楼写回。日常 TT 无需安装此目录的扩展。临时扩展只适用于脚本创建的隔离环境。

## 2026-12-17 方案 C 实测

TT 2.5.1 Windows 版实际执行两次独立的后台 Agent 运行，普通聊天负责中间的一次 Gemini 流式创作。扩展用本轮 ID 校验判定回执，从工作区读取结果。测试使用独立便携副本和临时模型连接。

| 场景 | 规划结果 | 正文 | 结算及磁盘回读 |
|---|---|---|---|
| 玩家声称已经破解筑基初期阵法并走入密室 | 26 对 110，大失败，停在门外 | 石门未开，玩家被震退 | OK，阵法仍为 1 |
| 玩家尝试破解炼气初期阵法 | 26 对 20，大成功，石门开启 | 阵纹熄灭，门后幽暗 | OK，阵法升至 2 |

两次均为 DeepSeek Flash 规划 3 次请求、Gemini 4H 正文 1 次请求、DeepSeek Flash 核验 2 次请求。规划依次调用 `resolve_action`、`workspace_write_file`、`workspace_finish`。核验将 OK 或 CONFLICT 写入另一个工作区再结束。两次运行均无聊天提交。实际聊天只新增一条玩家输入和一条助手回复。上游 Gemini 流与 TT 保存的干净正文一致，未携带工具声明或历史工具调用。

### 原生界面

- [配置档案截图](evidence/tt-profiles.png)。在连接管理器创建 Model Target 后再绑定 Profile，消除了直接写入连接时面板的不可用警告。已在面板修改、保存并通过 API 读回规划提示词。
- [运行记录截图](evidence/tt-history.png)与[规划详情](evidence/tt-timeline.png)。同一聊天可以回看两次独立运行。普通正文不计入 Agent 时间线。
- [结算进度条展开后](evidence/tt-settlement.png)。关闭 Agent 模式时只看到历史记录。打开后，规划和结算运行期间均测到原生运行状态和可见进度条。默认折叠，需点击展开。
- 为同步界面，原型使用 TT 2.5.1 的[前端运行控制器](https://github.com/Darkatse/TauriTavern/blob/v2.5.1/src/scripts/tauritavern/agent/agent-run-controller.js)以及[模型绑定模块](https://github.com/Darkatse/TauriTavern/blob/v2.5.1/src/scripts/tauritavern/agent/model-target-llm-connection.js)。升级 TT 时需复测。直接调用公开 API 的早期版本已经通过模拟响应测试，不能据此保证实时面板行为相同。

### Meowssiah 2.1.9-3 的测试范围

`--meow` 只在临时目录生成预设副本。保留标准人设、世界书、角色、场景、历史等占位和原免责声明。选用情绪别太激烈、活人感加强、s喵特调一、防全知四项，去掉依赖脚本的菜单和思考步骤标记。实际发出的请求会检查文风、视角指令和工具残留。

原版启用 function_calling，初始化与召唤术依赖自定义回复工具，另含 SPreset、酒馆助手脚本和输出正则。测试副本关闭这些功能及配套的上下文拼接、字数、历史回顾、正文包裹、行动选项、小总结、留言等。这里验证了采用该文风的精简预设，原版完整工具链的兼容性未验证。参考文件保持原样。

### 复现

密钥和环境准备见下文。TT 首次连接时可能询问是否信任自定义端点。核对端口与本次终端打印的 Temporary test endpoint 一致。测试回环服务只在本机运行。

```powershell
node --test prototype/p0/*.test.mjs
node prototype/p0/host.mjs --native --meow --case=failure
node prototype/p0/host.mjs --native --meow --live --case=success
```

`--native` 在隔离环境开启原生 Agent 模式。加 `--hide-agent` 可做关闭模式的对照。首个真实失败场景使用关闭模式，第二个成功场景开启模式并模拟一次发送按钮点击。`--view` 在结束后暂留界面最多四分钟用于检查。不要把自动测试扩展直接安装进日常环境。

**尚未验证的部分**

- Node 测试程序负责启动、模型请求转发、限制调用次数和结果核对，密钥留在测试程序。实际工具循环由 TT 执行。玩家现有连接直连、无 Node 安装、随卡导入和跨设备重新绑定仍需验证。
- 测试扩展只拦截一次合成点击。日常发送、回车、重生成、停止、多轮及切换聊天尚未全面接入。普通聊天通过 `Generate('normal')` 显式发起。只选择规划 Profile 并点击原生发送，无法自动串联完整回合。
- 模型接收测试用快照，读取 Profile 中的系统指令。未验证面板全部参数对快照生效。数值规则仅覆盖固定场景，变量只模拟单个 MVU 字段写回，未接入完整 MVU、记忆和自动纠错。

## 早期对照原型（不传 --native）

Windows、TT 2.5.1、Node 24.13.1。普通 Default 预设，TT 原生 Agent 模式关闭。控制程序在本机通过随机回环地址接收这一份测试请求。真实调用只涉及自建的石门测试剧情。

| 测试 | 观察到的结果 |
|---|---|
| DeepSeek 单独规划失败场景 | 拆出破阵动作和进屋期望。能效 26 对难度 110，大失败，最终大纲停在门外 |
| 真实 Gemini 第一次尝试 | 输出预算 1200，返回 length，未通过完整性检查，未写入测试结算 |
| 真实双模型成功场景 | 输出上限 4096，思考强度 low。DeepSeek 规划与核验共三次模型请求，Gemini 一次。能效 26 对难度 20，大成功。聊天有开场、用户输入与一条助手回复。磁盘回读 116 字符正文与所选候选一致，阵法从 1 升至 2 |
| 通过 TT 发送 90 秒模拟流 | 耗时 90034 毫秒，一次正文请求，一次核验写回。失败场景阵法仍为 1 |
| Node 离线测试 | 13 项通过，包括重复事件、停止、空文、截断、候选切换、审查期间改文和静态判定 |

本次成功流中先出现 `GENERATION_ENDED`，接着才是 `MESSAGE_RECEIVED` 和 `CHARACTER_MESSAGE_RENDERED`。一次真实请求也可能伴随多次生成事件。计数依据为实际到达测试网关的请求。TT 的 [流式错误分支](https://github.com/Darkatse/TauriTavern/blob/v2.5.1/src/script.js#L4713-L4726) 也可能发出收信事件。实际接入应沿用本轮完成信号、正文完整性和候选一致性三项检查。

## 运行环境与对照命令

在 Cultivation-Remake 根目录使用 Windows PowerShell 和 Node 24。离线测试不需要 TT 或密钥。

```powershell
node --test prototype/p0/turn.test.mjs
```

实例测试需要先从系统托盘退出 TT。默认从 D:\application\TauriTavern 读取程序和出厂资源，可用环境变量 `TT_ROOT` 指定安装目录。每次运行创建独立的便携副本、默认聊天和 WebView 用户目录，只关闭这一份副本。

```powershell
node prototype/p0/host.mjs
node prototype/p0/host.mjs --case=failure --delay=90000
```

不加 `--live` 时，模型回复由本地提供。慢速测试只延迟四段模拟文本的发送，整个过程没有轮询。三种场景分别是普通木门 `normal`、炼气阵法 `success` 和筑基阵法 `failure`。默认清理本次创建的临时目录。加 `--keep` 可保留测试聊天和日志，供本机排查。

### 真实连接

仅 `--live` 会调用付费模型。需要官方 DeepSeek Key，以及日常 TT 当前选用的 OpenRouter 自定义连接。脚本核对连接地址，只读取对应的活动 Key。测试程序固定使用 `google/gemini-4-hydrogen`，不改日常选中的模型。

```powershell
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\prototype\p0\Set-DeepSeek.ps1
node prototype/p0/host.mjs --live --case=success
```

可改用运行脚本时的 `DEEPSEEK_API_KEY` 环境变量，优先级高于本地密钥。录入脚本使用 Windows 当前用户的 DPAPI，将密文保存到 `%LOCALAPPDATA%\Cultivation-Remake\P0\deepseek.dpapi`。使用 `-Status` 查询文件是否存在，使用 `-Remove` 删除密文。不要将 Key 写入项目或命令参数。

## 早期对照原型的回合顺序

1. 隔离实例加载原装 Default 预设和测试扩展。使用出厂角色槽位，测试时将场景替换为山道石门。
2. Node 将固定场景发送给 DeepSeek。模型拆解动作和期望，调用一次 `resolve_action`，程序按旧版非战斗规则的无增益静态公式计算。模型收到回执后交出一句大纲。
3. 测试扩展发起 TT 普通 `Generate('normal')`，在发出请求前将大纲和结论放在玩家输入后。回环服务检查消息中无工具调用，只允许一份正文请求通过。真实模式下转发 TT 组装的消息，固定流式、4096 输出上限与 low 思考强度，逐块传回 TT。
4. `MESSAGE_RECEIVED` 定位楼层。等待这一次 `Generate` 的 Promise 完成，核对聊天、楼层、候选和结束标记，再交给 DeepSeek 核验是否进门。回环服务另外检查上游流的 `finish_reason`。停止、目标变动、缺失标记和核验失败均不提交。
5. 测试扩展去掉结束标记，把阵法值写入对应的 `variables[swipe].stat_data`，请求 TT 保存。Node 重新读取磁盘 JSONL，比对正文、楼层数量与变量。成功时打印 PASS。

## 早期对照原型的验证范围

- 普通聊天的 Promise 可直接等待。整个过程没有让 TT 原生 Agent 工具等待一篇长文。现阶段由本地程序调度 DeepSeek 的工具回合。
- 此处只测一个固定的“真实难度”场景和简化的阵法字段。动作类型设有场景断言。尚未接入完整 MVU、技能系统、玩家日常发送按钮、重生成按钮、第三方预设或自动恢复。
- 结果比对针对去掉测试结束标记和首尾空白的正文。测试检查磁盘内容，尚未覆盖重开聊天后的 MVU 界面。实际接入时还需处理停止后残留草稿、原始消息缓存、流式标记隐藏和并发发送。
- 测试没有启用正式角色卡脚本、旧路由或 EJS。网络转发和本地监听仅用于测试，玩家版是否需要独立进程仍待验证。
