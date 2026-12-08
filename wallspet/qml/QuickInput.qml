import QtQuick
import QtQuick.Controls
import QtQuick.Controls.Basic as Starlight
import QtQuick.Layouts

Rectangle {
    id: root
    objectName: "quickChatInput"
    property bool quickInputOpen: false
    signal closeRequested()
    readonly property bool hovered: hover.hovered && visible
    visible: root.quickInputOpen
    implicitWidth: 360; implicitHeight: 50
    radius: 15; color: "#fa141224"; border.color: "#b79dff"; border.width: 1.5
    Rectangle { anchors.fill: parent; anchors.margins: -1.5; radius: 16.5; border.color: "#dd06050d"; border.width: 2; color: "transparent" }
    function submit() {
        if (!petBridge.chatBusy && field.text.trim().length) {
            petBridge.sendChat(field.text.trim(), false)
            field.clear()
        }
    }
    onVisibleChanged: { if (visible) field.forceActiveFocus() }
    RowLayout {
        anchors.fill: parent; anchors.margins: 7; spacing: 3
        Starlight.Button {
            id: camera; text: "📷"; Layout.preferredWidth: 32; Layout.preferredHeight: 34
            palette.buttonText: petBridge.attachedScreenshotPath !== "" ? "#c8aaff" : "#52e5be"
            background: Rectangle { radius: 10; color: camera.hovered ? "#35304f" : "#252139"; border.color: petBridge.attachedScreenshotPath !== "" ? "#c8aaff" : "transparent" }
            onClicked: petBridge.captureScreenshotForChat()
            Starlight.ToolTip {
                id: cameraTip
                visible: camera.hovered
                text: "截屏提问 · 右键清除附件"
                background: Rectangle { radius: 8; color: "#fa131122"; border.color: "#b79dff"; border.width: 1.2 }
                contentItem: Text { text: cameraTip.text; color: "#ffffff"; font.weight: Font.Medium }
            }
            TapHandler { acceptedButtons: Qt.RightButton; onTapped: petBridge.clearAttachedScreenshot() }
        }
        Starlight.TextField {
            id: field; Layout.fillWidth: true; Layout.minimumWidth: 0
            placeholderText: "和 Gemini 娘聊一句喵… (Enter 发送)"
            font.family: "Microsoft YaHei UI"; font.pixelSize: 11 * petBridge.textScale
            color: "#ffffff"; font.weight: Font.Medium; placeholderTextColor: "#c2b8e0"; selectByMouse: true
            background: Rectangle { color: "transparent" }
            onAccepted: root.submit()
            Keys.onEscapePressed: root.closeRequested()
        }
        Starlight.Button {
            visible: petBridge.attachedScreenshotPath !== ""; text: "×"; flat: true
            Layout.preferredWidth: 22; palette.buttonText: "#c8aaff"
            onClicked: petBridge.clearAttachedScreenshot()
        }
        Starlight.Button { text: "↑"; Layout.preferredWidth: 28; enabled: !petBridge.chatBusy && field.text.trim().length > 0; palette.buttonText: "#52e5be"; flat: true; onClicked: root.submit() }
        Starlight.Button { text: "×"; Layout.preferredWidth: 24; flat: true; palette.buttonText: "#e6e0f8"; onClicked: root.closeRequested() }
    }
    HoverHandler { id: hover }
}
