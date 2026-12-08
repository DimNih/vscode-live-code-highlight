'use strict';

const vscode = require('vscode');
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');

const SOURCE_EXTENSIONS = new Set([
  '.jsx', '.tsx', '.js', '.ts', '.vue', '.svelte',
  '.php', '.html', '.htm', '.dart', '.astro', '.twig', '.ejs', '.hbs', '.erb'
]);

const IGNORED_DIRS = new Set([
  'node_modules', '.git', 'vendor', 'dist', 'build', '.next', '.nuxt',
  'storage', 'cache', '.cache', 'coverage', '.vscode', 'uploads', 'public',
  '.svelte-kit', 'out', 'target', '__pycache__'
]);

const GENERIC_CLASS_RE = /^(flex|grid|block|inline|hidden|relative|absolute|fixed|w-|h-|p-|px-|py-|pt-|pb-|pl-|pr-|m-|mx-|my-|mt-|mb-|ml-|mr-|gap-|space-|text-|bg-|border|rounded|shadow|items-|justify-|transition|cursor-|hover:|focus:|dark:|sm:|md:|lg:|xl:|col-|row|container|btn|card|d-)/;

let server = null;
let enabled = true;
let statusBarItem = null;
let outputChannel = null;
let activeElementDecoration = null;
let activeHandlerDecoration = null;
let lastDecoratedEditor = null;
let cachedFileIndex = null;
let cachedIndexTime = 0;
let cachedWorkspaceKey = '';
let claimingPort = false;

function getConfig() {
  const cfg = vscode.workspace.getConfiguration('liveCodeHighlight');
  return {
    port: cfg.get('port', 47821),
    autoStart: cfg.get('autoStart', true),
    autoClaimOnFocus: cfg.get('autoClaimOnFocus', true),
    preserveFocus: cfg.get('preserveFocus', true)
  };
}

function log(msg) {
  if (outputChannel) {
    outputChannel.appendLine(`[${new Date().toLocaleTimeString()}] ${msg}`);
  }
}

function createDecorations() {
  if (activeElementDecoration) activeElementDecoration.dispose();
  if (activeHandlerDecoration) activeHandlerDecoration.dispose();

  activeElementDecoration = vscode.window.createTextEditorDecorationType({
    isWholeLine: true,
    backgroundColor: 'rgba(59, 130, 246, 0.18)',
    borderWidth: '0 0 0 3px',
    borderStyle: 'solid',
    borderColor: '#3b82f6',
    borderRadius: '3px',
    overviewRulerColor: '#3b82f6',
    overviewRulerLane: vscode.OverviewRulerLane.Full
  });

  activeHandlerDecoration = vscode.window.createTextEditorDecorationType({
    isWholeLine: true,
    backgroundColor: 'rgba(56, 189, 248, 0.12)',
    borderWidth: '0 0 0 3px',
    borderStyle: 'solid',
    borderColor: '#38bdf8',
    borderRadius: '3px',
    overviewRulerColor: '#38bdf8',
    overviewRulerLane: vscode.OverviewRulerLane.Right
  });
}

function clearDecorations() {
  for (const editor of vscode.window.visibleTextEditors) {
    if (activeElementDecoration) editor.setDecorations(activeElementDecoration, []);
    if (activeHandlerDecoration) editor.setDecorations(activeHandlerDecoration, []);
  }
  if (lastDecoratedEditor) {
    try {
      if (activeElementDecoration) lastDecoratedEditor.setDecorations(activeElementDecoration, []);
      if (activeHandlerDecoration) lastDecoratedEditor.setDecorations(activeHandlerDecoration, []);
    } catch { /* editor closed */ }
    lastDecoratedEditor = null;
  }
}

function updateStatusBar(stateText, tooltipText) {
  if (!statusBarItem) return;
  if (!enabled) {
    statusBarItem.text = '$(eye-closed) Live Highlight: OFF';
    statusBarItem.backgroundColor = undefined;
    statusBarItem.tooltip = 'Click to enable Live Code Highlight';
    return;
  }
  statusBarItem.text = stateText || '$(eye) Live Highlight: ON';
  statusBarItem.tooltip = tooltipText || `Active on http://127.0.0.1:${getConfig().port} — click to toggle ON/OFF`;
}

