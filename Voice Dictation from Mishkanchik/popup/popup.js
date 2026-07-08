const toggleBtn = document.getElementById('toggleBtn');
const statusText = document.getElementById('statusText');
const langButtons = document.querySelectorAll('.lang-btn');

const DEFAULT_SETTINGS = {
  enabled: false,
  language: 'uk-UA'
};

async function loadSettings() {
  const result = await chrome.storage.sync.get(DEFAULT_SETTINGS);
  updateUI(result);
}

function updateUI(settings) {
  if (settings.enabled) {
    toggleBtn.classList.add('active');
    statusText.textContent = 'ВКЛ';
    statusText.classList.add('active');
  } else {
    toggleBtn.classList.remove('active');
    statusText.textContent = 'ВИКЛ';
    statusText.classList.remove('active');
  }

  langButtons.forEach(btn => {
    btn.classList.toggle('active', btn.dataset.lang === settings.language);
  });
}

toggleBtn.addEventListener('click', async () => {
  const result = await chrome.storage.sync.get(DEFAULT_SETTINGS);
  const newEnabled = !result.enabled;
  await chrome.storage.sync.set({ enabled: newEnabled });

  const tabs = await chrome.tabs.query({});
  for (const tab of tabs) {
    if (tab.id && tab.url && !tab.url.startsWith('chrome://') && !tab.url.startsWith('edge://')) {
      try {
        await chrome.tabs.sendMessage(tab.id, {
          type: 'TOGGLE_ENABLED',
          enabled: newEnabled
        });
      } catch (_) {
        // Tab may not have content script loaded yet
      }
    }
  }

  updateUI({ ...result, enabled: newEnabled });
});

langButtons.forEach(btn => {
  btn.addEventListener('click', async () => {
    const lang = btn.dataset.lang;
    await chrome.storage.sync.set({ language: lang });

    const tabs = await chrome.tabs.query({});
    for (const tab of tabs) {
      if (tab.id && tab.url && !tab.url.startsWith('chrome://') && !tab.url.startsWith('edge://')) {
        try {
          await chrome.tabs.sendMessage(tab.id, {
            type: 'SET_LANGUAGE',
            language: lang
          });
        } catch (_) {}
      }
    }

    const result = await chrome.storage.sync.get(DEFAULT_SETTINGS);
    updateUI({ ...result, language: lang });
  });
});

loadSettings();
