# WallsPet

**住在桌面上的 Gemini 娘：陪你聊天、观察任务进度，也陪你散散步。**

WallsPet 是一款 Windows AI 桌面宠物，提供 Q 版与标准立绘两种形态，支持 GPT / Gemini 对话、多屏互动、Agent 状态监控与双额度看板。

<p align="center">
  <img src="assets/Sprites/idle.png" height="240" alt="Gemini 娘 Q 版形态">
  <img src="assets/Standard/standee.png" height="240" alt="Gemini 娘标准形态">
</p>

**[下载 Windows x64 版](https://github.com/jing07029/WallsPet/releases/latest)** · **[使用说明](docs/USAGE.zh-CN.md)** · **[版本记录](CHANGELOG.md)**

## 功能

| 功能 | 可以做什么 |
| --- | --- |
| 桌面陪伴 | Q 版 / 标准立绘切换、摸头回应、气泡对话、星光光晕、贴边探头与骨骼行走动画。 |
| 拖拽与散步 | 弹簧跟手、甩抛与反弹、双屏拖动、边缘停靠；可自由漫步，也可手动“散步一下”。 |
| AI 聊天 | Gemini API、OpenAI Responses / Chat Completions，以及已登录的本机 Codex CLI 文字对话。支持流式回复和自定义称呼、角色设定。 |
| 截屏提问 | 截取桌宠当前所在的一块完整显示器，支持负坐标副屏与混合 DPI；可以将截图附在问题里，或在已开启屏幕视觉的对话中调用截图工具。 |
| Agent 状态 | 接入 Antigravity、Gemini CLI、Codex 的本机 Hook，显示思考、读写文件、运行命令等状态，以及多个并发会话。 |
| 双额度看板 | 双击桌宠查看 Gemini / GPT 额度、重置倒计时与缓存状态；低额度时切换疲惫状态。数据来自本机已登录的相应工具。 |
| 本地记忆 | 编辑伙伴档案、主题和日记；安装 Git 后可自动记录记忆版本、查看历史并回滚。 |
| 提醒与用量 | 倒计时 / 指定时间 / 每日提醒，Token 与估算费用账本。 |
| 日常启动 | 无命令行窗口启动、桌面快捷方式、当前用户开机自启、重复启动唤回已有实例；全屏自动隐藏与 Ctrl 临时穿透。 |

**疲惫状态只暂停自动漫步，手动散步仍可使用。** 关闭“自由漫步”也不会禁用一次性的手动散步。

## 开始使用

1. 从 [Releases](https://github.com/jing07029/WallsPet/releases/latest) 下载 `WallsPet-v0.1.0-windows-x64.zip`。
2. **完整解压**到固定目录，保留 `WallsPet.exe` 和 `_internal` 文件夹的相对位置。
3. 双击 `WallsPet.exe`。右键桌宠或双击托盘图标打开控制台。
4. 在 **设置与外观** 中配置对话提供商。只使用桌宠互动、提醒等本地功能时，无需 API Key。
5. 如需桌面入口或开机自启，在 **设置与外观 → 启动与常驻** 中设置。

发行包自带 Python 与应用依赖。Git、Antigravity、Gemini CLI、Codex 属于对应可选功能的外部工具，未捆绑在发行包中。

## 常用交互

| 操作 | 效果 |
| --- | --- |
| 单击 | 摸摸头，安抚情绪。 |
| 拖动 / 甩出 | 移动桌宠，触发抛掷与反弹；贴近屏幕侧边可停靠。 |
| 双击 | 显示 / 关闭 Gemini + GPT 双额度浮窗。 |
| 悬停后的 💬 / 📷 | 打开快捷输入框 / 截屏提问。 |
| 右键“散步一下” | 主动走向当前屏幕内的一个位置。 |
| 悬停时按住 Ctrl | 桌宠半透明并让出鼠标点击。 |
| 右键桌宠 / 双击托盘图标 | 打开控制台。 |
| 托盘菜单“退出” | 完全退出；关闭控制台只会隐藏控制台。 |

## 源码运行与开发

需要 Python 3.11+。本次 Windows 发行包使用 Python 3.13 和 PySide6 6.9.2 构建。

```powershell
python -m pip install -e ".[dev]"
python run.py

# 创建源码版的快捷方式，可追加 --enable-startup 开启自启
python setup_windows.py

# 单元测试（网络与截图使用模拟数据）
python -m pytest

# 原生双屏回归，需要连接两个显示器
python tests/native_cross_screen.py

# 构建 Windows 发行包
python -m venv .venv-build
.\.venv-build\Scripts\python.exe -m pip install -r packaging/requirements-build.txt
.\.venv-build\Scripts\python.exe tools/build_release.py
```

Windows 默认使用 OpenGL 渲染。软件兼容模式、数据目录、模型配置和故障排查见 [使用说明](docs/USAGE.zh-CN.md)。

## 图片素材来源与许可

角色立绘、表情、行走部件、档案图和图标直接复用自 **[xiaoxindada/GeminiDesktopPet](https://github.com/xiaoxindada/GeminiDesktopPet)**。其 Q 版素材上游为 [CrossPet](https://github.com/lokicorvus/crosspet/tree/main/characters/gemini)，原始角色设计与署名包括 **ZipZipPipe** 和 **[Gender Swap AI](https://genderswapai.com/zh-CN/ai-gijinka/gemini)**。

图片素材遵循 **[CC BY-NC-SA 4.0](https://creativecommons.org/licenses/by-nc-sa/4.0/)**：署名、非商业性使用、相同方式共享。素材并非 WallsPet 原创；本项目未额外生成角色美术。详见 [ATTRIBUTION.md](ATTRIBUTION.md)。

WallsPet 与 Google、OpenAI 及相关商标所有者没有隶属关系。
