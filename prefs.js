import Adw from 'gi://Adw';
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import GObject from 'gi://GObject';
import Gtk from 'gi://Gtk';
import { ExtensionPreferences, gettext as _ } from 'resource:///org/gnome/Shell/Extensions/js/extensions/prefs.js';

const HOTKEY_NEXT = 'switch-to-next-workspace-on-active-monitor';
const HOTKEY_PREVIOUS = 'switch-to-previous-workspace-on-active-monitor';

const MONITOR_MODES = ['pointer', 'focused-window'];

function createShortcutRow(settings, keyName) {
    const row = new Adw.ActionRow({
        title: settings.settings_schema.get_key(keyName).get_summary(),
    });

    const model = new Gtk.ListStore();
    model.set_column_types([GObject.TYPE_STRING]);

    const iter = model.append();
    const updateLabel = accelerator => {
        const [ok, key, mods] = Gtk.accelerator_parse(accelerator ?? '');
        model.set_value(iter, 0, ok ? Gtk.accelerator_get_label(key, mods) : _('Disabled'));
    };

    const current = settings.get_strv(keyName);
    updateLabel(current[0] ?? '');

    const renderer = new Gtk.CellRendererAccel({
        editable: true,
        accel_mode: Gtk.CellRendererAccelMode.GTK,
    });

    renderer.connect('accel-edited', (_renderer, pathString, key, mods) => {
        const accelerator = Gtk.accelerator_name(key, mods);
        settings.set_value(keyName, new GLib.Variant('as', [accelerator]));
        const [ok, rowIter] = model.get_iter_from_string(pathString);
        if (ok)
            model.set_value(rowIter, 0, Gtk.accelerator_get_label(key, mods));
    });

    renderer.connect('accel-cleared', (_renderer, pathString) => {
        settings.set_value(keyName, new GLib.Variant('as', []));
        const [ok, rowIter] = model.get_iter_from_string(pathString);
        if (ok)
            model.set_value(rowIter, 0, _('Disabled'));
    });

    const column = new Gtk.TreeViewColumn();
    column.pack_start(renderer, false);
    column.add_attribute(renderer, 'text', 0);

    const tree = new Gtk.TreeView({
        model,
        headers_visible: false,
        valign: Gtk.Align.CENTER,
    });
    tree.append_column(column);
    tree.set_size_request(170, -1);

    row.add_suffix(tree);
    row.activatable_widget = tree;

    return row;
}

export default class PerMonitorWorkspacesPreferences extends ExtensionPreferences {
    fillPreferencesWindow(window) {
        const settings = this.getSettings();

        const page = new Adw.PreferencesPage({
            title: _('General'),
            icon_name: 'preferences-system-symbolic',
        });
        window.add(page);

        const shortcutsGroup = new Adw.PreferencesGroup({
            title: _('Keyboard Shortcuts'),
            description: _('Click a shortcut to change it. Press Backspace to disable it.'),
        });
        shortcutsGroup.add(createShortcutRow(settings, HOTKEY_PREVIOUS));
        shortcutsGroup.add(createShortcutRow(settings, HOTKEY_NEXT));
        page.add(shortcutsGroup);

        const behaviorGroup = new Adw.PreferencesGroup({
            title: _('Behavior'),
        });

        const monitorRow = new Adw.ComboRow({
            title: _('Active monitor'),
            subtitle: _('Choose which monitor switches workspaces'),
            model: Gtk.StringList.new([
                _('Monitor under the pointer'),
                _('Monitor with the focused window'),
            ]),
        });
        const currentMode = settings.get_string('active-monitor-mode');
        monitorRow.selected = Math.max(0, MONITOR_MODES.indexOf(currentMode));
        monitorRow.connect('notify::selected', () => {
            const mode = MONITOR_MODES[monitorRow.selected] ?? 'pointer';
            if (settings.get_string('active-monitor-mode') !== mode)
                settings.set_string('active-monitor-mode', mode);
        });
        const monitorSettingsHandler = settings.connect('changed::active-monitor-mode', () => {
            const index = Math.max(0, MONITOR_MODES.indexOf(settings.get_string('active-monitor-mode')));
            if (monitorRow.selected !== index)
                monitorRow.selected = index;
        });
        window.connect('close-request', () => {
            settings.disconnect(monitorSettingsHandler);
            return false;
        });
        behaviorGroup.add(monitorRow);

        const wrapRow = new Adw.SwitchRow({
            title: _('Wrap around workspaces'),
            subtitle: _('Go from the last workspace to the first one and vice versa'),
        });
        settings.bind('wrap-workspaces', wrapRow, 'active', Gio.SettingsBindFlags.DEFAULT);
        behaviorGroup.add(wrapRow);

        page.add(behaviorGroup);

        window.set_default_size(620, 460);
        window.search_enabled = true;
    }
}
