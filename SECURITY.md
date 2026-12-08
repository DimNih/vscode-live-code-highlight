# Security Policy

## Supported versions
Only the latest release receives security fixes.

## Reporting a vulnerability
Please **do not** open a public issue. Use GitHub's [private vulnerability reporting](https://github.com/DimNih/vscode-live-code-highlight/security/advisories/new). You will get a response within 7 days.

## Threat model
- The VS Code bridge binds to `127.0.0.1` only and never accepts remote connections.
- The browser extension only runs on local hosts (`localhost`, `127.0.0.1`, `*.test`, `*.local`, `*.localhost`).
- No telemetry, no analytics, no external network requests.
