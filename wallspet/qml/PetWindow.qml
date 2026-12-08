import QtQuick
import QtQuick.Controls
import QtQuick.Controls.Basic as Starlight
import QtQuick.Layouts

import QtQuick.Window

Window {
    id: petWin
    // Keep bridge-local coordinates while including panels that extend past the body window.
    readonly property real contentLeft: Math.min(0, bubble.visible ? bubble.x - 3 : 0, input.visible ? input.x - 3 : 0, sessions.visible ? sessions.x - 3 : 0, pillRail.visible ? pillRail.x : 0)
    readonly property real contentTop: Math.min(0, bubble.visible ? bubble.y - 9 : 0, input.visible ? input.y - 3 : 0)
    readonly property real contentRight: Math.max(petBridge.windowWidth, bubble.visible ? bubble.x + bubble.width + 3 : 0, input.visible ? input.x + input.width + 3 : 0, sessions.visible ? sessions.x + sessions.width + 3 : 0, pillRail.visible ? pillRail.x + pillRail.width : 0)
    readonly property real contentBottom: Math.max(petBridge.windowHeight, bubble.visible ? bubble.y + bubble.height + 9 : 0, input.visible ? input.y + input.height + 3 : 0, sessions.visible ? sessions.y + sessions.height + 3 : 0, pillRail.visible ? pillRail.y + pillRail.height : 0)
    readonly property rect requestedGeometry: Qt.rect(petBridge.windowX + contentLeft,
                                                      petBridge.windowY + contentTop,
                                                      contentRight - contentLeft,
                                                      contentBottom - contentTop)
    width: requestedGeometry.width; height: requestedGeometry.height
    visible: petBridge.petVisible; color: "transparent"
    // Let Qt synchronize native input flags and its alpha surface together.
    flags: Qt.FramelessWindowHint | Qt.Tool | (petBridge.alwaysOnTop ? Qt.WindowStaysOnTopHint : 0)
           | (petBridge.clickThroughActive ? Qt.WindowTransparentForInput : 0)
    property bool quickInputOpen: false
    property bool lastHovered: false
    property bool lastInteractive: false
    // Treat reply and input as one stack, including while a reply is streaming.
    // Positioning them independently puts both above the pet at the taskbar.
    readonly property real dialogGap: 14
    readonly property real dialogHeight: (bubble.visible ? bubble.height : 0)
                                         + (input.visible ? input.height : 0)
                                         + (bubble.visible && input.visible ? dialogGap : 0)
    readonly property real dialogTop: petBridge.screenTopLocal + 10
    readonly property real dialogBottom: petBridge.screenBottomLocal - 10
    readonly property real dialogAboveY: stage.y - dialogHeight - 14
    readonly property real dialogBelowY: stage.y + stage.height + 14
    readonly property bool dialogsBelow: dialogAboveY < dialogTop
                                         && (dialogBelowY + dialogHeight <= dialogBottom
                                             || dialogBottom - dialogBelowY > stage.y - 14 - dialogTop)
    readonly property real dialogY: Math.max(dialogTop,
                                            Math.min(dialogsBelow ? dialogBelowY : dialogAboveY,
                                                     Math.max(dialogTop, dialogBottom - dialogHeight)))
    function inside(item, position) {
        if (!item.visible || !item.enabled) return false
        var p = item.mapFromItem(surface, position.x, position.y)
        return p.x >= 0 && p.y >= 0 && p.x < item.width && p.y < item.height
    }
    function updateHit() {
        var p = windowHover.point.position
        var over = windowHover.hovered && (inside(stage, p) || inside(bubble, p)
                   || inside(input, p) || inside(pillRail, p) || inside(sessions, p))
        over = over || bodyMouse.pressed || bubble.hovered || input.hovered || sessions.hovered
        var held = over || quickInputOpen || contextMenu.opened || contextMenu.visible
        if (lastHovered !== held) { lastHovered = held; petBridge.setHovered(held) }
        if (lastInteractive !== held) { lastInteractive = held; petBridge.setInteractiveHit(held) }
    }
    function toggleInput() { quickInputOpen = !quickInputOpen }
    function screenshot() { quickInputOpen = true; petBridge.captureScreenshotForChat() }
    onQuickInputOpenChanged: Qt.callLater(updateHit)
    onVisibleChanged: {
        if (!visible) { petBridge.setHovered(false); petBridge.setInteractiveHit(false); lastHovered = false; lastInteractive = false }
        else Qt.callLater(updateHit)
    }
    Item {
        id: surface; x: -petWin.contentLeft; y: -petWin.contentTop
        // Animate alpha in the scene graph, keeping native window opacity at 1.
        // Updating layered-window alpha during mixed-DPI moves corrupts some
        // Windows compositor/driver combinations.
        opacity: petBridge.yieldActive ? 0.25 : petBridge.petOpacity
        Behavior on opacity { NumberAnimation { duration: 160 } }
        width: petBridge.windowWidth; height: petBridge.windowHeight
        HoverHandler { id: windowHover; onPointChanged: petWin.updateHit(); onHoveredChanged: Qt.callLater(petWin.updateHit) }
        Timer { interval: 60; repeat: true; running: petWin.visible; onTriggered: petWin.updateHit() }
        Item {
            id: stage
            x: petBridge.marginSide; y: petBridge.marginTop
            width: petBridge.bodyWidth; height: petBridge.bodyHeight
            Item {
                id: aura; anchors.fill: parent
                visible: petBridge.showAura && petBridge.dockedSide === "none"
                opacity: 0.65
                SequentialAnimation on opacity { running: aura.visible; loops: Animation.Infinite; NumberAnimation { to: 0.35; duration: 2400; easing.type: Easing.InOutSine } NumberAnimation { to: 0.65; duration: 2400; easing.type: Easing.InOutSine } }
                Repeater {
                    model: 7
                    Rectangle {
                        required property int index
                        anchors.centerIn: parent
                        width: stage.width * (1.1 - index * 0.09); height: stage.height * (0.85 - index * 0.065)
                        radius: width / 2; color: Qt.rgba(0.45, 0.33, 0.9, 0.018 + index * 0.003)
                    }
                }
                Text { x: parent.width * 0.08; y: parent.height * 0.27; text: "✦"; color: "#805bc8ff"; font.pixelSize: 10 }
                Text { x: parent.width * 0.89; y: parent.height * 0.52; text: "✧"; color: "#aaf5c969"; font.pixelSize: 13 }
            }
            Item {
                id: sprite; anchors.fill: parent
                transform: [
                    Translate { x: petBridge.transX; y: petBridge.transY },
                    Rotation { origin.x: sprite.width * petBridge.spriteAnchorX; origin.y: sprite.height; angle: petBridge.dockedSide === "none" ? petBridge.angle : 0 },
                    // Both walking rigs face left in their original artwork.
                    Scale { objectName: "spriteScale"; origin.x: sprite.width * petBridge.spriteAnchorX; origin.y: sprite.height; xScale: (petBridge.dockedSide === "none" ? petBridge.facingSign * (petBridge.walking ? -1.0 : 1.0) : 1.0) * petBridge.scaleX; yScale: petBridge.scaleY }
                ]
                Item {
                    anchors.fill: parent; visible: !petBridge.walking
                    Image { id: currentImage; anchors.fill: parent; source: petBridge.spriteUrl; fillMode: Image.PreserveAspectFit; horizontalAlignment: petBridge.dockedSide === "left" ? Image.AlignLeft : (petBridge.dockedSide === "right" ? Image.AlignRight : Image.AlignHCenter); verticalAlignment: Image.AlignBottom; smooth: true; mipmap: true }
                    Image { id: outgoingImage; anchors.fill: parent; source: petBridge.prevSpriteUrl; opacity: 0; fillMode: Image.PreserveAspectFit; horizontalAlignment: petBridge.dockedSide === "left" ? Image.AlignLeft : (petBridge.dockedSide === "right" ? Image.AlignRight : Image.AlignHCenter); verticalAlignment: Image.AlignBottom; smooth: true; mipmap: true }
                    NumberAnimation { id: crossfade; target: outgoingImage; property: "opacity"; from: 1; to: 0; duration: 90 }
                }
                ChibiWalkRig { anchors.fill: parent; visible: petBridge.walking && petBridge.styleMode === "chibi"; urls: petBridge.styleMode === "chibi" ? petBridge.walkRigUrls : ({}); pivots: petBridge.walkRigPivots; kinematics: petBridge.chibiKinematics }
                StdWalkRig { anchors.fill: parent; visible: petBridge.walking && petBridge.styleMode === "standard"; urls: petBridge.styleMode === "standard" ? petBridge.walkRigUrls : ({}); pivots: petBridge.walkRigPivots; kinematics: petBridge.stdKinematics }
            }
            MouseArea {
                id: bodyMouse; anchors.fill: parent; acceptedButtons: Qt.LeftButton | Qt.RightButton; hoverEnabled: true
                property point pressPoint: Qt.point(0,0)
                property point lastPoint: Qt.point(0,0)
                property real travel: 0
                property bool dragging: false
                property bool suppressPat: false
                function record(mouse) {
                    var gp = mapToGlobal(mouse.x, mouse.y)
                    lastPoint = gp
                    travel = Math.max(travel, Math.hypot(gp.x - pressPoint.x, gp.y - pressPoint.y))
                    return gp
                }
                onPressed: function(mouse) {
                    if (mouse.button === Qt.RightButton) { contextMenu.popup(); return }
                    pressPoint = mapToGlobal(mouse.x, mouse.y); lastPoint = pressPoint; travel = 0; dragging = true; suppressPat = false
                    petBridge.beginDrag(pressPoint.x, pressPoint.y)
                    petWin.updateHit()
                }
                onPositionChanged: function(mouse) { if (dragging) { var gp = record(mouse); petBridge.dragMove(gp.x, gp.y) } }
                onReleased: function(mouse) {
                    if (!dragging || mouse.button !== Qt.LeftButton) return
                    var gp = record(mouse); dragging = false
                    petBridge.endDrag(gp.x, gp.y)
                    if (travel < 6 && !suppressPat) patDelay.restart()
                    petWin.updateHit()
                }
                onCanceled: { if (dragging) { dragging = false; petBridge.endDrag(lastPoint.x, lastPoint.y) } petWin.updateHit() }
                onDoubleClicked: function(mouse) { if (mouse.button === Qt.LeftButton) { suppressPat = true; patDelay.stop(); petBridge.toggleQuotaPopup(344, 180) } }
                Timer { id: patDelay; interval: 240; onTriggered: petBridge.patPet() }
            }
        }
        SpeechBubble {
            id: bubble; z: 3
            width: Math.min(310 * petBridge.textScale, Math.max(180, (petBridge.screenRightLocal - petBridge.screenLeftLocal) - 16))
            height: implicitHeight; availableHeight: petBridge.marginTop - 18
            x: Math.max(petBridge.screenLeftLocal + 6, Math.min((surface.width - width) / 2, petBridge.screenRightLocal - width - 6))
            pointerUp: petWin.dialogsBelow
            showPointer: !input.visible
            y: petWin.dialogY
            onHoveredChanged: Qt.callLater(petWin.updateHit)
        }
        SessionCards {
            id: sessions; z: 2
            x: petBridge.nearLeftEdge ? (stage.x + stage.width + 6) : Math.max(petBridge.screenLeftLocal + 4, stage.x - width - 6)
            y: Math.max(petBridge.screenTopLocal + 4, Math.min(stage.y + 12, petBridge.screenBottomLocal - height - 4))
            width: Math.max(70, petBridge.marginSide - 10); height: implicitHeight; maximumHeight: stage.height - 16
            onHoveredChanged: Qt.callLater(petWin.updateHit)
        }
        Item {
            id: pillRail; z: 4
            x: petBridge.nearRightEdge ? (stage.x - width + 4) : (stage.x + stage.width - 4)
            y: Math.max(petBridge.screenTopLocal + 4, Math.min(stage.y + 8, petBridge.screenBottomLocal - height - 4))
            width: 46; height: 180
            visible: petBridge.hovered && !petWin.quickInputOpen && petBridge.dockedSide === "none"
            Column {
                anchors.right: parent.right; spacing: 5
                Repeater {
                    model: ["💬", "📊", "📷", "✨", "⚙"]
                    Starlight.Button {
                        id: pill
                        required property int index
                        required property string modelData
                        width: 32; height: 32; text: modelData
                        font.pixelSize: 14; palette.buttonText: index === 3 ? "#c8aaff" : "#ffffff"
                        background: Rectangle { radius: 16; color: pill.hovered ? "#f0383053" : "#e8171526"; border.color: pill.hovered ? "#5bc8ff" : Qt.rgba(143/255,120/255,1,0.45) }
                        onClicked: { if (index === 0) petWin.toggleInput(); else if (index === 1) petBridge.toggleQuotaPopup(344, 180); else if (index === 2) petWin.screenshot(); else if (index === 3) petBridge.toggleStyleMode(); else petBridge.openConsole(0) }
                        Starlight.ToolTip {
                            id: pillTip
                            visible: pill.hovered
                            text: ["快捷对话", "查看双额度", "截屏提问", "切换立绘", "打开控制台"][pill.index]
                            background: Rectangle { radius: 8; color: "#fa131122"; border.color: "#b79dff"; border.width: 1.2 }
                            contentItem: Text { text: pillTip.text; color: "#ffffff"; font.weight: Font.Medium }
                        }
                    }
                }
            }
        }
        QuickInput {
            id: input; z: 6
            quickInputOpen: petWin.quickInputOpen
            width: Math.min(350, Math.max(220, (petBridge.screenRightLocal - petBridge.screenLeftLocal) - 16)); height: implicitHeight
            x: Math.max(petBridge.screenLeftLocal + 6, Math.min((surface.width - width) / 2, petBridge.screenRightLocal - width - 6))
            y: petWin.dialogY + (bubble.visible ? bubble.height + petWin.dialogGap : 0)
            onCloseRequested: petWin.quickInputOpen = false
            onHoveredChanged: Qt.callLater(petWin.updateHit)
        }
        Starlight.Menu {
            id: contextMenu
            font.family: "Microsoft YaHei UI"; font.pixelSize: 12
            palette.text: "#ffffff"; palette.window: "#fa131122"; palette.highlight: "#3c3262"; palette.highlightedText: "#6ad4ff"
            background: Rectangle { implicitWidth: 260; radius: 13; color: "#fa131122"; border.color: "#b79dff"; border.width: 1.5 }
            // Apply the same surface to explicit menu entries and generated delegates.
            component ContextMenuItem: Starlight.MenuItem {
                id: entry
                implicitHeight: 31
                contentItem: Text { text: entry.text; font: entry.font; color: entry.highlighted ? "#6ad4ff" : "#ffffff"; verticalAlignment: Text.AlignVCenter; leftPadding: 10 }
                background: Rectangle { radius: 7; color: entry.highlighted ? "#3c3262" : "transparent" }
            }
            delegate: ContextMenuItem {}
            onVisibleChanged: Qt.callLater(petWin.updateHit)
            ContextMenuItem { text: "摸摸头"; onTriggered: petBridge.patPet() }
            ContextMenuItem { text: "戳一下"; onTriggered: petBridge.pokePet(1.0) }
            ContextMenuItem { text: "快捷对话"; onTriggered: petWin.toggleInput() }
            ContextMenuItem { text: "截屏提问"; onTriggered: petWin.screenshot() }
            Starlight.MenuSeparator {}
            ContextMenuItem { text: petBridge.styleMode === "chibi" ? "切换标准立绘" : "切换 Q版立绘"; onTriggered: petBridge.toggleStyleMode() }
            ContextMenuItem { text: "反重力悬浮"; onTriggered: petBridge.toggleFloat() }
            ContextMenuItem { text: "散步一下"; onTriggered: petBridge.triggerRoam() }
            ContextMenuItem { text: petBridge.sleeping ? "叫醒" : "睡觉"; onTriggered: petBridge.toggleSleep() }
            Starlight.MenuSeparator {}
            ContextMenuItem { text: "查看双额度 (双击桌宠)"; onTriggered: petBridge.toggleQuotaPopup(344, 180) }
            ContextMenuItem { text: "刷新双额度 (Gemini + GPT)"; onTriggered: petBridge.refreshQuota("") }
            ContextMenuItem { text: "复位位置"; onTriggered: petBridge.resetPosition() }
            ContextMenuItem { text: "打开控制台 (设置/记忆/Hook)"; onTriggered: petBridge.openConsole(0) }
            ContextMenuItem { text: "隐藏桌宠"; onTriggered: petBridge.hidePet() }
            ContextMenuItem { text: "退出 WallsPet"; onTriggered: petBridge.quitApp() }
        }
    }
    Connections { target: petBridge; function onVisualChanged() { if (petBridge.crossfadeNonce !== petWin.lastCrossfadeNonce) { petWin.lastCrossfadeNonce = petBridge.crossfadeNonce; crossfade.restart() } } }
    property int lastCrossfadeNonce: -1
    Component.onCompleted: { petBridge.attachPetWindow(petWin); lastCrossfadeNonce = petBridge.crossfadeNonce; Qt.callLater(updateHit) }
}
