// The planet power's tile (the third in the power bar, `[data-slot="planet"]`,
// PowerBar.jsx's): its ring, the uses it has or the clock to the next, and
// its word, written only when what it shows has changed. play.js calls it
// every frame with arms.js's view.
//
//   createPlanetTile() → { place(root, on, view, { act, denied, now, aim }) }
//   view: arms.js's armsView(), or null; act: how far through the act (0…1), while one is on;
//   aim: a world is under the nose and in range. The tile is marked data-aim while it is, or a power is
//   on: a touch screen's quiet thumbs show it then, out of a fight (thumbs.css)
//   denied: { why, until (performance.now() ms) } | null
//   PLANET_WHY: a refusal's word, by its why

import { clockWords } from './arms';

const PHASE_WORDS = { ready: 'ready', active: 'on', charging: 'recharging' };
export const PLANET_WHY = { none: 'No world', empty: 'Recharging', active: 'On' };

export function tileText(v, act = 0, no = '') {
  // (the ring: 0 full, 1 empty, as the kit's is; it runs down through an act and fills to the next use)
  const k = v.phase === 'active' ? Math.max(0, Math.min(1, act)) : v.phase === 'charging' ? 1 - v.k : 0;
  const small = v.phase === 'charging' ? clockWords(v.left) : v.max > 1 ? `×${v.uses}` : '';
  const words = no || (v.phase === 'active' ? 'On' : v.phase === 'charging' ? clockWords(v.left) : v.max > 1 ? `Ready ×${v.uses}` : 'Ready');
  return { k: Math.round(k * 50) / 50, small, words };
}

export function createPlanetTile() {
  let bar = { root: null };
  return {
    place(root, on, v, { act = 0, denied = null, now = performance.now(), aim = false } = {}) {
      if (root !== bar.root) {
        const el = root?.querySelector('[data-slot="planet"]') ?? null;
        bar = { root, el, small: el?.querySelector('small') ?? null, state: el?.querySelector('.hud-power-state') ?? null, sig: '', phase: null, aim: false };
      }
      const el = bar.el;
      if (!el) return;
      const aimed = Boolean(on && v && (aim || v.phase === 'active'));
      if (aimed !== bar.aim) {
        bar.aim = aimed;
        el.toggleAttribute('data-aim', aimed);
      }
      if (!on || !v) return;
      const no = denied && now < denied.until ? (PLANET_WHY[denied.why] ?? '') : '';
      const t = tileText(v, act, no);
      const sig = `${v.phase}|${t.k}|${t.small}|${t.words}`;
      if (sig === bar.sig) return;
      bar.sig = sig;
      el.style.setProperty('--k', String(t.k));
      if (bar.small) bar.small.textContent = t.small;
      if (bar.state) bar.state.textContent = t.words;
      el.toggleAttribute('data-denied', Boolean(no));
      if (v.phase !== bar.phase) {
        bar.phase = v.phase;
        el.dataset.phase = v.phase;
        el.setAttribute('aria-label', `${v.name} (B): ${PHASE_WORDS[v.phase]}`);
      }
    },
  };
}
