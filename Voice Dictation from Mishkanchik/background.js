chrome.runtime.onInstalled.addListener(() => {
  chrome.storage.sync.set({
    enabled: false,
    language: 'uk-UA'
  });
});

chrome.storage.onChanged.addListener((changes, area) => {
  if (area !== 'sync') return;

  if (changes.enabled || changes.language) {
    chrome.tabs.query({}, (tabs) => {
      for (const tab of tabs) {
        if (tab.id && tab.url && !tab.url.startsWith('chrome://') && !tab.url.startsWith('edge://')) {
          const message = {};
          if (changes.enabled) {
            message.type = 'TOGGLE_ENABLED';
            message.enabled = changes.enabled.newValue;
          }
          if (changes.language) {
            message.type = message.type ? 'UPDATE_SETTINGS' : 'SET_LANGUAGE';
            message.language = changes.language.newValue;
            if (changes.enabled) {
              message.enabled = changes.enabled.newValue;
            }
          }
          chrome.tabs.sendMessage(tab.id, message).catch(() => {});
        }
      }
    });
  }
});
