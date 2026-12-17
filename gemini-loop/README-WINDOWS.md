# StarPet 主题 · Windows 使用指南

当前代码已完成 Parts 1–5。衣橱直接装备配饰，无养成门槛；直接触摸/物理互动与动作剧场保留，其他 AI 客串和彩蛋机制已移除。新增闲置睡眠、靠边/探头、全尺寸可见边界及“角色”命名与台词编辑器。

## 睡觉、靠边与活动范围

- 设置页可选闲置 5/10/30 分钟入睡，默认 10 分钟；“禁止自动睡觉”关闭自动触发，主动小憩仍可使用。单击互动、拖动或非空闲工作状态会唤醒。
- 角色可见身体距当前屏幕左右缘 24px 内，低速松手会靠边。停靠时只显示静止立绘和睡姿。右键可以开关面板，拖动可以解除停靠。
- 支持主、副屏各自边界和屏幕交界停靠。按 Win32 rcWork 排除任务栏，透明留白不会额外挤占可活动范围；180–340px、混合 DPI 下均重新计算。贴近顶/底时气泡和按钮向内避让。
- 新立绘沿用原角色的异色瞳、星形发夹和配色。Windows 源码修改后启动器会自动重编译宿主；需要先停止旧宿主，避免 exe 被占用。

## 点击与待机性能

单击身体触发互动或唤醒。双击只切换额度胶囊，右键开关快捷面板。Windows 宿主在收到按下后跟踪拖动，并用预计算蒙版判断透明穿透。待机鼠标静止时跳过命中判定，靠边静止时画布暂停绘制。

## 角色命名与台词

面板中“角色”可保存或恢复名字，并按分类编辑、增删、重置和试播台词。支持 `{name}`；空分类安全回退到默认文本。名字保存到 prefs.json，五语言台词覆盖独立保存到 custom-dialogues.json，并立即同步所有窗口。签文一行写 `标题 | 正文`。

## 环境要求与目录

- Windows 10/11、Antigravity、Node.js 22+（内置 fetch / WebSocket）。
- 原生桌宠使用系统 .NET Framework csc.exe 编译 floating-pet-win.cs，并使用 Edge WebView2 Runtime。不可用时自动回退为内嵌模式；也可设置 PET_HOST_MODE=embedded。
- GPT 额度需安装并登录 Codex CLI。Gemini 额度需 Antigravity 本机 daemon 正在运行且已登录。

把完整项目复制到任意目录，保持 gemini-loop 和 themes/custom 的相对位置。目录含空格也受支持。

主题启动器优先使用启动进程已有的代理变量。若变量缺失，启动器会读取当前 Windows 用户的 `HTTP_PROXY`、`HTTPS_PROXY`、`ALL_PROXY` 和 `NO_PROXY`，并传给 Antigravity。

## 随 Antigravity 启动

在桌宠「设置」里打开「随 Antigravity 启动」。从当前用户的桌面或开始菜单打开 Antigravity 时，桌宠会一同启动，并按「主题」里的选择加载壁纸。重复打开会复用后台服务。已从其他入口打开的窗口，需要先保存工作并完全退出，再用上述快捷方式打开。

开关仅关联当前用户指向 Antigravity.exe 且没有额外参数的标准快捷方式。直接运行 exe、命令行和单独固定的任务栏图标可能绕过联动。原快捷方式保存在 `%LOCALAPPDATA%\WallsPet\AntigravityShortcuts`。移动或删除项目之前，请关闭开关还原快捷方式。也可以在 `gemini-loop` 目录运行 `powershell -ExecutionPolicy Bypass -File .\windows-agy-startup.ps1 -Action Disable`。

## 手动启动、停止与开机自启

1. 双击 gemini-loop/start-windows.bat，启动本地服务并以主题模式启动/重启 Antigravity。
2. 如需开机自启，在 gemini-loop 目录运行：

~~~powershell
powershell -ExecutionPolicy Bypass -File .\install-windows-autostart.ps1
~~~

该脚本注册静默后台启动并生成桌面主题快捷方式。停止服务可双击 stop-windows.bat；卸载自启与快捷方式运行 uninstall-windows-autostart.ps1。

如 Antigravity 安装在自定义目录，启动前设置 ANTIGRAVITY_BIN 指向 Antigravity.exe。默认本地服务地址为 http://127.0.0.1:19829，可设置 HAKIMI_PORT 修改。桌宠可在全桌面悬浮和跟随 Antigravity 之间切换。

## Gemini + GPT 双额度

双击桌宠显示或隐藏当前额度；点击闪电按钮或额度胶囊会请求实时刷新。设置卡片显示实时/缓存/暂无数据状态、最低剩余额度、最多六个额度窗口及重置时间。“立即刷新双额度”在请求期间禁用，结束后恢复。支持简中、繁中、英文、日文和韩文。

使用 WallsPet 双额度策略：

| 数据 | 读取方式 | 忙碌 / 空闲周期 |
| --- | --- | --- |
| Gemini | 用户主目录 .gemini/antigravity/daemon 下最新有效且 PID 存活的 hub；固定 127.0.0.1 HTTPS RPC，先 RetrieveUserQuotaSummary，后 GetUserStatus | 15 / 30 秒 |
| GPT | Codex CLI app-server 标准输入输出 JSON-RPC：initialize → initialized → account/rateLimits/read | 60 / 120 秒 |

服务每 5 秒检查到期状态，两个提供方独立并行且各自去重。额度读取不再调用 CDP 隐形 Settings 对话框或抓取 DOM。Codex 子进程隐藏运行，读取完成或超时后终止进程树。

CLI 搜索顺序：HAKIMI_CODEX_BIN（兼容 WALLSPET_CODEX_BIN）→ VS Code openai.chatgpt 扩展中最新 CLI → PATH → APPDATA/npm/codex.cmd。会排除同目录包含 resources.pak 或 ffmpeg.dll 的 Electron 应用二进制。自定义路径示例：

~~~powershell
$env:HAKIMI_CODEX_BIN = 'C:\Tools\Codex\codex.exe'
.\start-windows.bat
~~~

找不到额度时先确认 Antigravity 或 Codex CLI 已登录，再点击刷新。首次无数据会显示提示；失败时保留最近成功的额度并标记缓存时间。重启后缓存也先显示为旧数据，直到读取成功。

缓存文件 gemini-loop/quota-cache.json 使用同目录临时文件与原子重命名，仅保存成功额度，不保存 token、凭据、原始错误消息或 stderr，且已加入 .gitignore。GET /api/quota 获取快照，?refresh=1 立即刷新；可选 provider=gemini / gpt。

## 更新与验证

GitHub 自动同步/更新暂时停用，界面入口、HTTP 更新路由与定时器均已移除。updater.mjs 留在磁盘上但不被任何运行时代码导入或调用，不会发起 GitHub 请求。/health 返回版本号 10.57。

在项目根目录运行内置测试，无需安装 npm 包：

~~~powershell
node --test gemini-loop/*.test.mjs
~~~
