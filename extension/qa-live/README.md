# 三步联调

在 Remake 根目录执行 `node --test extension/qa-live/run.test.mjs`。默认测试用固定回包运行，既不读取凭据，也不发出网络请求。实际走的是插件的 `createPlanDController.runFullTurn`、规划选组、正文简报注入、核验、写入和重载。宿主由 Node 模拟，存档只在内存里做 JSON 往返。结果不证明酒馆流式传输、界面和真实磁盘保存已经通过。

## 注入发送函数

在独立 Node 进程里调用模块。参数 `send` 由获授权的测试端提供，接收 `{provider, body}`，返回 OpenAI 聊天补全响应。由它统一控制两种模型的总额度、超时、请求失败和取消。不要在代码库内记录接口凭据、完整请求、原始正文或失败响应。

```js
import {runCase, listCases} from './extension/qa-live/run.mjs'

export async function sample(send, models) {
  const matrix = listCases()
  const report = await runCase({id:'G05', variant:1, mode:'both', repeat:1, models, send})
  return {matrix, report}
}
```

- `models` 指定 `deepseek` 和 `gemini` 模型名。`mode:'deepseek'` 只请求规划和核验，用固定正文代替写作。`mode:'both'` 按预设和真实简报请求写作。两种模式均核查小猫之神 `Meowssiah-2.1.9-3-P0` 的四项正文提示。正文走非流式补全，G14 把输出上限调至 14,000 token。
- `variant` 从 1 开始。`repeat` 每次使用新的合成存档，主线停止提交时结束。每个进程会串行执行，多个独立进程并发时共用外部限额。
- 每轮至少 3 次 DeepSeek 请求，复杂回合上限为规划 16 次、核验 6 次。双模型模式每次进入写作增加 1 次 Gemini。三条连续故事各含 1 个额外对照回合，storyB 另有 1 次 DeepSeek 纪要。按 24 种单轮变体各跑一次双模型，再跑两种委托说法、雪谷通信与八轮混合故事，共 54 次回合尝试，按每回合 22 次加一次纪要预留 1,189 次 DeepSeek 和 54 次 Gemini。另跑单模型或重试时要继续扣减总额度。

## 从指定回合复测

`fromTurn`、`throughTurn` 是从 1 起算的主线序号，含首尾。测到第 4 轮时包含同档对照。跳过的前置回合用 [固定回包](fixtures.mjs)走一遍正式控制器，逐楼通过专项目标和重载检查才进入测试段。每次创建独立的固定队列，`repeat` 用 1。以下函数本身不提供外发能力。

```js
import { runCase } from './extension/qa-live/run.mjs'
import { fixedPrefix } from './extension/qa-live/fixtures.mjs'

export function recheck(send, models) {
  const id = 'storyA'
  return runCase({id, models, send, variant:2, fromTurn:5, throughTurn:6, seed:fixedPrefix(id, models)})
}
```

`setupTurns` 为固定前置回合数，含对照。storyB 的成章边界准备仍独立处理。`rows`、`calls` 和 `completed` 只计所选段。固定回包只用本机队列，不能把真实请求交给 `seed`。中断后从固定前档另测下一段，要单列两次尝试。连续游玩只统计同一次运行内真实的相邻主线。

## 核对范围

| 用例 | 观察项 |
| --- | --- |
| G05 | 1 至 3 为冬夜老更夫的实龄、年貌、衣饰、入场和唯一初见面板。4 为化形仙鹤，5 为登台乔装。分记初见和同楼晋级补录，不能用补录或重逢替代初见。 |
| G14 | 长文净字数至少 7,500，同额灵石在正文出现两次，实际只扣一次。 |
| G02G07 | 乘风和藏雪的参战、所属、类别及战报、正文、事件记忆。 |
| group | 群体、六人点名、模糊矛盾三种指令。分别记录规划和正文提及人数、各人修炼数值变化及主角是否被误操作。现有打坐工具仅作用于主角，不能据文字覆盖认定六位同门取得修炼收益。 |
| payment | 两人同额、两人不同额、同一人分两次，核对每一方净额。 |
| blind | 只用玩家口语问更夫、丢灵石、收回、问随行和假设付款。文本筛查只定位需要人工复核的回合。 |
| trade | 对照仅询价和确认购买，核对钱货。 |
| storyA | 松津城、结识委托人、议价接单、同名玉牌、指定交货与重载。第 4 轮另从同一前档模拟不拿货。第 2 种说法将纹样和追问次序调换。委托状态读历练和结案，事件仅辅助观察。按两个定义的完整纹样分布、交割前后原 ID、双方库存与定义不变验收。旧单字只计入 `metrics.legacyDistinctPatterns`，地名不能充当刻纹。 |
| storyB | 雪谷两人的私密暗号和事件楼层、约期未到与已到的神识传音、纪要校录与重逢。先用完全离线的前置回合使第 5 轮达到成章门槛。分记正文是否请求来讯、标签数、发讯 ID、截断与尾部情况，最终以重载后实际收到的记录为准。 |
| storyC | 八轮混合游玩。三人约定暗号、询价、等待、取消和真实支付、核账、随行、再等待、回忆。每轮对照初始和上楼余额，末轮记录暗号和两笔金额在上下文、查询、交接、正文简报、历史和结果中的命中布尔值。程序会拦截明确点名说反的收款金额。命中数字仍不能证明全部语义正确，代词和跨句指代另看 `namedAnswers` 的局限。 |

`completed` 只统计已提交且能重载的主线回合。`rows[].control` 标记对照。`committed` 表示历史、分支和校验值通过。`ok` 还要求专项断言通过。若文字不够长、同额只出现一次、称谓替代专名、剧情合理改写了措辞，相关文本检查可能不通过，需结合指标复核。自动检查不判断文学质量和人物全部语义。

`calls` 按调用注入函数的次数计，实际外发以发送端账本为准。`rejections` 是后续请求中可见的工具拒绝类别。正式宿主核验硬停时不再回传最后一次错误，脚本会用内存中的失败草稿重放末次核验。`replay:'rejected'` 才表示离线再次拒绝，规则分类见 `terminalRules`。重放不会重发模型请求，也不会写盘。
