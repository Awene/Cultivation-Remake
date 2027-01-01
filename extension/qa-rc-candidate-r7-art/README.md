# R7 开局灵宝美术增量验收

## 边界与结果

开局阶段从 `9a4d6dfe5d55f2e4673d2f259223e950dfc72cbf` 合入美术 `cb701c888b8b73430a28bcbfc5aea97c0dfd6278`。合并提交 `fccb588d254f62b674f4a24998633715dc934c28` 逐路径与该美术提交一致，保留 R7 原五支祖先。此阶段不含人物志灵宝按钮。

正式包在 390×844 窗口中打开原画，退出开局的外层按钮挡住了关闭原画按钮，图包菜单也会盖住窄屏工具栏。运行提交 `ffa5f1411b658253196425db930bb90761bc4672` 仅补上宿主与内框三处样式和显示状态对接。原画按内容尺寸居中，打开时收起外层退出与备份入口，按 Esc 或点关闭原画后恢复。外层退出只在原画弹窗开启时隐藏。原始画稿、选项、授权和规则均未改。

游戏发行仍为 `official/374f327d3034e418cec9a3a0fa4f29c4b355b726444f4745662f726af65bd60b`。与 R7 逐文件对照，`lib`、`src` 内除生成的 `bundled.mjs` 外全部模块、规则数据、提示词、角色卡、人物志与删除功能文件均相同。生成的 `bundled.mjs` 仅 `artHash` 变化。开局图包、清单和界面字节有变化，R7 的实模测试不计为本轮成包实测。

| 包 | 文件 | 与 R7 字节相同 | 差异含新增 |
| --- | ---: | ---: | ---: |
| TT 分包 | 889 | 868 | 21 |
| 常规 | 868 | 848 | 20 |
| 全图 | 6263 | 6243 | 20 |

[完整包差异与指纹](packages.json)按原 R7 的 SHA-256 清单逐项核验。21 份图包均校验摘要和分段。九张 WebP 为五幅原画和四幅横幅，魔戒横向展示复用原画。TT 分包安装后以实际 blob 内容比对原图，未安装时用画心回退，关闭放大入口。五枚图标均解码到内层 WebP。

## 离线验收

- [开局浏览器记录](opening.json)来自三种正式包的插件入口、开局页面与实际控制器。无头 Edge 使用独立上下文，模拟酒馆总线、已绑定入口卡、空聊天和保存回读。常规包空选及四选一共五局，TT 装图与未装图各一局，全图包一局。8/8 均一次保存、一次回读，未触发模型。逐局核对官方来源、规则、标识及无物品或装备占位。
- 日夜、键盘上下方向与首尾键、触摸模拟、原画放大与两种关闭路径通过。覆盖 1320×884、390×844、320×390、760×392、761×570、820×1024、1024×650。背景装饰层有裁剪，实际页面和操作区无横向溢出，对外层控件遮挡另做命中测试。
- 相关开局、灵宝、图标、图包、人物志、删除和状态单测 128/128。常规成包人物志浏览器回归通过。删除原脚本在源码模式 11 组通过。只切换成包后端会使源码站点请求缺失的包内图片，改用[完整包测试入口](packed-delete.mjs)后同一批 11 组通过，保留原错误断言。真实控制器配模拟宿主，共 5 次预览、3 次提交调用，含写入失败回滚、同摘要兄弟候选和批量删除。
- 未启动真实酒馆，未使用实体手机，无付费调用。此结论只覆盖开局增量阶段。

## 复跑

使用本阶段提交和已安装的本地依赖，沿用 R7 的 `NODE_PATH`、`REMAKE_ESBUILD`、`REMAKE_PLAYWRIGHT`。从本库根运行。`$run` 是新建库外空目录，`$prior` 指向原 R7 的 `rc-5ce254d`，其中有原包和三个 `.sha256` 清单。原验收复用 R7 的依赖和清单，仅新建一套三包。初次对照发现控制面板生成物存在 CRLF 与 LF 差异，按原 R7 构建脚本生成并核对一致后同步。宿主遮挡修正只同步三份界面文件，随后重验全包摘要。

```powershell
node extension/build-control.mjs
node extension/pack-tt.mjs "$run/packs/tt" --split-art
node extension/pack-tt.mjs "$run/packs/regular"
node extension/pack-tt.mjs "$run/packs/full" --full-map
node extension/qa-rc-candidate-r7-art/packages.mjs $run $prior
node extension/qa-rc-candidate-r7-art/opening.mjs $run
node extension/qa-rc-candidate-r7-art/packed-delete.mjs $run
$env:REMAKE_FOLIO_PACKAGE="$run/packs/regular/cultivation-remake"
node extension/check-folio.mjs
$tests=Get-ChildItem extension/*.test.mjs | Where-Object {$_.Name -match '^(opening|relic|folio-delete|item-icons|art-packs|folio\.|status\.)'}
node --test --test-concurrency=3 @($tests.FullName)
```