function walkWorkspaceFiles(rootDir, results, maxFiles = 2000) {
  if (results.length >= maxFiles) return;
  let entries;
  try {
    entries = fs.readdirSync(rootDir, { withFileTypes: true });
  } catch {
    return;
  }
  for (const entry of entries) {
    if (results.length >= maxFiles) break;
    if (entry.name.startsWith('.') && entry.name !== '.env') continue;
    const fullPath = path.join(rootDir, entry.name);
    if (entry.isDirectory()) {
      if (IGNORED_DIRS.has(entry.name)) continue;
      walkWorkspaceFiles(fullPath, results, maxFiles);
    } else if (entry.isFile()) {
      const ext = path.extname(entry.name).toLowerCase();
      if (!SOURCE_EXTENSIONS.has(ext)) continue;
      if (entry.name.endsWith('.min.js') || entry.name.endsWith('.bundle.js')) continue;
      try {
        const stat = fs.statSync(fullPath);
        if (stat.size > 512 * 1024) continue;
        results.push(fullPath);
      } catch { /* skip unreadable */ }
    }
  }
}

function getWorkspaceSourceFiles() {
  const folders = vscode.workspace.workspaceFolders || [];
  const workspaceKey = folders.map(f => f.uri.fsPath).join('|');
  const now = Date.now();
  if (cachedFileIndex && cachedWorkspaceKey === workspaceKey && now - cachedIndexTime < 15000) {
    return cachedFileIndex;
  }
  const files = [];
  for (const folder of folders) {
    walkWorkspaceFiles(folder.uri.fsPath, files);
  }
  cachedFileIndex = files;
  cachedIndexTime = now;
  cachedWorkspaceKey = workspaceKey;
  return files;
}

function normalizeSnippet(value) {
  return String(value || '').replace(/\s+/g, ' ').trim();
}

