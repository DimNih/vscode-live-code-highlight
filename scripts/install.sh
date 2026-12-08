#!/usr/bin/env bash
# One-shot installer: installs the VS Code extension and prints/open browser install steps.
set -euo pipefail
DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
[ -d "$DIR/dist" ] || (cd "$DIR" && npm run build)
VSIX="$(ls "$DIR"/dist/*.vsix | head -n1)"
if command -v code >/dev/null 2>&1; then
  code --install-extension "$VSIX" --force
  echo "✔ VS Code extension installed. Reload VS Code."
else
  echo "'code' CLI not found. Install manually: Extensions → ⋯ → Install from VSIX → $VSIX"
fi
cat <<EOF

Browser extension (one time):
  Chrome / Edge / Brave / Opera / Vivaldi / Chromium
    1. Open chrome://extensions (edge://extensions, brave://extensions, ...)
    2. Enable "Developer mode" → "Load unpacked" → select:
       $DIR/dist/browser/chromium
  Firefox / Firefox ESR / Zen / LibreWolf
    1. Open about:debugging#/runtime/this-firefox
    2. "Load Temporary Add-on…" → select:
       $DIR/dist/browser/firefox/manifest.json
EOF
