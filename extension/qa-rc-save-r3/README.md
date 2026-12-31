# D 组 R3 分支恢复点修复与验收

**恢复点专项通过，整版仍不能据此放行。** 代码和用例提交 `9d285285aeff13f9a7cec8811961d3a87355c903`，基于 R2 `19a2a4c701fbdb14a8581c438c434b931315b7e9`。本次只用 Node、固定回包和 Edge 模拟宿主。真实酒馆、玩家档、收费模型均未使用，Gemini 和 DeepSeek 各零请求、零费用。见[机器证据](evidence.json)。

## 修了什么

R2 先检查所选末楼和分支引用，后打包检查所有祖先。当正式封装查出错误，两个下载入口仍用前一个结果提示成功。真实 R2 证据提交为 `925bf1b19de7393c4e9f56ea01132e370c806488`。

- `controller.exportPoint(choice)` 保留返回结构。正式发行的 `verified` 取决于与导入共用的 `checkBundle`、`validateRestoreRows` 和最后封装。按原坐标验证所选链，再把副本改号为 0 号候选重新核对。不会把未选兄弟、所选楼之后的剧情或玩家连接打入分支。
- 操作栏和控制面板通过 `downloadPoint` 调用 `controller.preparePointDownload(choice)`，返回 `{point,file,verified}`。有效时下载已经核过的封装。无效时仅提供未转换的 S2 分支，标明原始资料。两处文件名统一为 `Remake-恢复点-楼号-时间.json` 或 `Remake-原始资料-楼号-时间.json`。开发目录旧版可读性标记留供开发自查。未改文件格式、导入限制或发行标识。
- 出现校验问题且仍可保全时，不输出改号中间件。源分支、草稿或聊天在封装期间变化时中止。下载确认后不再重打包。导入仍要在新空聊天核对目标条件，导出通过不保证异机已装齐依赖。
- 合并时保留宿主控制器新增方法，以及两处下载入口的选择与页面有效性检查。若其他分支也改 `host-tt.mjs`、`ui.mjs`、`ui/control/index.mjs`，按函数合并。未改死亡、轮回、授权和正文规则。后续统一冻结后由主控另行安排真实 TT。

## 验收结果

| 范围 | 结果 |
| --- | --- |
| 旧 D 组、关联、历史输入 | 543/543、158/158、36/36，另有 300 轮冷启动。关联与备份源码两组有重叠，不累加。备份、快照与记忆组合新增 5 项后 163/163。包含旧式文件、同楼重新生成、存活候选续玩和分支恢复。 |
| R2 扩测 | 共 435/480。存档范围 363/363，每包 65 组分支、44 组恢复和竞态、12 组恢复点。修前拆图恢复点仅 5/12，修后三包各 12/12。七类误标为冷热祖先损坏、重置或换受蛊人、中途获得或更换灵宝、过期缺口。 |
| 另由核心组处理 | 三包均余 6 条意图误施与 9 条规划、正文、记忆冲突。15 条复现初始输入对应 45 次失败，完整编号见证据 `remaining`。既有 QA 输入、断言、失败退出码全部保留。 |
| 两个下载入口 | 使用 R2 真实 TT 那批合成输入，先核 SHA-256。3 包 × 12 个分支 × 2 入口共 72 份，360 暗色和 1120 亮色，键盘定位与确认。逐份检查实际文件名和内容，送进独立模拟空聊天预检、尝试导入。18 份写入一次且逐楼候选及状态一致，54 份仅保全且目标不变。源聊天零写。另测 12 次取消不下载。原有备份、双页恢复、11 页控制面板共 7 项脚本通过。 |
| 大档与边界 | 512 MiB 前一字节和整限均核对 600 候选，超一字节零写。实际历史输入 `gu`、`legacy`、`spread` 拒绝，`edits` 导入并逐候选核对。三包各 6 个缺少原发行的旧文件拒写。单槽 16 MiB、宿主 200 MB、低堆高熵、5000 轮双候选均通过。 |
| 连续游玩 | 312 天、627 次正文、11 次重建、590 个冷槽。第 62、306、312 天分别导出并恢复后续玩。约 90.5 秒，进程峰值 RSS 812 MiB。300 轮所选链冷读约 4.42 秒，热复查均值约 28 毫秒。多组同时运行，耗时仅作观察。 |

