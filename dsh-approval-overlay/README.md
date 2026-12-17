# 权限申请浮窗（DSH 插件）

DSH 桌面版窗口不在前台时，工具审批请求会显示在 Windows 桌面右下角的原生浮窗里（当前前台窗口所在的显示器），并播放默认提示音。DSH 在前台时继续使用页面内审批。浮窗和页面审批共用同一个请求，同一时刻只有一个回答入口。

## 行为

- 只接管工具审批（`approval/request`），不接管电脑操作授权（CUA）、系统权限和 AskUserQuestion。
- DSH 桌面版窗口在前台时仍使用页面内审批；最小化、被其他窗口盖住，或 DSH 只在浏览器里时，由浮窗接管。
- 浮窗出现后，如果 DSH 回到前台，本次浮窗会关闭，请求交回 DSH 原生页面审批。轮询 helper 的前台状态（200ms）来触发交接；在交接前由浮窗作答、交接后由页面作答，避免同一请求同时出现两个答案。
- 请求在 DSH 前台到达、随后 DSH 才切走的，不补弹浮窗（请求仍在页面里等待处理）。
- 正文显示理由和按 `callId` 从会话日志中找到的调用参数。如果理由文字里同时嵌入了与参数详情相同的 `工具名 + JSON`，会把这部分从理由里去掉，只保留一份参数详情；权限范围、工具名和必要说明不会被去掉。`pwsh` 详情只显示实际命令（有工作目录时附在后面）；其他工具显示过滤掉说明、理由和授权范围后的参数 JSON。
- 参数详情最多保留 20000 个字符；正文有滚动条，过长时可滚动查看。状态条右侧只显示 `工具·会话名`，例如 `pwsh·插件制作`；子代理再接 `·子代理`。排队数跟在“等待审批”后面。
- 多个请求排队，一次显示一个；浮窗不抢焦点、始终置顶，并播放默认系统提示音。
- 「同类都允许」：同一个聊天（根会话及其派生的子代理）里，按工具名自动通过之后的审批；只保存在 Host 进程内存中，DSH 重启或插件重载后清空。不再提供系统托盘图标或托盘撤销入口。
- 请求被取消时浮窗自动移除；不额外设置超时。
- 浮窗 helper 启动失败、中途退出或通信失败时，回退到页面内审批。
- 插件卸载时仍无人回答的请求按 `unavailable` 结束，保持失败关闭。
- 仅支持 Windows 10/11 + DSH Desktop（`DSH_PROFILE=desktop`）。其他环境不接管审批。

## 任务完成提醒

- 没有子代理的独立任务：回合正常完成后仍立即显示一次「任务已完成」提醒和一次提示音。
- 有子代理、子任务或批处理的任务：按根代理树归组。子任务运行期间不逐个提醒；等整棵任务树不再有推进中的工作、根任务也回到空闲后，只显示一次完成提醒。多个组各自只提醒一次，沿用窗口的串行队列。
- 整组成功时：绿色状态条「任务已完成」，标题下方显示如「全部完成（3 个子任务）」。
- 整组部分失败或中断时：琥珀色状态条「任务部分失败」，标题下方显示如「部分失败（3 个子任务：2 完成，1 失败）」，仍只播放一次提示音。
- 单任务的完成提醒保持原行为，不显示聚合摘要行。

## 外观

浮窗沿用 DSH 页面内审批卡片的视觉：白色卡片、浅琥珀色「等待审批」状态条、细描边「拒绝」、DSH 的深色主按钮「允许一次」；「同类都允许」是左下角的文字操作。理由和调用参数直接放在正文，不再使用大标题、彩色工具标签和分类小标题。颜色、圆角、字号和按钮状态取自 DSH 的 ApprovalPanel CSS 与 theme token；helper 随 Windows 深浅色应用主题，在 DSH 的浅色/深色 token 间切换。

边框只有一层由 helper 自绘的圆角描边。不再开启系统阴影（`CS_DROPSHADOW`），也不叠加 DWM 系统边框；保留 20px 圆角和外层单层描边。完整约束见 `../DESIGN.md`。

