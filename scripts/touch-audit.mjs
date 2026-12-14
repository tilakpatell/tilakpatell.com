/* global document, window, getComputedStyle */
// A touch audit of every screen a check photographs, for scripts/materials-check.mjs --audit: on a touch
// context (hasTouch), before each picture, the page as it stands is read for
//   - each target a finger presses (a button, a link, a [role=button], an input, a tappable prompt) seen on
//     the screen: its box, under 44 px either way, and any other target within 8 px of it (crowding);
//   - a target covered at its middle by something else (a panel over it), not one scrolled out of its panel's view;
//   - each key named in what's seen: a <kbd>, or words like “press E”, “H for”, “J to go”, with whether the
//     screen has a touch control beside it (a target in the same block) or none;
//   - a panel (a dialog, the flight menu, the dock's panel) lying over the flight HUD's controls.
// Each screen's findings are appended to <out>/touch-audit.json, keyed by the picture's name. Nothing is
// checked: it's a report for a person to read.
//
// auditTouch(browser, { out, on }) → the browser, with its newContext wrapped when `on` (only touch contexts are read)

import { appendFileSync, writeFileSync } from 'node:fs';
import { basename, join } from 'node:path';

const read = () => {
  const seen = (el) => {
    const r = el.getBoundingClientRect();
    if (!(r.width > 0 && r.height > 0)) return null;
    if (r.right <= 0 || r.bottom <= 0 || r.left >= window.innerWidth || r.top >= window.innerHeight) return null;
    const cs = getComputedStyle(el);
    if (cs.visibility !== 'visible' || cs.display === 'none' || Number(cs.opacity) < 0.05) return null;
    for (let p = el.parentElement; p; p = p.parentElement) if (Number(getComputedStyle(p).opacity) < 0.05) return null;
    return r;
  };
  const label = (el) => `${el.tagName.toLowerCase()}${el.className && typeof el.className === 'string' ? `.${el.className.trim().split(/\s+/).slice(0, 2).join('.')}` : ''} “${(el.getAttribute('aria-label') || el.innerText || el.value || '').replace(/\s+/g, ' ').trim().slice(0, 40)}”`;
  const targets = [...document.querySelectorAll('button, a[href], [role="button"], input:not([type="hidden"]), select, .universe-prompt[data-key="E"]')]
    .map((el) => ({ el, r: seen(el) }))
    .filter((t) => t.r && !t.el.disabled);
  const box = (r) => [Math.round(r.left), Math.round(r.top), Math.round(r.width), Math.round(r.height)];
  const gap = (a, b) => Math.max(0, Math.max(a.left, b.left) - Math.min(a.right, b.right), Math.max(a.top, b.top) - Math.min(a.bottom, b.bottom));
  const inside = (a, b) => a !== b && (a.contains(b) || b.contains(a));
  const small = [];
  const covered = [];
  for (const t of targets) {
    const near = targets.filter((o) => o !== t && !inside(o.el, t.el) && gap(t.r, o.r) < 8).map((o) => label(o.el));
    if (t.r.width < 44 || t.r.height < 44) small.push({ what: label(t.el), box: box(t.r), near });
    const cx = Math.min(window.innerWidth - 1, Math.max(0, (t.r.left + t.r.right) / 2));
    const cy = Math.min(window.innerHeight - 1, Math.max(0, (t.r.top + t.r.bottom) / 2));
    // (a target scrolled out of its panel's view isn't covered: it's off its panel, a scroll away)
    let clipped = false;
    for (let p = t.el.parentElement; p && !clipped; p = p.parentElement) {
      const cs = getComputedStyle(p);
      if (!/(auto|scroll|hidden|clip)/.test(cs.overflow + cs.overflowX + cs.overflowY)) continue;
      const pr = p.getBoundingClientRect();
      clipped = cx < pr.left || cx > pr.right || cy < pr.top || cy > pr.bottom;
    }
    const top = clipped ? null : document.elementFromPoint(cx, cy);
    if (top && top !== t.el && !t.el.contains(top) && !top.contains(t.el)) covered.push({ what: label(t.el), box: box(t.r), under: label(top) });
  }
  // keys named in what's seen
  const KEY = /\b(?:press|hold|tap)\s+([A-Z0-9↑↓←→]|Esc|Enter|Space|Shift|Tab)\b|(?:^|[\s·(])([A-Z]|[0-9]|↑)\s+(?:to|for)\s+\w/;
  const keys = [];
  const blockOf = (el) => el.closest('section, article, li, [role="dialog"], .fm-good, .universe-prompt, p, div') ?? el.parentElement;
  const said = new Set();
  const walk = document.createTreeWalker(document.body, 4 /* text */);
  for (let n = walk.nextNode(); n; n = walk.nextNode()) {
    const el = n.parentElement;
    if (!el || !seen(el)) continue;
    const text = el.innerText?.replace(/\s+/g, ' ').trim() ?? '';
    const kbd = el.closest('kbd');
    if (!(kbd || KEY.test(text)) || said.has(el)) continue;
    said.add(el);
    const block = blockOf(el);
    const control = targets.some((t) => block?.contains(t.el) || t.el.contains(el));
    keys.push({ text: text.slice(0, 90), kbd: Boolean(kbd), control, where: label(block ?? el) });
  }
  // panels lying over the flight HUD's controls
  const panels = [...document.querySelectorAll('[role="dialog"], .flight-menu, .fm, .universe-place, .place-dialog, .navmap')].map((el) => ({ el, r: seen(el) })).filter((p) => p.r);
  const hud = [...document.querySelectorAll('.universe-hud button, .universe-thumbs button, .universe-jump, .universe-cargo, .survey-scan, .fc-speed, .hud-power')].map((el) => ({ el, r: seen(el) })).filter((h) => h.r);
  const over = [];
  for (const p of panels) for (const h of hud) if (!p.el.contains(h.el) && p.r.left < h.r.right && p.r.right > h.r.left && p.r.top < h.r.bottom && p.r.bottom > h.r.top) over.push({ panel: label(p.el), hud: label(h.el), box: box(h.r) });
  return { size: [window.innerWidth, window.innerHeight], small, covered, keys, over };
};

export function auditTouch(browser, { out, on = true }) {
  if (!on) return browser;
  const file = join(out, 'touch-audit.json');
  writeFileSync(file, '');
  const make = browser.newContext.bind(browser);
  browser.newContext = async (opts = {}) => {
    const ctx = await make(opts);
    if (!opts.hasTouch) return ctx;
    const open = ctx.newPage.bind(ctx);
    ctx.newPage = async (...a) => {
      const page = await open(...a);
      const shoot = page.screenshot.bind(page);
      page.screenshot = async (o = {}) => {
        const found = await page.evaluate(read).catch((e) => ({ error: String(e).slice(0, 200) }));
        appendFileSync(file, `${JSON.stringify({ shot: basename(o.path ?? 'unnamed', '.png'), ...found })}\n`);
        return shoot(o);
      };
      return page;
    };
    return ctx;
  };
  return browser;
}