## 离线重放

在本分支根目录运行。需要 Git 内原 QA 对象、R2 母版、上述真实 QA 提交的只读目录、Node 24、项目地图的 playwright-core 和 Edge。只用新建的外部目录。以下步骤不调用任何原生酒馆脚本。R2 的 `tt-inputs.mjs` 每次生成随机候选 ID。`pin-input.mjs` 用本组记录的 264 个合成 ID 还原父候选和修订字段，随后必须匹配真实 TT 验收时的整份输入摘要。已重建核对一致。该过程只用于合成输入，不会修改待验快照或真实聊天。打包使用项目原有构建依赖。离线 QA 分三组可独立运行。检查非零结果时先确认具体失败和日志完整性。

```powershell
$d='extension/qa-rc-save-r3'
$qa='F:/Cultivation-Remake-ReleaseQA/Cultivation-Remake-qa-persistence-r2-tt/extension/qa-persistence-r2'
$m='D:/application/Tavern/settings/git/世界书/remake-qa-r2-19a2a4c'
$dir='F:/Cultivation-Remake-ReleaseQA/D3-restore-'+[guid]::NewGuid().ToString('N')
$logs="$dir/logs"
$bin="$dir/build1"
$test="$dir/run1"
New-Item -ItemType Directory -Path $dir,$logs,"$dir/temp"|Out-Null
$env:TEMP="$dir/temp"
$env:TMP=$env:TEMP
$env:REMAKE_ESBUILD=(Resolve-Path "$m/src/map/node_modules/esbuild").Path
$env:REMAKE_FOLIO_INSET='8'
$env:PYTHONUTF8='1'
node "$qa/prepare.mjs" "$dir/replay" $m *> "$logs/prepare.log"
node "$qa/tt-inputs.mjs" "$dir/replay" tt
node "$d/pin-input.mjs" $dir
node --test-reporter=tap "$qa/points.mjs" "$dir/replay" tt *> "$logs/points-before.log"
node extension/pack-tt.mjs "$bin/tt" --split-art
node extension/pack-tt.mjs "$bin/regular"
node extension/pack-tt.mjs "$bin/full" --full-map
node "$d/stage.mjs" "$dir/replay" $bin $test *> "$logs/stage1.log"
foreach($mode in 'baseline','new','capacity'){
  node "$qa/replay.mjs" $test $mode *> "$logs/${mode}1.log"
}
Copy-Item -LiteralPath "$logs/prepare.log" -Destination "$test/logs/prepare.log"
node "$qa/summarize.mjs" $test "$test/evidence.json"
node --test --test-reporter=spec extension/backup-file.test.mjs extension/backup-graph.test.mjs extension/memory.test.mjs *> "$logs/backup-plus.log"
node extension/check-backup-ui.mjs *> "$logs/check-backup-ui-src.log"
foreach($p in 'tt','regular','full'){
  node extension/check-recovery-ui.mjs "$bin/$p" *> "$logs/check-recovery-ui-$p.log"
  node extension/check-control-ui.mjs "$bin/$p" *> "$logs/check-control-ui-$p.log"
  node "$d/ui.mjs" $test $p "$dir/r2-points.json" *> "$logs/ui01-$p.log"
}
node "$d/collect.mjs" $test $logs $qa "$dir/summary.json"
```

`stage.mjs` 逐包核对 347 个运行文件，只允许本分支的 7 处产品变更且与当前源码一致。修前复现、`new`、原始汇总和 `collect.mjs` 仍返回 1。后续统一版需按新发行重建夹具，本报告的对照数仅用于重现本分支。
