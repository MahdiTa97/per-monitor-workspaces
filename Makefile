UUID := per-monitor-workspaces@taala
SCHEMA := org.gnome.shell.extensions.per-monitor-workspaces
BUILD_DIR := build
ZIP := $(BUILD_DIR)/$(UUID).zip

.PHONY: all schema test pack clean

all: pack

schema:
	glib-compile-schemas schemas

test:
	gjs -m tests/perMonitorWorkspaceAnimation.test.mjs
	gjs -m tests/workspaceLogic.test.mjs
	gjs -m tests/extensionBindings.test.mjs

pack: schema test
	mkdir -p $(BUILD_DIR)
	rm -f $(ZIP)
	zip -j $(ZIP) extension.js prefs.js workspaceLogic.js perMonitorWorkspaceAnimation.js metadata.json LICENSE README.md
	mkdir -p $(BUILD_DIR)/schemas
	cp schemas/$(SCHEMA).gschema.xml schemas/gschemas.compiled $(BUILD_DIR)/schemas/
	(cd $(BUILD_DIR) && zip $(UUID).zip schemas/$(SCHEMA).gschema.xml schemas/gschemas.compiled)

clean:
	rm -rf $(BUILD_DIR)
