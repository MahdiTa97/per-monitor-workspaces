export const CONFIG_PROBLEM_STATIC_WORKSPACES = 'static-workspaces';
export const CONFIG_PROBLEM_SPAN_DISPLAYS = 'span-displays';

export function resolveActiveMonitor(mode, pointerMonitor, focusedWindowMonitor) {
    if (mode === 'focused-window' && Number.isInteger(focusedWindowMonitor))
        return focusedWindowMonitor;
    return pointerMonitor;
}

export function getNextWorkspaceIndex(currentIndex, direction, count, wrap) {
    if (!Number.isInteger(count) || count <= 0 || !Number.isInteger(currentIndex))
        return null;

    const next = currentIndex + direction;
    if (wrap)
        return ((next % count) + count) % count;

    if (next < 0 || next >= count)
        return null;
    return next;
}

export function getConfigurationProblems(staticWorkspaces, spanDisplays) {
    const problems = [];
    if (!staticWorkspaces)
        problems.push(CONFIG_PROBLEM_STATIC_WORKSPACES);
    if (!spanDisplays)
        problems.push(CONFIG_PROBLEM_SPAN_DISPLAYS);
    return problems;
}

export function shouldShiftInactiveWindowsOnWorkspaceChange(overviewActive) {
    return !overviewActive;
}

export function resolveWorkspaceChangeActiveMonitor(defaultActiveMonitor, movedWindowMonitors) {
    if (!Array.isArray(movedWindowMonitors) || movedWindowMonitors.length === 0)
        return defaultActiveMonitor;

    const uniqueMonitors = [...new Set(movedWindowMonitors)];
    if (uniqueMonitors.length === 1)
        return uniqueMonitors[0];

    return null;
}
