import QtQuick
import QtQuick.Controls
import QtQuick.Layouts

Item {
    id: root
    property real maximumHeight: 180
    readonly property bool hovered: hover.hovered && visible
    implicitWidth: 106
    implicitHeight: Math.min(maximumHeight, cards.implicitHeight + 8)
    visible: petBridge.sessionCards.length > 0
    Flickable {
        anchors.fill: parent; anchors.margins: 4; contentHeight: cards.implicitHeight + 4; clip: true; boundsBehavior: Flickable.StopAtBounds
        Column {
            id: cards; x: 2; y: 2; width: parent.width - 4; spacing: 6
            Repeater {
                model: petBridge.sessionCards
                delegate: Rectangle {
                    id: card
                    required property var modelData
                    readonly property string status: modelData.status || "active"
                    readonly property color accent: modelData.provider === "gpt" ? "#52e5be" : "#c8aaff"
                    width: cards.width; height: 47; radius: 13; color: "#fa141224"
                    border.color: "#b79dff"; border.width: 1.5
                    Rectangle { anchors.fill: parent; anchors.margins: -1.5; radius: 14.5; border.color: "#dd06050d"; border.width: 2; color: "transparent" }
                    transform: Translate {
                        SequentialAnimation on y { running: card.status === "asking" && root.visible; loops: Animation.Infinite; NumberAnimation { to: -2; duration: 500; easing.type: Easing.InOutSine } NumberAnimation { to: 0; duration: 500; easing.type: Easing.InOutSine } }
                    }
                    Row {
                        x: 9; y: 8; spacing: 5
                        Rectangle {
                            width: 5; height: 5; radius: 3; color: card.accent; anchors.verticalCenter: parent.verticalCenter
                            SequentialAnimation on opacity { running: card.status === "active" && root.visible; loops: Animation.Infinite; NumberAnimation { to: 0.3; duration: 600 } NumberAnimation { to: 1; duration: 600 } }
                        }
                        Text { text: card.modelData.provider === "gpt" ? "GPT" : "Gemini"; color: card.accent; font.family: "Microsoft YaHei UI"; font.pixelSize: 10; font.weight: Font.Medium }
                        Text { text: card.status === "done" ? "✓" : card.status === "error" ? "!" : card.status === "asking" ? "?" : ""; color: card.status === "error" ? "#ff6b6b" : "#52e5be"; font.bold: true; font.pixelSize: 11 }
                    }
                    Text { x: 9; y: 27; width: parent.width - 18; text: card.modelData.tool_name || card.modelData.state || ""; elide: Text.ElideRight; color: "#e6e0f8"; font.family: "Microsoft YaHei UI"; font.pixelSize: 10 * petBridge.textScale; textFormat: Text.PlainText }
                }
            }
        }
    }
    HoverHandler { id: hover }
}
