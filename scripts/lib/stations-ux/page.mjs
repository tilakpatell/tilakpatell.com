/* global window, document, getComputedStyle, innerWidth, innerHeight */
// What scripts/stations-ux-shots.mjs reads in a station's page beside the shared count: the words and the controls.
// The hold, the plate and the rows the census counts are the shared measure's (scripts/lib/combat-ui/page.mjs's
// install, with the stations' roots: STATION_ROOTS); this is only what a station's audit asks more of, run there by
// page.evaluate(install): every visible run of words over the scene, word for word, with the key caps marked, and
// every control a visitor can press with its box and name.
//
//   STATION_ROOTS: the stations' own roots, for the shared reader to name its rows by
//   install() → window.__sux = { said, controls, focus }
//     said()      → [{ where, text, runs: [{ kbd, text }], box: [x, y, w, h], px }] a visible block of words: its
//                 nearest classed ancestor (`where`), the words, the runs in order with the key caps marked
//     controls(sel?) → [{ name, tag, box, disabled }] every visible button, link and [role=button] (inside sel)
//     focus()     → { name, where } of document.activeElement

export const STATION_ROOTS = ['.universe-panel', '.stall-dialog', '.home-card', '.home-use', '.home-do', '.home-say', '.home-way', '.bay-film', '.universe-prompt', '.universe-out', '.universe-market', '.hangar-panel', '.galaxy-panel'];

export function install() {
  if (window.__sux) return;
  const isScene = (el) => el.tagName === 'CANVAS' && el.width * el.height >= innerWidth * innerHeight * 0.25;
  const scene = () => [...document.querySelectorAll('canvas')].find(isScene);
  const seen = (el) => {
    const r = el.getBoundingClientRect();
    if (r.width < 1 || r.height < 1 || r.right < 0 || r.bottom < 0 || r.left > innerWidth || r.top > innerHeight) return false;
    for (let e = el; e && e !== document.documentElement; e = e.parentElement) {
      const s = getComputedStyle(e);
      if (s.display === 'none' || s.visibility === 'hidden' || Number(s.opacity) < 0.05) return false;
    }
    return true;
  };
  const where = (el) => {
    for (let e = el; e && e !== document.body; e = e.parentElement) if (typeof e.className === 'string' && e.className.trim()) return e.className.trim().split(/\s+/)[0];
    return el.tagName.toLowerCase();
  };
  const box = (r) => [Math.round(r.left), Math.round(r.top), Math.round(r.width), Math.round(r.height)];
  const BLOCK = 'p,h1,h2,h3,h4,li,button,a,label,dt,dd,figcaption,[role=status],[role=alert],[role=button],[role=tab],[role=heading],.hud-prompt,.hud-toast';
  window.__sux = {
    said() {
      const c = scene();
      const out = [];
      const blocks = [...document.body.querySelectorAll(BLOCK)].filter((el) => el !== c && seen(el) && el.innerText?.trim());
      // (a block inside another block is the outer's: one row a thing read)
      for (const el of blocks) {
        if (blocks.some((o) => o !== el && o.contains(el))) continue;
        const runs = [];
        const walk = (n) => {
          if (n.nodeType === 3) {
            if (n.textContent.trim()) runs.push({ kbd: false, text: n.textContent.trim() });
          } else if (n.nodeType === 1 && seen(n)) {
            if (n.tagName === 'KBD' || n.classList.contains('kbd') || n.classList.contains('hud-cap')) runs.push({ kbd: true, text: n.innerText.trim() });
            else n.childNodes.forEach(walk);
          }
        };
        el.childNodes.forEach(walk);
        const r = el.getBoundingClientRect();
        out.push({ where: where(el), text: el.innerText.replace(/\s+/g, ' ').trim(), runs, box: box(r), px: parseFloat(getComputedStyle(el).fontSize) });
      }
      return out;
    },
    controls(sel = null) {
      const root = sel ? document.querySelector(sel) : document.body;
      if (!root) return [];
      return [...root.querySelectorAll('button, a[href], [role=button], [role=tab], input, select')]
        .filter(seen)
        .map((el) => ({ name: (el.getAttribute('aria-label') || el.innerText || el.title || '').replace(/\s+/g, ' ').trim().slice(0, 80), tag: el.tagName.toLowerCase(), where: where(el), box: box(el.getBoundingClientRect()), disabled: el.disabled === true || el.getAttribute('aria-disabled') === 'true' }));
    },
    focus() {
      const el = document.activeElement;
      return el && el !== document.body ? { name: (el.getAttribute('aria-label') || el.innerText || '').replace(/\s+/g, ' ').trim().slice(0, 80), where: where(el), tag: el.tagName.toLowerCase() } : null;
    },
  };
}

// a frame or two let through, as the page's own loop runs them (the scene drawn under a held hand is not)
export const settle = (page, ms = 600) => page.waitForTimeout(ms);
