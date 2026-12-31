#!/usr/bin/env bash
set -euo pipefail

# Download PocketBase for local development.
# Usage: scripts/download-pocketbase.sh [version]
# Set HTTPS_PROXY if GitHub is not directly reachable.

VERSION="${1:-0.40.6}"
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
BIN_DIR="$ROOT/server/bin"
ZIP="/tmp/pocketbase_${VERSION}.zip"

mkdir -p "$BIN_DIR"

if [ -x "$BIN_DIR/pocketbase" ]; then
  echo "pocketbase already exists: $($BIN_DIR/pocketbase --version)"
  exit 0
fi

echo "Downloading PocketBase v${VERSION}..."
curl -fL --retry 3 --max-time 300 \
  -o "$ZIP" \
  "https://github.com/pocketbase/pocketbase/releases/download/v${VERSION}/pocketbase_${VERSION}_linux_amd64.zip"

unzip -o "$ZIP" -d "$BIN_DIR" >/dev/null
chmod +x "$BIN_DIR/pocketbase"
rm -f "$ZIP"
"$BIN_DIR/pocketbase" --version
