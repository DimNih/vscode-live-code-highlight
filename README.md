<div align="center">
  <img src="docs/banner.png" alt="Live Code Highlight — click in the browser, jump to the source in VS Code" width="100%" />

  <h1>Live Code Highlight — Browser ↔ VS Code</h1>
  <p>
    Click any element in your browser and <strong>instantly highlight its source line in VS Code</strong>.
    Works across every local project — <strong>zero changes to your code</strong>.
  </p>

  <p>
    <a href="https://github.com/DimNih/vscode-live-code-highlight/actions/workflows/ci.yml">
      <img src="https://github.com/DimNih/vscode-live-code-highlight/actions/workflows/ci.yml/badge.svg" alt="CI" />
    </a>
    <a href="https://github.com/DimNih/vscode-live-code-highlight/releases">
      <img src="https://img.shields.io/github/v/release/DimNih/vscode-live-code-highlight?color=5e6ad2" alt="Release" />
    </a>
    <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-4cb782" alt="MIT License" /></a>
    <img src="https://img.shields.io/badge/VS%20Code-1.80%2B-007ACC" alt="VS Code 1.80+" />
    <img src="https://img.shields.io/badge/manifest-V3-orange" alt="Manifest V3" />
    <img src="https://img.shields.io/badge/PRs-welcome-brightgreen" alt="PRs welcome" />
  </p>
</div>

---

**Live Code Highlight** bridges your running web app and your editor. A tiny browser extension detects what you click, a VS Code extension finds the matching markup/component/handler in your workspace and reveals it — without injecting a single `<script>` into your project.

## Features

| Area | Capabilities |
| :--- | :--- |
| **Click-to-Source** | Click any element on a page; VS Code opens the file, scrolls to the block and highlights it, including event-handler summaries. |
| **Framework Agnostic** | Laravel/Blade, PHP, React, Next.js, Vue, Svelte, Astro, plain HTML, Flutter Web. |
| **Zero Project Changes** | No snippets, plugins or build steps in your app. |
| **Multi-Window Aware** | Several VS Code windows? The focused project automatically takes over the bridge port (`47821`). |
| **All Browsers** | Chrome, Edge, Brave, Opera, Vivaldi, Arc, Chromium, Firefox, Zen, LibreWolf (+ Safari via converter, bookmarklet fallback for anything else). |
| **Private & Local** | Binds to `127.0.0.1` only, runs only on local hosts, no telemetry. |
| **Popup Control** | Live connection status, ON/OFF toggle, file toast toggle, custom port. |

---

## Installation

### 1. VS Code extension

Download the `.vsix` from [Releases](https://github.com/DimNih/vscode-live-code-highlight/releases):

```bash
code --install-extension live-code-highlight-1.1.0.vsix --force
```

Reload VS Code — the status bar shows **`Live Highlight: ON`**.

### 2. Browser extension

| Browser | Package | Install |
| :--- | :--- | :--- |
| **Chrome · Edge · Brave · Opera · Vivaldi · Arc · Chromium** | `live-code-highlight-chromium-1.1.0.zip` | Unzip → open `chrome://extensions` → enable **Developer mode** → **Load unpacked** |
| **Firefox · Zen · LibreWolf** | `live-code-highlight-firefox-1.1.0.xpi` | `about:debugging#/runtime/this-firefox` → **Load Temporary Add-on…** → `manifest.json` |
| **Safari** | — | `xcrun safari-web-extension-converter dist/browser/chromium` |
| **Anything else** | Bookmarklet | VS Code command **Live Code Highlight: Copy Browser Bookmarklet** |

See the full [Installation Guide](docs/installation.md).

### One-liner from source

```bash
git clone https://github.com/DimNih/vscode-live-code-highlight.git
cd vscode-live-code-highlight
./scripts/install.sh      # builds, installs the VSIX, prints browser steps
```

## Usage

1. Start any local project (`http://localhost:5173`, `http://127.0.0.1:8000`, `myapp.test`, …).
2. Open the project folder in VS Code.
3. Click any element in the browser — the matching source line lights up in VS Code.

### Commands

| Command | Description |
| :--- | :--- |
| `Live Code Highlight: Toggle ON / OFF` | Enable or disable highlighting |
| `Live Code Highlight: Clear Highlight` | Remove current highlight |
| `Live Code Highlight: Activate in This Window` | Take over the bridge port |
| `Live Code Highlight: Copy Browser Bookmarklet` | Fallback for unsupported browsers |

### Settings

| Setting | Default | Description |
| :--- | :--- | :--- |
| `liveCodeHighlight.port` | `47821` | Local bridge port |
| `liveCodeHighlight.autoStart` | `true` | Enable on startup |
| `liveCodeHighlight.autoClaimOnFocus` | `true` | Take over the port when the window gains focus |
| `liveCodeHighlight.preserveFocus` | `true` | Keep focus on the browser |

## Project Structure

```text
vscode-live-code-highlight/
├── extensions/
│   ├── browser/
│   │   ├── src/          # Shared MV3 source (background, content, page bridge, popup, icons)
│   │   └── manifests/    # chromium.json · firefox.json
│   └── vscode/           # VS Code extension (HTTP bridge, matcher, decorations)
├── scripts/              # build-browser, lint, install helpers
├── docs/                 # banner, architecture, installation, publishing
├── .github/              # CI, release workflow, issue/PR templates, dependabot
└── dist/                 # build output (git-ignored)
```

## Development

```bash
npm run lint            # syntax + manifest validation
npm run build:browser   # dist/browser/{chromium,firefox} + zip/xpi
npm run build:vscode    # dist/*.vsix
npm run build           # everything
```

Releases are automated: push a tag like `v1.2.0` and GitHub Actions publishes the artifacts (and to the VS Code Marketplace / Open VSX when tokens are configured).

## Documentation

- [Architecture](docs/architecture.md)
- [Installation Guide](docs/installation.md)
- [Publishing to stores](docs/publishing.md)
- [Contributing](CONTRIBUTING.md) · [Security](SECURITY.md) · [Changelog](CHANGELOG.md)

## Support the project

If this saves you time, **⭐ star the repo** and share it with other developers!

## License

Licensed under the [MIT License](LICENSE).
