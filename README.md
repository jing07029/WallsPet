# StarPet · Antigravity 主题与桌面宠物

面向 Google Antigravity 的视觉主题与互动桌宠，支持 macOS、Windows 10/11，以及 Linux 内嵌模式。使用 Node.js 内置模块，无需 npm install。

## 当前功能（Parts 1–5）

- 三套玻璃质感（Crystal / Velvet / Aurora）、动态或静态壁纸、亮度与模糊调节、侧边栏几何装饰和输入框冰雪交互；可导入本地图片或视频。
- 桌宠保留直接触摸与物理互动：单击分区互动、拖动、逗猫棒、喂食动画，以及动作剧场（Action Theater）、番茄钟和工作状态反馈。
- 衣橱（Wardrobe）直接切换配饰，不设养成、亲密度、成长或解锁门槛。其他 AI 角色客串、彩蛋目录与“51 个彩蛋”机制已移除。
- 简中、繁中、英文、日文、韩文五种界面与额度文案。
- **Gemini + GPT 双额度**：双击桌宠显示或收起额度胶囊。Gemini 和 GPT 各占一行，分别显示剩余额度最低的窗口及其重置时间。单击胶囊或闪电按钮刷新，设置页可查看全部额度窗口。
- GitHub 自动同步与更新暂时停用：运行时没有更新器导入、更新入口、检查定时器或 GitHub 请求。旧 updater.mjs 仅保留在磁盘上，未被加载。

- **完整可见范围**：按精灵透明留白、尺寸和 DPI 计算限位。支持 180–340px，头顶可贴屏幕工作区顶部，脚底可贴任务栏/状态栏；拖动、滑行、散步和尺寸切换使用一致边界。气泡、操作栏与额度胶囊自动向工作区内避让。
- **闲置睡眠**：默认 10 分钟无交互后，先半眯眼约 1.8 秒，再蜷坐入睡并轻柔呼吸。设置可选 5/10/30 分钟或禁止自动睡觉；配置下限为 60 秒。主动小憩/唤醒保留。单击、拖动、投喂、逗猫棒、手动散步和全部非空闲工作态会唤醒。
- **侧边停靠**：低速松手时，可见身体距当前屏幕左右缘 24px 内会用 340ms 缓动靠边。停靠只显示静止立绘与睡姿，鼠标悬停和 AGY 工作状态不会扰动角色。仍可查看额度、开关面板并拖离侧边。支持主副屏各自的边缘，包括屏幕交界。
- **渲染与鼠标**：鼠标经过角色时，宿主用预计算蒙版判定透明穿透。待机画布约 12–15 FPS，停靠后仅在姿态或大小改变时更新画面。单击会等待约 220 毫秒以区分双击。
- **角色与台词**：默认中性名“小星”（英语 StarPet）。面板第六栏组中的“角色”支持 1–24 字符命名，以及五种语言、103 类台词的查看、增删改、按类/全部恢复默认和试播。台词支持 `{name}`；一行一条，空分类自动回退。星象签文使用 `标题 | 正文`。编辑草稿不会被后台额度刷新或其他窗口的同步覆盖。

新睡眠、左右停靠和左右探头立绘已按原角色绘制，均为 720×480 RGBA，基线一致。素材与提示词说明见 [美术记录](PART5-ART.md)，各阶段验收见 [审查记录](PART5-REVIEW.md)。

## 本地个性化设置

`gemini-loop/prefs.json` 保存 `petName`、`sleepAfterSec`、`noSleep`、`edgeDockEnabled` 及原主题设置。留空的 `petName` 随界面语言使用中性默认名；“恢复默认”会清除自定义名字。

`gemini-loop/custom-dialogues.json` 独立、原子保存台词覆盖，并通过 SSE 即时同步。台词库按语言独立，不覆盖内置原文；每类最多 100 条、每条 240 字符。文件已加入 `.gitignore`。运行时仅接受本机来源的台词 API 请求。

## 双额度如何工作

采用 WallsPet Dual-Quota Update Strategy，额度读取独立于主题的 CDP 注入：

| 提供方 | 数据来源 | 忙碌时 | 空闲时 |
| --- | --- | --- | --- |
| Gemini | ~/.gemini/antigravity/daemon/hub_*.json 中最新有效且进程存活的 daemon；固定 127.0.0.1 HTTPS RPC，依次尝试 RetrieveUserQuotaSummary、GetUserStatus | 15 秒 | 30 秒 |
| GPT | Codex CLI app-server 的 initialize → initialized → account/rateLimits/read JSON-RPC | 60 秒 | 120 秒 |

