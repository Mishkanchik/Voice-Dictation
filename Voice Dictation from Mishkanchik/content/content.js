(function () {
  'use strict';

  const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;

  let enabled = false;
  let language = 'uk-UA';
  let isRecording = false;
  let recognition = null;
  let finalTranscript = '';
  let interimTranscript = '';
  let targetElement = null;
  let widget = null;
  let micBtn = null;
  let transcriptEl = null;
  let targetIndicator = null;
  let audioContext = null;

  const MIC_SVG = `<svg viewBox="0 0 24 24" fill="currentColor" xmlns="http://www.w3.org/2000/svg">
    <path d="M12 14c1.66 0 3-1.34 3-3V5c0-1.66-1.34-3-3-3S9 3.34 9 5v6c0 1.66 1.34 3 3 3z"/>
    <path d="M17 11c0 2.76-2.24 5-5 5s-5-2.24-5-5H5c0 3.53 2.61 6.43 6 6.92V21h2v-3.08c3.39-.49 6-3.39 6-6.92h-2z"/>
  </svg>`;

  const STOP_SVG = `<svg viewBox="0 0 24 24" fill="currentColor" xmlns="http://www.w3.org/2000/svg">
    <rect x="6" y="6" width="12" height="12" rx="2"/>
  </svg>`;

  function isEditable(el) {
    if (!el) return false;
    const tag = el.tagName;
    if (tag === 'INPUT') {
      const type = (el.type || 'text').toLowerCase();
      return !['button', 'submit', 'reset', 'checkbox', 'radio', 'file', 'hidden', 'image'].includes(type) && !el.readOnly && !el.disabled;
    }
    if (tag === 'TEXTAREA') return !el.readOnly && !el.disabled;
    if (el.isContentEditable) return true;
    return false;
  }

  function getEditableTarget(el) {
    let node = el;
    while (node && node !== document.body) {
      if (isEditable(node)) return node;
      node = node.parentElement;
    }
    return null;
  }

  function playSound(type) {
    try {
      if (!audioContext) {
        audioContext = new (window.AudioContext || window.webkitAudioContext)();
      }
      const ctx = audioContext;
      const now = ctx.currentTime;

      if (type === 'start') {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.frequency.setValueAtTime(880, now);
        osc.frequency.exponentialRampToValueAtTime(1320, now + 0.1);
        gain.gain.setValueAtTime(0.3, now);
        gain.gain.exponentialRampToValueAtTime(0.01, now + 0.15);
        osc.start(now);
        osc.stop(now + 0.15);
      } else if (type === 'stop') {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.frequency.setValueAtTime(1320, now);
        osc.frequency.exponentialRampToValueAtTime(660, now + 0.12);
        gain.gain.setValueAtTime(0.3, now);
        gain.gain.exponentialRampToValueAtTime(0.01, now + 0.18);
        osc.start(now);
        osc.stop(now + 0.18);
      }
    } catch (_) {}
  }

  function createWidget() {
    if (widget) return;

    widget = document.createElement('div');
    widget.id = 'voice-dictation-widget';

    transcriptEl = document.createElement('div');
    transcriptEl.className = 'vd-transcript';
    widget.appendChild(transcriptEl);

    micBtn = document.createElement('button');
    micBtn.className = 'vd-mic-btn';
    micBtn.setAttribute('aria-label', 'Диктування');
    micBtn.innerHTML = `<span class="vd-pulse-ring"></span>${MIC_SVG}`;
    micBtn.addEventListener('click', toggleRecording);
    widget.appendChild(micBtn);

    targetIndicator = document.createElement('div');
    targetIndicator.className = 'vd-target-indicator';
    document.body.appendChild(targetIndicator);

    document.body.appendChild(widget);
  }

  function destroyWidget() {
    stopRecording();
    if (widget) {
      widget.remove();
      widget = null;
      micBtn = null;
      transcriptEl = null;
    }
    if (targetIndicator) {
      targetIndicator.remove();
      targetIndicator = null;
    }
  }

  function showWidget() {
    createWidget();
    widget.classList.add('vd-visible');
  }

  function hideWidget() {
    stopRecording();
    if (widget) {
      widget.classList.remove('vd-visible');
    }
    hideTargetIndicator();
  }

  function updateTranscriptDisplay() {
    if (!transcriptEl) return;
    const text = (finalTranscript + interimTranscript).trim();
    if (text) {
      transcriptEl.textContent = text;
      transcriptEl.classList.add('vd-show');
      transcriptEl.classList.toggle('vd-interim', !!interimTranscript && !finalTranscript);
    } else if (isRecording) {
      transcriptEl.textContent = 'Слухаю...';
      transcriptEl.classList.add('vd-show', 'vd-interim');
    } else {
      transcriptEl.classList.remove('vd-show', 'vd-interim');
      transcriptEl.textContent = '';
    }
  }

  function showTargetIndicator(el) {
    if (!targetIndicator || !el) return;
    const rect = el.getBoundingClientRect();
    targetIndicator.style.top = (rect.top - 2) + 'px';
    targetIndicator.style.left = (rect.left - 2) + 'px';
    targetIndicator.style.width = (rect.width + 4) + 'px';
    targetIndicator.style.height = (rect.height + 4) + 'px';
    targetIndicator.classList.add('vd-show');
  }

  function hideTargetIndicator() {
    if (targetIndicator) {
      targetIndicator.classList.remove('vd-show');
    }
  }

  function insertTextIntoElement(el, text) {
    if (!el || !text) return;

    el.focus();

    if (el.isContentEditable) {
      const selection = window.getSelection();
      if (selection && selection.rangeCount > 0) {
        const range = selection.getRangeAt(0);
        range.deleteContents();
        const textNode = document.createTextNode(text);
        range.insertNode(textNode);
        range.setStartAfter(textNode);
        range.setEndAfter(textNode);
        selection.removeAllRanges();
        selection.addRange(range);
      } else {
        document.execCommand('insertText', false, text);
      }
      el.dispatchEvent(new Event('input', { bubbles: true }));
      el.dispatchEvent(new Event('change', { bubbles: true }));
      return;
    }

    const start = el.selectionStart ?? el.value.length;
    const end = el.selectionEnd ?? el.value.length;
    const before = el.value.substring(0, start);
    const after = el.value.substring(end);
    el.value = before + text + after;
    const newPos = start + text.length;
    el.selectionStart = newPos;
    el.selectionEnd = newPos;

    el.dispatchEvent(new Event('input', { bubbles: true }));
    el.dispatchEvent(new Event('change', { bubbles: true }));
  }

  function startRecording() {
    if (!SpeechRecognition) {
      alert('Ваш браузер не підтримує розпізнавання мови. Використовуйте Chrome або Edge.');
      return;
    }

    if (!targetElement || !isEditable(targetElement)) {
      transcriptEl.textContent = 'Спочатку клікніть у поле для вводу!';
      transcriptEl.classList.add('vd-show');
      setTimeout(() => {
        if (!isRecording) {
          transcriptEl.classList.remove('vd-show');
          transcriptEl.textContent = '';
        }
      }, 2500);
      return;
    }

    finalTranscript = '';
    interimTranscript = '';
    isRecording = true;

    micBtn.classList.add('vd-recording');
    micBtn.innerHTML = `<span class="vd-pulse-ring"></span>${STOP_SVG}`;
    playSound('start');
    updateTranscriptDisplay();
    showTargetIndicator(targetElement);

    recognition = new SpeechRecognition();
    recognition.lang = language;
    recognition.continuous = true;
    recognition.interimResults = true;
    recognition.maxAlternatives = 1;

    recognition.onresult = (event) => {
      interimTranscript = '';
      for (let i = event.resultIndex; i < event.results.length; i++) {
        const result = event.results[i];
        if (result.isFinal) {
          finalTranscript += result[0].transcript;
        } else {
          interimTranscript += result[0].transcript;
        }
      }
      updateTranscriptDisplay();
    };

    recognition.onerror = (event) => {
      if (event.error === 'no-speech') return;
      if (event.error === 'aborted') return;
      console.warn('Speech recognition error:', event.error);
      if (event.error === 'not-allowed') {
        interimTranscript = '';
        finalTranscript = '';
        updateTranscriptDisplay();
        transcriptEl.textContent = 'Дозвольте доступ до мікрофона!';
        transcriptEl.classList.add('vd-show');
      }
    };

    recognition.onend = () => {
      if (isRecording) {
        try {
          recognition.start();
        } catch (_) {
          finishRecording();
        }
      }
    };

    try {
      recognition.start();
    } catch (e) {
      isRecording = false;
      micBtn.classList.remove('vd-recording');
      micBtn.innerHTML = `<span class="vd-pulse-ring"></span>${MIC_SVG}`;
    }
  }

  function finishRecording() {
    const text = (finalTranscript + interimTranscript).trim();

    isRecording = false;
    interimTranscript = '';

    if (recognition) {
      recognition.onend = null;
      try { recognition.stop(); } catch (_) {}
      recognition = null;
    }

    micBtn.classList.remove('vd-recording');
    micBtn.innerHTML = `<span class="vd-pulse-ring"></span>${MIC_SVG}`;
    playSound('stop');

    if (text && targetElement) {
      insertTextIntoElement(targetElement, text);
    }

    finalTranscript = '';
    updateTranscriptDisplay();

    setTimeout(() => {
      if (!isRecording) {
        transcriptEl.classList.remove('vd-show');
        transcriptEl.textContent = '';
      }
    }, 1500);

    hideTargetIndicator();
  }

  function stopRecording() {
    if (!isRecording) return;
    finishRecording();
  }

  function toggleRecording(e) {
    e.preventDefault();
    e.stopPropagation();
    if (isRecording) {
      finishRecording();
    } else {
      startRecording();
    }
  }

  function onFocusIn(e) {
    const editable = getEditableTarget(e.target);
    if (editable) {
      targetElement = editable;
      if (enabled) {
        showTargetIndicator(editable);
      }
    }
  }

  function onFocusOut() {
    if (!isRecording) {
      setTimeout(() => {
        const active = document.activeElement;
        const editable = getEditableTarget(active);
        if (!editable) {
          hideTargetIndicator();
        }
      }, 100);
    }
  }

  function init() {
    document.addEventListener('focusin', onFocusIn, true);
    document.addEventListener('focusout', onFocusOut, true);

    document.addEventListener('mousedown', (e) => {
      const editable = getEditableTarget(e.target);
      if (editable) {
        targetElement = editable;
      }
    }, true);

    chrome.storage.sync.get({ enabled: false, language: 'uk-UA' }, (settings) => {
      enabled = settings.enabled;
      language = settings.language;
      if (enabled) showWidget();
    });
  }

  chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
    if (message.type === 'TOGGLE_ENABLED') {
      enabled = message.enabled;
      if (enabled) {
        showWidget();
      } else {
        hideWidget();
      }
      sendResponse({ ok: true });
    } else if (message.type === 'SET_LANGUAGE') {
      language = message.language;
      sendResponse({ ok: true });
    } else if (message.type === 'UPDATE_SETTINGS') {
      enabled = message.enabled ?? enabled;
      language = message.language ?? language;
      if (enabled) showWidget();
      else hideWidget();
      sendResponse({ ok: true });
    }
    return true;
  });

  init();
})();
