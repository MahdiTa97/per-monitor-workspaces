import GLib from 'gi://GLib';

const extensionUri = import.meta.url.replace(
    /\/tests\/extensionBindings\.test\.mjs$/,
    '/extension.js'
);
const extensionPath = GLib.filename_from_uri(extensionUri)[0];
const [ok, contents] = GLib.file_get_contents(extensionPath);
if (!ok) {
    print(`FAIL: could not read ${extensionPath}`);
    imports.system.exit(1);
}

const source = imports.byteArray.toString(contents);
const nextBinding = source.split('\n').find(line =>
    line.includes('Main.wm.addKeybinding(HOTKEY_NEXT'));
const previousBinding = source.split('\n').find(line =>
    line.includes('Main.wm.addKeybinding(HOTKEY_PREVIOUS'));

let failures = 0;
function check(condition, message) {
    if (!condition) {
        failures++;
        print(`FAIL: ${message}`);
    } else {
        print(`PASS: ${message}`);
    }
}

check(
    nextBinding?.includes('controller.next.bind(controller)'),
    'HOTKEY_NEXT is bound to next()'
);
check(
    previousBinding?.includes('controller.previous.bind(controller)'),
    'HOTKEY_PREVIOUS is bound to previous()'
);
check(
    source.includes('Direction[Direction["NEXT"] = 1] = "NEXT"') &&
    source.includes('Direction[Direction["PREVIOUS"] = -1] = "PREVIOUS"'),
    'NEXT is +1 and PREVIOUS is -1'
);
check(
    source.includes('overview.visible || overview.closing || overview.visibleTarget'),
    'overview visibility is detected'
);
check(
    source.includes('if (overviewIsActive()) {\n            this.activeWorkspaceIndex = nextWorkspace;') &&
    source.indexOf('workspace changed in overview, leaving all windows untouched') <
        source.indexOf('this.moveToDirection(it, shift)'),
    'workspace changes in overview update tracking without moving windows'
);
check(
    source.includes('if (overviewIsActive()) {\n            maybeLog("overview is active, not switching any workspace");'),
    'extension shortcuts are ignored while overview is active'
);
check(
    source.includes('let modeType = Shell.ActionMode.NORMAL;'),
    'extension shortcuts are only active outside overview'
);

if (failures > 0) {
    print(`${failures} failure(s)`);
    imports.system.exit(1);
}
print('All extension binding tests passed');
