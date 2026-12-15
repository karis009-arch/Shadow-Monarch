#!/usr/bin/env bash
set -euo pipefail

REPO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
CLI_BIN="$REPO_ROOT/target/release/agy-theme"
DAEMON_BIN="$REPO_ROOT/target/release/agy-theme-daemon"
OS_NAME="$(uname -s)"

echo "======================================================================"
echo "  Antigravity Sci-Fi + Periodic Table All-in-One Pack Installer"
echo "  Platform: $OS_NAME ($(uname -m))"
echo "======================================================================"
echo ""

# Strip macOS Gatekeeper quarantine on downloaded release binaries if present
if [ "$OS_NAME" = "Darwin" ] && command -v xattr >/dev/null 2>&1; then
    xattr -dr com.apple.quarantine "$REPO_ROOT" 2>/dev/null || true
fi

# 0. Auto-migrate user config & custom media from any previous macOS/Linux install folder
PREV_ROOT=""
if [ "$OS_NAME" = "Darwin" ] && [ -f "$HOME/Library/LaunchAgents/com.antigravity.customtheme.plist" ]; then
    PREV_ROOT="$(awk '/<string>--root<\/string>/{getline; gsub(/.*<string>|<\/string>.*/, ""); print; exit}' "$HOME/Library/LaunchAgents/com.antigravity.customtheme.plist" 2>/dev/null || true)"
