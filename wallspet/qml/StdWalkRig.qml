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
    Item {
        width: parent.width; height: parent.height
        x: root.kinematics.hip_tx || 0; y: root.kinematics.body_ty || 0
        transform: Rotation { origin.x: width * root.px("body"); origin.y: height * root.py("body"); angle: root.kinematics.body_rot || 0 }
        Image {
    anchors.fill: parent
    source: root.urls.back_arm || ""
    fillMode: Image.PreserveAspectFit; smooth: true; mipmap: true
    transform: Rotation { origin.x: width * root.px("back_arm"); origin.y: height * root.py("back_arm"); angle: root.kinematics.back_arm_rot || 0 }
}
    }
    Item {
        width: parent.width; height: parent.height
        x: root.kinematics.hip_tx || 0; y: root.kinematics.hip_ty || 0
        transform: Rotation { origin.x: width * root.px("hip"); origin.y: height * root.py("hip"); angle: root.kinematics.back_hip || 0 }
        Image { anchors.fill: parent; source: root.urls.back_thigh || ""; fillMode: Image.PreserveAspectFit; smooth: true; mipmap: true }
        Image {
    anchors.fill: parent
    source: root.urls.back_shin || ""
    fillMode: Image.PreserveAspectFit; smooth: true; mipmap: true
    transform: Rotation { origin.x: width * root.px("knee"); origin.y: height * root.py("knee"); angle: root.kinematics.back_knee || 0 }
}
    }
    Item {
        width: parent.width; height: parent.height
        x: root.kinematics.hip_tx || 0; y: root.kinematics.hip_ty || 0
        transform: Rotation { origin.x: width * root.px("hip"); origin.y: height * root.py("hip"); angle: root.kinematics.front_hip || 0 }
        Image { anchors.fill: parent; source: root.urls.front_thigh || ""; fillMode: Image.PreserveAspectFit; smooth: true; mipmap: true }
        Image {
    anchors.fill: parent
    source: root.urls.front_shin || ""
    fillMode: Image.PreserveAspectFit; smooth: true; mipmap: true
    transform: Rotation { origin.x: width * root.px("knee"); origin.y: height * root.py("knee"); angle: root.kinematics.front_knee || 0 }
}
    }
    Item {
        width: parent.width; height: parent.height
        x: root.kinematics.hip_tx || 0; y: root.kinematics.body_ty || 0
        transform: Rotation { origin.x: width * root.px("body"); origin.y: height * root.py("body"); angle: root.kinematics.body_rot || 0 }
        Image {
    anchors.fill: parent
    source: root.urls.tail || ""
    fillMode: Image.PreserveAspectFit; smooth: true; mipmap: true
    transform: Rotation { origin.x: width * root.px("tail"); origin.y: height * root.py("tail"); angle: root.kinematics.tail_rot || 0 }
}
        Image { anchors.fill: parent; source: root.urls.body || ""; fillMode: Image.PreserveAspectFit; smooth: true; mipmap: true }
        Image {
    anchors.fill: parent
    source: root.urls.front_arm || ""
    fillMode: Image.PreserveAspectFit; smooth: true; mipmap: true
    transform: Rotation { origin.x: width * root.px("front_arm"); origin.y: height * root.py("front_arm"); angle: root.kinematics.front_arm_rot || 0 }
}
    }
}
