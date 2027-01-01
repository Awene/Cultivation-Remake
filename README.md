# 本格修仙 Remake

## 安装到 TauriTavern

打开 **扩展 → 安装扩展**，只在 **Git URL** 一栏粘贴下面的地址。

```text
https://github.com/Awene/cultivation-remake.git
```

**「分支或标签名称」留空。** 点「仅为我安装」或「安装」，核对来源后确认。

本次试玩面向 Windows 版 TauriTavern 2.5.1。首次下载约 204 MiB。若下载超时，可从[试玩版发布页](https://github.com/Awene/Cultivation-Remake/releases/tag/v0.1.0-playtest.1)下载 `Cultivation-Remake-v0.1.0-playtest.1.zip`，按包内说明手动安装。GitHub 自动生成的 Source code 压缩包不适用。

## 第一次开局

1. 在扩展设置中打开「本格修仙 · 重构引擎」的「控制面板 · 环境检测」，选择游玩版本。
2. 为规划和结算选择支持工具调用的 Agent，另在酒馆配置正文模型和预设。模型服务和预设需自行准备，在线调用可能收费。
3. 点「导入所选版本到酒馆」并确认。打开单人卡「本格修仙-Remake · 2442f7e2」，点击首楼雨景开始新局。插件会生成入口卡，无需另下 PNG。

## 更新与反馈

通过 Git 安装的玩家可在「管理扩展」中检查更新。已手动安装同一版本的玩家无需重复安装。请保留旧版插件和存档，避免合并新旧目录。

遇到问题请打开控制面板的「异常反馈」，核对并复制简短描述，再[提交试玩异常](https://github.com/Awene/Cultivation-Remake/issues/new?template=bug_report.md)。GitHub 需要登录，提交内容公开。请写明复现步骤、预期结果、实际表现和酒馆版本。

也可以只在本地保存报告。若要附上脱敏 JSON，请在选中文件前检查内容，选中即上传。请勿上传密钥、连接配置、聊天原文或存档。

---

当前默认分支提供可安装的试玩版。开发者可查看[稳定源码](https://github.com/Awene/Cultivation-Remake/tree/main)和[开发分支](https://github.com/Awene/Cultivation-Remake/tree/dev)。提交代码改动时请将目标分支选为 `dev`。
