import QtQuick
import QtQuick.Controls
import QtQuick.Layouts

Item {
    id: root
    objectName: "speechBubble"
    property real availableHeight: 126
    property bool pointerUp: false
    property bool showPointer: true
    readonly property bool hovered: hover.hovered && visible
    implicitWidth: 300
    implicitHeight: Math.min(availableHeight, content.implicitHeight + 28)
    opacity: petBridge.bubbleVisible ? 1 : 0
    visible: opacity > 0.01
    enabled: petBridge.bubbleVisible
    transform: Translate { y: petBridge.bubbleVisible ? 0 : 7; Behavior on y { NumberAnimation { duration: 180; easing.type: Easing.OutCubic } } }
    Behavior on opacity { NumberAnimation { duration: 180 } }
    Rectangle { anchors.fill: panel; anchors.margins: -1.5; radius: 17.5; border.color: "#dd06050d"; border.width: 2; color: "transparent" }
    Rectangle {
        id: panel; anchors.fill: parent; radius: 16; color: "#fa141224"
        border.color: "#b79dff"; border.width: 1.5
        Rectangle { visible: root.showPointer; width: 12; height: 12; rotation: 45; anchors.horizontalCenter: parent.horizontalCenter; y: root.pointerUp ? -6 : parent.height - 6; color: "#fa141224"; border.color: "#b79dff"; border.width: 1.5; z: -1
            Rectangle { anchors.fill: parent; anchors.margins: -1.5; color: "transparent"; border.color: "#dd06050d"; border.width: 2; z: -1 } }
    }
    Flickable {
        anchors.fill: parent; anchors.margins: 14; clip: true
        contentHeight: content.implicitHeight; boundsBehavior: Flickable.StopAtBounds
        Column {
            id: content; width: parent.width; spacing: 8
            Text { width: parent.width; text: petBridge.bubbleText; wrapMode: Text.WordWrap; color: "#ffffff"; font.weight: Font.Medium; font.family: "Microsoft YaHei UI"; font.pixelSize: Math.round(13 * petBridge.textScale); textFormat: Text.PlainText }
            Row {
                spacing: 5; visible: petBridge.bubbleStreaming
                Repeater {
                    model: 3
                    Rectangle {
                        required property int index
                        width: 5; height: 5; radius: 3; color: index === 2 ? "#52e5be" : "#c8aaff"
                        SequentialAnimation on opacity { running: petBridge.bubbleStreaming && root.visible; loops: Animation.Infinite; PauseAnimation { duration: index * 110 } NumberAnimation { to: 0.25; duration: 330 } NumberAnimation { to: 1; duration: 330 } PauseAnimation { duration: (2-index)*110 } }
                    }
                }
            }
        }
        TapHandler { onTapped: petBridge.dismissBubble() }
    }
    HoverHandler { id: hover }
}
