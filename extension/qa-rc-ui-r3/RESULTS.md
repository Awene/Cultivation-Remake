# R3 短屏舆图和原生导卡验收

2027-01-01，`remake/rc-ui-r3` 从 `19a2a4c701fbdb14a8581c438c434b931315b7e9` 独立检出。发布身份仍为 `official/3248ed757e9af455e21b8ba543f98eaaf8b60abbc81abe789a039b251836383f`。仅改宿主显示和导入确认，未改玩法、存档、发行身份或美术素材。

## 复现和结果

1. **C-R2-01**　冻结版常规包在 320×390 下搜索「松津城」，地志按钮中心落在 y=423。内框高 702，触摸被画布接收，原脚本两次均无法收起地志。[宿主](../cultivation-remake/ui/status/frame.mjs)现在保留原楼层的占位，在全图期间将同一个内框提升到可见层，跟随宿主可视窗口及列宽。关闭和卸载均撤销观察、监听和占位。[地志与底栏](../folio/舆图.css)在窄屏上下排列。[舆图](../folio/舆图.js)打开地志时先收州域目录，手动缩放后随画布尺寸保留相对倍率，修复测试中发现的 150% 自动跳回 114%。三包六次短屏触摸的地志按钮上沿均约 y=190，直接点按可达。[查看完整包截图](short-390.png)
2. **C-R2-02**　冻结版常规包同时收到两个精简头像，第二份详情滞后 500 毫秒，回读首份时误报成功。原扩测 12/13。[导卡回读](../cultivation-remake/src/entry-import.mjs)现在逐个跟踪新增同名或暂未命名候选。详情仍在读取、精简资料尚未补全或补读的头像临时消失时均不确认。连续两次读库的候选及匹配头像集合相同，且仅一张符合本次关联号、名称、发行和绑定条件才确认。维持 150 毫秒轮询、10 秒总时限。重排不影响判定，超时只请玩家检查角色库，不重发。该校验只针对本轮读库期间已出现的候选，不会删除或撤回酒馆已收下的文件。

## 离线证据

| 检查 | 三包合计 | 结果 |
| --- | ---: | --- |
| 原 111 项 | 39 + 57 + 15 | 全通过。取消、旧按钮、双击、手选文件、旧卡保护、配置重审、双窗口交错和超时后手动重试 |
| R2 导卡变体 | 39/39 | 同编号两份分批到达均未确认。不同编号两种顺序、64 张干扰卡、8.3 秒慢回执均可成功 |
| 原短屏脚本 | 18/18 | 外高 360、390、430 的鼠标及 390、740 的触摸。地志首次就在视口，定位、方向键、全览、放大、关闭和焦点还原均通过 |
| 原脚本追加独立滚动容器和动效 | 6/6 | 每包各一次 390 高和 740 高触摸 |
| [转屏与手势](atlas.mjs) | 12/12 组 | 每包四组。转屏和桌面切换、地志原生滚动和单指拖图及双指缩放、键盘退出及日夜切换、打开时卸载内框。保留原聊天滚动位置和草稿 |
| 正式包入口 | 每包均通过 | 无卡选版、精简列表补读、雪谷两仪合道炉开局及保存回读。人物志楼层、名册、各卷、日夜、键盘、校录、常规底图和高清瓦片 |

[单测](../onboarding.test.mjs)新增八个对照，覆盖同编号、不同编号、手动卡、写回前有临时值、补读头像消失后返回、只返回不写库、第二份挂起及失败。选取的七个测试文件共 35/35，另验选版入口卡及旧档优先 1/1。源码双版本入口通过。楼层生成检查、扩展静态检查、151 项镜像、60 份文档链接通过。三包的 entry-import.mjs、frame.mjs、volume.js、volume.css 逐字节与工作树一致。

本轮使用离线 Edge、模拟宿主及合成聊天。未启动真实 TT，未用实体手机或系统软键盘，未读取日用配置。Gemini 和 DeepSeek 均为 0 请求，费用 $0 和 ¥0。建议整合后在独占的隔离 TT 复核切换角色和原生精简卡回读，在真实移动 WebView 复核软键盘开合。

## 复跑

从库根执行。准备仓库使用的 playwright-core 和 Edge。`$packs` 设为库外新建空目录的绝对路径。旧 QA 脚本按下表的 Git 对象读取，原断言逐字节校对一致。运行时将原文作为 Node 模块从标准输入传入，工作目录设为 `extension/qa-rc-ui-r2` 以解析相对依赖。

| 提交 | 路径 | 参数 |
| --- | --- | --- |
| 609b33e | extension/qa-host-ui/entry-cases.mjs | 各包父目录 |
| 5fa4682 | extension/qa-host-ui-r1/entry-races.mjs | 各包父目录 |
| 56bb5f4 | extension/qa-host-ui-r2/entry-variants.mjs | 各包父目录 |
| 56bb5f4 | extension/qa-host-ui-r2/short-map.mjs | 三包公共父目录，MOBILE=1。第二次再设 CHAT_SCROLL=1 和 MOTION=no-preference |

```powershell
node extension/build-folio.mjs --check
node extension/pack-tt.mjs "$packs/tt" --split-art
node extension/pack-tt.mjs "$packs/regular"
node extension/pack-tt.mjs "$packs/full" --full-map
node --test extension/onboarding.test.mjs extension/entry-template.test.mjs extension/folio.test.mjs extension/status.test.mjs extension/theme.test.mjs extension/folio-loadout-regression.test.mjs extension/opening-atlas.test.mjs
node --test --test-name-pattern=选版入口卡 extension/memory.test.mjs
node extension/check-onboarding.mjs
foreach ($name in 'tt','regular','full') {
  $pkg = Join-Path $packs $name
  node extension/qa-rc-ui-r2/receipts.mjs $pkg
  node extension/qa-rc-ui-r3/atlas.mjs $pkg
  node extension/check-onboarding.mjs $pkg furnace --shallow
  $env:REMAKE_FOLIO_PACKAGE = Join-Path $pkg 'cultivation-remake'
  $variant = if ($name -eq 'full') {'--full-map'} else {'--standard-map'}
  node extension/check-folio.mjs $variant
}
```