服务每 5 秒检查是否到期；每个提供方最多一个探测在途。工作状态为 idle 时使用空闲周期，其他状态使用忙碌周期。手动刷新立即探测，也复用在途请求。

仅最近成功的额度快照会通过同目录临时文件与原子重命名写入 gemini-loop/quota-cache.json。启动后先以缓存展示；探测失败保留上次成功数据，并显示缓存时间。尚无成功数据时显示启动/登录提示。CSRF token、凭据、路径及原始错误消息不写入缓存或界面；错误仅保留简短类型/代码。缓存已加入 .gitignore。

Antigravity 需要在本机运行并登录；Gemini 额度来自本地 daemon，不再打开隐藏 Settings 对话框或抓取额度 DOM。Codex 需要安装并登录 CLI；发现顺序为显式路径、VS Code openai.chatgpt 扩展、PATH、Windows APPDATA/npm。可使用 HAKIMI_CODEX_BIN（或兼容的 WALLSPET_CODEX_BIN）指定 CLI，Electron 桌面应用二进制会被排除。CLI 的 app-server 自行使用本地登录状态读取账户额度；本项目不调用 GitHub 更新接口。

## 环境与启动

- Node.js 22+，需内置 fetch 和 WebSocket。
- Google Antigravity 桌面端；GPT 额度另需可用的 Codex CLI。
- Windows 原生透明桌宠使用系统 .NET Framework 编译宿主，并使用 Edge WebView2 Runtime；不可用时回退为内嵌模式。可设置 PET_HOST_MODE=embedded。

Windows：复制完整项目后，双击 gemini-loop/start-windows.bat。开机自启、停止及路径配置见 [Windows 使用指南](gemini-loop/README-WINDOWS.md)。

macOS：在项目目录运行：

~~~bash
node gemini-loop/loop-companion.mjs &
/usr/bin/osascript -l JavaScript gemini-loop/floating-pet.js &
sh gemini-loop/relaunch-antigravity-themed.sh
~~~

本地服务默认地址为 http://127.0.0.1:19829，可用 HAKIMI_PORT 修改。/health 返回服务版本（当前 10.57）；GET /api/quota 返回快照，添加 ?refresh=1 强制刷新，可选 provider=gemini 或 provider=gpt（也接受 antigravity / codex）。

## 主要文件与验证

| 文件 | 用途 |
| --- | --- |
| gemini-loop/loop-companion.mjs | 本地资源服务、主题 CDP 注入、工作状态与额度调度/SSE |
| gemini-loop/quota-manager.mjs | Node 内置模块实现的双额度探测、去重和成功快照缓存 |
| gemini-loop/quota-manager.test.mjs | Node 内置测试；解析、发现、协议、周期与缓存 |
| gemini-loop/pet-window.html | 桌宠渲染、直接互动、衣橱、动作剧场与设置 |
| gemini-loop/pet-behavior.js / pet-geometry.js | 睡眠状态机、点击判定、渲染节奏和共享边界几何 |
| gemini-loop/persona-store.mjs | 台词分类、命名校验和本地原子保存 |
| gemini-loop/i18n.js / dialogue-bank.js | 五语言界面与互动对白 |
| gemini-loop/floating-pet.js / floating-pet-win.cs | macOS / Windows 原生透明窗口宿主 |
| gemini-loop/sheets、sounds、plates | 动画、音效与主题材质 |
| themes/custom | 自定义壁纸素材 |

~~~bash
node --test gemini-loop/*.test.mjs
~~~

Windows 上服务运行后，可用独立 Edge 无界面配置验证实际交互（会恢复测试过的名字和台词分类）：

~~~powershell
node tools/part5-ui-smoke.mjs
~~~

`tools/part5-native-smoke.mjs` 用于开发时已开启本机 WebView2 调试端口 19834 的原生宿主，实测五档尺寸的 Win32 四边移动。将光标和桌宠放在同一显示器后，添加 `--dock` 可验证左右停靠及静止重绘次数。正常启动不开放该调试端口。浏览器测试配置和截图仅写入已忽略的 `work/`，不提交个人设置。
