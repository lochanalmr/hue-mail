(function initThemes(global) {
  'use strict';

  const GMD_DEFAULT_SETTINGS = {
    mode: 'dark',
    palette: 'default',
    autoSwitch: false,
  };

  const GMD_THEMES = {
    default: {
      id: 'default',
      name: 'Default',
      // Dark tokens
      bg: '#131314',
      surface: '#1B1B1D',
      surface1: '#232427',
      surface2: '#2D2E32',
      surface3: '#383A3F',
      composeBg: '#1E4E9E',
      composeFg: '#FFFFFF',
      navActiveBg: '#333D54',
      navActiveFg: '#D3E3FD',
      accent: '#A8C7FA',
      text: '#E3E3E3',
      textMuted: '#9AA0A6',
      border: '#303134',
      rowSelected: '#26344D',
      // Light tokens (native Gmail Default)
      lightBg: '#F6F8FC',
      lightSurface: '#FFFFFF',
      lightSurfaceRead: '#F2F6FC',
      lightSearchBg: '#EAF1FB',
      lightComposeBg: '#C2E7FF',
      lightComposeFg: '#001D35',
      lightNavActiveBg: '#D3E3FD',
      lightNavActiveFg: '#041E49',
      lightAccent: '#0B57D0',
      lightRowSelected: '#C2DBFF',
      lightBorder: '#E1E3E1',
      swatches: ['#1B1B1D', '#1E4E9E', '#A8C7FA'],
      lightSwatches: ['#F6F8FC', '#C2E7FF', '#0B57D0'],
    },
    amoled: {
      id: 'amoled',
      name: 'Midnight',
      bg: '#000000',
      surface: '#0A0A0C',
      surface1: '#141518',
      surface2: '#1E2024',
      surface3: '#292B31',
      composeBg: '#1D4E9E',
      composeFg: '#FFFFFF',
      navActiveBg: '#23314A',
      navActiveFg: '#D3E3FD',
      accent: '#8AB4F8',
      text: '#ECEEF2',
      textMuted: '#989EA6',
      border: '#222428',
      rowSelected: '#1C2A42',
      lightBg: '#F1F3F6',
      lightSurface: '#FFFFFF',
      lightSurfaceRead: '#EBEEF3',
      lightSearchBg: '#E3E7EE',
      lightComposeBg: '#D4DCE8',
      lightComposeFg: '#111827',
      lightNavActiveBg: '#DCE2EC',
      lightNavActiveFg: '#111827',
      lightAccent: '#334155',
      lightRowSelected: '#CBD5E1',
      lightBorder: '#D8DDE6',
      swatches: ['#000000', '#1D4E9E', '#8AB4F8'],
      lightSwatches: ['#F1F3F6', '#D4DCE8', '#334155'],
    },
    teal: {
      id: 'teal',
      name: 'Teal',
      bg: '#0F1415',
      surface: '#161D1E',
      surface1: '#1D2628',
      surface2: '#253033',
      surface3: '#303D40',
      composeBg: '#005A66',
      composeFg: '#D6F5FA',
      navActiveBg: '#224147',
      navActiveFg: '#BCECF3',
      accent: '#7CD4DE',
      text: '#E1E7E8',
      textMuted: '#96A6A8',
      border: '#2B3639',
      rowSelected: '#1E393F',
      lightBg: '#F1F7F8',
      lightSurface: '#FFFFFF',
      lightSurfaceRead: '#EBF4F5',
      lightSearchBg: '#E0EEF0',
      lightComposeBg: '#B2EBF2',
      lightComposeFg: '#002024',
      lightNavActiveBg: '#CDE8EC',
      lightNavActiveFg: '#051F23',
      lightAccent: '#006874',
      lightRowSelected: '#BCE6EC',
      lightBorder: '#D6E4E6',
      swatches: ['#161D1E', '#005A66', '#7CD4DE'],
      lightSwatches: ['#F1F7F8', '#B2EBF2', '#006874'],
    },
    sage: {
      id: 'sage',
      name: 'Sage',
      bg: '#101511',
      surface: '#171E18',
      surface1: '#1F2720',
      surface2: '#273129',
      surface3: '#323F34',
      composeBg: '#1C5E3B',
      composeFg: '#D7F7E1',
      navActiveBg: '#284532',
      navActiveFg: '#C4EED0',
      accent: '#87D29D',
      text: '#E2E7E2',
      textMuted: '#97A599',
      border: '#2C372E',
      rowSelected: '#223B2B',
      lightBg: '#F2F7F3',
      lightSurface: '#FFFFFF',
      lightSurfaceRead: '#ECF4EE',
      lightSearchBg: '#E1EFE5',
      lightComposeBg: '#C4EED0',
      lightComposeFg: '#072111',
      lightNavActiveBg: '#D1E8D5',
      lightNavActiveFg: '#0C1F12',
      lightAccent: '#146C2E',
      lightRowSelected: '#C2E7CC',
      lightBorder: '#D7E5DA',
      swatches: ['#171E18', '#1C5E3B', '#87D29D'],
      lightSwatches: ['#F2F7F3', '#C4EED0', '#146C2E'],
    },
    lavender: {
      id: 'lavender',
      name: 'Lavender',
      bg: '#141218',
      surface: '#1C1922',
      surface1: '#24202B',
      surface2: '#2E2937',
      surface3: '#393344',
      composeBg: '#4C367D',
      composeFg: '#ECE1FF',
      navActiveBg: '#3D3256',
      navActiveFg: '#EADDFF',
      accent: '#D0BCFF',
      text: '#E7E2EC',
      textMuted: '#A49CAE',
      border: '#342E3E',
      rowSelected: '#342A4A',
      lightBg: '#F6F3FA',
      lightSurface: '#FFFFFF',
      lightSurfaceRead: '#F2EEF9',
      lightSearchBg: '#EBE4F6',
      lightComposeBg: '#EADDFF',
      lightComposeFg: '#21005D',
      lightNavActiveBg: '#E8DEF8',
      lightNavActiveFg: '#1D192B',
      lightAccent: '#6750A4',
      lightRowSelected: '#DFD2F6',
      lightBorder: '#E3DCEF',
      swatches: ['#1C1922', '#4C367D', '#D0BCFF'],
      lightSwatches: ['#F6F3FA', '#EADDFF', '#6750A4'],
    },
    rose: {
      id: 'rose',
      name: 'Rose',
      bg: '#171212',
      surface: '#20191A',
      surface1: '#282021',
      surface2: '#33282A',
      surface3: '#403234',
      composeBg: '#823039',
      composeFg: '#FFDFDF',
      navActiveBg: '#523034',
      navActiveFg: '#FFDAD9',
      accent: '#F2B8B5',
      text: '#ECE1E1',
      textMuted: '#AC9B9C',
      border: '#3B2F31',
      rowSelected: '#45292C',
      lightBg: '#FAF3F4',
      lightSurface: '#FFFFFF',
      lightSurfaceRead: '#F7EEEF',
      lightSearchBg: '#F4E3E4',
      lightComposeBg: '#FFDAD9',
      lightComposeFg: '#410006',
      lightNavActiveBg: '#F9DEDC',
      lightNavActiveFg: '#31111D',
      lightAccent: '#B3261E',
      lightRowSelected: '#F7CFCF',
      lightBorder: '#ECDCDF',
      swatches: ['#20191A', '#823039', '#F2B8B5'],
      lightSwatches: ['#FAF3F4', '#FFDAD9', '#B3261E'],
    },
  };

  function normalizeSettings(raw) {
    const merged = Object.assign({}, GMD_DEFAULT_SETTINGS, raw || {});
    if (merged.mode !== 'light' && merged.mode !== 'dark') {
      merged.mode = GMD_DEFAULT_SETTINGS.mode;
    }
    if (!GMD_THEMES[merged.palette]) {
      merged.palette = GMD_DEFAULT_SETTINGS.palette;
    }
    merged.autoSwitch = Boolean(merged.autoSwitch);
    return merged;
  }

  function resolveEffectiveMode(settings) {
    const normalized = normalizeSettings(settings);
    if (normalized.autoSwitch && typeof window !== 'undefined' && window.matchMedia) {
      return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
    }
    return normalized.mode;
  }

  function applyRootAttributes(settings) {
    const root = document.documentElement;
    if (!root) return;
    const normalized = normalizeSettings(settings);
    const effectiveMode = resolveEffectiveMode(normalized);
    root.setAttribute('data-gmd-mode', effectiveMode);
    root.setAttribute('data-gmd-palette', normalized.palette);
    root.style.colorScheme = effectiveMode === 'dark' ? 'dark' : 'light';
  }

  global.GMD_CACHE_KEY = 'gmd_settings_cache_v1';
  global.GMD_DEFAULT_SETTINGS = GMD_DEFAULT_SETTINGS;
  global.GMD_THEMES = GMD_THEMES;
  global.gmdNormalizeSettings = normalizeSettings;
  global.gmdResolveEffectiveMode = resolveEffectiveMode;
  global.gmdApplyRootAttributes = applyRootAttributes;
})(typeof globalThis !== 'undefined' ? globalThis : window);