## 测试

在 Windows + .NET Framework 环境下，从插件目录运行：

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File helper/build.ps1
powershell -NoProfile -ExecutionPolicy Bypass -File helper/test.ps1
```

`helper/test.ps1` 会编译 helper 源码并断言：

- 状态条右上角标签格式：`pwsh·插件制作`，子代理追加 `·子代理`；
- helper 源码不含系统托盘 API；
- helper 源码不启用 `CS_DROPSHADOW`，避免边框/阴影叠加。

Host 侧测试用 Node 直接运行：

```powershell
node tests/notifications.test.mjs
node tests/approval-format.test.mjs
```

## 使用

1. 在 DSH 的「插件 / Plugins」页里添加本目录（`dsh-approval-overlay`），或安装打包后的 bundle。
2. 启用后，DSH 在前台时使用页面内审批；DSH 不在前台时，审批请求出现在右下角浮窗里。
3. 点击浮窗按钮作答；如果先切回 DSH，本次请求改由页面内审批作答。
4. 同类允许会一直保留到本次插件重载或 DSH 重启。

## 组成

- `index.js`：Host 插件。在 `approval/request` waterfall 最前面监听；判断前台窗口、接管审批、维护会话内同类允许、在 DSH 回到前台时把审批交回页面，并通过标准输入输出和 helper 通信。它还监听 `subagent/start`、`subagent/end` 和顶层 `turn/end`，按根代理树聚合任务状态并发送完成提醒。
- `approval-format.js`：去掉审批理由里重复的 `工具名 + JSON`。只做显示层去重，不改权限判断。
- `notifications.js`：构造任务完成提醒；`describeTaskGroup` 根据子任务最终状态和根任务最终回合结果给出「全部完成 / 部分失败」摘要。
- `helper/ApprovalOverlay.exe`：.NET Framework WinForms 原生浮窗 helper（队列、默认提示音、置顶且不抢焦点）。插件启用时会把它复制到 `%LOCALAPPDATA%\dsh-approval-overlay\`（按内容哈希命名）后运行，旧版本的 staged 文件会在下次启用时尽量清理。
- `helper/ApprovalOverlay.cs` / `helper/build.ps1`：helper 源码和编译脚本。用 `powershell -ExecutionPolicy Bypass -File helper\build.ps1` 重新编译（系统自带的 .NET Framework `csc.exe`，`/target:winexe /codepage:65001`）。
- 授权只保存在 Host 进程内存中，不开放网络端口。正常使用只在 `%LOCALAPPDATA%\dsh-approval-overlay\` 下读写 staged helper；helper 是 Host 插件的子进程，通过标准输入输出通信。
- 开发调试：在插件目录的上一级放置 `overlay-debug.flag` 时会往同级的 `overlay-debug.log` 写事件日志；默认没有这个文件，不写日志。

## 限制

- 只识别 DSH 桌面版窗口。在浏览器里打开 DSH 时按「不在前台」处理，可能同时出现浮窗和页面内审批卡片。
- 请求在 DSH 前台到达、随后才切走的，不会补弹浮窗；该请求只留在页面内等待。
- 切回 DSH 后，页面内审批最多延迟约 200ms 的 helper 前台查询周期才出现。浏览器版 DSH 不参与这个前台判断。
- 同类允许按工具名分组，不能精确到具体命令；点击前请确认工具名。DSH 的审批请求不带命令参数，参数来自会话日志，个别没有 `callId` 的请求只能显示工具名和理由。没有托盘菜单可以逐个撤销，只能重载插件或重启 DSH。
- 完成提醒按根代理树聚合；彼此独立的根会话各自提醒。任务组需要子代理的 `subagent/start`、`subagent/end` 事件，非桌面环境或服务不可用时退回按单个顶层回合提醒。
- 不接管 Plan 审批、AskUserQuestion 和 CUA 应用授权。
- 浮窗主题跟随 Windows 应用深浅色（映射到 DSH 的浅/深 token）；无法读取 DSH 内单独切换的主题。两者不一致时浮窗以 Windows 为准。
