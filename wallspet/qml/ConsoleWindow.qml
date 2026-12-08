import QtQuick
import QtQuick.Controls
import QtQuick.Layouts
import QtQuick.Window

Window {
    id: consoleWin
    objectName: "consoleWindow"
    width: 980; height: 680
    minimumWidth: 820; minimumHeight: 560
    title: "WallsPet · Gemini 娘控制台"
    visible: false
    color: "#11101d"
    property int activeTab: 0
    readonly property var cfg: petBridge.configDict
    property string feedback: ""
    function openTab(idx) { activeTab = Math.max(0, Math.min(5, idx)) }
    function dateText(seconds) { return seconds ? new Date(seconds * 1000).toLocaleString(Qt.locale(), "MM-dd hh:mm") : "—" }
    function report(ok, success) { feedback = ok ? success : "操作未完成，请检查输入或文件状态" }
    onClosing: function(close) { close.accepted = false; consoleWin.visible = false }

    // Shared controls keep the Basic style consistent across every page.
    component Copy: Label {
        color: "#f5f2ff"; font.family: "Microsoft YaHei UI"; font.pixelSize: 13
        textFormat: Text.PlainText; wrapMode: Text.Wrap
    }
    component Heading: Copy { font.pixelSize: 18; font.bold: true; color: "#ffffff" }
    component Action: Button {
        id: action
        property bool accent: false
        padding: 10
        font.family: "Microsoft YaHei UI"; font.pixelSize: 12
        contentItem: Text {
            text: action.text; font: action.font; color: action.enabled ? "#f5f2ff" : "#9990b5"
            horizontalAlignment: Text.AlignHCenter; verticalAlignment: Text.AlignVCenter
            textFormat: Text.PlainText
        }
        background: Rectangle {
            radius: 9; color: action.down ? "#50416d" : action.hovered ? "#38304f" : action.accent ? "#5144a0" : "#252137"
            border.color: action.activeFocus ? "#bfa8ff" : "#554b78"
            opacity: action.enabled ? 1 : 0.55
        }
    }
    component Field: TextField {
        color: "#ffffff"; placeholderTextColor: "#aea4cc"; selectionColor: "#6655ae"
        padding: 10; font.family: "Microsoft YaHei UI"; font.pixelSize: 13
        background: Rectangle { radius: 8; color: "#181529"; border.color: parent.activeFocus ? "#bfa8ff" : "#554b78" }
    }
    component Editor: TextArea {
        color: "#ffffff"; placeholderTextColor: "#aea4cc"; selectionColor: "#6655ae"
        wrapMode: TextEdit.Wrap; padding: 12; font.family: "Microsoft YaHei UI"; font.pixelSize: 13
        background: Rectangle { radius: 10; color: "#181529"; border.color: parent.activeFocus ? "#bfa8ff" : "#554b78" }
    }
    component Check: CheckBox {
        id: check
        font.family: "Microsoft YaHei UI"; font.pixelSize: 13
        contentItem: Text { text: check.text; font: check.font; color: "#f5f2ff"; leftPadding: check.indicator.width + check.spacing; verticalAlignment: Text.AlignVCenter }
        indicator: Rectangle {
            implicitWidth: 18; implicitHeight: 18; x: check.leftPadding; y: (check.height - height) / 2
            radius: 5; color: check.checked ? "#8e76e6" : "#201c30"; border.color: "#7b69a8"
            Text { anchors.centerIn: parent; text: check.checked ? "✓" : ""; color: "white" }
        }
    }
    component Select: ComboBox {
        id: select
        font.family: "Microsoft YaHei UI"; font.pixelSize: 13
        palette.button: "#262136"; palette.buttonText: "#f5f2ff"
        palette.base: "#211d30"; palette.text: "#f5f2ff"; palette.highlight: "#554492"; palette.highlightedText: "white"
    }
    component Glass: Pane {
        padding: 16
        background: Rectangle { radius: 15; color: "#1c192e"; border.color: "#4d436e"; border.width: 1.2 }
    }
    component PageScroll: ScrollView {
        clip: true; contentWidth: availableWidth
        ScrollBar.horizontal.policy: ScrollBar.AlwaysOff
    }
    component QuotaCard: Glass {
        id: quotaCard
        property var snapshot: ({})
        property string provider: "gemini"
        implicitHeight: quotaColumn.implicitHeight + 32
        ColumnLayout {
            id: quotaColumn; width: parent.width; spacing: 12
            Heading { text: quotaCard.provider === "gemini" ? "✦ Gemini · Antigravity" : "✧ GPT · Codex"; font.pixelSize: 16 }
            Copy { text: "来源 · " + (quotaCard.snapshot.source || "unavailable"); color: "#d4cceb" }
            Repeater {
                model: quotaCard.snapshot.bars || []
                delegate: ColumnLayout {
                    id: quotaRow
                    required property var modelData
                    readonly property color tier: modelData.level === "low" ? "#ff6b6b" : modelData.level === "mid" ? "#ffb84d" : "#6aa8ff"
                    Layout.fillWidth: true; spacing: 7
                    RowLayout {
                        Layout.fillWidth: true
                        Copy { Layout.fillWidth: true; text: quotaRow.modelData.label || "额度" }
                        Copy { text: quotaRow.modelData.left_pct + "%"; color: quotaRow.tier }
                    }
                    Rectangle {
                        Layout.fillWidth: true; height: 7; radius: 4; color: "#332d45"
                        Rectangle { height: parent.height; radius: 4; width: parent.width * Math.max(0, Math.min(1, quotaRow.modelData.left_ratio || 0)); color: quotaRow.tier }
                    }
                    Copy { text: "重置 · " + (quotaRow.modelData.reset_text || consoleWin.dateText(quotaRow.modelData.reset_at)); color: "#bcb3da"; font.pixelSize: 11 }
                }
            }
            Copy { Layout.fillWidth: true; visible: !(quotaCard.snapshot.bars || []).length; text: quotaCard.snapshot.text || "暂无额度数据，点击刷新获取"; color: "#d4cceb" }
            Copy { Layout.fillWidth: true; visible: text.length > 0; text: [quotaCard.snapshot.note, quotaCard.snapshot.error].filter(Boolean).join(" · "); color: quotaCard.snapshot.error ? "#ed9595" : "#d4cceb" }
            Action { text: quotaCard.provider === "gemini" ? "刷新 Gemini" : "刷新 GPT"; onClicked: petBridge.refreshQuota(quotaCard.provider) }
        }
    }

    Rectangle {
        width: 196; anchors.top: parent.top; anchors.bottom: parent.bottom
        color: "#171526"; border.color: "#4d436e"
        ColumnLayout {
            anchors.fill: parent; anchors.margins: 14; spacing: 10
            Rectangle {
                Layout.alignment: Qt.AlignHCenter; width: 68; height: 76; radius: 20
                color: "#2b2343"; border.color: "#7b69a8"
                Image { anchors.fill: parent; anchors.margins: 4; source: petBridge.profileStandeeUrl; fillMode: Image.PreserveAspectFit }
                Copy { anchors.centerIn: parent; visible: !petBridge.profileStandeeUrl; text: "✦"; font.pixelSize: 34; color: "#d4cceb" }
            }
            Heading { Layout.alignment: Qt.AlignHCenter; text: "WallsPet"; font.pixelSize: 23 }
            Rectangle {
                Layout.alignment: Qt.AlignHCenter; width: 82; height: 25; radius: 13; color: "#302640"
                Copy { anchors.centerIn: parent; text: "● " + (petBridge.activeAIProvider === "gpt" ? "GPT" : "Gemini"); font.pixelSize: 11; color: "#cbb4ff" }
            }
            Item { height: 12 }
            Repeater {
                model: ["💬 对话", "📊 额度 & 监控", "📘 Git 记忆", "⏰ 定时提醒", "🧾 用量账本", "⚙ 设置 & 外观"]
                delegate: Action {
                    required property string modelData
                    required property int index
                    Layout.fillWidth: true; text: modelData; accent: consoleWin.activeTab === index
                    onClicked: consoleWin.openTab(index)
                }
            }
            Item { Layout.fillHeight: true }
            Copy { text: "STARLIGHT COMPANION"; color: "#bcb3da"; font.pixelSize: 9; Layout.alignment: Qt.AlignHCenter }
            Action { Layout.fillWidth: true; text: "显示/召回桌宠"; onClicked: petBridge.showPet() }
            Action { Layout.fillWidth: true; text: "重置位置"; onClicked: petBridge.resetPosition() }
        }
    }
    ColumnLayout {
        anchors { left: parent.left; leftMargin: 218; right: parent.right; rightMargin: 22; top: parent.top; topMargin: 22; bottom: parent.bottom; bottomMargin: 16 }
        spacing: 12
        RowLayout {
            Layout.fillWidth: true
            ColumnLayout {
                Heading { text: ["对话与陪伴", "额度 & Agent 监控", "Git 记忆档案", "定时提醒", "用量账本", "设置 & 外观"][consoleWin.activeTab]; font.pixelSize: 25 }
                Copy { text: "GEMINI 娘  /  YOUR DESKTOP, A LITTLE BRIGHTER"; font.pixelSize: 10; color: "#bcb3da" }
            }
            Item { Layout.fillWidth: true }
            Copy { text: "✦ STARLIGHT"; color: "#d4cceb"; font.pixelSize: 11 }
        }
        StackLayout {
            Layout.fillWidth: true; Layout.fillHeight: true; currentIndex: consoleWin.activeTab

            // 0 · Chat and screenshot composer.
            ColumnLayout {
                spacing: 10
                RowLayout {
                    Action { text: "Gemini"; accent: petBridge.activeAIProvider === "gemini"; onClicked: petBridge.updateConfig({ai: {active_provider: "gemini"}}) }
                    Action { text: "GPT"; accent: petBridge.activeAIProvider === "gpt"; onClicked: petBridge.updateConfig({ai: {active_provider: "gpt"}}) }
                    Item { Layout.fillWidth: true }
                    Action { text: "清空对话"; enabled: !petBridge.chatBusy; onClicked: petBridge.clearChatHistory() }
                }
                ListView {
                    id: chatList; objectName: "chatList"
                    Layout.fillWidth: true; Layout.fillHeight: true; clip: true; spacing: 12
                    model: petBridge.chatHistory
                    ScrollBar.vertical: ScrollBar {}
                    onCountChanged: Qt.callLater(positionViewAtEnd)
                    Copy { anchors.centerIn: parent; visible: chatList.count === 0; text: "✦ 今天也一起闪闪发光吧\n聊聊天，或截屏让我看看你的世界。"; horizontalAlignment: Text.AlignHCenter; color: "#d4cceb" }
                    delegate: Item {
                        id: chatRow
                        required property var modelData
                        width: chatList.width; height: bubble.height + 4
                        Rectangle {
                            id: bubble
                            width: Math.min(chatRow.width * 0.86, Math.max(200, bubbleText.implicitWidth + 28))
                            height: bubbleColumn.implicitHeight + 24
                            x: chatRow.modelData.role === "user" ? chatRow.width - width : 0
                            radius: 14; color: chatRow.modelData.role === "user" ? "#393263" : "#211c31"; border.color: "#554b78"
                            ColumnLayout {
                                id: bubbleColumn; x: 14; y: 12; width: parent.width - 28; spacing: 6
                                Copy { Layout.fillWidth: true; text: (chatRow.modelData.role === "user" ? "你" : "Gemini 娘") + " · " + (chatRow.modelData.provider || "") + " / " + (chatRow.modelData.model || "") + " · " + consoleWin.dateText(chatRow.modelData.timestamp); font.pixelSize: 10; color: "#bcb3da" }
                                Copy { id: bubbleText; Layout.fillWidth: true; text: chatRow.modelData.content || "" }
                            }
                        }
                    }
                }
                Glass {
                    Layout.fillWidth: true; implicitHeight: composerColumn.implicitHeight + 32
                    ColumnLayout {
                        id: composerColumn; width: parent.width; spacing: 8
                        RowLayout {
                            visible: petBridge.attachedScreenshotPath.length > 0
                            Image { source: petBridge.attachedScreenshotPath; Layout.preferredWidth: 80; Layout.preferredHeight: 45; fillMode: Image.PreserveAspectFit }
                            Copy { text: "截屏已附带"; color: "#d4cceb" }
                            Action { text: "× 清除"; onClicked: petBridge.clearAttachedScreenshot() }
                        }
                        ScrollView {
                            Layout.fillWidth: true; Layout.preferredHeight: 84; contentWidth: availableWidth
                            Editor { id: composer; objectName: "chatComposer"; placeholderText: "想对 Gemini 娘说些什么？" }
                        }
                        RowLayout {
                            Action { text: "📷 截屏附带"; enabled: !petBridge.chatBusy; onClicked: petBridge.captureScreenshotForChat() }
                            Item { Layout.fillWidth: true }
                            BusyIndicator { running: petBridge.chatBusy; visible: running; Layout.preferredWidth: 28; Layout.preferredHeight: 28 }
                            Action {
                                text: petBridge.chatBusy ? "思考中…" : "发送"; accent: true
                                enabled: !petBridge.chatBusy && composer.text.trim().length > 0
                                onClicked: { petBridge.sendChat(composer.text, false); composer.clear() }
                            }
                        }
                    }
                }
            }

            // 1 · Dual quota, hooks and live sessions.
            PageScroll {
                ColumnLayout {
                    width: parent.width; spacing: 14
                    RowLayout {
                        Layout.fillWidth: true; spacing: 12
                        QuotaCard { Layout.fillWidth: true; Layout.alignment: Qt.AlignTop; provider: "gemini"; snapshot: petBridge.geminiQuota }
                        QuotaCard { Layout.fillWidth: true; Layout.alignment: Qt.AlignTop; provider: "gpt"; snapshot: petBridge.gptQuota }
                    }
                    RowLayout {
                        Heading { text: "一键 Agent Hook 接入"; Layout.fillWidth: true }
                        Action { text: "刷新状态"; onClicked: petBridge.refreshHooks() }
                    }
                    Repeater {
                        model: ["antigravity", "gemini-cli", "codex"]
                        delegate: Glass {
                            id: hookCard
                            required property string modelData
                            readonly property var status: petBridge.hookStatus[modelData] || ({})
                            Layout.fillWidth: true; implicitHeight: hookRow.implicitHeight + 32
                            RowLayout {
                                id: hookRow; width: parent.width; spacing: 12
                                ColumnLayout {
                                    Layout.fillWidth: true
                                    Copy { text: hookCard.modelData + (hookCard.status.installed ? "  ● 已接入" : "  ○ 未接入"); color: hookCard.status.installed ? "#a6d9bb" : "#d4cceb"; font.bold: true }
                                    Copy { Layout.fillWidth: true; text: hookCard.status.path || petBridge.hookStatus.error || "暂无配置路径"; font.pixelSize: 11; color: "#bcb3da"; wrapMode: Text.WrapAnywhere }
                                }
                                Action { text: hookCard.status.installed ? "撤销接入" : "一键接入"; onClicked: hookCard.status.installed ? petBridge.uninstallHook(hookCard.modelData) : petBridge.installHook(hookCard.modelData) }
                            }
                        }
                    }
                    Heading { text: "实时 Agent 会话" }
                    Copy { visible: petBridge.sessionCards.length === 0; text: "☾ 现在很安静。Agent 开始工作后，会话会出现在这里。"; color: "#d4cceb"; Layout.fillWidth: true }
                    Repeater {
                        model: petBridge.sessionCards
                        delegate: Glass {
                            required property var modelData
                            Layout.fillWidth: true; implicitHeight: sessionColumn.implicitHeight + 32
                            ColumnLayout {
                                id: sessionColumn; width: parent.width
                                Copy { text: modelData.provider + " · " + modelData.source + " · " + modelData.state + " / " + modelData.status; font.bold: true }
                                Copy { Layout.fillWidth: true; text: (modelData.tool_name || "") + " · " + (modelData.detail || "") + " · " + modelData.tool_count + " tools"; color: "#d4cceb" }
                            }
                        }
                    }
                }
            }

            // 2 · Transparent local Markdown and version history.
            RowLayout {
                spacing: 14
                ColumnLayout {
                    Layout.fillWidth: true; Layout.preferredWidth: 420
                    Select {
                        id: memoryPicker; Layout.fillWidth: true; model: petBridge.memoryFiles
                        onActivated: { memoryEditor.text = petBridge.readMemoryFile(currentText); consoleWin.feedback = "" }
                    }
                    Field { id: memorySearch; Layout.fillWidth: true; placeholderText: "搜索全部记忆…"; onTextChanged: searchResults.model = petBridge.searchMemory(text) }
                    ListView {
                        id: searchResults; Layout.fillWidth: true; Layout.preferredHeight: Math.min(contentHeight, 100); clip: true; visible: memorySearch.text.length > 0
                        delegate: ItemDelegate {
                            required property var modelData
                            width: ListView.view.width; height: 38
                            contentItem: Copy { text: modelData.path + ":" + modelData.line + " · " + modelData.text; elide: Text.ElideRight; wrapMode: Text.NoWrap }
                            onClicked: { memoryPicker.currentIndex = petBridge.memoryFiles.indexOf(modelData.path); memoryEditor.text = petBridge.readMemoryFile(modelData.path) }
                        }
                    }
                    Copy { text: memoryPicker.currentText === "PARTNER.md" ? "伙伴档案 · 可编辑" : memoryPicker.currentText.startsWith("topics/") ? "主题记忆 · 可编辑" : "每日记忆 · 阅读"; color: "#d4cceb"; font.pixelSize: 11 }
                    ScrollView {
                        Layout.fillWidth: true; Layout.fillHeight: true; contentWidth: availableWidth
                        Editor { id: memoryEditor; objectName: "memoryEditor"; text: petBridge.partnerMemory; readOnly: memoryPicker.currentText !== "PARTNER.md" && !memoryPicker.currentText.startsWith("topics/") }
                    }
                    Action { text: "保存 PARTNER.md"; accent: true; enabled: memoryPicker.currentText === "PARTNER.md"; onClicked: consoleWin.report(petBridge.savePartnerMemory(memoryEditor.text), "PARTNER.md 已保存") }
                    Action { text: "保存当前主题"; visible: memoryPicker.currentText.startsWith("topics/"); onClicked: consoleWin.report(petBridge.saveTopicMemory(memoryPicker.currentText.slice(7), memoryEditor.text), "主题已保存") }
                    Copy { text: "新建主题记忆"; font.bold: true }
                    Field { id: topicName; Layout.fillWidth: true; placeholderText: "主题名称（同名可更新）" }
                    ScrollView { Layout.fillWidth: true; Layout.preferredHeight: 76; contentWidth: availableWidth; Editor { id: topicContent; placeholderText: "记录值得记住的事…" } }
                    Action { text: "保存主题"; enabled: topicName.text.trim().length > 0 && topicContent.text.trim().length > 0; onClicked: consoleWin.report(petBridge.saveTopicMemory(topicName.text, topicContent.text), "主题已保存") }
                }
                Glass {
                    Layout.fillWidth: true; Layout.fillHeight: true; Layout.preferredWidth: 240
                    ColumnLayout {
                        anchors.fill: parent
                        Heading { text: "Git 版本历史"; font.pixelSize: 16 }
                        Copy { visible: petBridge.memoryGitLog.length === 0; text: "暂无提交，请确认本机已安装 Git。"; Layout.fillWidth: true; color: "#d4cceb" }
                        ListView {
                            id: gitList; Layout.fillWidth: true; Layout.fillHeight: true; clip: true; spacing: 16; model: petBridge.memoryGitLog
                            ScrollBar.vertical: ScrollBar {}
                            delegate: ColumnLayout {
                                id: gitRow
                                required property var modelData
                                width: gitList.width - 10; spacing: 6
                                Copy { text: gitRow.modelData.short_hash; color: "#c0a5ff"; font.bold: true }
                                Copy { Layout.fillWidth: true; text: gitRow.modelData.date; font.pixelSize: 10; color: "#bcb3da" }
                                Copy { Layout.fillWidth: true; text: gitRow.modelData.message }
                                Action { text: "回滚到此版本"; onClicked: { rollbackDialog.commitHash = gitRow.modelData.hash; rollbackDialog.open() } }
                            }
                        }
                    }
                }
            }

            // 3 · Local reminders (relative time or a daily clock time).
            ColumnLayout {
                Glass {
                    Layout.fillWidth: true; implicitHeight: reminderForm.implicitHeight + 32
                    ColumnLayout {
                        id: reminderForm; width: parent.width; spacing: 10
                        Heading { text: "给未来的自己留一句话"; font.pixelSize: 17 }
                        Field { id: reminderMessage; Layout.fillWidth: true; placeholderText: "提醒内容" }
                        RowLayout {
                            Select { id: reminderMode; model: ["几分钟后", "指定时间"] }
                            Field { id: reminderMinutes; visible: reminderMode.currentIndex === 0; Layout.fillWidth: true; placeholderText: "分钟，例如 15"; validator: DoubleValidator { bottom: 0.01; top: 525600; notation: DoubleValidator.StandardNotation } }
                            Field { id: reminderTime; visible: reminderMode.currentIndex === 1; Layout.fillWidth: true; placeholderText: "HH:MM，例如 09:30"; validator: RegularExpressionValidator { regularExpression: /([01][0-9]|2[0-3]):[0-5][0-9]/ } }
                            Check { id: reminderDaily; text: "每日重复"; enabled: reminderMode.currentIndex === 1 }
                        }
                        Action {
                            text: "添加提醒"; accent: true
                            enabled: reminderMessage.text.trim().length > 0 && (reminderMode.currentIndex === 0 ? reminderMinutes.acceptableInput && Number(reminderMinutes.text) > 0 : reminderTime.acceptableInput)
                            onClicked: {
                                var ok = petBridge.addReminder(reminderMessage.text, reminderMode.currentIndex === 0 ? Number(reminderMinutes.text) : 0, reminderMode.currentIndex === 1 ? reminderTime.text : "", reminderMode.currentIndex === 1 && reminderDaily.checked)
                                consoleWin.report(ok, "提醒已添加")
                                if (ok) reminderMessage.clear()
                            }
                        }
                    }
                }
                ListView {
                    id: reminderList; Layout.fillWidth: true; Layout.fillHeight: true; model: petBridge.reminders; clip: true; spacing: 10
                    ScrollBar.vertical: ScrollBar {}
                    Copy { anchors.centerIn: parent; visible: reminderList.count === 0; text: "还没有提醒，慢慢来，也别忘了休息喵。"; color: "#d4cceb" }
                    delegate: Glass {
                        id: reminderRow
                        required property var modelData
                        width: reminderList.width; implicitHeight: reminderInfo.implicitHeight + 32
                        RowLayout {
                            id: reminderInfo; width: parent.width
                            ColumnLayout {
                                Layout.fillWidth: true
                                Copy { Layout.fillWidth: true; text: reminderRow.modelData.message; font.bold: true }
                                Copy { text: consoleWin.dateText(reminderRow.modelData.due_at) + (reminderRow.modelData.daily ? "  ↻ 每日 " + (reminderRow.modelData.daily_hhmm || "") : ""); color: "#bcb3da" }
                            }
                            Action { text: "取消"; onClicked: petBridge.cancelReminder(reminderRow.modelData.id) }
                        }
                    }
                }
            }

            // 4 · Usage accounting: estimated costs, not invoices.
            PageScroll {
                ColumnLayout {
                    width: parent.width; spacing: 14
                    RowLayout {
                        Copy { text: "最近 30 天 · 费用仅为估算"; Layout.fillWidth: true; color: "#d4cceb" }
                        Action { text: "刷新账本"; onClicked: petBridge.refreshUsage() }
                    }
                    GridLayout {
                        Layout.fillWidth: true; columns: 2; columnSpacing: 12; rowSpacing: 12
                        Repeater {
                            model: [
                                {label: "总调用次数", value: String(petBridge.usageSummary.requests || 0)},
                                {label: "估算费用 USD", value: "$" + Number(petBridge.usageSummary.estimated_usd || 0).toFixed(6)},
                                {label: "输入 Token", value: String(petBridge.usageSummary.input_tokens || 0)},
                                {label: "输出 Token", value: String(petBridge.usageSummary.output_tokens || 0)}
                            ]
                            delegate: Glass {
                                required property var modelData
                                Layout.fillWidth: true; implicitHeight: 92
                                ColumnLayout { width: parent.width; Copy { text: modelData.label; color: "#d4cceb" } Heading { text: modelData.value; font.pixelSize: 25 } }
                            }
                        }
                    }
                    Repeater {
                        model: ["gemini", "gpt"]
                        delegate: Glass {
                            id: providerUsage
                            required property string modelData
                            readonly property var totals: (petBridge.usageSummary.by_provider || {})[modelData] || ({})
                            Layout.fillWidth: true; implicitHeight: usageGroup.implicitHeight + 32
                            ColumnLayout {
                                id: usageGroup; width: parent.width
                                Heading { text: providerUsage.modelData === "gpt" ? "GPT" : "Gemini"; font.pixelSize: 16 }
                                Copy { Layout.fillWidth: true; text: (providerUsage.totals.requests || 0) + " 次调用  ·  输入 " + (providerUsage.totals.input_tokens || 0) + " / 输出 " + (providerUsage.totals.output_tokens || 0) + " Token  ·  $" + Number(providerUsage.totals.estimated_usd || 0).toFixed(6); color: "#d4cceb" }
                            }
                        }
                    }
                    Heading { text: "最近记录" }
                    Copy { visible: petBridge.usageRecent.length === 0; text: "暂无调用记录。开始对话后将自动记账。"; color: "#d4cceb" }
                    Repeater {
                        model: petBridge.usageRecent
                        delegate: Glass {
                            required property var modelData
                            Layout.fillWidth: true; implicitHeight: recordColumn.implicitHeight + 24; padding: 12
                            ColumnLayout {
                                id: recordColumn; width: parent.width
                                Copy { Layout.fillWidth: true; text: consoleWin.dateText(modelData.timestamp) + " · " + modelData.provider + " / " + modelData.model + " · " + modelData.purpose }
                                Copy { text: "输入 " + modelData.input_tokens + " / 输出 " + modelData.output_tokens + " Token · $" + Number(modelData.estimated_usd).toFixed(6); color: "#bcb3da"; font.pixelSize: 11 }
                            }
                        }
                    }
                }
            }

            // 5 · Startup controls apply immediately; other settings save below.
            PageScroll {
                ColumnLayout {
                    width: parent.width; spacing: 14
                    Glass {
                        Layout.fillWidth: true; implicitHeight: startupForm.implicitHeight + 32
                        ColumnLayout {
                            id: startupForm; width: parent.width; spacing: 10
                            Heading { text: "启动与常驻" }
                            Check {
                                id: startupSwitch; objectName: "startupSwitch"
                                text: "开机自启（登录 Windows 后自动启动）"
                                enabled: petBridge.startupSupported
                                checked: petBridge.startupEnabled
                                onClicked: {
                                    var requested = checked
                                    consoleWin.report(petBridge.setStartupEnabled(requested), requested ? "开机自启已开启" : "开机自启已关闭")
                                    checked = Qt.binding(function() { return petBridge.startupEnabled })
                                }
                            }
                            Copy { Layout.fillWidth: true; text: "开关立即生效，无需保存。重复启动会唤回已有桌宠。"; color: "#d4cceb" }
                            Action { text: "创建桌面快捷方式"; enabled: petBridge.startupSupported; onClicked: consoleWin.report(petBridge.createDesktopShortcut(), "桌面快捷方式已创建") }
                            Copy { Layout.fillWidth: true; visible: petBridge.startupError !== ""; text: petBridge.startupError; color: "#ff8c8c" }
                        }
                    }
                    Glass {
                        Layout.fillWidth: true; implicitHeight: aiForm.implicitHeight + 32
                        ColumnLayout {
                            id: aiForm; width: parent.width; spacing: 10
                            Heading { text: "AI 模型配置 · Gemini & GPT" }
                            Copy { text: "默认对话提供商" }
                            Select { id: defaultProvider; Layout.fillWidth: true; model: ["gemini", "gpt"]; currentIndex: consoleWin.cfg.ai.active_provider === "gpt" ? 1 : 0 }
                            Copy { text: "✦ Gemini"; font.bold: true; color: "#d4cceb" }
                            Field { id: geminiKey; Layout.fillWidth: true; placeholderText: "Gemini API Key"; echoMode: TextInput.Password; text: consoleWin.cfg.ai.gemini_api_key }
                            Field { id: geminiBase; Layout.fillWidth: true; placeholderText: "Gemini Base URL"; text: consoleWin.cfg.ai.gemini_base_url }
                            Field { id: geminiModel; Layout.fillWidth: true; placeholderText: "Gemini Model"; text: consoleWin.cfg.ai.gemini_model }
                            Flow {
                                Layout.fillWidth: true; spacing: 6
                                Repeater { model: ["gemini-2.5-flash", "gemini-2.5-pro", "gemini-4-hydrogen"]; delegate: Action { required property string modelData; text: modelData; onClicked: geminiModel.text = modelData } }
                            }
                            Copy { text: "✧ GPT / OpenAI"; font.bold: true; color: "#d4cceb" }
                            Select { id: gptProtocol; Layout.fillWidth: true; model: ["responses", "chat", "codex-cli"]; currentIndex: Math.max(0, model.indexOf(consoleWin.cfg.ai.openai_protocol)) }
                            Copy { Layout.fillWidth: true; text: "codex-cli 使用本地 Codex，无需 API Key。"; color: "#d4cceb"; font.pixelSize: 11 }
                            Field { id: gptKey; Layout.fillWidth: true; placeholderText: "OpenAI API Key"; echoMode: TextInput.Password; text: consoleWin.cfg.ai.openai_api_key; enabled: gptProtocol.currentText !== "codex-cli" }
                            Field { id: gptBase; Layout.fillWidth: true; placeholderText: "OpenAI Base URL"; text: consoleWin.cfg.ai.openai_base_url }
                            Field { id: gptModel; Layout.fillWidth: true; placeholderText: "GPT Model"; text: consoleWin.cfg.ai.openai_model }
                            Flow {
                                Layout.fillWidth: true; spacing: 6
                                Repeater { model: ["gpt-4o-mini", "gpt-4o", "gpt-6-luna"]; delegate: Action { required property string modelData; text: modelData; onClicked: gptModel.text = modelData } }
                            }
                            Check { id: screenVision; text: "允许读屏识图"; checked: consoleWin.cfg.ai.screen_vision_enabled }
                            Copy { text: "称呼" }
                            Field { id: userName; Layout.fillWidth: true; text: consoleWin.cfg.ai.user_name }
                            Copy { text: "人设提示词" }
                            ScrollView { Layout.fillWidth: true; Layout.preferredHeight: 120; contentWidth: availableWidth; Editor { id: persona; text: consoleWin.cfg.ai.persona_prompt } }
                        }
                    }
                    Glass {
                        Layout.fillWidth: true; implicitHeight: appearanceForm.implicitHeight + 32
                        ColumnLayout {
                            id: appearanceForm; width: parent.width; spacing: 10
                            Heading { text: "外观与 DSH 物理手感" }
                            RowLayout {
                                Image { source: petBridge.profileStandeeUrl; Layout.preferredWidth: 110; Layout.preferredHeight: 150; fillMode: Image.PreserveAspectFit }
                                ColumnLayout {
                                    Copy { text: "Gemini 娘立绘"; color: "#d4cceb" }
                                    Select { id: styleMode; model: ["Q 版", "标准立绘"]; currentIndex: consoleWin.cfg.window.style_mode === "standard" ? 1 : 0 }
                                }
                            }
                            Copy { text: "桌宠缩放 · " + petSize.value.toFixed(2) }
                            Slider { id: petSize; Layout.fillWidth: true; from: 0.5; to: 2.0; value: consoleWin.cfg.window.scale }
                            Copy { text: "文字缩放 · " + fontSize.value.toFixed(2) }
                            Slider { id: fontSize; Layout.fillWidth: true; from: 0.8; to: 1.6; value: consoleWin.cfg.window.text_scale }
                            Copy { text: "透明度 · " + alpha.value.toFixed(2) }
                            Slider { id: alpha; Layout.fillWidth: true; from: 0.2; to: 1.0; value: consoleWin.cfg.window.opacity }
                            GridLayout {
                                Layout.fillWidth: true; columns: 2; columnSpacing: 16
                                Check { id: topmost; text: "始终置顶"; checked: consoleWin.cfg.window.always_on_top }
                                Check { id: fullscreen; text: "全屏自动隐藏"; checked: consoleWin.cfg.window.hide_on_fullscreen }
                                Check { id: aura; text: "显示星光光晕"; checked: consoleWin.cfg.window.show_aura }
                                Check { id: roam; text: "开启自由漫步"; checked: consoleWin.cfg.window.roaming_enabled }
                                Check { id: dock; text: "开启贴边停靠"; checked: consoleWin.cfg.window.edge_dock_enabled }
                                Check { id: throwing; text: "开启甩抛物理"; checked: consoleWin.cfg.window.throw_enabled }
                                Check { id: merged; text: "合并显示 Gemini+GPT 双额度"; checked: consoleWin.cfg.quota.show_merged_hud }
                                Check { id: bars; text: "进度条样式"; checked: consoleWin.cfg.quota.bar_style }
                            }
                        }
                    }
                    Action {
                        text: "保存设置"; accent: true; Layout.fillWidth: true
                        onClicked: {
                            petBridge.updateConfig({
                                ai: {active_provider: defaultProvider.currentText, gemini_api_key: geminiKey.text, gemini_base_url: geminiBase.text, gemini_model: geminiModel.text,
                                    openai_protocol: gptProtocol.currentText, openai_api_key: gptKey.text, openai_base_url: gptBase.text, openai_model: gptModel.text,
                                    screen_vision_enabled: screenVision.checked, user_name: userName.text, persona_prompt: persona.text},
                                window: {style_mode: styleMode.currentIndex === 1 ? "standard" : "chibi", scale: petSize.value, text_scale: fontSize.value, opacity: alpha.value,
                                    always_on_top: topmost.checked, hide_on_fullscreen: fullscreen.checked, show_aura: aura.checked,
                                    roaming_enabled: roam.checked, edge_dock_enabled: dock.checked, throw_enabled: throwing.checked},
                                quota: {show_merged_hud: merged.checked, bar_style: bars.checked}
                            })
                            consoleWin.feedback = "设置已保存 ✦"
                        }
                    }
                }
            }
        }
        Copy { Layout.fillWidth: true; visible: consoleWin.feedback.length > 0; text: consoleWin.feedback; color: "#d4cceb"; font.pixelSize: 12 }
    }
    Dialog {
        id: rollbackDialog
        property string commitHash: ""
        anchors.centerIn: parent; width: 380; modal: true
        title: "回滚记忆版本？"; standardButtons: Dialog.Ok | Dialog.Cancel
        palette.windowText: "#f5f2ff"; palette.text: "#f5f2ff"
        palette.button: "#362a4a"; palette.buttonText: "#f5f2ff"
        background: Rectangle { color: "#292139"; radius: 14; border.color: "#7b69a8" }
        contentItem: Copy { text: "这会恢复 PARTNER.md 和全部主题到所选版本，并创建新的 Git 提交。当前版本仍可从历史恢复。" }
        onAccepted: {
            consoleWin.report(petBridge.rollbackMemory(commitHash), "已恢复所选版本")
            memoryEditor.text = petBridge.readMemoryFile(memoryPicker.currentText || "PARTNER.md")
        }
    }
}
