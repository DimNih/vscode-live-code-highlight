# Architecture

```mermaid
flowchart LR
  P[page-bridge.js<br/>MAIN world: detects click, framework hints] --> R[content-relay.js<br/>isolated world]
  R --> B[background.js<br/>service worker / event page]
  B -- "POST /highlight" --> V[VS Code extension<br/>HTTP bridge 127.0.0.1:47821]
  V --> E[Editor: locate source, reveal & highlight line]
```

| Component | Path | Role |
| --- | --- | --- |
| Page bridge | `extensions/browser/src/page-bridge.js` | Captures clicks, tag, classes, text, framework source hints |
| Content relay | `extensions/browser/src/content-relay.js` | Forwards events from the page to the extension |
| Background | `extensions/browser/src/background.js` | Settings, health check, sends events to VS Code |
| Popup | `extensions/browser/src/popup.*` | Status UI and settings |
| VS Code extension | `extensions/vscode/extension.js` | Local HTTP server, source matching, decorations, multi-window port hand-off |
| Build | `scripts/build-browser.mjs` | Generates `dist/browser/{chromium,firefox}` + store artifacts from one source |

Endpoints: `GET /health`, `POST /highlight`, `POST /release`, `GET /client.js` (bookmarklet fallback).
