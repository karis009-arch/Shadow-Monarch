#!/usr/bin/env bash
set -euo pipefail

REPO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
OS_NAME="$(uname -s)"
ARCH_NAME="$(uname -m)"
API_URL="https://api.github.com/repos/kitkungza/antigravity-scifi-periodic-pack/releases/latest"
FORCE="${1:-}"

echo "======================================================================"
echo "  Antigravity Sci-Fi + Periodic Table Pack — 1-Click Auto Updater"
echo "  Platform: $OS_NAME ($ARCH_NAME)"
echo "======================================================================"
echo ""

CURRENT_VER="0.0.0"
if [ -f "$REPO_ROOT/Cargo.toml" ]; then
    CURRENT_VER="$(grep -m1 '^version' "$REPO_ROOT/Cargo.toml" | sed -E 's/.*"([^"]+)".*/\1/' || echo "0.0.0")"
fi
echo "[1/5] Current version: v$CURRENT_VER"

echo "[2/5] Checking latest release on GitHub..."
RELEASE_JSON="$(curl -fsSL -H 'User-Agent: agy-theme-updater' -H 'Accept: application/vnd.github+json' "$API_URL")"
LATEST_TAG="$(printf '%s' "$RELEASE_JSON" | grep -m1 '"tag_name"' | sed -E 's/.*"tag_name"[[:space:]]*:[[:space:]]*"([^"]+)".*/\1/')"
LATEST_VER="${LATEST_TAG#v}"
LATEST_VER="${LATEST_VER#V}"
echo "      Latest version:  v$LATEST_VER ($LATEST_TAG)"

if [ "$FORCE" != "--force" ] && [ "$CURRENT_VER" = "$LATEST_VER" ]; then
    echo ""
    echo "You are already on the latest version (v$CURRENT_VER)!"
    echo "Run './update.sh --force' to re-download and reinstall anyway."
    exit 0
fi

ASSET_PATTERN=""
if [ "$OS_NAME" = "Darwin" ]; then
    if [ "$ARCH_NAME" = "arm64" ] || [ "$ARCH_NAME" = "aarch64" ]; then
        ASSET_PATTERN="macos-arm64.zip"
    else
        ASSET_PATTERN="macos-x64.zip"
    fi
else
    ASSET_PATTERN="linux-x64.tar.gz"
fi

ASSET_URL="$(printf '%s' "$RELEASE_JSON" | grep -oE "https://[^\"]+${ASSET_PATTERN}" | head -n1 || true)"
if [ -z "$ASSET_URL" ]; then
    echo "[!] No matching asset (*${ASSET_PATTERN}) found in release $LATEST_TAG." >&2
    exit 1
fi

TMP_DIR="$(mktemp -d)"
trap 'rm -rf "$TMP_DIR"' EXIT
ARCHIVE="$TMP_DIR/release_pkg"
EXTRACT_DIR="$TMP_DIR/extracted"
mkdir -p "$EXTRACT_DIR"

echo "[3/5] Downloading release package (*${ASSET_PATTERN})..."
curl -fsSL -H 'User-Agent: agy-theme-updater' -o "$ARCHIVE" "$ASSET_URL"

if [ "${ASSET_PATTERN##*.}" = "zip" ]; then
    unzip -q "$ARCHIVE" -d "$EXTRACT_DIR"
else
    tar -xzf "$ARCHIVE" -C "$EXTRACT_DIR"
fi

SRC_ROOT="$EXTRACT_DIR"
if [ -d "$EXTRACT_DIR/antigravity-scifi-periodic-pack" ]; then
    SRC_ROOT="$EXTRACT_DIR/antigravity-scifi-periodic-pack"
fi

echo "[4/5] Stopping background daemon & applying update (preserving your config & media)..."
pkill -f agy-theme-daemon 2>/dev/null || true
sleep 0.5

for d in src engine plugins references scripts tests docs target; do
    if [ -d "$SRC_ROOT/$d" ]; then
        rm -rf "$REPO_ROOT/$d"
        cp -R "$SRC_ROOT/$d" "$REPO_ROOT/$d"
    fi
done

mkdir -p "$REPO_ROOT/themes"
for item in "$SRC_ROOT/themes"/*; do
    [ -e "$item" ] || continue
    base="$(basename "$item")"
    [ "$base" = "user_media" ] && continue
    rm -rf "$REPO_ROOT/themes/$base"
    cp -R "$item" "$REPO_ROOT/themes/$base"
done

for f in "$SRC_ROOT"/*; do
    [ -f "$f" ] || continue
    base="$(basename "$f")"
    case "$base" in
        theme_config.json|daemon.pid|daemon.log) continue ;;
    esac
    cp "$f" "$REPO_ROOT/$base"
done

chmod +x "$REPO_ROOT/install.sh" "$REPO_ROOT/uninstall.sh" "$REPO_ROOT/update.sh" \
    "$REPO_ROOT/INSTALL-MAC.command" "$REPO_ROOT/UNINSTALL-MAC.command" \
    "$REPO_ROOT/UPDATE-MAC.command" "$REPO_ROOT/LAUNCH-ANTIGRAVITY-MAC.command" 2>/dev/null || true

if [ "$OS_NAME" = "Darwin" ] && command -v xattr >/dev/null 2>&1; then
    xattr -dr com.apple.quarantine "$REPO_ROOT" 2>/dev/null || true
fi

echo "[5/5] Rebuilding payload & restarting daemon..."
"$REPO_ROOT/install.sh"

echo ""
echo "======================================================================"
echo "  UPDATED SUCCESSFULLY TO v$LATEST_VER! (All settings & media preserved)"
echo "  อัปเดตเป็น v$LATEST_VER สำเร็จ! (เก็บการตั้งค่าและไฟล์เพลงเดิมไว้ครบ)"
echo "======================================================================"
