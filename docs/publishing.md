# Publishing to stores (maximum reach)

| Store | Reach | Steps |
| --- | --- | --- |
| VS Code Marketplace | VS Code | Create publisher `dimnih`, add `VSCE_PAT` repo secret → tag `vX.Y.Z` (release workflow publishes) |
| Open VSX | VSCodium, Cursor, Windsurf, Antigravity, Gitpod | Add `OVSX_PAT` secret |
| Chrome Web Store | Chrome, Brave, Opera, Vivaldi | Upload `dist/live-code-highlight-chromium-*.zip` at https://chrome.google.com/webstore/devconsole |
| Edge Add-ons | Edge | Upload the same zip at https://partner.microsoft.com/dashboard/microsoftedge |
| addons.mozilla.org | Firefox | Upload `.xpi` at https://addons.mozilla.org/developers/ (use "On your own" for free signing) |

Build artifacts with `npm run build`; store accounts require personal sign-up and cannot be automated from this repo.
