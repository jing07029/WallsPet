import QtQuick
import QtQuick.Controls
import QtQuick.Controls.Basic as Starlight
import QtQuick.Layouts
import QtQuick.Window

Window {
    id: quotaWin
    objectName: "quotaPopupWindow"
    x: petBridge.quotaPopupX
    y: petBridge.quotaPopupY
    width: Math.max(336, Math.round(344 * Math.min(1.25, Math.max(0.95, petBridge.textScale))))
    height: Math.max(120, Math.min(360, frameCol.implicitHeight + 28))
    visible: petBridge.quotaPopupVisible
    color: "transparent"
    flags: Qt.FramelessWindowHint | Qt.Tool | Qt.WindowStaysOnTopHint

    onWidthChanged: petBridge.repositionQuotaPopup(width, height)
    onHeightChanged: petBridge.repositionQuotaPopup(width, height)
    onVisibleChanged: {
        if (visible) {
            closeGuard.restart()
            // Geometry and activation can emit bridge notifications. Finish the
            // visible binding before either operation re-enters that binding.
            Qt.callLater(function() {
                if (!quotaWin.visible) return
                petBridge.repositionQuotaPopup(quotaWin.width, quotaWin.height)
                quotaWin.requestActivate()
            })
        } else {
            closeGuard.stop()
        }
    }
    function dismissIfInactive() {
        if (!active && visible && !closeGuard.running)
            petBridge.hideQuotaPopup()
    }
    onActiveChanged: Qt.callLater(dismissIfInactive)
    onClosing: function(close) {
        // Native close (Alt+F4) must update the same state as the close button.
        close.accepted = false
        petBridge.hideQuotaPopup()
    }

    Timer {
        id: closeGuard
        interval: 260
        repeat: false
        onTriggered: quotaWin.dismissIfInactive()
    }

    Item {
        anchors.fill: parent
        focus: true
        Keys.onEscapePressed: petBridge.hideQuotaPopup()

        // Outer dark halo rim so the popup stands out crisply on bright white wallpapers
        Rectangle {
            anchors.fill: popupCard
            anchors.margins: -2
            radius: 18
            color: "transparent"
            border.color: "#dd06050d"
            border.width: 2.5
        }

        Rectangle {
            id: popupCard
            anchors.fill: parent
            anchors.margins: 4
            radius: 16
            color: "#fa131122"
            border.color: "#b79dff"
            border.width: 1.5

            ColumnLayout {
                id: frameCol
                anchors.left: parent.left
                anchors.right: parent.right
                anchors.top: parent.top
                anchors.margins: 10
                spacing: 8

                RowLayout {
                    Layout.fillWidth: true
                    spacing: 6

                    Text {
                        text: "✦ 双额度看板 · Gemini & GPT"
                        color: "#ffffff"
                        font.family: "Microsoft YaHei UI"
                        font.pixelSize: Math.round(12 * petBridge.textScale)
                        font.bold: true
                        Layout.fillWidth: true
                        elide: Text.ElideRight
                        textFormat: Text.PlainText
                    }

                    Starlight.Button {
                        id: refreshBtn
                        text: "↻"
                        implicitWidth: 26
                        implicitHeight: 24
                        font.pixelSize: 13
                        contentItem: Text {
                            text: refreshBtn.text
                            color: "#6ad4ff"
                            font.bold: true
                            horizontalAlignment: Text.AlignHCenter
                            verticalAlignment: Text.AlignVCenter
                        }
                        background: Rectangle {
                            radius: 7
                            color: refreshBtn.hovered ? "#3a325c" : "#241f3a"
                            border.color: "#6b5ca0"
                        }
                        onClicked: petBridge.refreshQuota("")
                    }

                    Starlight.Button {
                        id: closeBtn
                        text: "×"
                        implicitWidth: 26
                        implicitHeight: 24
                        font.pixelSize: 14
                        contentItem: Text {
                            text: closeBtn.text
                            color: "#ffffff"
                            font.bold: true
                            horizontalAlignment: Text.AlignHCenter
                            verticalAlignment: Text.AlignVCenter
                        }
                        background: Rectangle {
                            radius: 7
                            color: closeBtn.hovered ? "#543248" : "#241f3a"
                            border.color: "#6b5ca0"
                        }
                        onClicked: petBridge.hideQuotaPopup()
                    }
                }

                QuotaHud {
                    id: quotaHud
                    Layout.fillWidth: true
                    maximumHeight: 240
                }

                RowLayout {
                    Layout.fillWidth: true
                    spacing: 8

                    Text {
                        Layout.fillWidth: true
                        text: {
                            var g = petBridge.geminiQuota.source || "unavailable"
                            var c = petBridge.gptQuota.source || "unavailable"
                            return "Gemini: " + g + "  ·  GPT: " + c
                        }
                        color: "#d4cceb"
                        font.family: "Microsoft YaHei UI"
                        font.pixelSize: 10
                        elide: Text.ElideRight
                        textFormat: Text.PlainText
                    }

                    Starlight.Button {
                        id: detailBtn
                        text: "详细监控 →"
                        implicitHeight: 24
                        leftPadding: 9
                        rightPadding: 9
                        font.family: "Microsoft YaHei UI"
                        font.pixelSize: 10
                        contentItem: Text {
                            text: detailBtn.text
                            font.family: "Microsoft YaHei UI"
                            font.pixelSize: 10
                            font.weight: Font.Medium
                            color: "#f5d782"
                            horizontalAlignment: Text.AlignHCenter
                            verticalAlignment: Text.AlignVCenter
                        }
                        background: Rectangle {
                            radius: 7
                            color: detailBtn.hovered ? "#3c335e" : "#241f3a"
                            border.color: "#8f78ff"
                        }
                        onClicked: {
                            petBridge.hideQuotaPopup()
                            petBridge.openConsole(1)
                        }
                    }
                }
            }
        }
    }
}
