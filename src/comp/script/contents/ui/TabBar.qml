// A KWin script can only show UI through a PlasmaCore.Dialog (as Krohnkite's layout popup does).
import QtQuick
import org.kde.plasma.core as PlasmaCore
import org.kde.kirigami as Kirigami

PlasmaCore.Dialog {
    id: bar

    // Named so the focusdim effect can tell overlays apart: a bar dims with its slot, the selection marker and drop zone
    // never dim, and all three have an empty window class.
    title: "kosmic-tabbar"

    type: PlasmaCore.Dialog.OnScreenDisplay
    flags: Qt.WindowStaysOnTopHint | Qt.WindowDoesNotAcceptFocus
    location: PlasmaCore.Types.Floating
    backgroundHints: PlasmaCore.Dialog.NoBackground
    outputOnly: false
    visible: false

    property int stackId: -1
    property var tabs: []
    property int activeIndex: 0
    property int barWidth: 0
    property int barHeight: 28

    signal tabActivated(int stackId, int index)
    signal tabClosed(int stackId, int index)
    signal tabDraggedOut(int stackId, int index)
    signal stackDragged(int stackId)

    function apply(id, rect, list, active) {
        bar.stackId = id;
        bar.tabs = list;
        bar.activeIndex = active;
        bar.barWidth = rect.width;
        bar.barHeight = rect.height;
        bar.x = rect.x;
        bar.y = rect.y;
        bar.visible = true;
    }

    // Upstream's header: a 64px end on each side carries the stack, tabs fill the middle (stack.rs view).
    readonly property int endWidth: Math.min(64, Math.floor(bar.barWidth / 8))
    // tab.rs MIN_ACTIVE_TAB_WIDTH and MIN_TAB_WIDTH; below their sum the tabs scroll (tabs.rs layout).
    readonly property int minActive: 140
    readonly property int minTab: 38

    mainItem: Item {
        id: content
        width: bar.barWidth
        height: bar.barHeight

        Kirigami.Theme.colorSet: Kirigami.Theme.Header
        Kirigami.Theme.inherit: false

        Rectangle {
            anchors.fill: parent
            color: Kirigami.Theme.backgroundColor
        }

        component End: Item {
            width: bar.endWidth
            height: bar.barHeight
            MouseArea {
                anchors.fill: parent
                onPressed: bar.stackDragged(bar.stackId)
            }
        }
        End {
            id: leftEnd
            anchors.left: parent.left
            Kirigami.Icon {
                anchors.centerIn: parent
                width: Kirigami.Units.iconSizes.small
                height: width
                source: Qt.resolvedUrl("../icons/window-stack-symbolic.svg")
                isMask: true
                color: Kirigami.Theme.textColor
            }
        }
        End {
            id: rightEnd
            anchors.right: parent.right
        }

        Item {
            id: strip
            anchors { left: leftEnd.right; right: rightEnd.left; top: parent.top; bottom: parent.bottom }
            readonly property int count: bar.tabs.length
            readonly property bool scrolls: count > 1 && bar.minActive + bar.minTab * (count - 1) > width

            function tabWidth(i) {
                const w = view.width;
                if (strip.count <= 1 || w / strip.count >= bar.minActive) return Math.floor(w / Math.max(1, strip.count));
                if (i === bar.activeIndex) return bar.minActive;
                if (strip.scrolls) return bar.minTab;
                return Math.floor((w - bar.minActive) / (strip.count - 1));
            }
            function scrollBy(dx) {
                view.contentX = Math.max(0, Math.min(view.contentWidth - view.width, view.contentX + dx));
            }

            component Arrow: Kirigami.Icon {
                property int step: 0
                visible: strip.scrolls
                width: visible ? Kirigami.Units.iconSizes.small + Kirigami.Units.smallSpacing * 2 : 0
                height: bar.barHeight
                color: Kirigami.Theme.textColor
                opacity: arrowArea.containsMouse ? 1.0 : 0.6
                MouseArea {
                    id: arrowArea
                    anchors.fill: parent
                    hoverEnabled: true
                    onClicked: strip.scrollBy(parent.step * view.width / 2)
                }
            }
            Arrow { id: back; anchors.left: parent.left; source: "go-previous-symbolic"; step: -1 }
            Arrow { id: further; anchors.right: parent.right; source: "go-next-symbolic"; step: 1 }

            WheelHandler {
                onWheel: (event) => strip.scrollBy(-(event.angleDelta.y || event.angleDelta.x) / 2)
            }

            ListView {
                id: view
                anchors { left: back.right; right: further.left; top: parent.top; bottom: parent.bottom }
                orientation: ListView.Horizontal
                interactive: false
                clip: true
                model: bar.tabs
                currentIndex: bar.activeIndex
                highlightFollowsCurrentItem: false
                onCurrentIndexChanged: positionViewAtIndex(currentIndex, ListView.Contain)
                onWidthChanged: positionViewAtIndex(currentIndex, ListView.Contain)

                delegate: Item {
                    id: tab
                    required property var modelData
                    required property int index
                    readonly property bool current: index === bar.activeIndex

                    width: strip.tabWidth(index)
                    height: bar.barHeight

                    Rectangle {
                        anchors.fill: parent
                        color: tab.current ? Kirigami.Theme.backgroundColor : Kirigami.Theme.alternateBackgroundColor
                    }
                    Rectangle {
                        anchors { right: parent.right; top: parent.top; bottom: parent.bottom }
                        width: 1
                        visible: tab.index < strip.count - 1
                        color: Kirigami.Theme.textColor
                        opacity: 0.12
                    }
                    Rectangle {
                        anchors { left: parent.left; right: parent.right; bottom: parent.bottom }
                        height: 2
                        visible: tab.current
                        color: Kirigami.Theme.highlightColor
                    }

                    // A press only marks the tab; leaving the bar with the button down tears it off.
                    MouseArea {
                        property bool tore: false
                        anchors.fill: parent
                        acceptedButtons: Qt.LeftButton | Qt.MiddleButton
                        onPressed: tore = false
                        onPositionChanged: (mouse) => {
                            if (tore || !(pressedButtons & Qt.LeftButton)) return;
                            const p = mapToItem(content, mouse.x, mouse.y);
                            if (p.x >= 0 && p.y >= 0 && p.x < content.width && p.y < content.height) return;
                            tore = true;
                            bar.tabDraggedOut(bar.stackId, tab.index);
                        }
                        onClicked: (mouse) => {
                            if (tore) return;
                            if (mouse.button === Qt.MiddleButton) bar.tabClosed(bar.stackId, tab.index);
                            else bar.tabActivated(bar.stackId, tab.index);
                        }
                    }

                    Kirigami.Icon {
                        id: tabIcon
                        anchors.left: parent.left
                        anchors.leftMargin: Math.min(Kirigami.Units.smallSpacing * 2, Math.max(0, (tab.width - width) / 2))
                        anchors.verticalCenter: parent.verticalCenter
                        width: Kirigami.Units.iconSizes.small
                        height: width
                        source: tab.modelData.icon
                        fallback: tab.modelData.iconName
                        opacity: tab.current ? 1.0 : 0.7
                    }
                    Text {
                        anchors.left: tabIcon.right
                        anchors.leftMargin: Kirigami.Units.smallSpacing
                        anchors.right: closeButton.visible ? closeButton.left : parent.right
                        anchors.rightMargin: Kirigami.Units.smallSpacing
                        anchors.verticalCenter: parent.verticalCenter
                        visible: width > Kirigami.Units.gridUnit
                        text: tab.modelData.title
                        elide: Text.ElideRight
                        color: Kirigami.Theme.textColor
                        opacity: tab.current ? 1.0 : 0.7
                        font: Kirigami.Theme.defaultFont
                    }
                    Kirigami.Icon {
                        id: closeButton
                        anchors.right: parent.right
                        anchors.rightMargin: Kirigami.Units.smallSpacing
                        anchors.verticalCenter: parent.verticalCenter
                        width: Kirigami.Units.iconSizes.small
                        height: width
                        visible: tab.current && tab.width > Kirigami.Units.gridUnit * 4
                        source: "window-close-symbolic"
                        opacity: closeArea.containsMouse ? 1.0 : 0.6
                        MouseArea {
                            id: closeArea
                            anchors.fill: parent
                            anchors.margins: -Kirigami.Units.smallSpacing
                            hoverEnabled: true
                            onClicked: bar.tabClosed(bar.stackId, tab.index)
                        }
                    }
                }
            }
        }
    }
}
