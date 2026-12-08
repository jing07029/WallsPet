import QtQuick
import QtQuick.Controls
import QtQuick.Layouts

Item {
    id: root
    property var urls: ({})
    property var pivots: ({})
    property var kinematics: ({})
    function px(key) { return (pivots[key] || {}).x || 0 }
    function py(key) { return (pivots[key] || {}).y || 0 }
    // Full-canvas layers share normalized pivots; translations are rig pixels.
    Item {
        anchors.fill: parent
        anchors.topMargin: root.kinematics.body_ty || 0
        anchors.bottomMargin: -(root.kinematics.body_ty || 0)
        transform: Rotation { origin.x: width * 0.48; origin.y: height * 0.56; angle: root.kinematics.body_rot || 0 }
        Image {
            anchors.fill: parent; source: root.urls.tail || ""
            fillMode: Image.PreserveAspectFit; smooth: true; mipmap: true
            transform: Rotation { origin.x: width * 0.648; origin.y: height * 0.750; angle: root.kinematics.tail_rot || 0 }
        }
    }
    Item { width: parent.width; height: parent.height; y: root.kinematics.arm_ty || 0
        Image {
    anchors.fill: parent
    source: root.urls.arm_l || ""
    fillMode: Image.PreserveAspectFit; smooth: true; mipmap: true
    transform: Rotation { origin.x: width * root.px("arm_l"); origin.y: height * root.py("arm_l"); angle: root.kinematics.arm_l_rot || 0 }
}
    }
    Item { width: parent.width; height: parent.height; x: root.kinematics.leg_r_tx || 0; y: root.kinematics.leg_r_ty || 0
        Image {
    anchors.fill: parent
    source: root.urls.leg_r || ""
    fillMode: Image.PreserveAspectFit; smooth: true; mipmap: true
    transform: Rotation { origin.x: width * root.px("leg_r"); origin.y: height * root.py("leg_r"); angle: root.kinematics.leg_r_rot || 0 }
}
    }
    Item { width: parent.width; height: parent.height; x: root.kinematics.leg_l_tx || 0; y: root.kinematics.leg_l_ty || 0
        Image {
    anchors.fill: parent
    source: root.urls.leg_l || ""
    fillMode: Image.PreserveAspectFit; smooth: true; mipmap: true
    transform: Rotation { origin.x: width * root.px("leg_l"); origin.y: height * root.py("leg_l"); angle: root.kinematics.leg_l_rot || 0 }
}
    }
    Item { width: parent.width; height: parent.height; y: root.kinematics.body_ty || 0
        Image {
    anchors.fill: parent
    source: root.urls.body || ""
    fillMode: Image.PreserveAspectFit; smooth: true; mipmap: true
    transform: Rotation { origin.x: width * root.px("body"); origin.y: height * root.py("body"); angle: root.kinematics.body_rot || 0 }
}
    }
    Item { width: parent.width; height: parent.height; y: root.kinematics.arm_ty || 0
        Image {
    anchors.fill: parent
    source: root.urls.arm_r || ""
    fillMode: Image.PreserveAspectFit; smooth: true; mipmap: true
    transform: Rotation { origin.x: width * root.px("arm_r"); origin.y: height * root.py("arm_r"); angle: root.kinematics.arm_r_rot || 0 }
}
    }
}
