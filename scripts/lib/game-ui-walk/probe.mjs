/* global window, document, getComputedStyle */
// The walk's in-page probe: what the page reports, handed to page.evaluate as is (each function stands alone). It
// measures and judges nothing: rules.mjs judges.
//
//   controlsIn(sel) → [{ id, words, tag, role, native, tabbable, pad, disabled, box, aim, back }]
//       every control under `sel` (a button, a link, a field, a tab, a switch, a slider, a row with a tabindex),
//       each marked with data-walk so it is known again; `pad`: the controller's walk counts it (PadNavigation.jsx's
//       own filter); `tabbable`: Tab reaches it; boxes are the page's, with a scrolled body's scroll put back in
//   focused(sel) → { id, words, inside, ring } the focus now, whether it is under `sel`, and the pad's ring is on
//   capsIn(sel) → [{ text, where }] every key cap shown under `sel` (kbd, .hud-cap, .kbd), with the nearest named thing
//   menuNow() → { open, tab, page, scroll, focus, ready, loading } the pause menu as it stands
export function controlsIn(sel) {
  const root = sel ? document.querySelector(sel) : document;
  if (!root) return [];
  const SEL = 'a[href], button, input, select, textarea, summary, [tabindex], [contenteditable]';
  const scroller = (el) => {
    for (let p = el.parentElement; p && p !== document.body; p = p.parentElement) {
      const s = getComputedStyle(p);
      if (/(auto|scroll)/.test(s.overflowY) && p.scrollHeight > p.clientHeight) return p;
    }
    return null;
  };
  let n = window.__walkN ?? 0;
  const out = [];
  for (const el of root.querySelectorAll(SEL)) {
    if (!el.getClientRects().length || el.closest('[inert], [aria-hidden="true"]')) continue;
    const s = getComputedStyle(el);
    if (s.visibility === 'hidden' || s.display === 'none') continue;
    if (!el.dataset.walk) el.dataset.walk = String(++n);
    const r = el.getBoundingClientRect();
    const sc = scroller(el);
    const dy = sc ? sc.scrollTop : 0;
    const role = el.getAttribute('role');
    const padOk = !el.disabled && !(el.tabIndex < 0 && !(el.isContentEditable && !el.hasAttribute('tabindex')) && role !== 'tab' && !el.matches('.hud-screen-cell'));
    const label = el.getAttribute('aria-label') || el.textContent || el.getAttribute('title') || el.getAttribute('placeholder') || el.tagName.toLowerCase();
    out.push({
      id: el.dataset.walk,
      words: label.replace(/\s+/g, ' ').trim().slice(0, 48),
      tag: el.tagName.toLowerCase(),
      role,
      type: el.getAttribute('type'),
      native: el.matches('button, a[href], summary, input, select, textarea'),
      tabbable: el.tabIndex >= 0 && !el.disabled,
      pad: padOk,
      disabled: Boolean(el.disabled),
      aim: el.hasAttribute('data-pad-aim'),
      back: el.hasAttribute('data-pad-back'),
      box: { left: r.left, top: r.top + dy, right: r.right, bottom: r.bottom + dy, width: r.width, height: r.height },
      view: { left: r.left, top: r.top, right: r.right, bottom: r.bottom, width: r.width, height: r.height },
    });
  }
  window.__walkN = n;
  return out;
}

export function focused(sel) {
  const el = document.activeElement;
  const root = sel ? document.querySelector(sel) : null;
  if (!el || el === document.body) return { id: null, words: '(the page)', inside: false, ring: false };
  if (!el.dataset.walk) el.dataset.walk = String((window.__walkN = (window.__walkN ?? 0) + 1));
  const label = el.getAttribute('aria-label') || el.textContent || el.getAttribute('title') || el.tagName.toLowerCase();
  const s = getComputedStyle(el);
  return { id: el.dataset.walk, words: label.replace(/\s+/g, ' ').trim().slice(0, 48), inside: Boolean(root?.contains(el)), ring: s.outlineStyle !== 'none' && parseFloat(s.outlineWidth) > 0 };
}

export function capsIn(sel) {
  const root = sel ? document.querySelector(sel) : document;
  if (!root) return [];
  return [...root.querySelectorAll('kbd, .hud-cap, .kbd')]
    .filter((el) => el.getClientRects().length && getComputedStyle(el).visibility !== 'hidden' && !el.closest('[hidden], [aria-hidden="true"]:not(kbd):not(.hud-cap)'))
    .filter((el) => !el.querySelector('kbd, .hud-cap, .kbd'))
    .map((el) => {
      const near = el.closest('button, [role="dialog"], li, tr, p, section, [class]');
      const where = (near?.getAttribute('aria-label') || near?.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 40);
      return { text: el.textContent.trim(), where };
    });
}

export function menuNow() {
  const dlg = document.querySelector('.hud-pause[role="dialog"]');
  const body = document.querySelector('.hud-pause-body');
  const el = document.activeElement;
  const text = body?.textContent ?? '';
  const loading = /One moment…|Unrolling the chart…|Loading…/.test(text);
  return {
    open: Boolean(dlg),
    tab: dlg?.querySelector('[role="tab"][aria-selected="true"]')?.dataset.tab ?? null,
    page: document.querySelector('.fm-pages-strip [aria-selected="true"]')?.textContent?.trim() ?? null,
    scroll: Math.round(body?.scrollTop ?? 0),
    focus: (el?.getAttribute('aria-label') || el?.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 40),
    ready: Boolean(dlg && body && body.children.length && !loading),
    loading,
  };
}
