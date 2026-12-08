import QtQuick
import QtQuick.Controls
import QtQuick.Layouts

Item {
    id: root
    property real maximumHeight: 280
    readonly property bool hovered: hover.hovered && visible
    implicitWidth: 332
    implicitHeight: Math.min(maximumHeight, card.implicitHeight)
    readonly property var displayBars: petBridge.quotaBars || []

    function formatBarLabel(item) {
        var lbl = String(item.label || "").trim()
        var prefix = item.provider === "gpt" ? "GPT" : "Gemini"
        if (!lbl) return prefix
        if (lbl.toLowerCase().indexOf(prefix.toLowerCase()) === 0) return lbl
        return prefix + " " + lbl
    }

    Rectangle {
        id: outerRim
        anchors.fill: card
        anchors.margins: -1.5
        radius: 15.5
        color: "transparent"
        border.color: "#dd06050d"
        border.width: 2
    }

    Rectangle {
        id: card
        width: parent.width
        implicitHeight: quotaContent.implicitHeight + 22
        height: Math.min(root.maximumHeight, implicitHeight)
        radius: 14
        color: "#fa141224"
        border.color: "#b79dff"
        border.width: 1.5

        Flickable {
            anchors.fill: parent
            anchors.margins: 11
            contentHeight: quotaContent.implicitHeight
            clip: true
            boundsBehavior: Flickable.StopAtBounds

            Column {
                id: quotaContent
                width: parent.width
                spacing: 8

                Repeater {
                    model: petBridge.quotaBarStyle ? root.displayBars : []
                    delegate: RowLayout {
                        id: bar
                        required property var modelData
                        readonly property color accent: modelData.level === "low" ? "#ff6b6b" : modelData.level === "mid" ? "#ffb84d" : "#6aa8ff"
                        width: quotaContent.width
                        spacing: 8

                        Text {
                            Layout.preferredWidth: 88
                            text: root.formatBarLabel(bar.modelData)
                            elide: Text.ElideRight
                            color: "#ffffff"
                            font.family: "Microsoft YaHei UI"
                            font.pixelSize: Math.round(11 * petBridge.textScale)
                            font.weight: Font.Medium
                            textFormat: Text.PlainText
                        }

                        Rectangle {
                            Layout.fillWidth: true
                            Layout.minimumWidth: 42
                            height: 7
                            radius: 3.5
                            color: "#2c2745"
                            border.color: "#4c4470"
                            border.width: 0.8
                            Rectangle {
                                width: parent.width * Math.max(0, Math.min(1, Number(bar.modelData.left_ratio) || 0))
                                height: parent.height
                                radius: 3.5
                                color: bar.accent
                                Behavior on width { NumberAnimation { duration: 240 } }
                            }
                        }

                        Text {
                            Layout.preferredWidth: 36
                            horizontalAlignment: Text.AlignRight
                            text: Math.round(Number(bar.modelData.left_pct) || 0) + "%"
                            color: bar.accent
                            font.family: "Microsoft YaHei UI"
                            font.pixelSize: Math.round(11 * petBridge.textScale)
                            font.bold: true
                        }

                        Text {
                            Layout.preferredWidth: 48
                            horizontalAlignment: Text.AlignRight
                            text: bar.modelData.reset_text || "—"
                            elide: Text.ElideRight
                            color: "#e2dcf5"
                            font.family: "Microsoft YaHei UI"
                            font.pixelSize: Math.round(10 * petBridge.textScale)
                            textFormat: Text.PlainText
                        }
                    }
                }

                Repeater {
                    model: !petBridge.quotaBarStyle
                           ? [{ label: "Gemini", text: petBridge.geminiQuota.text }, { label: "GPT", text: petBridge.gptQuota.text }]
                           : []
                    Text {
                        required property var modelData
                        width: quotaContent.width
                        text: modelData.label + " · " + (modelData.text || "暂无额度数据")
                        color: "#f5f2ff"
                        wrapMode: Text.WordWrap
                        font.family: "Microsoft YaHei UI"
                        font.pixelSize: Math.round(11 * petBridge.textScale)
                        textFormat: Text.PlainText
                    }
                }

                Text {
                    visible: petBridge.quotaBarStyle && root.displayBars.length === 0
                    width: quotaContent.width
                    horizontalAlignment: Text.AlignHCenter
                    text: "暂未读取到 Gemini / GPT 额度，点右上角 ↻ 刷新"
                    color: "#e2dcf5"
                    wrapMode: Text.WordWrap
                    font.family: "Microsoft YaHei UI"
                    font.pixelSize: Math.round(11 * petBridge.textScale)
                }

                RowLayout {
                    width: quotaContent.width
                    visible: (petBridge.geminiQuota.note || "") !== "" || (petBridge.gptQuota.note || "") !== ""
                    Text {
                        Layout.fillWidth: true
                        text: {
                            var notes = []
                            if (petBridge.geminiQuota.note) notes.push("Gemini: " + petBridge.geminiQuota.note)
                            if (petBridge.gptQuota.note) notes.push("GPT: " + petBridge.gptQuota.note)
                            return notes.join("  |  ")
                        }
                        color: "#cfc7e8"
                        elide: Text.ElideRight
                        font.family: "Microsoft YaHei UI"
                        font.pixelSize: 10
                        textFormat: Text.PlainText
                    }
                }
            }
        }
    }

    HoverHandler { id: hover }
}
