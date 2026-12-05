(function preloadGmailDarkMode() {
  'use strict';

  function readCachedSettings() {
    try {
      const raw = window.localStorage.getItem(globalThis.GMD_CACHE_KEY);
      if (raw) {
        return globalThis.gmdNormalizeSettings(JSON.parse(raw));
      }
    } catch (_) {
      // Ignore storage restrictions in sandboxed subframes.
    }
    return globalThis.GMD_DEFAULT_SETTINGS;
  }

  function writeCachedSettings(settings) {
    try {
      window.localStorage.setItem(globalThis.GMD_CACHE_KEY, JSON.stringify(settings));
    } catch (_) {
      // Ignore storage quota/access restrictions.
    }
  }

  const initial = readCachedSettings();
  globalThis.gmdApplyRootAttributes(initial);

  if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local) {
    chrome.storage.local.get(globalThis.GMD_DEFAULT_SETTINGS, (stored) => {
      if (chrome.runtime && chrome.runtime.lastError) return;
      const normalized = globalThis.gmdNormalizeSettings(stored);
      globalThis.gmdApplyRootAttributes(normalized);
      writeCachedSettings(normalized);
    });
  }
})();
