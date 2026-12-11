(function initGmailDarkContent() {
  'use strict';

  if (globalThis.__gmdContentInitialized) return;
  globalThis.__gmdContentInitialized = true;

  let currentSettings = Object.assign({}, globalThis.GMD_DEFAULT_SETTINGS);
  const modifiedSvgShapes = new Set();
  const modifiedIconAttrs = new Set();
  const taggedHelperNodes = new Set();
  const billStyleOverrides = new Map();

  let rafPending = false;
  let fullRescanNeeded = false;
  const pendingRoots = new Set();

  // -------------------------------------------------------------------------
  // Color Utilities (RGB / HSL / Relative Luminance / WCAG Contrast)
  // -------------------------------------------------------------------------
  function parseColor(str) {
    if (!str || str === 'transparent' || str === 'none') return null;
    const m = str.match(/rgba?\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)(?:\s*,\s*([\d.]+))?\s*\)/i);
    if (!m) return null;
    const r = Math.min(255, Math.max(0, Number(m[1])));
    const g = Math.min(255, Math.max(0, Number(m[2])));
    const b = Math.min(255, Math.max(0, Number(m[3])));
    const a = m[4] !== undefined ? Math.min(1, Math.max(0, Number(m[4]))) : 1;
    if (a < 0.05) return null;
    return { r, g, b, a };
  }

  function hexToRgb(hex) {
    const clean = hex.replace('#', '');
    const full = clean.length === 3
      ? clean.split('').map((c) => c + c).join('')
      : clean;
    const num = parseInt(full, 16);
    return {
      r: (num >> 16) & 255,
      g: (num >> 8) & 255,
      b: num & 255,
      a: 1,
    };
  }

  function relativeLuminance(rgb) {
    const toLinear = (c) => {
      const s = c / 255;
      return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
    };
    return 0.2126 * toLinear(rgb.r) + 0.7152 * toLinear(rgb.g) + 0.0722 * toLinear(rgb.b);
  }

  function contrastRatio(c1, c2) {
    const l1 = relativeLuminance(c1);
    const l2 = relativeLuminance(c2);
    const bright = Math.max(l1, l2);
    const dark = Math.min(l1, l2);
    return (bright + 0.05) / (dark + 0.05);
  }

  function rgbToHsl(r, g, b) {
    r /= 255;
    g /= 255;
    b /= 255;
    const max = Math.max(r, g, b);
    const min = Math.min(r, g, b);
    const l = (max + min) / 2;
    let h = 0;
    let s = 0;

    if (max !== min) {
      const d = max - min;
      s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
      switch (max) {
        case r:
          h = (g - b) / d + (g < b ? 6 : 0);
          break;
        case g:
          h = (b - r) / d + 2;
          break;
        default:
          h = (r - g) / d + 4;
          break;
      }
      h /= 6;
    }
    return { h, s, l };
  }

  function getActiveTheme() {
    return globalThis.GMD_THEMES[currentSettings.palette] || globalThis.GMD_THEMES.default;
  }

  function isDarkMode() {
    return globalThis.gmdResolveEffectiveMode(currentSettings) === 'dark';
  }

  // -------------------------------------------------------------------------
  // Gmail Top-Left Lockup Logo ("Gmail" wordmark PNG - src + srcset)
  // -------------------------------------------------------------------------
  function syncGmailLogo(isDark) {
    const imgs = document.querySelectorAll('img[src*="logo_gmail_lockup"]');
    imgs.forEach((img) => {
      if (isDark) {
        if (!img.dataset.gmdOrigSrc) {
          img.dataset.gmdOrigSrc = img.getAttribute('src') || '';
        }
        if (img.hasAttribute('srcset') && img.dataset.gmdOrigSrcset === undefined) {
          img.dataset.gmdOrigSrcset = img.getAttribute('srcset') || '';
        }

        const origSrc = img.dataset.gmdOrigSrc;
        if (origSrc.includes('logo_gmail_lockup_default')) {
          const darkUrl = origSrc.replace('logo_gmail_lockup_default', 'logo_gmail_lockup_dark');
          const darkSrcset = (img.dataset.gmdOrigSrcset || '').replace(/logo_gmail_lockup_default/g, 'logo_gmail_lockup_dark');

          if (img.dataset.gmdDarkLoaded === 'true') {
            if (img.getAttribute('src') !== darkUrl) img.setAttribute('src', darkUrl);
            if (darkSrcset && img.getAttribute('srcset') !== darkSrcset) img.setAttribute('srcset', darkSrcset);
            return;
          }

          if (img.dataset.gmdDarkProbed !== 'true') {
            img.dataset.gmdDarkProbed = 'true';
            const probe = new Image();
            probe.onload = () => {
              img.dataset.gmdDarkLoaded = 'true';
              if (isDarkMode()) {
                img.style.removeProperty('filter');
                img.setAttribute('src', darkUrl);
                if (darkSrcset) img.setAttribute('srcset', darkSrcset);
              }
            };
            probe.onerror = () => {
              if (isDarkMode()) {
                img.style.setProperty('filter', 'brightness(1.38) contrast(1.05)', 'important');
              }
            };
            probe.src = darkUrl;
          }
        }
      } else {
        img.style.removeProperty('filter');
        if (img.dataset.gmdOrigSrc) {
          img.setAttribute('src', img.dataset.gmdOrigSrc);
        }
        if (img.dataset.gmdOrigSrcset !== undefined) {
          if (img.dataset.gmdOrigSrcset) {
            img.setAttribute('srcset', img.dataset.gmdOrigSrcset);
          } else {
            img.removeAttribute('srcset');
          }
        }
      }
    });
  }

  // -------------------------------------------------------------------------
  // Gemini Side Panel Exclusion (Keep body Light, keep header "Gemini" white)
  // -------------------------------------------------------------------------
  function markGeminiPanes(root) {
    if (!root || root.nodeType !== 1) return;
    const drawerCandidates = root.querySelectorAll(
      '.bq9, aside, [role="complementary"], [aria-label*="Gemini" i], [data-panel-id]'
    );
    for (const el of drawerCandidates) {
      if (el.closest('header, #gb')) continue;
      const aria = (el.getAttribute('aria-label') || '').toLowerCase();
      const hasAskGemini =
        aria.includes('gemini') ||
        Boolean(el.querySelector('input[placeholder*="Ask Gemini" i], textarea[placeholder*="Ask Gemini" i], [aria-label*="Ask Gemini" i]')) ||
        (el.classList.contains('bq9') && /Gemini/i.test(el.textContent || ''));

      if (hasAskGemini) {
        const drawer = el.closest('.bq9') || el;
        drawer.setAttribute('data-gmd-gemini-pane', 'true');
        const textNodes = drawer.querySelectorAll('span, div, h1, h2, h3, p');
        for (const tn of textNodes) {
          if (tn.childElementCount === 0 && /^\s*Gemini\s*$/i.test(tn.textContent || '')) {
            tn.setAttribute('data-gmd-gemini-text', 'true');
          }
        }
      }
    }
  }

  // -------------------------------------------------------------------------
  // Active Left Rail Pill, Status Pill, Smart Chips & Dynamic Popups
  // -------------------------------------------------------------------------
  function tagHelperAttr(el, attr) {
    el.setAttribute(attr, 'true');
    taggedHelperNodes.add(el);
  }

  function setBillStyle(el, property, value) {
    let original = billStyleOverrides.get(el);
    if (!original) {
      original = new Map();
      billStyleOverrides.set(el, original);
    }
    if (!original.has(property)) {
      original.set(property, {
        value: el.style.getPropertyValue(property),
        priority: el.style.getPropertyPriority(property),
      });
    }
    el.style.setProperty(property, value, 'important');
  }

  function clearBillStyleOverrides() {
    for (const [el, properties] of billStyleOverrides) {
      for (const [property, original] of properties) {
        if (original.value) {
          el.style.setProperty(property, original.value, original.priority);
        } else {
          el.style.removeProperty(property);
        }
      }
    }
    billStyleOverrides.clear();
  }

  // Gmail summary cards (bills, orders, verification codes, ...) all end with a
  // "Based on this email" / "Is this correct?" feedback row. We anchor on that
  // text, find the card region around it, and replace leftover light-mode
  // borders, separators and dim feedback text. Uses inline overrides so it also
  // works inside shadow roots and is fully reverted by clearBillStyleOverrides().
  const SUMMARY_FEEDBACK_RE = /^(based on this email|is this correct\?|correct\?)$/i;
  const SUMMARY_STOP_SELECTOR = '.a3s, .ii, .adn, .gs, .nH.if, .h7, [role="main"], [role="listitem"], .aeF';

  function hasLightColor(value, minLuminance) {
    const rgb = parseColor(value);
    return Boolean(rgb && (rgb.a === undefined || rgb.a > 0.05) && relativeLuminance(rgb) > minLuminance);
  }

  function applySummaryChromeTheme(scanRoot) {
    if (!scanRoot || !scanRoot.querySelectorAll) return;
    const theme = getActiveTheme();

    // Match the smallest element whose whole text is the feedback label. This also
    // catches nested markup such as <span>Based on <span>this email</span></span>.
    const matched = [];
    for (const el of scanRoot.querySelectorAll('div, span, p')) {
      if (el.childElementCount > 2) continue;
      const text = el.textContent;
      if (!text || text.length > 24 || !SUMMARY_FEEDBACK_RE.test(text.trim())) continue;
      if (el.closest('.a3s, [contenteditable="true"]')) continue;
      matched.push(el);
    }
    const hits = matched.filter((el) => !matched.some((other) => other !== el && el.contains(other)));

    for (const hit of hits) {
      // 1. Readable feedback text
      for (const textEl of [hit, ...hit.querySelectorAll('*')]) {
        setBillStyle(textEl, 'color', theme.textMuted);
        setBillStyle(textEl, '-webkit-text-fill-color', theme.textMuted);
        setBillStyle(textEl, 'opacity', '1');
      }

      // 2. Find the card region around the feedback row (never the email body)
      let region = hit;
      for (let depth = 0; depth < 10; depth++) {
        const parent = region.parentElement;
        if (!parent || parent.matches(SUMMARY_STOP_SELECTOR) || parent.querySelector('.a3s, .ii')) break;
        region = parent;
      }
      tagHelperAttr(region, 'data-gmd-summary-region');

      // 3. Recolour light borders, light shadows and 1px light separators
      for (const el of [region, ...region.querySelectorAll('*')]) {
        if (el.matches('svg, svg *, img, button, [role="button"]')) continue;
        const cs = getComputedStyle(el);

        let lightBorder = false;
        for (const side of ['Top', 'Right', 'Bottom', 'Left']) {
          if (
            parseFloat(cs[`border${side}Width`]) > 0 &&
            cs[`border${side}Style`] !== 'none' &&
            hasLightColor(cs[`border${side}Color`], 0.2)
          ) {
            lightBorder = true;
            break;
          }
        }
        if (lightBorder) setBillStyle(el, 'border-color', theme.border);

        if (cs.boxShadow && cs.boxShadow !== 'none') {
          const shadowColor = cs.boxShadow.match(/rgba?\([^)]+\)/);
          if (!shadowColor || hasLightColor(shadowColor[0], 0.2)) {
            setBillStyle(el, 'box-shadow', 'none');
          }
        }

        const rect = el.getBoundingClientRect();
        if (
          (rect.height > 0 && rect.height <= 2 || rect.width > 0 && rect.width <= 2) &&
          el.childElementCount === 0 &&
          hasLightColor(cs.backgroundColor, 0.2)
        ) {
          setBillStyle(el, 'background-color', theme.border);
        }
      }
    }
  }

  function applyBillSummaryTheme(root) {
    if (!root) return;
    const roots = [root];
    const elements = root.querySelectorAll ? root.querySelectorAll('*') : [];
    for (const el of elements) {
      if (el.shadowRoot) roots.push(el.shadowRoot);
    }

    for (const scanRoot of roots) {
      applySummaryChromeTheme(scanRoot);
      const cards = [];
      if (scanRoot.querySelectorAll) cards.push(...scanRoot.querySelectorAll('[data-card-id]'));
      if (scanRoot.nodeType === 1 && scanRoot.matches('[data-card-id]')) cards.push(scanRoot);

      for (const card of cards) {
        const text = card.textContent || '';
        if (!/\bremind me\b/i.test(text) || !/\bpay bill\b/i.test(text)) continue;

        const theme = getActiveTheme();
        const cardText = [card, ...card.querySelectorAll('div, span, p')];
        for (const el of cardText) {
          setBillStyle(el, 'color', theme.text);
          setBillStyle(el, '-webkit-text-fill-color', theme.text);
          setBillStyle(el, 'opacity', '1');
        }

        const payControl = card.querySelector('.FOBRw-I');
        if (payControl) {
          setBillStyle(payControl, 'background-color', theme.surface2);
          setBillStyle(payControl, 'background-image', 'none');
          setBillStyle(payControl, 'border', `1px solid ${theme.border}`);
          setBillStyle(payControl, 'border-radius', '999px');
          setBillStyle(payControl, 'box-shadow', 'none');
          for (const label of payControl.querySelectorAll('.FOBRw-anl')) {
            setBillStyle(label, 'color', theme.text);
            setBillStyle(label, '-webkit-text-fill-color', theme.text);
          }
        }

        const summary = card.closest('.eJPjde');
        const feedback = summary && summary.nextElementSibling;
        if (feedback && feedback.matches('.CHBOjb')) {
          setBillStyle(feedback, 'opacity', '1');
          for (const el of [feedback, ...feedback.querySelectorAll('.lnBNA, .lnBNA *, .kxBKPc, .kxBKPc *')]) {
            if (el.matches('svg, path')) continue;
            setBillStyle(el, 'color', '#FFFFFF');
            setBillStyle(el, '-webkit-text-fill-color', '#FFFFFF');
            setBillStyle(el, 'opacity', '1');
            setBillStyle(el, 'filter', 'none');
          }
        }
      }
    }
  }

  function clearHelperAttrs() {
    clearBillStyleOverrides();
    for (const el of taggedHelperNodes) {
      el.removeAttribute('data-gmd-active-pill');
      el.removeAttribute('data-gmd-surface-pill');
      el.removeAttribute('data-gmd-dark-popup');
      el.removeAttribute('data-gmd-dark-surface');
      el.removeAttribute('data-gmd-readable-text');
      el.removeAttribute('data-gmd-readable-muted');
      el.removeAttribute('data-gmd-attachment-before');
      el.removeAttribute('data-gmd-attachment-after');
      el.removeAttribute('data-gmd-calendar-pill');
      el.removeAttribute('data-gmd-security-code');
      el.removeAttribute('data-gmd-summary-region');
      el.removeAttribute('data-gmd-scan-info-icon');
      el.removeAttribute('data-gmd-scan-info-mask');
      el.removeAttribute('data-gmd-scan-info-mask-before');
      el.removeAttribute('data-gmd-scan-info-mask-after');
    }
    taggedHelperNodes.clear();
  }

  function syncActiveRailPills(root) {
    const scope = root.closest && root.closest('.aqn, .aeN, [role="navigation"]')
      ? root.closest('.aqn, .aeN, [role="navigation"]')
      : document;
    const railItems = scope.querySelectorAll('.aqn *, .aAw *, .aeO *, .Xa *, [role="navigation"] *');
    for (const el of railItems) {
      if (el.nodeType !== 1 || el.closest('.L3, .TO, .aim, .a3s, [data-gmd-gemini-pane="true"]')) continue;
      const rect = el.getBoundingClientRect();
      if (rect.width < 20 || rect.width > 96 || rect.height < 18 || rect.height > 52) continue;
      const cs = getComputedStyle(el);
      const bg = parseColor(cs.backgroundColor);
      if (!bg) continue;
      const lum = relativeLuminance(bg);
      if (lum > 0.55 && bg.b > bg.r + 12) {
        tagHelperAttr(el, 'data-gmd-active-pill');
      }
    }
  }

  function detectStatusAndSmartPills(root) {
    // 1. Top-right Active Status Pill in Header
    const header = document.querySelector('header, #gb');
    if (header) {
      const headerButtons = header.querySelectorAll('button, [role="button"]');
      for (const btn of headerButtons) {
        if (btn.closest('form[role="search"], .gb_ve, .gb_ze, .gb_Xe')) continue;
        const text = (btn.textContent || '').trim();
        const aria = (btn.getAttribute('aria-label') || '').toLowerCase();
        const looksLikeStatus =
          /^(active|do not disturb|away|automatic|busy)/i.test(text) ||
          aria.includes('status');
        if (!looksLikeStatus) {
          const cs = getComputedStyle(btn);
          const bg = parseColor(cs.backgroundColor);
          if (!bg || relativeLuminance(bg) < 0.72 || parseFloat(cs.borderRadius) < 10) continue;
          const rect = btn.getBoundingClientRect();
          if (rect.width <= 48 && Math.abs(rect.width - rect.height) < 6) continue;
        }
        tagHelperAttr(btn, 'data-gmd-surface-pill');
        if (btn.parentElement && btn.parentElement !== header) {
          const pcs = getComputedStyle(btn.parentElement);
          const pbg = parseColor(pcs.backgroundColor);
          if (pbg && relativeLuminance(pbg) > 0.72) {
            tagHelperAttr(btn.parentElement, 'data-gmd-surface-pill');
          }
        }
      }
    }

    // 2. Smart Action Chips & White Buttons in Reading View (Add to Calendar, etc.)
    const chipScope = root.closest && root.closest('.nH.if, .nH.V8djrc, .ha')
      ? root.closest('.nH.if, .nH.V8djrc, .ha')
      : document;
    const chipBtns = chipScope.querySelectorAll(
      '.nH.if button, .nH.if [role="button"], .nH.V8djrc button, .nH.V8djrc [role="button"], .ha button, .ha [role="button"]'
    );
    for (const btn of chipBtns) {
      if (btn.closest('.a3s, .ii.gt, .M9, .AD, .nH.Hd, .dw, [data-gmd-gemini-pane="true"]')) continue;
      const chipLabel = `${btn.getAttribute('aria-label') || ''} ${btn.textContent || ''}`;
      if (/add to calendar/i.test(chipLabel)) {
        tagHelperAttr(btn, 'data-gmd-calendar-pill');
      }
      const cs = getComputedStyle(btn);
      const bg = parseColor(cs.backgroundColor);
      if (bg && relativeLuminance(bg) > 0.62) {
        tagHelperAttr(btn, 'data-gmd-surface-pill');
      }
    }

    // 3. Eliminate any stray white container/border around the bottom Reply/Forward bar
    const threadArea = document.querySelectorAll('.nH.if div, .iY div, .gA.gt, .amn, .hi, .hx');
    for (const box of threadArea) {
      if (box.isContentEditable || box.closest('[contenteditable="true"], .a3s, .ii.gt, .M9, .AD, .nH.Hd, .dw, [data-gmd-gemini-pane="true"], .ar, .at, .aYr, .av, .hN, .hO')) {
        continue;
      }
      if (box.matches('button, [role="button"], [data-gmd-surface-pill="true"], .aoO, .hG, .J-Z, .GQ, .vN, .afV')) continue;
      if (box.closest('.aoO, .hG, .J-Z, .GQ, .vN, .afV')) continue;
      const cs = getComputedStyle(box);
      const bg = parseColor(cs.backgroundColor);
      const border = parseColor(cs.borderTopColor) || parseColor(cs.borderBottomColor);
      if (
        (bg && relativeLuminance(bg) > 0.72) ||
        (border && relativeLuminance(border) > 0.75)
      ) {
        tagHelperAttr(box, 'data-gmd-dark-surface');
      }
    }

    // Darken pale attachment surfaces, but never flatten icons or previews.
    // Gmail uses image/mask-backed pseudo-elements for its PDF badge and the
    // information icon beside "Scanned by Gmail"; preserve those native assets.
    const attachmentRoots = root.querySelectorAll('.hq, .aZo, .aQy, .aZp, .aQA');
    const seenAttachmentNodes = new Set();
    const attachmentVisualSelector = 'img, video, canvas, svg, [role="img"]';

    for (const attachmentRoot of attachmentRoots) {
      for (const el of [attachmentRoot, ...attachmentRoot.querySelectorAll('*')]) {
        if (seenAttachmentNodes.has(el)) continue;
        seenAttachmentNodes.add(el);

        if (el.matches(attachmentVisualSelector) || el.querySelector(attachmentVisualSelector)) continue;

        const style = getComputedStyle(el);
        if (
          style.backgroundImage !== 'none' ||
          style.maskImage !== 'none' ||
          style.webkitMaskImage !== 'none'
        ) continue;

        const rect = el.getBoundingClientRect();
        if (rect.width < 8 || rect.height < 8) continue;

        // Small blocks are commonly file-type badges and toolbar icons, not
        // background surfaces. Keep their original light-mode artwork intact.
        if (rect.width <= 36 && rect.height <= 36) continue;

        const bg = parseColor(style.backgroundColor);
        if (bg && relativeLuminance(bg) > 0.78) {
          tagHelperAttr(el, 'data-gmd-dark-surface');
        }
      }
    }

    const scanLabels = Array.from(root.querySelectorAll('*')).filter(
      (el) => el.children.length === 0 && (el.textContent || '').trim() === 'Scanned by Gmail'
    );
    for (const label of scanLabels) {
      const labelRect = label.getBoundingClientRect();

      // Find the small information icon immediately following the scan label.
      // Gmail may render this as an inline SVG, image, mask, or pseudo-element.
      let bestIcon = null;
      let bestScore = Infinity;
      let scope = label.parentElement;

      for (let depth = 0; depth < 4 && scope; depth += 1, scope = scope.parentElement) {
        const candidates = scope.querySelectorAll(
          'svg, img, [role="img"], span, i, div'
        );

        for (const el of candidates) {
          if (el === label || label.contains(el) || el.contains(label)) continue;

          const rect = el.getBoundingClientRect();
          if (
            rect.width < 10 || rect.width > 28 ||
            rect.height < 10 || rect.height > 28
          ) continue;

          const verticalOffset = Math.abs(
            (rect.top + rect.bottom) / 2 - (labelRect.top + labelRect.bottom) / 2
          );
          const horizontalGap = rect.left - labelRect.right;
          if (verticalOffset > 9 || horizontalGap < -2 || horizontalGap > 24) continue;

          const style = getComputedStyle(el);
          const before = getComputedStyle(el, '::before');
          const after = getComputedStyle(el, '::after');
          const hasIconAsset =
            el.matches('svg, img, [role="img"]') ||
            (style.backgroundImage !== 'none') ||
            (style.maskImage !== 'none') ||
            (style.webkitMaskImage !== 'none') ||
            before.backgroundImage !== 'none' ||
            before.maskImage !== 'none' ||
            before.webkitMaskImage !== 'none' ||
            after.backgroundImage !== 'none' ||
            after.maskImage !== 'none' ||
            after.webkitMaskImage !== 'none';

          if (!hasIconAsset) continue;

          const typeBonus = el.matches('svg, img, [role="img"]') ? 0 : 4;
          const score = Math.max(0, horizontalGap) + verticalOffset * 2 + typeBonus;
          if (score < bestScore) {
            bestScore = score;
            bestIcon = el;
          }
        }
      }

      if (bestIcon) {
        tagHelperAttr(bestIcon, 'data-gmd-scan-info-icon');
        const iconStyle = getComputedStyle(bestIcon);
        if (iconStyle.maskImage !== 'none' || iconStyle.webkitMaskImage !== 'none') {
          tagHelperAttr(bestIcon, 'data-gmd-scan-info-mask');
        }
        const beforeStyle = getComputedStyle(bestIcon, '::before');
        if (beforeStyle.maskImage !== 'none' || beforeStyle.webkitMaskImage !== 'none') {
          tagHelperAttr(bestIcon, 'data-gmd-scan-info-mask-before');
        }
        const afterStyle = getComputedStyle(bestIcon, '::after');
        if (afterStyle.maskImage !== 'none' || afterStyle.webkitMaskImage !== 'none') {
          tagHelperAttr(bestIcon, 'data-gmd-scan-info-mask-after');
        }
      }

      // Retain the normal surface treatment for genuinely pale attachment
      // containers, but don't flatten the tiny information icon into a square.
      let branch = label;
      for (let depth = 0; depth < 4 && branch; depth += 1, branch = branch.parentElement) {
        let peer = branch.nextElementSibling;
        while (peer) {
          const nearbyNodes = [peer, ...peer.querySelectorAll('*')];
          for (const el of nearbyNodes) {
            if (el.matches('[data-gmd-scan-info-icon="true"]') ||
                el.closest('[data-gmd-scan-info-icon="true"]')) continue;
            if (el.matches(attachmentVisualSelector) || el.querySelector(attachmentVisualSelector)) continue;

            const rect = el.getBoundingClientRect();
            if (rect.width < 8 || rect.width > 32 || rect.height < 8 || rect.height > 32) continue;

            const style = getComputedStyle(el);
            if (
              style.backgroundImage === 'none' &&
              style.maskImage === 'none' &&
              style.webkitMaskImage === 'none'
            ) {
              const bg = parseColor(style.backgroundColor);
              if (bg && relativeLuminance(bg) > 0.78) {
                tagHelperAttr(el, 'data-gmd-dark-surface');
              }
            }

            for (const pseudo of ['before', 'after']) {
              const pseudoStyle = getComputedStyle(el, `::${pseudo}`);
              if (
                pseudoStyle.backgroundImage !== 'none' ||
                pseudoStyle.maskImage !== 'none' ||
                pseudoStyle.webkitMaskImage !== 'none' ||
                (pseudoStyle.content && pseudoStyle.content.includes('url('))
              ) continue;

              const pseudoBg = parseColor(pseudoStyle.backgroundColor);
              if (pseudoBg && relativeLuminance(pseudoBg) > 0.78) {
                tagHelperAttr(el, `data-gmd-attachment-${pseudo}`);
              }
            }
          }
          if (/add to drive/i.test(peer.textContent || '')) break;
          peer = peer.nextElementSibling;
        }
      }
    }

    // 4. Fix readability in Gmail-injected Order / Summary cards
    const summaryTextNodes = document.querySelectorAll(
      '.nH.if div, .nH.if span, .nH.if p, .nH.if td, .adn div, .adn span, .h7 div, .h7 span, .nH.qY div, .nH.qY span, .nH.qY p, .nH.qY td'
    );
    const theme = getActiveTheme();
    const surfaceRgb = hexToRgb(theme.surface);
    for (const el of summaryTextNodes) {
      if (el.isContentEditable || el.closest('[contenteditable="true"], .a3s, .ii.gt, .M9, .AD, .nH.Hd, .dw, [data-gmd-gemini-pane="true"], .ar, .at, .aYr, .av, .hN, .hO, .aoO, .hG, [data-gmd-surface-pill="true"]')) {
        continue;
      }
      // Only inspect elements that directly hold text or leaf labels
      const hasDirectText = Array.from(el.childNodes).some(
        (n) => n.nodeType === 3 && n.textContent && n.textContent.trim().length > 0
      );
      if (!hasDirectText) continue;

      const cs = getComputedStyle(el);
      const fg = parseColor(cs.color);
      if (!fg) continue;
      const bg = getEffectiveBgRgb(el, surfaceRgb);
      if (relativeLuminance(bg) < 0.25 && contrastRatio(fg, bg) < 4.5) {
        const hsl = rgbToHsl(fg.r, fg.g, fg.b);
        if (hsl.s < 0.28) {
          tagHelperAttr(el, hsl.l < 0.22 ? 'data-gmd-readable-text' : 'data-gmd-readable-muted');
        }
      }

    }

    // Keep Gmail's security-code card text readable on its dark embedded surface.
    const securityMessages = document.querySelectorAll('.ii.gt, .h7');
    for (const message of securityMessages) {
      const messageText = message.textContent || '';
      if (!/Code Requested/i.test(messageText) || !/Copy code/i.test(messageText)) continue;

      let card = message;
      let shortestTextLength = messageText.length;
      const candidates = message.querySelectorAll('div, section, table');
      for (const candidate of candidates) {
        const text = candidate.textContent || '';
        if (
          text.length < shortestTextLength &&
          /Code Requested/i.test(text) &&
          /Copy code/i.test(text)
        ) {
          card = candidate;
          shortestTextLength = text.length;
        }
      }
      tagHelperAttr(card, 'data-gmd-security-code');
    }
  }

  function detectDynamicPopups() {
    // Catch Wiz / Material floating menus (such as the Active Status dropdown)
    const candidates = document.querySelectorAll(
      'body > div, [role="menu"], [role="listbox"], .JPdR6b, .VfPpkd-xl07Ob-XxIAqe, .XvhY1d'
    );
    for (const el of candidates) {
      if (el.closest('[data-gmd-gemini-pane="true"], .a3s, .ii.gt, .M9, .nH.Hd, .AD, .dw, form[role="search"], .gstl_50, .gssb_e')) continue;
      if (el.querySelector('[data-gmd-gemini-pane="true"], .M9, .nH.Hd, .AD')) continue;

      const cs = getComputedStyle(el);
      if (cs.display === 'none' || cs.visibility === 'hidden') continue;
      if (el.parentElement === document.body) {
        if (cs.position !== 'fixed' && cs.position !== 'absolute') continue;
        const rect = el.getBoundingClientRect();
        if (rect.width < 100 || rect.height < 40 || rect.width > window.innerWidth * 0.85) continue;
        const text = el.textContent || '';
        const isKnownMenu =
          el.getAttribute('role') === 'menu' ||
          el.getAttribute('role') === 'listbox' ||
          /Automatic|Do not disturb|Set as away|Chat notification settings/i.test(text);
        const bg = parseColor(cs.backgroundColor);
        if (!isKnownMenu && (!bg || relativeLuminance(bg) < 0.82)) continue;
        // Skip if it wraps the entire app or Gemini
        if (el.querySelector('.nH.bkK, .aeN') || /Gemini in Workspace/i.test(text)) continue;
      }

      tagHelperAttr(el, 'data-gmd-dark-popup');
      // Also ensure inner light cards inside the popup become dark
      const innerLight = el.querySelectorAll('div, ul, section');
      for (const child of innerLight) {
        if (child.closest('.M9, .nH.Hd, .AD, .dw')) continue;
        const cbg = parseColor(getComputedStyle(child).backgroundColor);
        if (cbg && relativeLuminance(cbg) > 0.75) {
          tagHelperAttr(child, 'data-gmd-dark-popup');
        }
      }
      processUiIconsInRoot(el);
    }
  }

  // -------------------------------------------------------------------------
  // Smart Monochrome UI Icon Detector (Chrome only, never email photos/logos)
  // -------------------------------------------------------------------------
  const SKIP_ICON_SELECTOR = [
    '.a3s',
    '.ii.gt',
    '.M9',
    '.AD',
    '.nH.Hd',
    '.dw',
    '[data-gmd-gemini-pane="true"]',
    '[contenteditable="true"]',
    '.T-KT-Jp',
    '.T-KT-JW',
    '.T-Jo-Jp',
    '[aria-checked="true"]',
    '.ar',
    '.at',
    '.aYr',
    '.gb_Aa',
    '.gb_Ba',
    '.gb_ua',
  ].join(',');

  function isUserLabelElement(el) {
    const navRow = el.closest('.TO, .aim, .TN, .CL');
    if (navRow && navRow.querySelector('a[href*="#label/"], [data-label-name]')) {
      return true;
    }
    if (el.closest('a[href*="#label/"], .ar, .at, .aYr')) return true;
    if (el.matches('[style*="color"], [style*="background"]')) return true;
    return false;
  }

  function shouldSkipIconElement(el) {
    if (!el || el.nodeType !== 1) return true;
    if (el.isContentEditable) return true;
    if (el.closest('[data-gmd-calendar-pill]')) return true;

    // Gmail renders order-summary cards inside the message body, but their
    // small UI icons still need dark-mode tinting.
    const inSummaryCard = Boolean(el.closest('.eJPjde, [data-card-id]'));
    const attachmentRoot = el.closest('.hq, .aZo, .aQy, .aZp, .aQA');

    // Preserve attachment previews and file badges, but let small monochrome
    // UI images and CSS-backed icons (such as the Scanned by Gmail info icon)
    // reach the icon detector. Red PDF artwork is protected by avoiding the
    // generic "all gstatic assets are dark icons" heuristic in attachment areas.
    if (attachmentRoot) {
      const rect = el.getBoundingClientRect();
      if (
        el.matches('video, canvas') ||
        (el.matches('img') && (rect.width > 40 || rect.height > 40))
      ) {
        return true;
      }
    }

    // The regular message-body exclusion must not suppress these two
    // explicitly supported Gmail UI regions.
    if (!inSummaryCard && !attachmentRoot && el.closest(SKIP_ICON_SELECTOR)) return true;

    // Keep user-colored label tag icons (Receipts, Reference, Statements, etc.) in color
    if (el.closest('.aeN') && isUserLabelElement(el)) {
      return true;
    }

    // Keep colored companion icons untouched, while allowing only the plus and rail toggle.
    const rightRail = el.closest('.bAw');
    if (rightRail) {
      const railButton = el.closest('.aT5-aOt-I');
      const label = railButton
        ? (railButton.getAttribute('aria-label') || railButton.getAttribute('data-tooltip') || '').toLowerCase()
        : '';
      const isAddOnsButton = label === 'get add-ons';
      const isRailToggle = /(?:hide|show|collapse|expand).*side panel|side panel.*(?:hide|show|collapse|expand)/.test(label);
      if (!isAddOnsButton && !isRailToggle) return true;
    }

    // Preserve theme thumbnail previews in Quick Settings
    if (el.tagName === 'IMG' && el.closest('.IU')) {
      const r = el.getBoundingClientRect();
      if (r.width > 36 || r.height > 36) return true;
    }
    return false;
  }

  function processInlineSvg(svg) {
    if (shouldSkipIconElement(svg)) {
      return;
    }

    const shapes = svg.querySelectorAll('path, circle, rect, polygon, line, polyline, ellipse');
    if (!shapes.length) return;

    const distinctColors = new Set();
    let hasBrightChromatic = false;
    const toFill = [];
    const toStroke = [];

    const checkPaint = (el, prop) => {
      const val = getComputedStyle(el)[prop];
      if (!val || val === 'none' || val === 'transparent') return null;
      const rgb = parseColor(val);
      if (!rgb) return null;
      const lum = relativeLuminance(rgb);
      const spread = Math.max(rgb.r, rgb.g, rgb.b) - Math.min(rgb.r, rgb.g, rgb.b);
      distinctColors.add(`${Math.round(rgb.r / 16)},${Math.round(rgb.g / 16)},${Math.round(rgb.b / 16)}`);
      if (spread > 28 && lum >= 0.22) {
        hasBrightChromatic = true;
        return null;
      }
      if (lum < 0.48) {
        return rgb;
      }
      return null;
    };

    for (const shape of shapes) {
      const fillDark = checkPaint(shape, 'fill');
      const strokeDark = checkPaint(shape, 'stroke');
      if (hasBrightChromatic || distinctColors.size > 2) return;
      if (fillDark) toFill.push(shape);
      if (strokeDark) toStroke.push(shape);
    }

    if (toFill.length === 0 && toStroke.length === 0) return;

    svg.setAttribute('data-gmd-svg-tint', 'true');
    modifiedIconAttrs.add(svg);

    for (const s of toFill) {
      s.setAttribute('data-gmd-svg-fill', 'true');
      modifiedSvgShapes.add(s);
    }
    for (const s of toStroke) {
      s.setAttribute('data-gmd-svg-stroke', 'true');
      modifiedSvgShapes.add(s);
    }
  }

  function looksLikeDarkMonochromeAsset(cssUrl, inKnownChromeIconZone) {
    if (!cssUrl || cssUrl === 'none' || !cssUrl.includes('url(')) return false;
    if (
      /_black_/i.test(cssUrl) ||
      /_gm_grey/i.test(cssUrl) ||
      /grey600/i.test(cssUrl) ||
      /darkgrey/i.test(cssUrl) ||
      /%23(000|1f1f1f|202124|3c4043|444746|5f6368|041e49)/i.test(cssUrl) ||
      /#(000|1f1f1f|202124|3c4043|444746|5f6368|041e49)\b/i.test(cssUrl)
    ) {
      return true;
    }
    if (
      inKnownChromeIconZone &&
      (/gstatic\.com/i.test(cssUrl) || /data:image\/svg\+xml/i.test(cssUrl)) &&
      !/_white_/i.test(cssUrl) &&
      !/star_lit|superstars/i.test(cssUrl)
    ) {
      return true;
    }
    return false;
  }

  function hasDarkMaskIcon(cs) {
    const mask = cs.maskImage || cs.webkitMaskImage;
    if (!mask || mask === 'none' || !mask.includes('url(')) return false;
    const bg = parseColor(cs.backgroundColor);
    return Boolean(bg && relativeLuminance(bg) < 0.48);
  }

  function processUiIconsInRoot(root) {
    if (!root || root.nodeType !== 1) return;
    if (root.closest && root.closest('[data-gmd-gemini-pane="true"]')) return;

    // 1. Inline SVGs (UI chrome + eligible dark email SVGs)
    const svgs = root.matches && root.matches('svg') ? [root] : Array.from(root.querySelectorAll('svg'));
    for (const svg of svgs) {
      processInlineSvg(svg);
    }

    const inMessageBody = root.closest && root.closest('.a3s, .ii.gt');
    const inSupportedMessageUi = root.closest &&
      root.closest('.eJPjde, [data-card-id], .hq, .aZo, .aQy, .aZp, .aQA');
    if (inMessageBody && !inSupportedMessageUi) return;

    // 2. Monochrome <img> UI icons
    const imgs = root.matches && root.matches('img') ? [root] : Array.from(root.querySelectorAll('img'));
    for (const img of imgs) {
      if (shouldSkipIconElement(img)) continue;
      const src = img.getAttribute('src') || '';
      if (!src || src.includes('logo_gmail_lockup') || src.includes('googleusercontent.com')) continue;
      const rect = img.getBoundingClientRect();
      if (rect.width > 40 || rect.height > 40) continue;
      const inAttachmentArea = Boolean(img.closest('.hq, .aZo, .aQy, .aZp, .aQA'));
      const inIconZone = Boolean(
        img.closest('header, form[role="search"], .aeN, .aqn, .G-atb, .gstl_50, .gssb_e, .IU, .gH, .ha, .amn, .nH.qY, tr.zA, .eJPjde, [data-card-id], .hq, .aZo, .aQy, .aZp, .aQA, [data-gmd-dark-popup="true"], [data-gmd-surface-pill="true"]')
      );
      if (looksLikeDarkMonochromeAsset(`url(${src})`, inIconZone && !inAttachmentArea)) {
        img.setAttribute('data-gmd-invert', 'true');
        modifiedIconAttrs.add(img);
      }
    }

    // 3. CSS background-image, mask-image & ::before/::after url() icons across all chrome regions
    const zoneSelector = [
      'header',
      'form[role="search"]',
      'nav',
      '[role="navigation"]',
      '#loading',
      '.aeN',
      '.aqn',
      '.aAw',
      '.aeO',
      '.G-atb',
      '.aeH',
      'tr.zA',
      'tr.zA .bqY',
      '.ha',
      // Gmail order / smart-summary cards use masked icons outside the normal
      // toolbar zones (for example, the payment icon in an order receipt).
      '.eJPjde',
      '[data-card-id]',
      // Attachment metadata controls and scan-status icons; actual preview
      // images are still excluded by the image-specific checks below.
      '.hq',
      '.aZo',
      '.aQy',
      '.aZp',
      '.aQA',
      '.adn',
      '.h7',
      '.gH',
      '.amn',
      '.gstl_50',
      '.gssb_e',
      '[role="listbox"]',
      '[role="option"]',
      '.IU',
      '.nH.qY',
      '.bAw',
      '.J-M',
      '[data-gmd-dark-popup="true"]',
      '[data-gmd-surface-pill="true"]',
    ].join(',');

    const containers = [];
    if (root.matches && root.matches(zoneSelector)) containers.push(root);
    containers.push(...root.querySelectorAll(zoneSelector));
    const inboxRow = root.closest && root.closest('tr.zA');
    if (inboxRow && !containers.includes(inboxRow)) containers.push(inboxRow);

    const seen = new Set();
    for (const container of containers) {
      const nodes = [container, ...container.querySelectorAll('*')];
      for (const el of nodes) {
        if (seen.has(el)) continue;
        seen.add(el);
        if (shouldSkipIconElement(el)) continue;
        if (el.closest('.L3')) continue;

        const rect = el.getBoundingClientRect();
        const isSmall = rect.width <= 48 && rect.height <= 48;

        const cs = getComputedStyle(el);
        const inAttachmentArea = Boolean(el.closest('.hq, .aZo, .aQy, .aZp, .aQA'));
        const isScanInfoIcon = Boolean(el.closest('[data-gmd-scan-info-icon="true"]'));
        const useGenericIconHeuristic = !inAttachmentArea || isScanInfoIcon;
        if (isSmall && (
          hasDarkMaskIcon(cs) ||
          looksLikeDarkMonochromeAsset(cs.backgroundImage, useGenericIconHeuristic)
        )) {
          el.setAttribute('data-gmd-invert', 'true');
          modifiedIconAttrs.add(el);
        }

        const csBefore = getComputedStyle(el, '::before');
        if (
          hasDarkMaskIcon(csBefore) ||
          looksLikeDarkMonochromeAsset(csBefore.backgroundImage, useGenericIconHeuristic) ||
          (csBefore.content && csBefore.content.includes('url(') && looksLikeDarkMonochromeAsset(csBefore.content, useGenericIconHeuristic))
        ) {
          el.setAttribute('data-gmd-invert-before', 'true');
          modifiedIconAttrs.add(el);
        }

        const csAfter = getComputedStyle(el, '::after');
        if (
          hasDarkMaskIcon(csAfter) ||
          looksLikeDarkMonochromeAsset(csAfter.backgroundImage, useGenericIconHeuristic) ||
          (csAfter.content && csAfter.content.includes('url(') && looksLikeDarkMonochromeAsset(csAfter.content, useGenericIconHeuristic))
        ) {
          el.setAttribute('data-gmd-invert-after', 'true');
          modifiedIconAttrs.add(el);
        }
      }
    }
  }

  function clearAllIconAttrs() {
    for (const el of modifiedIconAttrs) {
      el.removeAttribute('data-gmd-invert');
      el.removeAttribute('data-gmd-invert-before');
      el.removeAttribute('data-gmd-invert-after');
      el.removeAttribute('data-gmd-svg-tint');
    }
    modifiedIconAttrs.clear();
    for (const shape of modifiedSvgShapes) {
      shape.removeAttribute('data-gmd-svg-fill');
      shape.removeAttribute('data-gmd-svg-stroke');
    }
    modifiedSvgShapes.clear();
  }

  function getEffectiveBgRgb(el, fallbackRgb) {
    let cur = el;
    while (cur && cur.nodeType === 1) {
      const parsed = parseColor(getComputedStyle(cur).backgroundColor);
      if (parsed && parsed.a >= 0.65) {
        return parsed;
      }
      if (cur.classList && cur.classList.contains('ii')) break;
      cur = cur.parentElement;
    }
    return fallbackRgb;
  }

  // -------------------------------------------------------------------------
  // Orchestration & MutationObserver
  // -------------------------------------------------------------------------
  function runFullPass() {
    const isDark = isDarkMode();
    syncGmailLogo(isDark);
    clearHelperAttrs();

    if (!isDark) {
      clearAllIconAttrs();
      if (currentSettings.palette !== 'default' && document.body) {
        syncActiveRailPills(document.body);
      }
      return;
    }

    if (document.body) {
      markGeminiPanes(document.body);
      syncActiveRailPills(document.body);
      detectStatusAndSmartPills(document.body);
      detectDynamicPopups();
      applyBillSummaryTheme(document);
      processUiIconsInRoot(document.body);
    }
  }

  function scheduleFlush() {
    if (rafPending) return;
    rafPending = true;
    requestAnimationFrame(() => {
      rafPending = false;
      if (fullRescanNeeded) {
        fullRescanNeeded = false;
        pendingRoots.clear();
        runFullPass();
        return;
      }

      if (!isDarkMode()) {
        if (currentSettings.palette !== 'default' && document.body) {
          syncActiveRailPills(document.body);
        }
        pendingRoots.clear();
        return;
      }

      syncGmailLogo(true);
      if (document.body) {
        markGeminiPanes(document.body);
        detectStatusAndSmartPills(document.body);
        detectDynamicPopups();
        applyBillSummaryTheme(document);
      }

      for (const root of pendingRoots) {
        if (!root.isConnected) continue;
        syncActiveRailPills(root);
        processUiIconsInRoot(root);
      }
      pendingRoots.clear();
    });
  }

  function applySettings(next) {
    currentSettings = globalThis.gmdNormalizeSettings(next);
    globalThis.gmdApplyRootAttributes(currentSettings);
    try {
      window.localStorage.setItem(globalThis.GMD_CACHE_KEY, JSON.stringify(currentSettings));
    } catch (_) {
      // Ignore storage errors.
    }
    fullRescanNeeded = true;
    scheduleFlush();
  }

  const observer = new MutationObserver((mutations) => {
    if (!isDarkMode() && currentSettings.palette === 'default') return;
    for (const m of mutations) {
      for (const node of m.addedNodes) {
        if (node.nodeType === 1) {
          pendingRoots.add(node);
        }
      }
    }
    if (pendingRoots.size > 0) {
      scheduleFlush();
    }
  });

  if (document.documentElement) {
    observer.observe(document.documentElement, {
      childList: true,
      subtree: true,
    });
  }

  // Re-check dynamic popups/search/quick-settings revealed via style or class changes
  let interactionTimer = null;
  const scheduleInteractionRescan = () => {
    if (!isDarkMode()) {
      if (currentSettings.palette !== 'default' && document.body) {
        syncActiveRailPills(document.body);
      }
      return;
    }
    if (interactionTimer) clearTimeout(interactionTimer);
    interactionTimer = setTimeout(() => {
      interactionTimer = null;
      if (!isDarkMode() || !document.body) return;
      markGeminiPanes(document.body);
      syncActiveRailPills(document.body);
      detectStatusAndSmartPills(document.body);
      detectDynamicPopups();
      const dynamicZones = document.querySelectorAll('form[role="search"], .gstl_50, .gssb_e, [role="listbox"], [role="option"], .IU, [data-gmd-dark-popup="true"], .ha, .adn, .h7, .amn, .nH.if');
      for (const z of dynamicZones) {
        processUiIconsInRoot(z);
      }
    }, 65);
  };

  document.addEventListener('click', scheduleInteractionRescan, true);
  document.addEventListener('input', scheduleInteractionRescan, true);

  if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local) {
    chrome.storage.local.get(globalThis.GMD_DEFAULT_SETTINGS, (stored) => {
      if (chrome.runtime && chrome.runtime.lastError) return;
      applySettings(stored);
    });

    chrome.storage.onChanged.addListener((changes, areaName) => {
      if (areaName !== 'local') return;
      const updated = Object.assign({}, currentSettings);
      let changed = false;
      for (const key of ['mode', 'palette', 'autoSwitch']) {
        if (changes[key]) {
          updated[key] = changes[key].newValue;
          changed = true;
        }
      }
      if (changed) {
        applySettings(updated);
      }
    });
  } else {
    applySettings(currentSettings);
  }

  if (window.matchMedia) {
    const darkMediaQuery = window.matchMedia('(prefers-color-scheme: dark)');
    const onSystemThemeChange = () => {
      if (currentSettings.autoSwitch) {
        applySettings(currentSettings);
      }
    };
    if (darkMediaQuery.addEventListener) {
      darkMediaQuery.addEventListener('change', onSystemThemeChange);
    } else if (darkMediaQuery.addListener) {
      darkMediaQuery.addListener(onSystemThemeChange);
    }
  }
})();
