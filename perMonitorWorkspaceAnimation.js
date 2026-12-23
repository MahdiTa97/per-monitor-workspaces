export function patchWorkspaceAnimation(WorkspaceAnimationController, getActiveMonitor) {
    const proto = WorkspaceAnimationController.prototype;
    const originalPrepareWorkspaceSwitch = proto._prepareWorkspaceSwitch;

    proto._prepareWorkspaceSwitch = function (...args) {
        const result = originalPrepareWorkspaceSwitch.apply(this, args);
        const switchData = this._switchData;

        if (!switchData || !switchData.monitors ||
            switchData._perMonitorAnimationState) {
            return result;
        }

        const activeMonitor = getActiveMonitor();
        const activeGroup = switchData.monitors.find(
            group => group.index === activeMonitor
        );

        if (!activeGroup)
            return result;

        const state = {
            activeCompleted: false,
            pendingCompletions: [],
        };
        switchData._perMonitorAnimationState = state;

        for (const group of switchData.monitors) {
            if (group === activeGroup)
                continue;

            // Keep inactive monitors static. For keyboard workspace switches,
            // extension windows were already moved before snapshots were
            // taken, so the target snapshot holds the previously visible
            // content and also covers the underlying window-visibility update.
            group.ease_property = (prop, value, params) => {
                if (!switchData.gestureActivated)
                    group.progress = value;

                if (params && typeof params.onComplete === 'function') {
                    if (state.activeCompleted)
                        params.onComplete();
                    else
                        state.pendingCompletions.push(params.onComplete);
                }
            };
            group.updateSwipeForMonitor = () => {};
        }

        const originalActiveEaseProperty = activeGroup.ease_property.bind(activeGroup);
        activeGroup.ease_property = (prop, value, params = {}) => {
            const originalOnComplete = params.onComplete;
            return originalActiveEaseProperty(prop, value, {
                ...params,
                onComplete: () => {
                    state.activeCompleted = true;
                    if (typeof originalOnComplete === 'function')
                        originalOnComplete();
                    for (const onComplete of state.pendingCompletions.splice(0))
                        onComplete();
                },
            });
        };

        return result;
    };

    return originalPrepareWorkspaceSwitch;
}

export function restoreWorkspaceAnimation(WorkspaceAnimationController, originalPrepareWorkspaceSwitch) {
    if (originalPrepareWorkspaceSwitch) {
        WorkspaceAnimationController.prototype._prepareWorkspaceSwitch =
            originalPrepareWorkspaceSwitch;
    }
}
