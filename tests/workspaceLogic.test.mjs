import {
    CONFIG_PROBLEM_SPAN_DISPLAYS,
    CONFIG_PROBLEM_STATIC_WORKSPACES,
    getConfigurationProblems,
    getNextWorkspaceIndex,
    resolveActiveMonitor,
    resolveWorkspaceChangeActiveMonitor,
    shouldShiftInactiveWindowsOnWorkspaceChange,
} from '../workspaceLogic.js';

let failures = 0;
function check(condition, message) {
    if (!condition) {
        failures++;
        print(`FAIL: ${message}`);
    } else {
        print(`PASS: ${message}`);
    }
}

function sameList(actual, expected) {
    return actual.length === expected.length && actual.every((value, index) => value === expected[index]);
}

check(getNextWorkspaceIndex(0, 1, 4, true) === 1, 'next workspace');
check(getNextWorkspaceIndex(3, 1, 4, true) === 0, 'wrap forward at last workspace');
check(getNextWorkspaceIndex(0, -1, 4, true) === 3, 'wrap backward at first workspace');
check(getNextWorkspaceIndex(3, 1, 4, false) === null, 'no wrap forward at last workspace');
check(getNextWorkspaceIndex(0, -1, 4, false) === null, 'no wrap backward at first workspace');
check(getNextWorkspaceIndex(1, 2, 4, false) === 3, 'multi-step move without wrap');
check(getNextWorkspaceIndex(3, 2, 4, true) === 1, 'multi-step move with wrap');
check(getNextWorkspaceIndex(10, -3, 4, true) === 3, 'negative multi-step move with wrap');
check(getNextWorkspaceIndex(0, 1, 1, true) === 0, 'single workspace stays on workspace 0');
check(getNextWorkspaceIndex(0, 1, 0, true) === null, 'invalid workspace count is rejected');
check(getNextWorkspaceIndex(0, 1, 4, false) === 1, 'next workspace without wrap');

check(resolveActiveMonitor('pointer', 1, 0) === 1, 'pointer mode uses pointer monitor');
check(resolveActiveMonitor('focused-window', 1, 0) === 0, 'focused-window mode uses focused window monitor');
check(resolveActiveMonitor('focused-window', 1, null) === 1, 'focused-window mode falls back to pointer monitor');
check(resolveActiveMonitor('unknown', 1, 0) === 1, 'unknown mode falls back to pointer monitor');

check(sameList(getConfigurationProblems(true, true), []), 'valid configuration has no problems');
check(
    sameList(getConfigurationProblems(false, true), [CONFIG_PROBLEM_STATIC_WORKSPACES]),
    'dynamic workspaces is reported'
);
check(
    sameList(getConfigurationProblems(true, false), [CONFIG_PROBLEM_SPAN_DISPLAYS]),
    'workspaces-only-on-primary is reported'
);
check(
    sameList(getConfigurationProblems(false, false), [
        CONFIG_PROBLEM_STATIC_WORKSPACES,
        CONFIG_PROBLEM_SPAN_DISPLAYS,
    ]),
    'both configuration problems are reported'
);

check(
    shouldShiftInactiveWindowsOnWorkspaceChange(false),
    'inactive windows follow a global workspace switch outside overview'
);
check(
    !shouldShiftInactiveWindowsOnWorkspaceChange(true),
    'no windows are shifted during an overview workspace switch'
);

check(
    resolveWorkspaceChangeActiveMonitor(0, []) === 0,
    'plain workspace switch uses the configured active monitor'
);
check(
    resolveWorkspaceChangeActiveMonitor(0, [1]) === 1,
    'moving a window on another monitor uses the moved window monitor'
);
check(
    resolveWorkspaceChangeActiveMonitor(1, [1]) === 1,
    'moving a window on the current monitor keeps that monitor active'
);
check(
    resolveWorkspaceChangeActiveMonitor(0, [1, 1]) === 1,
    'multiple moved windows on the same monitor use that monitor'
);
check(
    resolveWorkspaceChangeActiveMonitor(0, [0, 1]) === null,
    'multiple moved windows on different monitors disable automatic shifting'
);

if (failures > 0) {
    print(`${failures} failure(s)`);
    imports.system.exit(1);
}
print('All tests passed');
