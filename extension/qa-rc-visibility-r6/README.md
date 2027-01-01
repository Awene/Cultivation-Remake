# R6 隐蔽动作、公开后果与记忆知情人

以 `b66e644f9f4e8a1e1ce941f6a6a55c634ca5927e` 为基线，只修改隐蔽行动与知情核对。规则见[天地灵宝](../../doc/变量/天地灵宝.md)，R5 原样本来自 `b3a10b9c608c5edee125c18c9ea057ac7c141eaf` 的 `extension/qa-story-r5`。仅离线模拟宿主，未发模型请求、启动真实酒馆或迁移历史数据。

## 交接边界

- [场景核对](../cultivation-remake/src/scene-visibility.mjs)与[回合入口](../cultivation-remake/src/slice-session.mjs)读取本次输入、交接、正文、实际战斗和候选事件。隐身动作和事后的可见反应可以有两份不同受众。混合记录会收到可重提的错误，不能只删摘要中的几个字再把原因带进引文、关键词、更新附注或精选记忆。核验通过后提交前再查一次。
- [披露证据](../../prototype/memory/disclosure.mjs)新增 `directAccounts`，沿用说话人、称呼、接收人、未听清及撤回判断。只把实际传达的内容授权给收件人，追加旧事时仍走既有完整知情校验。计划可见人不是永久封锁名单。无魔戒时普通隐匿被当场识破、他人独立施术、公开事后解释有独立对照。
- 保留三段协议、常驻提示、存档结构和计算规则。下一楼沿用当前候选的 `knownBy` 展开规划和作者引用。禁止以所有在场者均知情代替分拆，未给旧档推测补写名单。已在历史中错误授权的事件不会自动修复。
- 战外明确看破主角的魔戒隐身、针对仍然隐身的主角直接反击，或明说平然立场直接产生知识、强改关系，可识别时按正文冲突暂停。普通接纳、传闻、否定、假设、人物对白及交战不据此更改结算。

## 原例和对照

[结果记录](result.json)保留原核验请求、退回原因、补正后事件、两次写盘标志、下一楼简报授权和兄弟候选。原始 DS 第 4 号回包对固定正文提出的混合见闻被拒，余两次补正机会。重提的第一条只给 player，第二条写林弦看到竹匾翻面和现身打招呼。重读后仅对后者显示“在场均知情”。随后显式请求林弦引用两件事，作者仅收到公共一条。新候选单独保存可见后果，回切原候选仍有两条记录。补正由脚本给出，尚未验证模型能否自行拆分。

| 范围 | 独立分支结果 |
| --- | --- |
| 原 32 条固定回包 | 28 条符合原判据。原魔戒看破反击例已暂停。G2、negative-ordinal、negative-again 仍把正常否定暂停，交由核心分支核对。prose-field 仍允许有歧义的自由剧情 |
| 原 11 项复现 | 原脚本在 ds-ring 处返回 1。它要求原错误混合事件必须照旧落盘，没有提供退回之后的响应。保留此输出，另测原错误回包被拒、补正完成与重载。其余 10 项用原断言全过，含分拆和事后告知两个对照 |
| 原先两条未完成轨迹 | ds-field 的观察器解析中断和 ds-cold 的批次上限没有完整工具回包，沿用原脚本跳过，未并入 11 项 |
| 新增单测 | [19 项](../visibility-r6.test.mjs)覆盖身份与受众、非魔戒隐匿、拒说、撤回、明确再许可、旁观、事后告知、旧事、平然与战斗边界、正式接口重提 |
| 三包增量 | [包清单](packages.json)中 tt 872、regular 851、full 6246 个文件。各包专项 228/228，零跳过，原固定和补正回放各自复核，三份 result 完全一致 |
| 源码测试 | 全库 2241/2241，控制面板底稿另 8/8，均无跳过 |

**保留限制**　prose-field 描述初见者已知姓名师承并放下账本讨好，但未说明消息来源或直接归因于能力。初见可以发生在已经听说对方之后。该注入样本的关系、好感和记忆未变，没有把所有类似叙述设成硬冲突。自然语言识别不能覆盖任意改写、跨段转述、多层反讽或隐去主体的因果。仍需统一候选复验与后续真实双模型测试，不能把脚本补正当作实际模型行为。

## 复跑

从本分支根目录运行，需当前项目的 `map/node_modules` 和历史 QA 提交。全部输出写入新的 F 盘目录。

```powershell
node extension/build-control.mjs
node extension/art/控制面板/生成底稿.mjs
node --test --test-reporter=spec 'extension/art/控制面板/试阅.test.mjs'
node --test --test-concurrency=3 --test-reporter=spec 'extension/art/**/*.test.mjs' 'extension/*.test.mjs' 'extension/qa-live/*.test.mjs' 'prototype/**/*.test.mjs'
$dir = Join-Path 'F:/Cultivation-Remake-ReleaseQA' ('verify-visibility-r6-' + [guid]::NewGuid())
pwsh -NoProfile -File extension/qa-rc-visibility-r6/check.ps1 -Out $dir
```

[准备脚本](prepare.mjs)核对三包模块与源码及镜像的逐文件哈希。初次打包测试缺少旧断言的原型导入、备份工装和地志，补齐这些隔离依赖后重跑。[对照脚本](compare.mjs)不覆盖原件，另建临时副本仅排除已独立验证的 ds-ring。各包保留原始 fixed、original 输出和独立 result。