function escapeRegExp(str) {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function resolveDirectFile(rawFile) {
  if (!rawFile || typeof rawFile !== 'string') return null;
  let candidate = rawFile.replace(/^file:\/\//i, '');
  if (fs.existsSync(candidate) && fs.statSync(candidate).isFile()) {
    return candidate;
  }
  const folders = vscode.workspace.workspaceFolders || [];
  for (const folder of folders) {
    const joined = path.resolve(folder.uri.fsPath, candidate.replace(/^\/+/, ''));
    if (fs.existsSync(joined) && fs.statSync(joined).isFile()) {
      return joined;
    }
  }
  return null;
}

function findMatchingBlockEnd(lines, startIdx, tagName) {
  const startLine = lines[startIdx] || '';
  if (startLine.includes('/>')) return startIdx;
  if (tagName) {
    const closeTag = `</${tagName}`;
    if (startLine.toLowerCase().includes(closeTag.toLowerCase())) return startIdx;
    for (let i = startIdx + 1; i < Math.min(lines.length, startIdx + 25); i++) {
      if (lines[i].toLowerCase().includes(closeTag.toLowerCase())) {
        return i;
      }
      if (lines[i].includes('/>') && i - startIdx <= 8) {
        return i;
      }
    }
  }
  return startIdx;
}

function findHandlerLines(lines, elementStartIdx, elementEndIdx, payloadHandlerNames) {
  const handlerNames = new Set();
  if (Array.isArray(payloadHandlerNames)) {
    for (const h of payloadHandlerNames) {
      if (typeof h === 'string' && h.length >= 2 && h !== 'anonymous' && h !== 'onClick' && h !== 'onSubmit') {
        handlerNames.add(h.replace(/^bound\s+/, ''));
      }
    }
  }

  const scanStart = Math.max(0, elementStartIdx - 12);
  const scanEnd = Math.min(lines.length - 1, elementEndIdx + 3);
  for (let i = scanStart; i <= scanEnd; i++) {
    const line = lines[i];
    const jsxMatches = line.matchAll(/\b(?:onClick|onSubmit|onChange|onInput|onKeyDown)\s*=\s*\{\s*(?:\([^)]*\)\s*=>\s*)?([A-Za-z_$][A-Za-z0-9_$]*)/g);
    for (const m of jsxMatches) {
      if (m[1] && !['event', 'e', 'val', 'prev', 'true', 'false', 'null'].includes(m[1])) {
        handlerNames.add(m[1]);
      }
    }
    const htmlMatches = line.matchAll(/\b(?:onclick|onsubmit|onchange|@click|v-on:click)\s*=\s*["'][^"']*?\b([A-Za-z_$][A-Za-z0-9_$]*)\s*\(?/gi);
    for (const m of htmlMatches) {
      if (m[1]) handlerNames.add(m[1]);
    }
  }

  const found = [];
  for (const name of handlerNames) {
    const defRe = new RegExp(`(?:^|\\s)(?:async\\s+)?(?:function\\s+${escapeRegExp(name)}\\b|(?:const|let|var)\\s+${escapeRegExp(name)}\\s*=|\\b${escapeRegExp(name)}\\s*\\([^)]*\\)\\s*\\{)`);
    for (let i = 0; i < lines.length; i++) {
      if (i >= elementStartIdx && i <= elementEndIdx) continue;
      if (defRe.test(lines[i])) {
        found.push({ line: i, name });
        break;
      }
    }
  }

  if (found.length === 0) {
    const enclosingRe = /^\s*(?:export\s+default\s+|export\s+)?(?:async\s+)?(?:function\s+([A-Za-z_$][A-Za-z0-9_$]*)|(?:const|let)\s+([A-Za-z_$][A-Za-z0-9_$]*)\s*=\s*(?:async\s*)?\()/;
    for (let i = elementStartIdx - 1; i >= 0; i--) {
      const m = lines[i].match(enclosingRe);
      if (m) {
        found.push({ line: i, name: m[1] || m[2] || 'component' });
        break;
      }
    }
  }

  return found.slice(0, 3);
}

function searchWorkspaceForElement(payload) {
  const files = getWorkspaceSourceFiles();
  if (files.length === 0) return null;

  const tag = String(payload.tag || '').toLowerCase();
  const id = normalizeSnippet(payload.id);
  const nameAttr = normalizeSnippet(payload.name);
  const placeholder = normalizeSnippet(payload.placeholder);
  const ariaLabel = normalizeSnippet(payload.ariaLabel);
  const titleAttr = normalizeSnippet(payload.title);
  const testId = normalizeSnippet(payload.testId);
  const forAttr = normalizeSnippet(payload.forAttr);
  const valueAttr = normalizeSnippet(payload.value);
  const href = normalizeSnippet(payload.href);
  const action = normalizeSnippet(payload.action);
  const text = normalizeSnippet(payload.text).slice(0, 90);
  const shortText = text.length > 42 ? text.slice(0, 42) : text;
  const shortTextLower = shortText.toLowerCase();
  const componentNames = Array.isArray(payload.componentNames)
    ? payload.componentNames.filter(c => typeof c === 'string' && c.length >= 3)
    : (payload.componentName ? [String(payload.componentName)] : []);
  const distinctiveClasses = (Array.isArray(payload.classes) ? payload.classes : [])
    .filter(c => typeof c === 'string' && c.length >= 4 && !GENERIC_CLASS_RE.test(c))
    .slice(0, 6);
  const pagePath = String(payload.pagePath || '').toLowerCase();

  let best = null;

  for (const filePath of files) {
    let content;
    try {
      content = fs.readFileSync(filePath, 'utf8');
    } catch {
      continue;
    }

    const baseName = path.basename(filePath).toLowerCase();
    const relLower = filePath.toLowerCase().replace(/\\/g, '/');
    let fileBonus = 0;

    // Prioritize view/template/component files over backend controllers/tests/migrations
    if (relLower.includes('/views/') || relLower.includes('/components/') || relLower.includes('/pages/') || relLower.includes('/src/')) {
      fileBonus += 10;
    }
    if (relLower.includes('/tests/') || relLower.includes('/migrations/') || relLower.includes('/seeders/')) {
      fileBonus -= 25;
    }

    for (let ci = 0; ci < componentNames.length; ci++) {
      const cname = componentNames[ci];
      const weight = Math.max(20, 55 - ci * 12);
      if (content.includes(`function ${cname}`) || content.includes(`const ${cname} `) || content.includes(`class ${cname}`)) {
        fileBonus += weight;
        break;
      }
      if (baseName.includes(cname.toLowerCase())) {
        fileBonus += Math.floor(weight * 0.8);
        break;
      }
    }

    if (pagePath && pagePath !== '/') {
      const segs = pagePath.split(/[/?&=]+/).filter(s => s.length >= 3 && s !== 'route');
      for (const seg of segs) {
        if (relLower.includes(seg)) fileBonus += 12;
      }
    }

    const contentLower = content.toLowerCase();
    const hasId = id && (content.includes(`"${id}"`) || content.includes(`'${id}'`));
    const hasTestId = testId && (content.includes(`"${testId}"`) || content.includes(`'${testId}'`));
    const hasName = nameAttr && (content.includes(`name="${nameAttr}"`) || content.includes(`name='${nameAttr}'`));
    const hasFor = forAttr && (content.includes(`for="${forAttr}"`) || content.includes(`for='${forAttr}'`) || content.includes(`htmlFor="${forAttr}"`));
    const hasPlaceholder = placeholder && content.includes(placeholder);
    const hasAria = ariaLabel && content.includes(ariaLabel);
    const hasTitle = titleAttr && content.includes(titleAttr);
    const hasValue = valueAttr && valueAttr.length >= 3 && content.includes(valueAttr);
    const hasText = shortTextLower.length >= 3 && contentLower.includes(shortTextLower);
    const hasHref = href && href.length >= 3 && content.includes(href);
    const hasAction = action && action.length >= 3 && content.includes(action);
    const matchedClasses = distinctiveClasses.filter(c => content.includes(c));

    if (!hasId && !hasTestId && !hasName && !hasFor && !hasPlaceholder && !hasAria && !hasTitle && !hasValue && !hasText && !hasHref && !hasAction && matchedClasses.length === 0 && fileBonus < 35) {
      continue;
    }

    const lines = content.split(/\r?\n/);
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      const lineLower = line.toLowerCase();
      let score = fileBonus;
      let matchedSignal = false;

      if (testId && (line.includes(`data-testid="${testId}"`) || line.includes(`data-testid='${testId}'`) || line.includes(`data-cy="${testId}"`))) {
        score += 85;
        matchedSignal = true;
      }
      if (id && (line.includes(`id="${id}"`) || line.includes(`id='${id}'`))) {
        score += 75;
        matchedSignal = true;
      }
      if (nameAttr && (line.includes(`name="${nameAttr}"`) || line.includes(`name='${nameAttr}'`))) {
        score += 55;
        matchedSignal = true;
      }
      if (forAttr && (line.includes(`for="${forAttr}"`) || line.includes(`for='${forAttr}'`) || line.includes(`htmlFor="${forAttr}"`))) {
        score += 55;
        matchedSignal = true;
      }
      if (placeholder && line.includes(placeholder)) {
        score += 65;
        matchedSignal = true;
      }
      if (ariaLabel && line.includes(ariaLabel)) {
        score += 55;
        matchedSignal = true;
      }
      if (titleAttr && line.includes(titleAttr)) {
        score += 48;
        matchedSignal = true;
      }
      if (valueAttr && valueAttr.length >= 3 && (line.includes(`value="${valueAttr}"`) || line.includes(`value='${valueAttr}'`))) {
        score += 48;
        matchedSignal = true;
      }
      if (href && href.length >= 3 && line.includes(href)) {
        score += 45;
        matchedSignal = true;
      }
      if (action && action.length >= 3 && line.includes(action)) {
        score += 45;
        matchedSignal = true;
      }
      if (shortTextLower.length >= 3 && lineLower.includes(shortTextLower)) {
        const exactCaseBonus = line.includes(shortText) ? 6 : 0;
        score += (shortText.length >= 10 ? 60 : 42) + exactCaseBonus;
        matchedSignal = true;
      }
      if (matchedClasses.length > 0) {
        let clsHits = 0;
        for (const cls of matchedClasses) {
          if (line.includes(cls)) clsHits++;
        }
        if (clsHits > 0) {
          score += clsHits * 18;
          matchedSignal = true;
        }
      }

      if (!matchedSignal) continue;

      if (tag) {
        const tagToken = `<${tag}`;
        if (lineLower.includes(tagToken)) {
          score += 20;
        } else {
          for (let back = 1; back <= 4 && i - back >= 0; back++) {
            if (lines[i - back].toLowerCase().includes(tagToken)) {
              score += 14;
              break;
            }
          }
        }
      }

      if (!best || score > best.score) {
        best = { filePath, lineIdx: i, score, lines };
      }
    }
  }

  if (!best && componentNames.length > 0) {
    const targetName = componentNames[0];
    for (const filePath of files) {
      let content;
      try { content = fs.readFileSync(filePath, 'utf8'); } catch { continue; }
      if (!content.includes(targetName)) continue;
      const lines = content.split(/\r?\n/);
      const defRe = new RegExp(`(?:function\\s+${escapeRegExp(targetName)}\\b|const\\s+${escapeRegExp(targetName)}\\s*=|class\\s+${escapeRegExp(targetName)}\\b)`);
      for (let i = 0; i < lines.length; i++) {
        if (defRe.test(lines[i])) {
          best = { filePath, lineIdx: i, score: 35, lines };
          break;
        }
      }
      if (best) break;
    }
  }

  return best;
}

async function highlightInEditor(payload) {
  if (!enabled) return { ok: false, reason: 'disabled' };

  let filePath = null;
  let lineIdx = 0;
  let lines = null;

  if (payload.file && Number.isInteger(payload.line) && payload.line > 0) {
    const resolved = resolveDirectFile(payload.file);
    if (resolved) {
      filePath = resolved;
      lineIdx = payload.line - 1;
      try {
        lines = fs.readFileSync(filePath, 'utf8').split(/\r?\n/);
      } catch {
        lines = [];
      }
    }
  }

  if (!filePath) {
    const match = searchWorkspaceForElement(payload);
    if (match) {
      filePath = match.filePath;
      lineIdx = match.lineIdx;
      lines = match.lines;
    }
  }

  if (!filePath) {
    log(`No matching code found for <${payload.tag || '?'}> "${normalizeSnippet(payload.text).slice(0, 40)}"`);
    return { ok: false, reason: 'not_found' };
  }

  const doc = await vscode.workspace.openTextDocument(vscode.Uri.file(filePath));
  const editor = await vscode.window.showTextDocument(doc, {
    preserveFocus: getConfig().preserveFocus,
    preview: false
  });

  const safeLine = Math.max(0, Math.min(lineIdx, doc.lineCount - 1));
  const docLines = lines && lines.length === doc.lineCount ? lines : doc.getText().split(/\r?\n/);

  let blockStart = safeLine;
  const tag = String(payload.tag || '').toLowerCase();
  if (tag && !docLines[safeLine].toLowerCase().includes(`<${tag}`)) {
    for (let back = 1; back <= 8 && safeLine - back >= 0; back++) {
      const prevLine = docLines[safeLine - back].toLowerCase();
      if (prevLine.includes(`<${tag}`)) {
        blockStart = safeLine - back;
        break;
      }
      if (prevLine.includes(`</${tag}`)) break;
    }
  }
  const blockEnd = Math.min(doc.lineCount - 1, findMatchingBlockEnd(docLines, blockStart, tag));

  clearDecorations();

  const labelText = normalizeSnippet(payload.text || payload.placeholder || payload.id || payload.componentName || '').slice(0, 36);
  const badgeText = `   // <${tag || 'el'}>${labelText ? ` "${labelText}"` : ''}`;

  const elemDecorations = [];
  for (let l = blockStart; l <= blockEnd; l++) {
    const lineRange = doc.lineAt(l).range;
    elemDecorations.push({
      range: lineRange,
      renderOptions: l === blockStart ? {
        after: {
          contentText: badgeText,
          color: '#60a5fa',
          fontStyle: 'italic'
        }
      } : undefined
    });
  }

  const handlers = findHandlerLines(docLines, blockStart, blockEnd, payload.handlerNames);
  const handlerDecorations = handlers.map(h => ({
    range: doc.lineAt(Math.max(0, Math.min(h.line, doc.lineCount - 1))).range,
    renderOptions: {
      after: {
        contentText: `   // fn: ${h.name}()`,
        color: '#7dd3fc',
        fontStyle: 'italic'
      }
    }
  }));

  editor.setDecorations(activeElementDecoration, elemDecorations);
  editor.setDecorations(activeHandlerDecoration, handlerDecorations);
  lastDecoratedEditor = editor;

  const targetPos = new vscode.Position(blockStart, 0);
  editor.selection = new vscode.Selection(targetPos, targetPos);
  editor.revealRange(
    new vscode.Range(blockStart, 0, blockEnd, 0),
    vscode.TextEditorRevealType.InCenter
  );

  const relName = vscode.workspace.asRelativePath(filePath);
  const handlerSummary = handlers.length > 0 ? ` | fn: ${handlers.map(h => h.name).join(', ')}` : '';
  updateStatusBar(
    `$(eye) ${path.basename(filePath)}:${blockStart + 1}`,
    `Last clicked: ${relName}:${blockStart + 1}${handlerSummary}\nClick to toggle ON/OFF`
  );
  log(`Highlighted ${relName}:${blockStart + 1}-${blockEnd + 1}${handlerSummary}`);

  return {
    ok: true,
    file: relName,
    line: blockStart + 1,
    endLine: blockEnd + 1,
    handlers: handlers.map(h => ({ name: h.name, line: h.line + 1 }))
  };
}

function getStandaloneClientScript(port) {
  return `(function(){
  if (window.__vscodeLiveHighlightLoaded) return;
  window.__vscodeLiveHighlightLoaded = true;
  var active = true;
  var lastSentAt = 0;

  function extractReactMeta(el) {
    var result = { file: null, line: null, componentNames: [], handlerNames: [] };
    var key = Object.keys(el).find(function(k){ return k.startsWith('__reactFiber$') || k.startsWith('__reactInternalInstance$'); });
    if (!key) return result;
    var fiber = el[key];
    var steps = 0;
    while (fiber && steps < 25) {
      if (!result.file && fiber._debugSource && fiber._debugSource.fileName) {
        result.file = fiber._debugSource.fileName;
        result.line = fiber._debugSource.lineNumber || 1;
      }
      if (fiber.memoizedProps) {
        ['onClick','onSubmit','onChange'].forEach(function(prop){
          var fn = fiber.memoizedProps[prop];
          if (typeof fn === 'function' && fn.name && result.handlerNames.indexOf(fn.name) === -1) {
            result.handlerNames.push(fn.name);
          }
        });
      }
      if (typeof fiber.type === 'function' || (fiber.type && typeof fiber.type === 'object')) {
        var name = fiber.type.displayName || fiber.type.name || (fiber.type.render && fiber.type.render.name);
        if (name && result.componentNames.indexOf(name) === -1) result.componentNames.push(name);
      }
      fiber = fiber.return;
      steps++;
    }
    return result;
  }

  document.addEventListener('click', function(e){
    if (!active) return;
    var el = e.target;
    if (!el) return;
    var now = Date.now();
    if (now - lastSentAt < 200) return;
    lastSentAt = now;
    var target = el.closest('button,a,input,select,textarea,label,form,section,article,header,footer,nav,h1,h2,h3,h4,li,tr,td,div') || el;
    var meta = extractReactMeta(target);
    var payload = {
      file: meta.file,
      line: meta.line,
      componentNames: meta.componentNames,
      handlerNames: meta.handlerNames,
      tag: (target.tagName || '').toLowerCase(),
      id: target.id || '',
      name: target.getAttribute ? (target.getAttribute('name') || '') : '',
      testId: target.getAttribute ? (target.getAttribute('data-testid') || target.getAttribute('data-cy') || '') : '',
      forAttr: target.getAttribute ? (target.getAttribute('for') || '') : '',
      title: target.getAttribute ? (target.getAttribute('title') || '') : '',
      value: typeof target.value === 'string' && target.type !== 'password' ? target.value.slice(0, 60) : '',
      placeholder: target.getAttribute ? (target.getAttribute('placeholder') || '') : '',
      ariaLabel: target.getAttribute ? (target.getAttribute('aria-label') || '') : '',
      href: target.getAttribute ? (target.getAttribute('href') || '') : '',
      action: target.getAttribute ? (target.getAttribute('action') || '') : '',
      classes: typeof target.className === 'string' ? target.className.split(/\\s+/).filter(Boolean) : [],
      text: (target.innerText || target.textContent || '').trim().slice(0, 120),
      pagePath: location.pathname + location.search
    };
    fetch('http://127.0.0.1:${port}/highlight', {
      method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify(payload)
    }).catch(function(){});
  }, true);
})();`;
}

function requestPortRelease(port) {
  return new Promise(resolve => {
    const req = http.request(
      { hostname: '127.0.0.1', port, path: '/release', method: 'POST', timeout: 600 },
      res => {
        res.resume();
        res.on('end', () => resolve(true));
      }
    );
    req.on('error', () => resolve(false));
    req.on('timeout', () => {
      req.destroy();
      resolve(false);
    });
    req.end();
  });
}

async function claimPortFromOtherWindow() {
  if (server || !enabled || claimingPort) return;
  claimingPort = true;
  try {
    const { port } = getConfig();
    await requestPortRelease(port);
    await new Promise(r => setTimeout(r, 140));
    startServer();
  } finally {
    claimingPort = false;
  }
}

function startServer() {
  if (server) return;
  const { port } = getConfig();

  const srv = http.createServer((req, res) => {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET, HEAD, POST, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

    if (req.method === 'OPTIONS') {
      res.writeHead(204);
      res.end();
      return;
    }

    if ((req.method === 'GET' || req.method === 'HEAD') && req.url === '/health') {
      const folders = (vscode.workspace.workspaceFolders || []).map(f => f.name);
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(req.method === 'HEAD' ? undefined : JSON.stringify({ ok: true, enabled, port, folders, version: '1.1.0' }));
      return;
    }

    if ((req.method === 'GET' || req.method === 'HEAD') && req.url === '/client.js') {
      res.writeHead(200, { 'Content-Type': 'application/javascript; charset=utf-8' });
      res.end(req.method === 'HEAD' ? undefined : getStandaloneClientScript(port));
      return;
    }

    if (req.method === 'POST' && req.url === '/release') {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ ok: true, released: true }));
      log(`Releasing port ${port} for another active VS Code window.`);
      stopServer();
      updateStatusBar(
        '$(eye) Live Highlight (Standby)',
        `Port ${port} is in use by another VS Code window. Focus this window to take over automatically.`
      );
      return;
    }

    if (req.method === 'POST' && req.url === '/highlight') {
      let body = '';
      req.on('data', chunk => {
        body += chunk;
        if (body.length > 65536) req.destroy();
      });
      req.on('end', async () => {
        try {
          const payload = JSON.parse(body || '{}');
          const result = await highlightInEditor(payload);
          res.writeHead(200, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify(result));
        } catch (err) {
          log(`Error handling /highlight: ${err.message}`);
          res.writeHead(400, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ ok: false, error: err.message }));
        }
      });
      return;
    }

    res.writeHead(404);
    res.end('Not found');
  });

  srv.on('error', err => {
    if (err.code === 'EADDRINUSE') {
      log(`Port ${port} is in use by another VS Code window.`);
      updateStatusBar(
        '$(eye) Live Highlight (Standby)',
        `Port ${port} is in use by another VS Code window. Focus this window or click to take over.`
      );
    } else {
      log(`Server error: ${err.message}`);
    }
    server = null;
  });

  srv.listen(port, '127.0.0.1', () => {
    server = srv;
    log(`Live Code Highlight server listening on http://127.0.0.1:${port}`);
    updateStatusBar();
  });
}

