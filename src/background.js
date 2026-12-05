chrome.runtime.onInstalled.addListener(async () => {
  const defaults = {
    mode: 'dark',
    palette: 'default',
    autoSwitch: false,
  };

  try {
    const existing = await chrome.storage.local.get(defaults);
    await chrome.storage.local.set(existing);
  } catch (_) {
    // Ignore storage errors during install.
  }

  try {
    const tabs = await chrome.tabs.query({ url: 'https://mail.google.com/*' });
    for (const tab of tabs) {
      if (!tab.id) continue;
      try {
        await chrome.scripting.insertCSS({
          target: { tabId: tab.id, allFrames: true },
          files: ['src/gmail-dark.css'],
        });
        await chrome.scripting.executeScript({
          target: { tabId: tab.id, allFrames: true },
          files: ['src/themes.js', 'src/preload.js', 'src/content.js'],
        });
      } catch (_) {
        // Tab may be restricted or unloading.
      }
    }
  } catch (_) {
    // Ignore tab query failures.
  }
});
