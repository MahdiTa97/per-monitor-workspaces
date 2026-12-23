import Clutter from "gi://Clutter";
import Gio from "gi://Gio";
import GLib from "gi://GLib";
import Shell from "gi://Shell";
import St from "gi://St";
import Meta from "gi://Meta";
import * as Main from "resource:///org/gnome/shell/ui/main.js";
import * as PanelMenu from "resource:///org/gnome/shell/ui/panelMenu.js";
import * as PopupMenu from "resource:///org/gnome/shell/ui/popupMenu.js";
import * as WorkspaceAnimation from "resource:///org/gnome/shell/ui/workspaceAnimation.js";
import { Extension } from "resource:///org/gnome/shell/extensions/extension.js";
import { patchWorkspaceAnimation, restoreWorkspaceAnimation } from "./perMonitorWorkspaceAnimation.js";
import {
    CONFIG_PROBLEM_SPAN_DISPLAYS,
    CONFIG_PROBLEM_STATIC_WORKSPACES,
    getConfigurationProblems,
    getNextWorkspaceIndex,
    resolveActiveMonitor,
    resolveWorkspaceChangeActiveMonitor,
    shouldShiftInactiveWindowsOnWorkspaceChange,
} from "./workspaceLogic.js";
import { gettext as _ } from "gettext";
const HOTKEY_NEXT = "switch-to-next-workspace-on-active-monitor";
const HOTKEY_PREVIOUS = "switch-to-previous-workspace-on-active-monitor";
function overviewIsActive() {
    const overview = Main.overview;
    return Boolean(overview.visible || overview.closing || overview.visibleTarget);
}
var Direction;
(function (Direction) {
    Direction[Direction["PREVIOUS"] = -1] = "PREVIOUS";
    Direction[Direction["NEXT"] = 1] = "NEXT";
})(Direction || (Direction = {}));
const DEBUG_ACTIVE = false;
class WindowWrapper {
    windowActor;
    metaWindow;
    windowType;
    initialMonitorIndex;
    title;
    constructor(windowActor) {
        this.windowActor = windowActor;
        this.metaWindow = this.windowActor.get_meta_window();
        this.windowType = this.metaWindow.get_window_type();
        this.initialMonitorIndex = this.getMonitorIndex();
        this.title = this.metaWindow.get_title();
    }
    getTitle() {
        return this.title;
    }
    getWorkspaceIndex() {
        return this.metaWindow.get_workspace().index();
    }
    getMonitorIndex() {
        return this.metaWindow.get_monitor();
    }
    getInitialMonitorIndex() {
        return this.initialMonitorIndex;
    }
    isNormal() {
        return this.windowType === Meta.WindowType.NORMAL;
    }
    moveToWorkSpace(nextIndex) {
        this.metaWindow.change_workspace_by_index(nextIndex, false);
    }
    toString() {
        return `
            title: ${this.getTitle()}
            windowType: ${this.windowType}
            monitorIndex: ${this.getMonitorIndex()}
            workspaceIndex: ${this.getWorkspaceIndex()}
            isNormal: ${this.isNormal()}
            `;
    }
}
class WorkSpacesService {
    configurationService;
    settings;
    activeWorkspaceIndex;
    nWorkspaces;
    constructor(_configurationService, settings) {
        this.configurationService = _configurationService;
        this.settings = settings;
        this.windowWorkspaceHandlers = new Map();
        this.windowCreatedHandler = 0;
        this.pendingWindowMoveMonitors = new Set();
        this.pendingWindowMoveClearId = 0;
        this.suppressWindowMoveTracking = false;
        this.animationActiveMonitorOverride = null;
        this.animationOverrideClearId = 0;
        this.trackAllWindows();
        this.initNWorkspaces();
        this.activeWorkspaceIndex = this.getActiveWorkspaceIndex();
    }
    trackAllWindows() {
        this.windowCreatedHandler = global.display.connect("window-created", (_display, window) => {
            this.trackWindow(window);
        });
        for (const actor of global.get_window_actors()) {
            const window = actor.get_meta_window();
            if (window)
                this.trackWindow(window);
        }
    }
    trackWindow(window) {
        if (!window || this.windowWorkspaceHandlers.has(window))
            return;
        const workspaceHandler = window.connect("workspace-changed", () => {
            this.onWindowWorkspaceChanged(window);
        });
        const unmanagedHandler = window.connect("unmanaged", () => {
            this.untrackWindow(window, false);
        });
        this.windowWorkspaceHandlers.set(window, { workspaceHandler, unmanagedHandler });
    }
    untrackWindow(window, disconnectUnmanaged = true) {
        const handlers = this.windowWorkspaceHandlers.get(window);
        if (handlers === undefined)
            return;
        this.windowWorkspaceHandlers.delete(window);
        window.disconnect(handlers.workspaceHandler);
        if (disconnectUnmanaged)
            window.disconnect(handlers.unmanagedHandler);
    }
    onWindowWorkspaceChanged(window) {
        if (this.suppressWindowMoveTracking)
            return;
        if (window.get_workspace() === null)
            return;
        const monitor = window.get_monitor();
        if (Number.isInteger(monitor) && monitor >= 0)
            this.pendingWindowMoveMonitors.add(monitor);
        if (this.pendingWindowMoveClearId !== 0)
            return;
        this.pendingWindowMoveClearId = GLib.idle_add(GLib.PRIORITY_DEFAULT_IDLE, () => {
            this.pendingWindowMoveClearId = 0;
            this.pendingWindowMoveMonitors.clear();
            return GLib.SOURCE_REMOVE;
        });
    }
    consumePendingWindowMoveMonitors() {
        const monitors = Array.from(this.pendingWindowMoveMonitors);
        this.pendingWindowMoveMonitors.clear();
        if (this.pendingWindowMoveClearId !== 0) {
            GLib.source_remove(this.pendingWindowMoveClearId);
            this.pendingWindowMoveClearId = 0;
        }
        return monitors;
    }
    setAnimationActiveMonitorOverride(monitor) {
        this.animationActiveMonitorOverride = monitor;
        if (this.animationOverrideClearId !== 0)
            return;
        this.animationOverrideClearId = GLib.idle_add(GLib.PRIORITY_DEFAULT_IDLE, () => {
            this.animationOverrideClearId = 0;
            this.animationActiveMonitorOverride = null;
            return GLib.SOURCE_REMOVE;
        });
    }
    clearAnimationActiveMonitorOverride() {
        this.animationActiveMonitorOverride = null;
        if (this.animationOverrideClearId !== 0) {
            GLib.source_remove(this.animationOverrideClearId);
            this.animationOverrideClearId = 0;
        }
    }
    getAnimationActiveMonitor() {
        return this.animationActiveMonitorOverride ?? this.getActiveMonitorIndex();
    }
    destroy() {
        if (this.windowCreatedHandler !== 0) {
            global.display.disconnect(this.windowCreatedHandler);
            this.windowCreatedHandler = 0;
        }
        this.consumePendingWindowMoveMonitors();
        this.clearAnimationActiveMonitorOverride();
        for (const window of Array.from(this.windowWorkspaceHandlers.keys()))
            this.untrackWindow(window);
        this.pendingWindowMoveMonitors = null;
        this.windowWorkspaceHandlers = null;
        this.configurationService = null;
        this.settings = null;
    }
    switchToPreviouslyActiveWorkspaceOnInactiveMonitors() {
        if (!this.configurationService.automaticSwitchingIsEnabled()) {
            maybeLog(`not switching to previously active workspace because automaticSwitching is disabled`);
            return;
        }
        this.initNWorkspaces();
        const nextWorkspace = this.getActiveWorkspaceIndex();
        const movedWindowMonitors = this.consumePendingWindowMoveMonitors();
        const overviewActive = overviewIsActive();
        if (!shouldShiftInactiveWindowsOnWorkspaceChange(overviewActive)) {
            this.clearAnimationActiveMonitorOverride();
            this.activeWorkspaceIndex = nextWorkspace;
            maybeLog("workspace changed in overview, leaving all windows untouched");
            return;
        }
        const defaultActiveMonitorIndex = this.getActiveMonitorIndex();
        const activeMonitorIndex = resolveWorkspaceChangeActiveMonitor(defaultActiveMonitorIndex, movedWindowMonitors);
        if (activeMonitorIndex === null) {
            this.clearAnimationActiveMonitorOverride();
            this.activeWorkspaceIndex = nextWorkspace;
            maybeLog("multiple windows on different monitors moved, leaving all windows untouched");
            return;
        }
        if (movedWindowMonitors.length > 0)
            this.setAnimationActiveMonitorOverride(activeMonitorIndex);
        const direction = nextWorkspace > this.activeWorkspaceIndex ? Direction.NEXT : Direction.PREVIOUS;
        const diff = nextWorkspace > this.activeWorkspaceIndex ? nextWorkspace - this.activeWorkspaceIndex : this.activeWorkspaceIndex - nextWorkspace;
        const shift = direction * diff;
        this.activeWorkspaceIndex = nextWorkspace;
        maybeLog(` workspaceChanged
            direction: ${direction}
            diff: ${diff}
            activeMonitor: ${activeMonitorIndex}
        `);
        this.getWindowWrappers()
            .filter((it) => it.isNormal())
            .filter((it) => it.getInitialMonitorIndex() !== activeMonitorIndex)
            .forEach((it) => {
            this.moveToDirection(it, shift);
        });
        maybeLog("switched to previously active workspace on inactive monitors");
    }
    switchWorkspaceOnActiveMonitor(direction) {
        maybeLog("begin  switchActiveWorkspace");
        if (overviewIsActive()) {
            maybeLog("overview is active, not switching any workspace");
            return;
        }
        this.initNWorkspaces();
        let wrappers = this.getWindowWrappers();
        maybeLog(`  got ${wrappers.length} windows`);
        wrappers.forEach((it) => {
            maybeLog(it.toString());
        });
        let activeMonitorIndex = this.getActiveMonitorIndex();
        let windowsToMove = wrappers
            .filter((it) => it.isNormal())
            .filter((it) => it.getInitialMonitorIndex() === activeMonitorIndex);
        maybeLog(" those windows will be moved: ");
        windowsToMove.forEach((it) => {
            maybeLog(it.toString());
        });
        windowsToMove.forEach((it) => this.moveToDirection(it, direction));
    }
    getWindowWrappers() {
        return global.get_window_actors().map((x) => new WindowWrapper(x));
    }
    getActiveMonitorIndex() {
        const pointerMonitor = global.display.get_current_monitor();
        const focusWindow = global.display.focus_window ?? global.display.get_focus_window?.() ?? null;
        const focusedWindowMonitor = focusWindow ? focusWindow.get_monitor() : null;
        const mode = this.settings.get_string('active-monitor-mode');
        const activeMonitor = resolveActiveMonitor(mode, pointerMonitor, focusedWindowMonitor);
        maybeLog(` active monitor is ${activeMonitor} (mode: ${mode}) `);
        return activeMonitor;
    }
    initNWorkspaces() {
        this.nWorkspaces = global.workspace_manager.get_n_workspaces();
        maybeLog(`  workspacesService.nWorkspaces: ${this.nWorkspaces} `);
    }
    moveToDirection(windowWrapper, direction) {
        const currentWorkspace = windowWrapper.getWorkspaceIndex();
        const nextWorkspace = getNextWorkspaceIndex(
            currentWorkspace,
            direction,
            this.nWorkspaces,
            this.settings.get_boolean('wrap-workspaces')
        );
        if (nextWorkspace === null || nextWorkspace === currentWorkspace) {
            maybeLog(`window: ${windowWrapper.getTitle()} stays on workspace ${currentWorkspace}`);
            return;
        }
        maybeLog(`window: ${windowWrapper.getTitle()} will be moved to workspace ${nextWorkspace}`);
        this.suppressWindowMoveTracking = true;
        try {
            windowWrapper.moveToWorkSpace(nextWorkspace);
        }
        finally {
            this.suppressWindowMoveTracking = false;
        }
    }
    getActiveWorkspaceIndex() {
        return global.workspace_manager.get_active_workspace_index();
    }
}
class Controller {
    workspaceService;
    gsettings;
    constructor(workspaceService, settings) {
        this.workspaceService = workspaceService;
        this.gsettings = settings;
    }
    previous() {
        this.workspaceService.switchWorkspaceOnActiveMonitor(Direction.PREVIOUS);
    }
    next() {
        this.workspaceService.switchWorkspaceOnActiveMonitor(Direction.NEXT);
    }
    getGSettings() {
        return this.gsettings;
    }
}
const PROBLEM_MESSAGES = {
    [CONFIG_PROBLEM_STATIC_WORKSPACES]: _("- Enable \"Static Workspaces\" in Settings → Multitasking"),
    [CONFIG_PROBLEM_SPAN_DISPLAYS]: _("- Enable \"Workspaces span displays\" in Settings → Multitasking"),
};
class ConfigurationService {
    staticWorkspaces;
    spanDisplays;
    warningMenu;
    mutterSettings;
    mutterSettingsHandlers;
    constructor() {
        this.staticWorkspaces = false;
        this.spanDisplays = false;
        this.warningMenu = null;
        this.mutterSettings = new Gio.Settings({ schema_id: "org.gnome.mutter" });
        this.mutterSettingsHandlers = [
            this.mutterSettings.connect("changed::dynamic-workspaces", () => this.refresh()),
            this.mutterSettings.connect("changed::workspaces-only-on-primary", () => this.refresh()),
        ];
    }
    conditionallyEnableAutomaticSwitching() {
        this.staticWorkspaces = !this.mutterSettings.get_boolean("dynamic-workspaces");
        this.spanDisplays = !this.mutterSettings.get_boolean("workspaces-only-on-primary");
        maybeLog(this.toString());
    }
    refresh() {
        this.conditionallyEnableAutomaticSwitching();
        this.eventuallyShowWarningMenu();
    }
    automaticSwitchingIsEnabled() {
        return this.staticWorkspaces && this.spanDisplays;
    }
    eventuallyShowWarningMenu() {
        if (!this.automaticSwitchingIsEnabled()) {
            this.showWarningMenu();
        }
        else {
            this.eventuallyDestroyWarningMenu();
        }
    }
    eventuallyDestroyWarningMenu() {
        maybeLog("warningMenu should be removed");
        if (this.warningMenu !== null) {
            maybeLog("destroying warningMenu");
            this.warningMenu.menu.destroy();
            this.warningMenu = null;
        }
    }
    showWarningMenu() {
        maybeLog("warningMenu should be shown");
        if (this.warningMenu === null) {
            maybeLog("building warning menu");
            let warningMenu = new PanelMenu.Button(0.0, _("per-monitor-workspaces"));
            let warningSymbol = new St.Label({
                text: "\u26a0", // ⚠, warning
                y_expand: true,
                y_align: Clutter.ActorAlign.CENTER,
            });
            warningMenu.add_child(warningSymbol);
            if (!(warningMenu.menu instanceof PopupMenu.PopupMenu)) {
                // `PanelMenu.Button` should be created with a `PopupMenu.PopupMenu` unless the third parameter
                // `dontCreateMenu` is set to `true` which is not the case (above).
                throw new Error("This should not have happened. `PanelMenu.Button.menu` is not of type `PopupMenu.PopupMenu`.");
            }
            warningMenu.menu.addMenuItem(new PopupMenu.PopupSeparatorMenuItem());
            let warningItem = new PopupMenu.PopupMenuItem(this.getProblems());
            warningItem.reactive = false;
            warningMenu.menu.addMenuItem(warningItem);
            maybeLog("adding the warning menu to the status area");
            Main.panel.addToStatusArea("per-monitor-workspaces", warningMenu);
            this.warningMenu = {
                menu: warningMenu,
                item: warningItem,
                text: this.getProblems(),
            };
        }
        let text = this.getProblems();
        if (text !== this.warningMenu.text) {
            this.warningMenu.item.label.set_text(text);
            this.warningMenu.text = text;
        }
    }
    getProblems() {
        const problems = getConfigurationProblems(this.staticWorkspaces, this.spanDisplays)
            .map(problem => PROBLEM_MESSAGES[problem] ?? problem);
        return _("Per-Monitor Workspaces cannot work correctly:") + `\n\n${problems.join("\n")}`;
    }
    destroy() {
        for (const handler of this.mutterSettingsHandlers)
            this.mutterSettings.disconnect(handler);
        this.mutterSettingsHandlers = [];
        this.eventuallyDestroyWarningMenu();
        this.mutterSettings = null;
    }
    toString() {
        return `
                automaticSwitchingIsEnabled: ${this.automaticSwitchingIsEnabled()} 
                staticWorkspaces: ${this.staticWorkspaces}
                spanDisplays: ${this.spanDisplays}
                `;
    }
}
function maybeLog(value) {
    if (DEBUG_ACTIVE) {
        console.log(value);
    }
}
export default class SwitchWorkspacesExtension extends Extension {
    state = null;
    enable() {
        if (this.state !== null) {
            return;
        }
        const settings = this.getSettings();
        let configurationService = new ConfigurationService();
        configurationService.refresh();
        let workspaceService = new WorkSpacesService(configurationService, settings);
        let controller = new Controller(workspaceService, settings);
        let workSpaceChangedListener = global.workspace_manager.connect("active-workspace-changed", () => {
            configurationService.refresh();
            workspaceService.switchToPreviouslyActiveWorkspaceOnInactiveMonitors();
        });
        this.addKeybinding(controller);
        let workspaceAnimationPatch = patchWorkspaceAnimation(
            WorkspaceAnimation.WorkspaceAnimationController,
            () => workspaceService.getAnimationActiveMonitor()
        );
        this.state = {
            controller,
            workspaceService,
            configurationService,
            workSpaceChangedListener,
            workspaceAnimationPatch,
        };
        maybeLog("enabled");
    }
    disable() {
        if (this.state === null) {
            return;
        }
        this.removeKeybinding();
        global.workspace_manager.disconnect(this.state.workSpaceChangedListener);
        restoreWorkspaceAnimation(
            WorkspaceAnimation.WorkspaceAnimationController,
            this.state.workspaceAnimationPatch
        );
        this.state.workspaceService.destroy();
        this.state.configurationService.destroy();
        this.state = null;
        maybeLog("disabled");
    }
    addKeybinding(controller) {
        let modeType = Shell.ActionMode.NORMAL;
        Main.wm.addKeybinding(HOTKEY_NEXT, controller.getGSettings(), Meta.KeyBindingFlags.NONE, modeType, controller.next.bind(controller));
        Main.wm.addKeybinding(HOTKEY_PREVIOUS, controller.getGSettings(), Meta.KeyBindingFlags.NONE, modeType, controller.previous.bind(controller));
    }
    removeKeybinding() {
        Main.wm.removeKeybinding(HOTKEY_NEXT);
        Main.wm.removeKeybinding(HOTKEY_PREVIOUS);
    }
}
