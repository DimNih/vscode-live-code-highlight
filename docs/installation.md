# Installation Guide

## VS Code
- **Marketplace / Open VSX:** search for `Live Code Highlight` (once published), or
- **From release:** download the `.vsix` from [Releases](https://github.com/DimNih/vscode-live-code-highlight/releases) and run `code --install-extension live-code-highlight-<version>.vsix`.

## Browsers

| Browser | Package | How |
| --- | --- | --- |
| Chrome, Edge, Brave, Opera, Vivaldi, Arc, Chromium | `live-code-highlight-chromium-<v>.zip` | Unzip → `chrome://extensions` → Developer mode → **Load unpacked** |
| Firefox, Zen, LibreWolf | `live-code-highlight-firefox-<v>.xpi` | `about:debugging#/runtime/this-firefox` → **Load Temporary Add-on** → pick `manifest.json` |
| Firefox Developer/Nightly/ESR (permanent) | `.xpi` | Set `xpinstall.signatures.required=false` in `about:config`, then drag the `.xpi` in |
| Safari (macOS/iOS) | — | `xcrun safari-web-extension-converter dist/browser/chromium` then build in Xcode |
| Any other browser | Bookmarklet | Run **Live Code Highlight: Copy Browser Bookmarklet** in VS Code and save it as a bookmark |

> Store listings (Chrome Web Store, Edge Add-ons, addons.mozilla.org) give one-click permanent installs; see [publishing.md](publishing.md).
