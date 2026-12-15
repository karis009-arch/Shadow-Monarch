#!/usr/bin/env bash
cd "$(dirname "$0")"
chmod +x ./update.sh ./install.sh ./uninstall.sh 2>/dev/null || true
./update.sh "$@"
echo ""
read -r -p "Press Enter to close..." _
