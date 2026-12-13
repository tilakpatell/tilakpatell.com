// The incursion, the world module: the Doomsday page's masthead on the
// runtime's node renderer, in a box the size of the masthead. The page
// scrolls past it; the runtime steps it only while the box is on screen and
// the tab is showing (useWorld's observer, the runtime's `visible`).
//
// Props: { sep: 0 … 1, the clock's separation (../clock/rules.js); reduced;
// midnight: a count the page bumps to ask for the showing; flash: a ref to
// the element the white-out is drawn on }. The world tells the page
// 'showing' { on, phase } as the showing starts, changes beat and ends.
//
// On arrival the two come together from far apart to the reading, once a
// visit (./rules.js's approachGap); with less motion they stand still at the
// reading, and nothing drifts. The clock is never changed here: the showing
// plays midnight and comes back to the reading under the white.

import { budget } from '../../../lib/device';
import { WORLD_MB } from '../../worlds/worlds';
import { APPROACH, SHOW_LENGTH, approachGap, gapOf, showing } from './rules';

let arrived = false; // once a visit: a second mount of the page lands at the reading
export const forgetArrival = () => {
  arrived = false;
};

export default {
  id: 'incursion',
  shading: 'nodes',
  mb: WORLD_MB['/avengers'],
  label: 'Two Earths meeting in the night sky, as near to each other as the Doomsday clock says.',
  async create(rt, props = {}) {
    const { createIncursion } = await import('./scene');
    const tier = budget().tier ?? 'low';
    const api = createIncursion(rt.gfx.renderer, { post: rt.gfx.post, tier });
    let reduced = Boolean(props.reduced);
    let target = gapOf(props.sep ?? 0);
    let gap = target;
    let flash = props.flash ?? null;
    let asked = props.midnight ?? 0;
    const s = { t: 0, drift: 0, arrival: reduced || arrived ? APPROACH : 0, show: null, pointer: { x: 0, y: 0 }, aim: { x: 0, y: 0 }, held: null, dirty: true };
    arrived = true;

    const onPointer = (e) => {
      if (typeof window === 'undefined') return;
      s.aim.x = (e.clientX / Math.max(1, window.innerWidth)) * 2 - 1;
      s.aim.y = (e.clientY / Math.max(1, window.innerHeight)) * 2 - 1;
    };
    if (typeof window !== 'undefined') window.addEventListener('pointermove', onPointer, { passive: true });

    // the white, then the black, over the masthead (the page's element: its colour written here, each frame)
    const setVeil = (k, black) => {
      const el = flash?.current ?? null;
      if (!el) return;
      el.style.opacity = k > 0.001 ? String(k) : '';
      el.style.background = black > 0.001 ? `rgb(${Math.round(255 * (1 - black))} ${Math.round(246 * (1 - black))} ${Math.round(230 * (1 - black))})` : '';
      // (the page inks its words dark while the veil is white, so they stay readable through it)
      if (k > 0.45 && black < 0.5) el.dataset.veil = 'white';
      else delete el.dataset.veil;
    };
    const beat = (phase) => {
      if (s.show?.phase === phase) return;
      if (s.show) s.show.phase = phase;
      rt.events.emit('showing', { on: phase !== 'done', phase });
    };
    const startShow = () => {
      if (reduced) return;
      s.show = { t: 0, from: gap, phase: null };
      beat('in');
    };

    // what is drawn this frame
    const state = () => {
      if (s.held) return s.held;
      let g = gap;
      let burst = 0;
      let veil = 0;
      let black = 0;
      if (s.arrival < APPROACH) g = approachGap(s.arrival, gap);
      if (s.show) {
        const now = showing(s.show.t, s.show.from);
        g = now.phase === 'back' || now.done ? gap : now.gap;
        burst = now.burst;
        veil = now.veil;
        black = now.black;
      }
      return { gap: g, burst, veil, black, t: s.t, drift: s.drift, pointer: s.pointer };
    };

    const world = {
      api,
      ready: api.ready,
      resize(w, h) {
        api.resize(w, h);
        s.dirty = true;
      },
      step(dt) {
        if (s.held) return;
        const d = Math.min(0.05, dt);
        if (!reduced) {
          s.t += d;
          s.drift += d;
          if (s.arrival < APPROACH) s.arrival += d;
          s.pointer.x += (s.aim.x - s.pointer.x) * Math.min(1, d * 2);
          s.pointer.y += (s.aim.y - s.pointer.y) * Math.min(1, d * 2);
        }
        // a front won while the page is open: eased to, not jumped to
        gap += (target - gap) * Math.min(1, d * 1.2);
        if (s.show) {
          s.show.t += d;
          const now = showing(s.show.t, s.show.from);
          beat(now.phase);
          if (now.done || s.show.t > SHOW_LENGTH + 1) s.show = null;
        }
      },
      draw() {
        const now = state();
        setVeil(now.veil, now.black);
        api.render(now);
        s.dirty = false;
      },
      wants: () => !reduced || s.dirty,
      update(next = {}) {
        target = gapOf(next.sep ?? 0);
        reduced = Boolean(next.reduced);
        if (reduced) gap = target;
        flash = next.flash ?? flash;
        if ((next.midnight ?? 0) !== asked) {
          asked = next.midnight ?? 0;
          startShow();
        }
        s.dirty = true;
      },
      // (the stills' script and the checks: a state drawn and held, or let go with null)
      hold(st) {
        s.held = st ? { gap: gapOf(0), burst: 0, veil: 0, black: 0, t: 0, drift: 0, pointer: { x: 0, y: 0 }, ...st } : null;
        s.dirty = true;
        rt.invalidate?.();
      },
      get showing() {
        return s.show ? s.show.phase : null;
      },
      dispose() {
        if (typeof window !== 'undefined') window.removeEventListener('pointermove', onPointer);
        setVeil(0, 0);
        api.dispose();
        if (import.meta.env?.DEV && typeof window !== 'undefined' && window.__INCURSION__?.world === world) delete window.__INCURSION__;
      },
    };
    if (import.meta.env?.DEV && typeof window !== 'undefined') window.__INCURSION__ = { world, api }; // for the stills' script and the QA
    return world;
  },
};
