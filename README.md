# WallsPet · Gemini 娘 AI 桌面宠物（GPT & Gemini 专版）

基于 **Python 3.13 + PySide6 + QtQuick (QML)** 打造的轻量透明桌宠软件，融合了三大开源桌宠项目的核心优势，直接复用 `xiaoxindada/GeminiDesktopPet` 的全部 Gemini 娘双形态与骨骼漫步美术资产（未额外生成新美术）。

## 融合特性

1. **DSH-PET 级渲染与物理手感（QtQuick 2 GPU SceneGraph）**
   - 透明无边框置顶窗口，支持 Qt 原生点击穿透、按住 `Ctrl` 临时穿透让出与全屏自动隐藏。
   - **Q 版 / 标准立绘双形态一键切换** + 90ms 低残影 A/B 双槽交叉淡化 + 60fps C∞ **2D 骨骼漫步**（Q 版 6 部件 + 标准版大腿/小腿/双臂/尾巴）。
   - 过阻尼弹簧拖拽跟手、松手速度估算与多显示器工作区抛掷反弹、面积守恒 Q 弹果冻挤压弹簧、飞行倾角自动回正、快速甩动红温赌气与摸头安抚、屏幕左右贴边与悬停探头。

2. **Coopanion 风格 AI 大脑与 Git 版本记忆（仅 GPT & Gemini）**
   - 原生支持 **Google Gemini API**（流式多模态）与 **OpenAI GPT API**（`Responses` / `Chat Completions` / 免 Key 本机 `Codex CLI` 直连）。
   - **透明文件型 Git 记忆**：`data/memory/PARTNER.md` + `topics/` + `daily/`，每次 AI 或控制台更新记忆自动执行本地 `git commit`，支持在控制台查看提交历史与一键回滚。
   - **具身动作联动与工具**：对话中可自动触发 Gemini 娘动作/走动（`pet_act` / `pet_move` / `【动作】` 标签）、自然语言定闹钟与每日重复提醒、只读截屏识图（不含自动键鼠操作），并内置 SQLite Token 与费用账本。

3. **CrossPet 风格 Agent 监控与双额度管理（Gemini + GPT）**
   - **零凭据一键 Hook 接入**：自动时间戳备份原配置并无损合并接入 **Antigravity**、**Gemini CLI** 与 **Codex** 钩子，实时联动思考/读文件/写代码/跑命令/检索/派发子任务/压缩上下文/大活庆祝（≥8 工具）及并发多会话小卡片。
   - **Gemini + GPT 双额度实时看板**：
     - **Gemini (Antigravity)**：读取本机 Antigravity 守护进程临时 CSRF 令牌，查询 `RetrieveUserQuotaSummary` / `GetUserStatus`。
     - **GPT (Codex)**：自动探测本机 `codex.exe`（支持 VS Code OpenAI 插件目录 / PATH），通过 `codex app-server` JSON-RPC `account/rateLimits/read` 零耗费查询 5 小时与本周额度。
     - 双击桌宠打开独立双额度浮窗，合并展示蓝/橙/红三档进度条与重置倒计时，离线保留缓存快照，低额度（≤10%）自动切换疲惫态，Codex 提前满血重置触发庆祝彩蛋。

---

## 一键启动与开机自启

- 双击桌面上的 **WallsPet**，或项目目录的 **启动 WallsPet.lnk**，即可启动；使用当前 Python 环境的 `pythonw.exe`，不弹出命令行窗口。
- 在控制台 **设置与外观 → 启动与常驻** 中开启或关闭 **开机自启**，立即生效，无需点保存。自启在当前 Windows 用户登录后运行。
- 重复启动只唤回已有桌宠；登录自启遇到已运行实例时安静退出。启动失败会显示提示，并在用户数据目录的 `logs/startup-error.log` 留下错误记录。
- 可在设置页重新创建桌面快捷方式，或使用以下命令重建入口：

```powershell
python setup_windows.py                  # 创建/更新快捷方式，保留当前自启状态
python setup_windows.py --enable-startup # 创建快捷方式并开启自启
python setup_windows.py --disable-startup # 创建快捷方式并关闭自启
```

## 快速启动

```powershell
# 1. 启动桌宠（Windows / Python 3.11+，需 PySide6、httpx、Pillow）
python run.py

# 2. 运行全部单元测试与 QtQuick 离屏冒烟测试
python -m pytest -v
```

### 截图范围

快捷输入框、控制台的截图按钮，以及 AI 的 `capture_screen` 工具，均截取桌宠当前所在的那一块完整显示器（含任务栏）。跨屏时按角色中心判断，支持左侧/上方的负坐标副屏、不同缩放比例和热插拔后的最近可用显示器。某个屏幕无法读取时会报错，不会偷偷改截其他屏幕。

### 常用交互
- **单击**：摸摸头（红温赌气时可安抚）
- **散步一下**：主动走向当前屏幕内的随机位置；低额度“疲惫”状态也可用，关闭“自由漫步”不会禁用本次主动散步。
- **拖动 / 甩抛**：过阻尼跟手拖拽，拖至屏幕左右边缘自动贴边，大力甩出可抛掷反弹
- **双击**：开关双额度浮窗，按桌宠所在显示器自动调整位置；点击外部或按 Esc 关闭
- **悬停快捷按钮 💬 / 📷**：打开贴身打字框 / 截屏提问
- **悬停按住 `Ctrl`**：桌宠半透明让出鼠标点击穿透
- **右键桌宠 / 双击托盘图标**：打开星光玻璃控制台（对话、双额度与 Hook 一键接入、Git 记忆编辑与回滚、定时提醒、Token 用量账本、模型与外观设置）

---

## 版权与署名

角色立绘与骨骼漫步素材直接复用自 `xiaoxindada/GeminiDesktopPet`（源自 CrossPet / ZipZipPipe / Gender Swap AI），遵循 **CC BY-NC-SA 4.0（署名-非商业性使用-相同方式共享）** 协议。详见 [ATTRIBUTION.md](ATTRIBUTION.md)。


## Windows 跨屏渲染

Windows 默认使用 OpenGL GPU 渲染，避免 Direct3D 在不同 DPI 的显示器间移动透明窗口时出现条纹透明和停顿。窗口透明度在 Qt 场景内绘制；位置与宽高作为完整逻辑矩形统一更新，并在 DPI/原生尺寸变化后重新同步，避免下半部被裁掉。拖拽期间保持鼠标输入，高低差边界按目标显示器处理，不因悬停丢失或空白区域投影而中断跨屏。更改后需退出旧进程并重新运行 `python run.py`。

已设置的 `QSG_RHI_BACKEND` / `QT_QUICK_BACKEND` 会保留。如显卡驱动仍有显示异常，可在同一个 PowerShell 窗口使用软件兼容模式启动：

```powershell
$env:QT_QUICK_BACKEND = "software"
python run.py
```

关闭该 PowerShell 窗口后，正常启动即恢复默认渲染方式。


原生跨屏回归（需连接两台显示器，在项目目录运行）：

```powershell
python tests/native_cross_screen.py
```

该检查使用隔离的临时数据，覆盖 Q 版与标准版反复切屏、连续经过屏幕接缝、DPI 更新、图像 alpha 完整性和 GUI 事件停顿；不会读取真实 API 密钥或安装 Hook。
