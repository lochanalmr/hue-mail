(function initPopup() {
  'use strict';

  const btnLight = document.getElementById('btnLight');
  const btnDark = document.getElementById('btnDark');
  const paletteGrid = document.getElementById('paletteGrid');
  const toggleAutoSwitch = document.getElementById('toggleAutoSwitch');

  let state = Object.assign({}, globalThis.GMD_DEFAULT_SETTINGS);

  function applyPopupTheme(settings) {
    const effectiveMode = globalThis.gmdResolveEffectiveMode(settings);
    const isDark = effectiveMode === 'dark';
    document.body.setAttribute('data-mode', effectiveMode);

    btnLight.classList.toggle('active', !isDark);
    btnLight.setAttribute('aria-checked', String(!isDark));
    btnDark.classList.toggle('active', isDark);
    btnDark.setAttribute('aria-checked', String(isDark));
    toggleAutoSwitch.checked = settings.autoSwitch;

    const cards = paletteGrid.querySelectorAll('.palette-card');
    cards.forEach((card) => {
      const t = globalThis.GMD_THEMES[card.dataset.palette];
      card.classList.toggle('active', card.dataset.palette === settings.palette);
      if (t) {
        const swatchList = isDark ? t.swatches : t.lightSwatches;
        const dots = card.querySelectorAll('.swatch');
        dots.forEach((dot, idx) => {
          if (swatchList[idx]) {
            dot.style.backgroundColor = swatchList[idx];
            dot.style.borderColor = isDark ? 'rgba(255, 255, 255, 0.22)' : 'rgba(0, 0, 0, 0.15)';
          }
        });
      }
    });
  }

  function renderPaletteCards() {
    paletteGrid.textContent = '';
    const themes = Object.values(globalThis.GMD_THEMES);

    for (const theme of themes) {
      const card = document.createElement('button');
      card.type = 'button';
      card.className = 'palette-card';
      card.dataset.palette = theme.id;

      const swatchRow = document.createElement('div');
      swatchRow.className = 'swatch-row';

      const swatches = document.createElement('div');
      swatches.className = 'swatches';
      for (const hex of theme.swatches) {
        const dot = document.createElement('span');
        dot.className = 'swatch';
        dot.style.backgroundColor = hex;
        swatches.appendChild(dot);
      }

      const check = document.createElement('span');
      check.className = 'check-badge';
      check.innerHTML =
        '<svg viewBox="0 0 24 24" width="11" height="11" aria-hidden="true"><path fill="currentColor" d="M9 16.17 4.83 12l-1.42 1.41L9 19 21 7l-1.41-1.41z"/></svg>';

      swatchRow.appendChild(swatches);
      swatchRow.appendChild(check);

      const name = document.createElement('div');
      name.className = 'palette-name';
      name.textContent = theme.name;

      card.appendChild(swatchRow);
      card.appendChild(name);

      card.addEventListener('click', () => {
        saveState({ palette: theme.id });
      });

      paletteGrid.appendChild(card);
    }
  }

  function saveState(patch) {
    state = globalThis.gmdNormalizeSettings(Object.assign({}, state, patch));
    applyPopupTheme(state);
    if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local) {
      chrome.storage.local.set(state);
    }
  }

  btnLight.addEventListener('click', () => saveState({ mode: 'light', autoSwitch: false }));
  btnDark.addEventListener('click', () => saveState({ mode: 'dark', autoSwitch: false }));
  toggleAutoSwitch.addEventListener('change', () => {
    const autoSwitch = toggleAutoSwitch.checked;
    const patch = { autoSwitch };
    if (autoSwitch) {
      patch.mode = globalThis.gmdResolveEffectiveMode({ mode: state.mode, autoSwitch: true });
    }
    saveState(patch);
  });

  if (window.matchMedia) {
    const darkMq = window.matchMedia('(prefers-color-scheme: dark)');
    const onSystemChange = () => {
      if (state.autoSwitch) {
        applyPopupTheme(state);
      }
    };
    if (darkMq.addEventListener) {
      darkMq.addEventListener('change', onSystemChange);
    } else if (darkMq.addListener) {
      darkMq.addListener(onSystemChange);
    }
  }

  renderPaletteCards();

  if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local) {
    chrome.storage.local.get(globalThis.GMD_DEFAULT_SETTINGS, (stored) => {
      state = globalThis.gmdNormalizeSettings(stored);
      applyPopupTheme(state);
    });
  } else {
    applyPopupTheme(state);
  }
})();
