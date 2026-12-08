# Contributing

Thanks for helping! Quick start:

```bash
git clone https://github.com/DimNih/vscode-live-code-highlight.git
cd vscode-live-code-highlight
npm run lint          # syntax + manifest checks
npm run build         # produces dist/ (VSIX + browser packages)
```

- Browser code lives in `extensions/browser/src` and is shared by Chromium and Firefox. Only `extensions/browser/manifests/*.json` differ.
- VS Code code lives in `extensions/vscode`.
- Use [Conventional Commits](https://www.conventionalcommits.org/) (`feat:`, `fix:`, `docs:`…) and update `CHANGELOG.md`.
- Open an issue before large changes.

By contributing you agree your work is licensed under the MIT License.
