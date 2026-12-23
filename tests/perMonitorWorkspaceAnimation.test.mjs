import {
    patchWorkspaceAnimation,
    restoreWorkspaceAnimation,
} from '../perMonitorWorkspaceAnimation.js';

function makeFakeController(primaryIndex) {
    return class FakeWorkspaceAnimationController {
        _prepareWorkspaceSwitch() {
            this._switchData = {
                monitors: [
                    {
                        controller: this,
                        index: 0,
                        eased: false,
                        swipeUpdated: false,
                        progress: 0,
                        ease_property(prop, value, params) {
                            this.eased = true;
                            if (params.onComplete)
                                this.controller.pending.push(params.onComplete);
                        },
                        updateSwipeForMonitor() {
                            this.swipeUpdated = true;
                        },
                    },
                    {
                        controller: this,
                        index: 1,
                        eased: false,
                        swipeUpdated: false,
                        progress: 0,
                        ease_property(prop, value, params) {
                            this.eased = true;
                            if (params.onComplete)
                                this.controller.pending.push(params.onComplete);
                        },
                        updateSwipeForMonitor() {
                            this.swipeUpdated = true;
                        },
                    },
                ],
            };
        }

        animateSwitch() {
            this.pending = [];
            this._prepareWorkspaceSwitch();
            for (const group of this._switchData.monitors) {
                const params = {duration: 250};
                if (group.index === this.primaryIndex) {
                    params.onComplete = () => {
                        this.completed = true;
                    };
                }
                group.ease_property('progress', 1, params);
            }
        }
    };
}

function makeController(primaryIndex) {
    const Controller = makeFakeController(primaryIndex);
    const controller = new Controller();
    controller.primaryIndex = primaryIndex;
    controller.completed = false;
    return {Controller, controller};
}

let failures = 0;
function check(condition, message) {
    if (!condition) {
        failures++;
        print(`FAIL: ${message}`);
    } else {
        print(`PASS: ${message}`);
    }
}

// All combinations of active monitor and primary monitor.
for (const [activeIndex, primaryIndex] of [[0, 0], [1, 0], [0, 1], [1, 1]]) {
    const {Controller, controller} = makeController(primaryIndex);
    const original = Controller.prototype._prepareWorkspaceSwitch;
    const patch = patchWorkspaceAnimation(Controller, () => activeIndex);
    controller.animateSwitch();

    const active = controller._switchData.monitors.find(g => g.index === activeIndex);
    const inactive = controller._switchData.monitors.find(g => g.index !== activeIndex);

    check(active.eased, `active monitor ${activeIndex} animates (primary ${primaryIndex})`);
    check(!inactive.eased, `inactive monitor ${1 - activeIndex} does not animate (primary ${primaryIndex})`);
    check(inactive.progress === 1, `inactive monitor shows target snapshot (active ${activeIndex}, primary ${primaryIndex})`);
    check(controller.pending.length === 1, `completion is scheduled once (active ${activeIndex}, primary ${primaryIndex})`);
    controller.pending.shift()?.();
    check(controller.completed, `switch completes (active ${activeIndex}, primary ${primaryIndex})`);

    inactive.updateSwipeForMonitor(0.5, active);
    check(!inactive.swipeUpdated, `inactive monitor does not swipe (primary ${primaryIndex})`);

    restoreWorkspaceAnimation(Controller, patch);
    check(Controller.prototype._prepareWorkspaceSwitch === original, `original restored (primary ${primaryIndex})`);
}

// Gesture switches keep the old snapshot on inactive monitors during the drag/end.
{
    const {Controller, controller} = makeController(0);
    const patch = patchWorkspaceAnimation(Controller, () => 1);
    controller.pending = [];
    controller._prepareWorkspaceSwitch();
    controller._switchData.gestureActivated = true;
    for (const group of controller._switchData.monitors) {
        const params = {duration: 250};
        if (group.index === 0)
            params.onComplete = () => (controller.completed = true);
        group.ease_property('progress', 1, params);
    }
    const inactive = controller._switchData.monitors.find(g => g.index === 0);
    check(inactive.progress === 0, 'gesture inactive monitor keeps original snapshot');
    check(controller.pending.length === 1, 'gesture completion is scheduled once');
    controller.pending.shift()?.();
    check(controller.completed, 'gesture switch completes');
    restoreWorkspaceAnimation(Controller, patch);
}

// Calling _prepareWorkspaceSwitch twice on same switch data must not double-wrap.
{
    const {Controller, controller} = makeController(0);
    const patch = patchWorkspaceAnimation(Controller, () => 1);
    controller.pending = [];
    controller._prepareWorkspaceSwitch();
    controller._prepareWorkspaceSwitch();
    for (const group of controller._switchData.monitors) {
        const params = {duration: 250};
        if (group.index === 0)
            params.onComplete = () => (controller.completed = true);
        group.ease_property('progress', 1, params);
    }
    check(controller.pending.length === 1, 'no duplicate scheduled callbacks');
    controller.pending.shift()?.();
    check(controller.completed, 'switch completes after repeated prepare');
    restoreWorkspaceAnimation(Controller, patch);
}

if (failures > 0) {
    print(`${failures} failure(s)`);
    imports.system.exit(1);
}
print('All tests passed');
