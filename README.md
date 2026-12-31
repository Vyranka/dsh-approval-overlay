# DSH 权限审批浮窗

面向 Windows 的 DSH Desktop 插件：DSH 窗口不在前台时，用原生桌面浮窗显示工具权限审批；DSH 在前台时继续使用页面内审批。插件同时处理任务完成提醒。

当前版本：**v1.0.6** · [发行说明](https://github.com/Vyranka/dsh-approval-overlay/releases/tag/v1.0.6)

## 功能

- **审批处理模式**：聊天输入框左下角、“在工作区内修改”右侧提供审批模式入口，手动审批（默认）、半手动审批、自动审批三选一；菜单向上展开，切换前有风险确认。模式是全局设置，插件详情页保留同步配置并持久化，不显示桌面顶部实时状态条。
- **自动审批边界**：半手动审批只在当前根任务执行电脑操控工具时生效，自动审批只处理一次性工具权限审批；不会自动回答普通问题、CUA 会话授权或系统键鼠授权。
- **前后台一致**：DSH 在前台使用原生页面审批；在后台时由浮窗接管。浮窗尚未回答时切回 DSH，浮窗关闭并把请求交回页面，同一请求不会同时保留两个回答入口。
- **审批内容清晰**：状态条只显示 `工具·会话名`，子代理追加 `·子代理`；理由里重复的 `工具名 + JSON` 会被去掉，参数只展示一份，权限范围和必要说明保留；长内容可滚动。
- **原生浮窗**：置顶显示，请求排队，一次只显示一个；播放默认提示音，不抢焦点；不接管 CUA、系统权限和 AskUserQuestion。
- **同类允许**：同一聊天内按工具名记住本次会话的允许，只保存在 Host 进程内存中；不提供系统托盘图标或菜单。
- **任务完成提醒**：独立任务完成提醒一次；带子代理、子任务或批处理的任务按根代理树聚合，整组结束后只提醒一次，并显示「全部完成」或「部分失败」摘要。
- **外观**：对齐 DSH 页面内审批卡片的浅色/深色主题；只有一层自绘圆角描边，不叠加系统边框或阴影。

## 安装与使用

1. 在 DSH 的「插件 / Plugins」页面添加本仓库的 `dsh-approval-overlay` 目录，或安装打包后的 bundle。
2. 启用插件；在聊天输入框左下角或插件详情页选择审批处理模式（默认手动审批）。切到半手动审批或自动审批前会显示风险确认。
3. DSH 在前台时使用页面内审批；DSH 后台时，审批请求出现在当前前台窗口所在显示器的右下角。
4. 点击浮窗里的「允许一次」「拒绝」或「同类都允许」作答；如果先切回 DSH，本次请求改由页面内审批作答。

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
node dsh-approval-overlay/tests/automation.test.mjs
node dsh-approval-overlay/tests/approval-format.test.mjs
node dsh-approval-overlay/tests/notifications.test.mjs
node dsh-approval-overlay/tests/compat.test.mjs
```

## 发行

- [v1.0.6](https://github.com/Vyranka/dsh-approval-overlay/releases/tag/v1.0.6)：兼容范围扩展到 DSH 0.2.2-rc.1 至 0.4.x（`engines.dsh: >=0.2.2-rc.1 <0.5.0-0`）；对等依赖下调到旧版 schemastery 3.19，Remote 桥接继续同时支持 0.4 的 `remote:` 与旧版的 `remote.` 两种键。
- [v1.0.5](https://github.com/Vyranka/dsh-approval-overlay/releases/tag/v1.0.5)：恢复 DSH 0.3.x 兼容，`engines.dsh` 同时覆盖 `^0.3.0-rc.4` 与 `^0.4.0-rc.2`；Remote 桥接同时尝试 0.4 的 `remote:approvalOverlayBridge` 与旧版的 `remote.approvalOverlayBridge`，并补充双版本兼容测试。
- [v1.0.4](https://github.com/Vyranka/dsh-approval-overlay/releases/tag/v1.0.4)：兼容 DSH 0.4.0-rc.2，更新 `engines.dsh` 与 Typert 对等依赖，并将 Remote 关联服务键迁移为 `remote:approvalOverlayBridge`。
- [v1.0.3](https://github.com/Vyranka/dsh-approval-overlay/releases/tag/v1.0.3)：修复客户端模块仍按旧包名 `@local/dsh-approval-overlay` 注册导致插件页同步失败的问题；包名改为 `dsh-approval-overlay` 后，客户端 id、桥接描述符和挂载参数统一使用新包名。
- [v1.0.2](https://github.com/Vyranka/dsh-approval-overlay/releases/tag/v1.0.2)：市场收录准备——新增 180px PNG 图标、截图清单、npm 包元数据与预构建 tarball；功能与 v1.0.1 一致。
- [v1.0.1](https://github.com/Vyranka/dsh-approval-overlay/releases/tag/v1.0.1)：聊天输入框审批模式入口、风险确认与全局持久化；移除桌面顶部实时状态条；保留既有浮窗、提醒、聚合提醒、审计与无托盘行为。
- [全部发行版](https://github.com/Vyranka/dsh-approval-overlay/releases)

## 文档

- [插件详细说明](dsh-approval-overlay/README.md)
- [界面设计约束](DESIGN.md)