function stopServer() {
  if (!server) return;
  try { server.close(); } catch { /* ignore */ }
  server = null;
}

function activate(context) {
  outputChannel = vscode.window.createOutputChannel('Live Code Highlight');
  createDecorations();

  enabled = getConfig().autoStart;

  statusBarItem = vscode.window.createStatusBarItem(vscode.StatusBarAlignment.Right, 100);
  statusBarItem.command = 'liveCodeHighlight.toggle';
  statusBarItem.show();
  updateStatusBar();

  const watcher = vscode.workspace.createFileSystemWatcher('**/*');
  watcher.onDidCreate(() => { cachedFileIndex = null; });
  watcher.onDidDelete(() => { cachedFileIndex = null; });

  const windowFocusListener = vscode.window.onDidChangeWindowState(state => {
    if (state.focused && enabled && !server && getConfig().autoClaimOnFocus) {
      claimPortFromOtherWindow();
    }
  });

  const toggleCmd = vscode.commands.registerCommand('liveCodeHighlight.toggle', async () => {
    if (enabled && !server) {
      await claimPortFromOtherWindow();
      vscode.window.setStatusBarMessage('Live Code Highlight: ACTIVE in this window', 2500);
      return;
    }
    enabled = !enabled;
    if (enabled) {
      await claimPortFromOtherWindow();
      vscode.window.setStatusBarMessage('Live Code Highlight: AKTIF', 2500);
    } else {
      clearDecorations();
      stopServer();
      vscode.window.setStatusBarMessage('Live Code Highlight: NONAKTIF', 2500);
    }
    updateStatusBar();
  });

  const clearCmd = vscode.commands.registerCommand('liveCodeHighlight.clear', () => {
    clearDecorations();
    updateStatusBar();
  });

  const claimCmd = vscode.commands.registerCommand('liveCodeHighlight.claimPort', async () => {
    stopServer();
    enabled = true;
    await claimPortFromOtherWindow();
  });

  const bookmarkletCmd = vscode.commands.registerCommand('liveCodeHighlight.copyBookmarklet', async () => {
    const { port } = getConfig();
    const bm = `javascript:(function(){var s=document.createElement('script');s.src='http://127.0.0.1:${port}/client.js';document.body.appendChild(s);})();`;
    await vscode.env.clipboard.writeText(bm);
    vscode.window.showInformationMessage('Bookmarklet Live Code Highlight copied to clipboard! Paste it as a bookmark URL in your browser.');
  });

  context.subscriptions.push(
    outputChannel,
    statusBarItem,
    watcher,
    windowFocusListener,
    toggleCmd,
    clearCmd,
    claimCmd,
    bookmarkletCmd
  );

  if (enabled) {
    if (vscode.window.state.focused && getConfig().autoClaimOnFocus) {
      claimPortFromOtherWindow();
    } else {
      startServer();
    }
  }
}

function deactivate() {
  clearDecorations();
  stopServer();
  cachedFileIndex = null;
  cachedWorkspaceKey = '';
  if (activeElementDecoration) activeElementDecoration.dispose();
  if (activeHandlerDecoration) activeHandlerDecoration.dispose();
}

module.exports = { activate, deactivate };
