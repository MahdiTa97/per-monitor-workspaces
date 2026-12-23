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

The active monitor is the monitor under the mouse pointer.

## Installation

Copy this directory to `~/.local/share/gnome-shell/extensions/per-monitor-workspaces@taala`, compile the schema:

```sh
glib-compile-schemas ~/.local/share/gnome-shell/extensions/per-monitor-workspaces@taala/schemas
```

Then log out and back in and enable the extension.

## License

MIT. See [LICENSE](LICENSE).
