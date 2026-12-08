#!/usr/bin/env node
// Dependency-free sanity checks: syntax of every JS file, valid JSON manifests, version consistency.
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { resolve, dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
let failed = false;
const fail = (m) => { console.error('✖ ' + m); failed = true; };

const walk = (d) => readdirSync(d).flatMap((f) => {
  const p = join(d, f);
  if (f === 'node_modules' || f === 'dist' || f === '.git') return [];
  return statSync(p).isDirectory() ? walk(p) : [p];
});

for (const f of walk(root)) {
  if (f.endsWith('.js') || f.endsWith('.mjs')) {
    try { execFileSync(process.execPath, ['--check', f], { stdio: 'pipe' }); } catch (e) { fail(`syntax error in ${f}\n${e.stderr}`); }
  }
  if (f.endsWith('.json')) {
    try { JSON.parse(readFileSync(f, 'utf8')); } catch (e) { fail(`invalid JSON ${f}: ${e.message}`); }
  }
}

const v = JSON.parse(readFileSync(resolve(root, 'package.json'), 'utf8')).version;
const vs = JSON.parse(readFileSync(resolve(root, 'extensions/vscode/package.json'), 'utf8')).version;
if (v !== vs) fail(`version mismatch: root ${v} vs vscode ${vs}`);
for (const t of ['chromium', 'firefox']) {
  const m = JSON.parse(readFileSync(resolve(root, `extensions/browser/manifests/${t}.json`), 'utf8'));
  if (m.manifest_version !== 3) fail(`${t} manifest must be MV3`);
}
if (failed) process.exit(1);
console.log('✔ all checks passed');
