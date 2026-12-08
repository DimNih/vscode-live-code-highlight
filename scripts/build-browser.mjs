#!/usr/bin/env node
// Builds ready-to-install browser packages from the shared source in extensions/browser/src.
//   dist/browser/chromium/  -> Chrome, Edge, Brave, Opera, Vivaldi, Arc, Chromium ("Load unpacked")
//   dist/browser/firefox/   -> Firefox / Firefox ESR / Zen / LibreWolf
//   dist/*.zip, dist/*.xpi  -> store / release artifacts
import { cpSync, mkdirSync, rmSync, readFileSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const src = resolve(root, 'extensions/browser/src');
const dist = resolve(root, 'dist');
const version = JSON.parse(readFileSync(resolve(root, 'package.json'), 'utf8')).version;

rmSync(resolve(dist, 'browser'), { recursive: true, force: true });

const targets = { chromium: `live-code-highlight-chromium-${version}.zip`, firefox: `live-code-highlight-firefox-${version}.xpi` };
for (const [target, artifact] of Object.entries(targets)) {
  const out = resolve(dist, 'browser', target);
  mkdirSync(out, { recursive: true });
  cpSync(src, out, { recursive: true });
  const manifest = JSON.parse(readFileSync(resolve(root, `extensions/browser/manifests/${target}.json`), 'utf8'));
  manifest.version = version;
  writeFileSync(resolve(out, 'manifest.json'), JSON.stringify(manifest, null, 2) + '\n');
  rmSync(resolve(dist, artifact), { force: true });
  execFileSync('zip', ['-qr', '-X', resolve(dist, artifact), '.'], { cwd: out });
  console.log(`✔ ${target}: dist/${artifact}`);
}
