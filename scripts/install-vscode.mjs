#!/usr/bin/env node
import { execFileSync } from 'node:child_process';
import { readdirSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
const dist = resolve(dirname(fileURLToPath(import.meta.url)), '../dist');
const vsix = readdirSync(dist).find((f) => f.endsWith('.vsix'));
if (!vsix) { console.error('No .vsix in dist/. Run `npm run build` first.'); process.exit(1); }
execFileSync('code', ['--install-extension', resolve(dist, vsix), '--force'], { stdio: 'inherit' });