elif [ "$OS_NAME" = "Linux" ] && [ -f "$HOME/.config/systemd/user/agy-theme.service" ]; then
    PREV_ROOT="$(grep -m1 '^ExecStart=' "$HOME/.config/systemd/user/agy-theme.service" | sed -nE 's/.*--root[[:space:]]+"?([^"]+)"?.*/\1/p' || true)"
fi
if [ -n "$PREV_ROOT" ] && [ -d "$PREV_ROOT" ] && [ "$PREV_ROOT" != "$REPO_ROOT" ]; then
    if [ -f "$PREV_ROOT/theme_config.json" ] && [ ! -f "$REPO_ROOT/theme_config.json" ]; then
        cp "$PREV_ROOT/theme_config.json" "$REPO_ROOT/theme_config.json"
        echo "[Upgrade] Migrated theme_config.json from previous install ($PREV_ROOT)"
    fi
    if [ -d "$PREV_ROOT/themes/user_media" ]; then
        mkdir -p "$REPO_ROOT/themes/user_media"
        MIGRATED=0
        for mf in "$PREV_ROOT/themes/user_media"/*; do
            [ -f "$mf" ] || continue
            base="$(basename "$mf")"
            [ "$base" = ".gitkeep" ] && continue
            if [ ! -f "$REPO_ROOT/themes/user_media/$base" ]; then
                cp "$mf" "$REPO_ROOT/themes/user_media/$base"
                MIGRATED=$((MIGRATED + 1))
            fi
        done
        if [ "$MIGRATED" -gt 0 ]; then
            echo "[Upgrade] Migrated $MIGRATED custom media file(s) from previous install"
        fi
    fi
fi

# 1. Ensure native Rust binaries exist
if [ -f "$CLI_BIN" ] && [ -f "$DAEMON_BIN" ]; then
    chmod +x "$CLI_BIN" "$DAEMON_BIN"
    echo "[1/4] Found pre-built native Rust binaries (no compiler needed!)."
else
    if ! command -v cargo >/dev/null 2>&1; then
        echo "[!] Pre-built binaries not found and Rust (cargo) is not installed." >&2
        echo "    Please download the pre-built archive for your OS from GitHub Releases," >&2
        echo "    or install Rust from https://rustup.rs and re-run ./install.sh" >&2
        exit 1
    fi
    echo "[1/4] Building Rust release binaries (cargo build --release)..."
    (cd "$REPO_ROOT" && cargo build --release)
fi

# 2. Build Lazy HTTP payload & install daemon/autostart
echo "[2/4] Building theme payload & installing background daemon..."
"$CLI_BIN" --root "$REPO_ROOT" build
"$CLI_BIN" --root "$REPO_ROOT" install "$@"

# 3. Install bundled Elements Sidecar Plugin
SRC_PLUGIN="$REPO_ROOT/plugins/antigravity-elements"
if [ -d "$SRC_PLUGIN" ]; then
    echo "[3/4] Installing Elements Sidecar Plugin..."
    NODE_BIN="$(command -v node || true)"
    if [ -z "$NODE_BIN" ]; then
        echo "  [!] Node.js not found in PATH — skipping Elements Sidecar."
        echo "      (Theme + Boot HUD + Inline Periodic Picker still work 100%!)"
    else
        TARGET_PLUGIN="$HOME/.gemini/config/plugins/antigravity-elements"
        mkdir -p "$TARGET_PLUGIN"
        for item in plugin.json README.md assets docs sidecars; do
            if [ -e "$SRC_PLUGIN/$item" ]; then
                rm -rf "$TARGET_PLUGIN/$item"
                cp -R "$SRC_PLUGIN/$item" "$TARGET_PLUGIN/$item"
            fi
        done
        SC_JSON="$TARGET_PLUGIN/sidecars/periodic_table/sidecar.json"
        if [ -f "$SC_JSON" ]; then
            "$NODE_BIN" -e '
              const fs = require("fs");
              const p = process.argv[1];
              const nodeBin = process.argv[2];
              const cfg = JSON.parse(fs.readFileSync(p, "utf8"));
              cfg.command = nodeBin;
              fs.writeFileSync(p, JSON.stringify(cfg, null, 2) + "\n", "utf8");
            ' "$SC_JSON" "$NODE_BIN"
        fi
        echo "  Installed Elements Sidecar -> $TARGET_PLUGIN"
    fi
fi

# 4. Configure Antigravity CDP launch flag for macOS / Linux
echo "[4/4] Configuring Antigravity CDP launcher..."
if [ "$OS_NAME" = "Linux" ]; then
    LOCAL_APPS="$HOME/.local/share/applications"
    mkdir -p "$LOCAL_APPS"
    PATCHED_ANY=0
    for src in "$LOCAL_APPS"/antigravity*.desktop /usr/share/applications/antigravity*.desktop; do
        [ -f "$src" ] || continue
        base="$(basename "$src")"
        dst="$LOCAL_APPS/$base"
        if [ "$src" != "$dst" ] && [ ! -f "$dst" ]; then
            cp "$src" "$dst"
        fi
        if ! grep -q -- '--remote-debugging-port' "$dst"; then
            sed -i -E 's|^(Exec=.*)$|\1 --remote-debugging-port=0|' "$dst"
            echo "  Patched Linux desktop shortcut: $dst"
        else
            echo "  CDP flag already present on: $dst"
        fi
        PATCHED_ANY=1
    done
    if [ "$PATCHED_ANY" = "0" ]; then
        echo "  [i] No .desktop shortcut found; launch Antigravity with: antigravity --remote-debugging-port=0"
    fi
elif [ "$OS_NAME" = "Darwin" ]; then
    chmod +x "$REPO_ROOT/LAUNCH-ANTIGRAVITY-MAC.command" "$REPO_ROOT/INSTALL-MAC.command" "$REPO_ROOT/UNINSTALL-MAC.command" 2>/dev/null || true
    echo "  macOS Launcher ready: LAUNCH-ANTIGRAVITY-MAC.command"
fi

echo ""
echo "=== Current Status ==="
"$CLI_BIN" --root "$REPO_ROOT" status || true

echo ""
echo "======================================================================"
echo "  INSTALLATION COMPLETE! / ติดตั้งเสร็จสมบูรณ์!"
echo "======================================================================"
if [ "$OS_NAME" = "Darwin" ]; then
    echo "Next steps (macOS):"
    echo "  1. Quit Antigravity completely (Cmd+Q)"
    echo "  2. Double-click 'LAUNCH-ANTIGRAVITY-MAC.command' (or run:"
    echo "     open -a \"Antigravity\" --args --remote-debugging-port=0)"
    echo "  3. Click 'Custom theme' on the left sidebar to customize voices, SFX, and your Operator name!"
else
    echo "Next steps (Linux):"
    echo "  1. Quit Antigravity completely"
    echo "  2. Reopen Antigravity from your app launcher (or run: antigravity --remote-debugging-port=0)"
    echo "  3. Click 'Custom theme' on the left sidebar to customize voices, SFX, and your Operator name!"
fi
echo ""
