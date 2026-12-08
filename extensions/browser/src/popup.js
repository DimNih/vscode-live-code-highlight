'use strict';

const statusBadge = document.getElementById('statusBadge');
const statusText = document.getElementById('statusText');
const enabledToggle = document.getElementById('enabledToggle');
const toastToggle = document.getElementById('toastToggle');
const portInput = document.getElementById('portInput');

function refreshStatus() {
  chrome.runtime.sendMessage({ type: 'LIVE_HIGHLIGHT_HEALTH' }, response => {
    if (chrome.runtime.lastError || !response) {
      statusBadge.textContent = 'Offline';
      statusBadge.className = 'badge offline';
      statusText.textContent = 'Browser extension is not responding.';
      return;
    }

    const s = response.settings || { enabled: true, showToast: true, port: 47821 };
    enabledToggle.checked = Boolean(s.enabled);
    toastToggle.checked = Boolean(s.showToast);
    portInput.value = Number(s.port) || 47821;

    if (response.ok && response.vscode && response.vscode.ok) {
      const folders = (response.vscode.folders || []).join(', ') || 'Active workspace';
      statusBadge.textContent = response.vscode.enabled ? 'Connected' : 'VS Code OFF';
      statusBadge.className = response.vscode.enabled ? 'badge online' : 'badge offline';
      statusText.textContent = `VS Code connected (${folders}) on port ${response.vscode.port}`;
    } else {
      statusBadge.textContent = 'Offline';
      statusBadge.className = 'badge offline';
      statusText.textContent = `VS Code not detected on port ${s.port}. Make sure the Live Code Highlight extension is active in VS Code.`;
    }
  });
}

enabledToggle.addEventListener('change', () => {
  chrome.storage.local.set({ enabled: enabledToggle.checked }, refreshStatus);
});

toastToggle.addEventListener('change', () => {
  chrome.storage.local.set({ showToast: toastToggle.checked });
});

portInput.addEventListener('change', () => {
  const port = Math.max(1024, Math.min(65535, Number(portInput.value) || 47821));
  portInput.value = port;
  chrome.storage.local.set({ port }, refreshStatus);
});

refreshStatus();

