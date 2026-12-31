# R4 导卡修复与离线验收

2027-01-01，分支 `remake/rc-ui-r4`，从 `cff849ee0a07b5fcc378079c97bd78b164040916` 独立检出。仅调整[原生交付模块](../cultivation-remake/src/entry-import.mjs)。控制面板继续使用原有 `prepareEntry` 和 `deliverEntry` 接口。没有改动面板显示、配置检查、游戏规则或存档。

## C-R3-01

原先补读完成时使用请求发起时的列表下标。角色移位后，旧位置已是其他角色，本次补读的等待标记没有释放。宿主在下一轮轮询前再次精简列表，此后就会跳过应补读的头像。

现在按头像从当前宿主上下文定位完整行。需要按序号补读的旧宿主也在调用前临时换算当前位置。补读回调仅解除这一轮的去重标记。即使补读函数返回了正确数据，角色库未写回也不能确认。仍须等全部新增候选可核对，连续两次得到相同候选集合与唯一匹配，检查本次编号、发行、名称和绑定信息。轮询间隔 150 毫秒、总时限 10 秒不变，不自动重发。

| 原断言 | R3 母版 | R4 新打三包 |
| --- | --- | --- |
| `entry-stress --burst` | 18/24。按头像和按序号两种接口各 3 次漏确认 | 24/24。6 个原反例均确认正确，PNG 各交付一次 |
| 异步移位再精简的轨迹，括号内为位置和是否可读到本次编号 | (1,否) → (2,是) → (2,否)，读 1 次后超时 | (1,否) → (2,是) → (2,否) → (2,是)，补读 2 次后确认 |

## 回归范围

三包原导卡矩阵共 201/201。每包按首轮、R1、R2 双窗口、R2 变体、R3 连续刷新、R3 短间隔分别为 13、19、5、13、9、8 项。包括取消与过期按钮、配置更换、卡面失败后手动重试、64 张干扰卡、晚回执、旧卡保护和分批详情。旧断言未修改。加上新增交错对照，正式包导卡为 213/213。

相关原单测 91 项及单独筛选的选版入口回归 1 项通过。连同新增 10 项，合计 102/102。

三包地图 36/36。原短屏 18、独立滚动 6、转向与手势 12 组。地志、拖图、缩放、键盘、日夜、焦点、草稿及内框卸载通过。三包各自从无卡进入选版、警告确认和原生控件，四种灵宝图标、雪谷两仪合道炉开局、保存回读和版本绑定均通过。

## 新增对照

- [独立单测](../entry-import.test.mjs) 10/10。每次读取都提供新的上下文快照，连续三次精简重建。不同号、手动无编号不影响本次合法导入。重复号不能确认，只有函数返回值且列表未写回时超时。第一张卡的读取同步重排了列表时，第二个请求仍只读目标头像。把相同用例指向 R3 常规包时 3/10，通过 R4 三包分别为 10/10。按用例计一次。
- [正式入口双候选交错](interleaved.mjs) 12/12。每包 320 像素下各 4 组，按头像或按序号，分别搭配同名不同号或同名同号。手动延迟第一张卡的详情，第二张补读三次且两次再次精简。第一张未返回时保持等待。其后不同号确认、重复号拒绝各 6 次。每组双击只交付一份，旧卡和草稿不变，模型调用和聊天写入次数均为 0。

## 构建与复验

三包均用本工作树的 `pack-tt.mjs` 生成，发行标识 `official/dd72cea341d5a2b5dfd8e85c8495a36f5d3c6adc6f37b7ebee62039e942abf12` 保持一致。拆图 865、常规 844、高清 6239 个文件。逐文件比对 R3 母版，实际改动只有 `src/entry-import.mjs`，另有 `ui/control/library.mjs` 因独立检出的 CRLF 与母版 LF 存在字节差异，转换换行后逐字节一致。未修改该文件。

在工作树根使用项目现有 Playwright 与 Edge。`$packs` 是库外专用输出目录。各历史入口用例取原提交内容，不改已有断言。

```powershell
node --test extension/entry-import.test.mjs
node --test extension/onboarding.test.mjs extension/entry-template.test.mjs extension/control.test.mjs extension/reader-replies.test.mjs extension/status.test.mjs extension/theme.test.mjs extension/folio.test.mjs extension/folio-loadout-regression.test.mjs extension/tutorial-math.test.mjs extension/backup-file.test.mjs extension/backup-graph.test.mjs extension/opening.test.mjs extension/opening-atlas.test.mjs extension/opening-presets.test.mjs
node --test --test-name-pattern=选版入口卡 extension/memory.test.mjs
node extension/pack-tt.mjs "$packs/tt" --split-art
node extension/pack-tt.mjs "$packs/regular"
node extension/pack-tt.mjs "$packs/full" --full-map
foreach ($name in 'tt','regular','full') {
  $pkg = Join-Path $packs $name
  node extension/qa-rc-ui-r4/interleaved.mjs $pkg
  node extension/qa-rc-ui-r2/receipts.mjs $pkg
  node extension/qa-rc-ui-r3/atlas.mjs $pkg
  node extension/check-onboarding.mjs $pkg furnace --shallow
}
```

R3 的 `9194b1c:extension/qa-host-ui-r3/entry-stress.mjs` 传单包父目录，分别带与不带 `--burst`。`609b33e:extension/qa-host-ui/entry-cases.mjs`、`5fa4682:extension/qa-host-ui-r1/entry-races.mjs`、`56bb5f4:extension/qa-host-ui-r2/entry-variants.mjs` 均传单包父目录。保留原脚本相对目录层级。`56bb5f4` 的 `short-map.mjs` 传三包父目录，额外以 `CHAT_SCROLL=1` 和 `MOTION=no-preference` 测独立滚动容器。

本轮只用离线浏览器、合成宿主和固定数据。未启动真实 TT，未访问正式档案、日用配置或付费模型。Gemini USD 0，DeepSeek CNY 0。新宿主时序仍需在获安排的真实 TT 时段复验。已被酒馆收下的角色不回滚、不删除。
