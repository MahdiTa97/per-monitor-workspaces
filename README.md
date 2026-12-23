# Per-Monitor Workspaces

A GNOME Shell extension that simulates separate workspaces on each monitor.

It is based on [Switch workspaces on active monitor](https://github.com/micheledaros/gnome-shell-extension-simulate-switching-workspaces-on-active-monitor) by micheledaros (MIT licensed), with additional fixes:

- Workspace-switch animation and swipe gestures affect only the active monitor.
- Inactive monitors keep showing their previous content without a background flash.
- Workspace switch completion is preserved when the active monitor is not the primary monitor.

## Requirements

- GNOME Shell 45–48 (tested on GNOME Shell 46 / Ubuntu 24.04)
- "Static Workspaces" enabled
- "Workspaces span displays" enabled (`workspaces-only-on-primary` off)

## Shortcuts

- `Ctrl+Alt+q` — previous workspace on the active monitor
- `Ctrl+Alt+a` — next workspace on the active monitor

The shortcuts can be changed in the extension preferences (`gnome-extensions prefs per-monitor-workspaces@taala`). There you can also choose whether the active monitor is the one under the pointer or the one with the focused window, and whether workspace switching wraps around at the first and last workspace.

Switching workspaces in the GNOME Overview (`Super`), including with GNOME's built-in `Ctrl+Alt+Arrow` shortcuts while the Overview is open, does not move any windows. Use the extension shortcuts outside the Overview for per-monitor workspace switching.

Moving a single window with GNOME's built-in `Ctrl+Shift+Alt+Arrow` (or `Super+Shift+Page_Up/Page_Down`) shortcuts moves only that window. Other windows on the same monitor keep their workspaces, and other monitors keep showing their current content—even when the pointer is on a different monitor or the active-monitor mode is set to focused window.

## Building and testing

```sh
make test
make pack
```

`make pack` compiles the settings schema, runs the tests, and creates `build/per-monitor-workspaces@taala.zip` for upload to extensions.gnome.org.

## Installation

Copy this directory to `~/.local/share/gnome-shell/extensions/per-monitor-workspaces@taala`, compile the schema:

```sh
glib-compile-schemas ~/.local/share/gnome-shell/extensions/per-monitor-workspaces@taala/schemas
```

Then log out and back in and enable the extension.

## License

MIT. See [LICENSE](LICENSE).
