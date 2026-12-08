'use strict';

const DEFAULT_SETTINGS = {
  enabled: true,
  showToast: true,
  port: 47821
};

function getSettings() {
  return new Promise(resolve => {
    try {
      chrome.storage.local.get(DEFAULT_SETTINGS, items => {
        resolve({ ...DEFAULT_SETTINGS, ...(items || {}) });
      });
    } catch {
      resolve({ ...DEFAULT_SETTINGS });
    }
  });
}

function updateBadge(enabled) {
  try {
    if (!chrome.action) return;
    chrome.action.setBadgeText({ text: enabled ? 'ON' : 'OFF' });
    chrome.action.setBadgeBackgroundColor({ color: enabled ? '#2563eb' : '#64748b' });
  } catch { /* ignore */ }
}

chrome.runtime.onInstalled.addListener(async () => {
  const settings = await getSettings();
  updateBadge(settings.enabled);
});

if (chrome.runtime.onStartup) {
  chrome.runtime.onStartup.addListener(async () => {
    const settings = await getSettings();
    updateBadge(settings.enabled);
  });
}

chrome.storage.onChanged.addListener((changes, area) => {
  if (area === 'local' && changes.enabled) {
    updateBadge(Boolean(changes.enabled.newValue));
  }
});

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (!message) return false;

  if (message.type === 'LIVE_HIGHLIGHT_HEALTH') {
    getSettings().then(settings => {
      const port = Number(settings.port) || 47821;
      fetch(`http://127.0.0.1:${port}/health`)
        .then(res => res.json())
        .then(data => sendResponse({ ok: true, settings, vscode: data }))
        .catch(() => sendResponse({ ok: false, settings, reason: 'vscode_offline' }));
    });
    return true;
  }

  if (message.type === 'LIVE_HIGHLIGHT_CLICK') {
    getSettings().then(settings => {
      if (!settings.enabled) {
        sendResponse({ ok: false, reason: 'disabled_in_browser' });
        return;
      }
      const port = Number(settings.port) || 47821;
      fetch(`http://127.0.0.1:${port}/highlight`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(message.payload || {})
      })
        .then(res => res.json())
        .then(data => sendResponse({ ...data, showToast: settings.showToast }))
        .catch(() => sendResponse({ ok: false, reason: 'vscode_offline' }));
    });
    return true;
  }

  return false;
});
