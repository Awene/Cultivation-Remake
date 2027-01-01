# R9 渡口耳语与记忆受众

基线 `110f79837c27ef2a5c34a2ff7126f8f0075c5d28`，A8 回包 `e0dba1f23659f89e2401f9c7053624104ed6e02f`，运行代码 `0c85e4308bc9ce6e59f8f6d4fccbd24f497cc1b3`。逐项结果、包标识与哈希见 [verification.json](verification.json)。

**私语受众已修复，原文整楼仍未通过。** quiet → reply → whisper 使用原玩家输入、原规划、正文和核验。基线的前两份口令均明确给沈青舟和韩映雪，均被误拦。原因是引语前的两个名字被当成发话人与听者，时间从句中的厉无常抢占了发话人位置。

本支只改 `prototype/memory/disclosure.mjs` 及插件同源副本。先定位引语外与发话动作相连的听者，再找主句发话人。发话人省略时，只有同一句话、同一听者的明确玩家输入，或唯一吻合且只有两人的发话节拍，才能补足。角色在场、旁观、猜测均不能代替听见。未改人物去留、旧秘密转告规则、身份、提示词和存档格式。

| 核对项 | 结果 |
|---|---|
| 原文前两份核验的私语检查 | 均接受 player 和 npc_fj_04_002。第三份只给主角，不作为完整通过 |
| 原文整楼 | 基线因 memoryOps 退回，本支三次均因 presenceReviews 退回。末次草稿重放为 presenceExit，保留待核验候选，无提交 |
| 4 种正文 × 3 种受众 | 故意给厉无常的 4 份全部拒绝。其余 8 份中含“走远”的 4 份受去留检查阻断，另 4 份按各自原定范围提交 |
| 删除旁观从句的原对照 | 保留首份核验，首次提交成功 |
| 只把“走远”替换成玩家原话中的“走到前头” | 仍含厉无常和代词，基线误拦，本支首次提交。重载后 evt_f8_s0_1 仅主角与韩映雪知情 |
| 冷读后下一楼实际作者材料 | 3 条记忆逐一指定韩、厉共 6 次。韩可读旧口令和新约定，厉只可读旧拒绝事件。旧档案、楼文与哈希不变 |

### 需要去留模块处理的部分

`prototype/npc/absence.mjs` 的 `finalDepartures` 第 164 行把“他趁着厉无常走远”计为离场。`settlePresence` 第 325–328 行据此拒绝 npc_enemy_li 继续在场。此处后文仍写三人同行。需区分暂时拉开距离和真正离场，保留明确离场与楼末名单冲突的拒绝。该模块未在本分支变更。

### 复跑

在仓库根目录执行，需能读取脚本中固定的本地 QA 提交。以下目录均取新路径。按根 README 准备本地 esbuild。只用脱敏固定回包和隔离宿主，禁用网络请求，未启动 TT、未安装或推送。常规分离美术包只复制脚本、数据与样式到观察目录。回放只调整 QA 按包加载的发行标识，不写冻结包。

```powershell
$qa = 'extension/qa-rc-private-speech-r9'
node extension/pack-tt.mjs $pack --split-art
node "$qa/prepare.mjs" $before $frozenAddon before
node "$qa/replay.mjs" $before
node "$qa/prepare.mjs" $after "$pack/cultivation-remake" after
node "$qa/replay.mjs" $after
```

`$frozenAddon` 指 R8 成品的 cultivation-remake 目录。合入独立去留修复后用集成包重新准备新的 `$after`，末行改为 `node "$qa/replay.mjs" $after --integrated`。该模式要求原文首次提交、首份真实口令原样写入、冷读与下一轮 6 项权限通过，4 份错误听者仍须被拦。默认模式记录本支的已知阻塞，不代表整楼验收。

```powershell
node extension/art/控制面板/生成底稿.mjs
node --test --test-concurrency=4 "extension/art/**/*.test.mjs" "extension/*.test.mjs" "prototype/**/*.test.mjs"
node --test extension/qa-live/run.test.mjs
```

全库 2303 项与另列的固定宿主 42 项均通过，含本支新增的 6 项。历史剧情 629 项另在 `$after` 的 extension 下原样提取 `e865570:extension/qa-story`、`10b2d4b:extension/qa-story-r1`、`07e23b4:extension/qa-story-r2`，从该观察目录执行以下命令，629 项通过。

```powershell
node --test --test-concurrency=2 "extension/qa-story/*.test.mjs" "extension/qa-story-r1/*.test.mjs" "extension/qa-story-r2/*.test.mjs"
```

包树哈希按包根相对路径排序，统一用正斜线。每项由文件 SHA-256 小写十六进制、两个空格、路径和 LF 组成，将这些行依次拼接后取 UTF-8 SHA-256。
