'use strict';

let toastEl = null;
let toastTimer = null;

function showHighlightToast(result) {
  if (!result || !result.ok || !result.file || result.showToast === false) return;
  try {
    if (!toastEl) {
      toastEl = document.createElement('div');
      toastEl.id = '__vscode-live-highlight-toast';
      Object.assign(toastEl.style, {
        position: 'fixed',
        right: '14px',
        bottom: '14px',
        zIndex: '2147483647',
        background: 'rgba(15, 23, 42, 0.92)',
        color: '#e2e8f0',
        border: '1px solid rgba(59, 130, 246, 0.6)',
        borderLeft: '3px solid #3b82f6',
        borderRadius: '8px',
        padding: '7px 12px',
        fontFamily: 'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace',
        fontSize: '12px',
        lineHeight: '1.35',
        boxShadow: '0 8px 24px rgba(0, 0, 0, 0.28)',
        pointerEvents: 'none',
        transition: 'opacity 160ms ease',
        opacity: '0',
        maxWidth: '420px',
        whiteSpace: 'nowrap',
        overflow: 'hidden',
        textOverflow: 'ellipsis'
      });
      (document.body || document.documentElement).appendChild(toastEl);
    }

    const lineRange = result.endLine && result.endLine > result.line
      ? `${result.line}-${result.endLine}`
      : `${result.line}`;
    toastEl.textContent = `VS Code: ${result.file}:${lineRange}`;
    toastEl.style.opacity = '1';

    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      if (toastEl) toastEl.style.opacity = '0';
    }, 2200);
  } catch { /* ignore DOM restrictions */ }
}

window.addEventListener('__vscode_live_highlight_click', event => {
  const payload = event.detail;
  if (!payload) return;
  try {
    chrome.runtime.sendMessage(
      { type: 'LIVE_HIGHLIGHT_CLICK', payload },
      response => {
        if (chrome.runtime.lastError) return;
        if (response && response.ok) {
          showHighlightToast(response);
        }
        window.dispatchEvent(
          new CustomEvent('__vscode_live_highlight_result', {
            detail: response || { ok: false }
          })
        );
      }
    );
  } catch {
    /* extension context invalidated on reload */
  }
});
