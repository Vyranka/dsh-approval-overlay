# DSH 权限审批浮窗

面向 Windows 的 DSH Desktop 插件：DSH 窗口不在前台时，用原生桌面浮窗显示工具权限审批；DSH 在前台时继续使用页面内审批。插件同时处理任务完成提醒。

## 功能

- **前后台一致**：DSH 在前台使用原生页面审批；在后台时由浮窗接管。浮窗尚未回答时切回 DSH，浮窗关闭并把请求交回页面，同一请求不会同时保留两个回答入口。
- **审批内容清晰**：状态条只显示 `工具·会话名`，子代理追加 `·子代理`；理由里重复的 `工具名 + JSON` 会被去掉，参数只展示一份，权限范围和必要说明保留；长内容可滚动。
- **原生浮窗**：置顶显示，请求排队，一次只显示一个；播放默认提示音，不抢焦点；不接管 CUA、系统权限和 AskUserQuestion。
- **同类允许**：同一聊天内按工具名记住本次会话的允许，只保存在 Host 进程内存中；不提供系统托盘图标或菜单。
- **任务完成提醒**：独立任务完成提醒一次；带子代理、子任务或批处理的任务按根代理树聚合，整组结束后只提醒一次，并显示「全部完成」或「部分失败」摘要。
- **外观**：对齐 DSH 页面内审批卡片的浅色/深色主题；只有一层自绘圆角描边，不叠加系统边框或阴影。

## 安装与使用

1. 在 DSH 的「插件 / Plugins」页面添加本仓库的 `dsh-approval-overlay` 目录，或安装打包后的 bundle。
2. 启用插件。DSH 在前台时使用页面内审批；DSH 后台时，审批请求出现在当前前台窗口所在显示器的右下角。
3. 点击浮窗里的「允许一次」「拒绝」或「同类都允许」作答；如果先切回 DSH，本次请求改由页面内审批作答。

要求 Windows 10/11 + DSH Desktop。

## 项目结构

```text
dsh-approval-overlay/   Host 插件、WinForms helper、测试和插件说明
DESIGN.md               浮窗界面设计约束
```

## 开发与测试

helper 需要 .NET Framework 的 `csc.exe`，Host 测试需要 Node.js。

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File dsh-approval-overlay/helper/build.ps1
powershell -NoProfile -ExecutionPolicy Bypass -File dsh-approval-overlay/helper/test.ps1
node dsh-approval-overlay/tests/approval-format.test.mjs
node dsh-approval-overlay/tests/notifications.test.mjs
```

## 文档

- [插件详细说明](dsh-approval-overlay/README.md)
- [界面设计约束](DESIGN.md)
