// The Death Star page's two pictures on the runtime (lane FL2: the engine
// floor's design, §4.3): the hero (./DeathStar3D.js) and the trench run
// (./Trench3D.js), each a view of the runtime's one canvas
// (runtime/views.js), where each used to make a WebGLRenderer, a loop and a
// watchdog of its own. The page mounts the module with useWorld, in a box
// held to the screen (its loop runs while that's on screen); each picture, made by its own
// component as before, asks for the world that's up (`whenUp`), adds its
// view and a tick, and draws through view.draw. 'nodes' (lane FL3): its
// shaders are TSL (./nodes.js: the atmosphere and the stars), its lit
// materials node ones in the house look (lib/three/houseNodes), its post the
// runtime's node chain, so it draws on the node renderer, on WebGPU where
// there is one and on WebGL 2 where there isn't.
//
// world: { views, renderer, tick(fn, { el }) → { start(last), stop(), on,
//   dispose() }, level, stage(s) → off } with the runtime's step, draw,
//   wants, lowerQuality and dispose. A picture's tick returns false to stop.

import { WORLD_MB } from '../worlds/worlds';

// the pictures' steps: the pixel ratio to 1, then no bloom
const MOST = 2;

let up = null;
let refused = null;
const waiting = new Set();

// The world, once it's up (at once if it is); refused when the page says it
// won't come (no 3D, or its mount failed or was lost), so a picture shows
// its drawing (the SVG, the 2D trench). → Promise<world>
export function whenUp() {
  if (up) return Promise.resolve(up);
  if (refused) return Promise.reject(refused);
  return new Promise((resolve, reject) => waiting.add({ resolve, reject }));
}

// The page's word that the world won't come, and that it may again.
export function refuse(why = 'no world') {
  refused = new Error(why);
  for (const w of waiting) w.reject(refused);
  waiting.clear();
}
export function askAgain() {
  refused = null;
}

// (for the tests: nothing up, nobody waiting)
export function reset() {
  up = null;
  refused = null;
  waiting.clear();
}

export function makeWorld(rt, { createViews, doc = typeof document !== 'undefined' ? document : null } = {}) {
  const gfx = rt.gfx;
  const views = createViews(gfx);
  const ticks = new Set();
  const stages = new Set();
  let level = 0;
  let disposed = false;
  const dev = typeof import.meta !== 'undefined' && import.meta.env?.DEV;
  // (a hidden tab: every tick's next frame is a first frame, 16 ms, as
  // useFrameLoop's restart was)
  const onVis = () => {
    if (doc?.hidden) for (const t of ticks) t.last = 0;
    else rt.invalidate?.();
  };
  doc?.addEventListener?.('visibilitychange', onVis);

  // The level is the runtime's governor's (lowerQuality), or the pictures'
  // old watchdog's where it says lower: the governor takes a frame over a
  // quarter of a second for a pause and judges none, so where every frame is
  // that slow (High in software) only the watchdog steps. Its rule is theirs:
  // over three seconds of four frames or more, a mean of 36 ms or more (under
  // 28 fps, the site's floor being 30) is a step down; a gap over a second
  // starts the count again.
  let paced = 0;
  let watched = 0;
  const settle = () => {
    const l = Math.max(paced, watched);
    if (l === level) return;
    level = l;
    for (const s of stages) s.setLevel?.(l);
  };
  const perf = { acc: 0, n: 0, last: 0 };
  const watch = (now) => {
    if (now == null) {
      perf.acc = perf.n = perf.last = 0;
      return;
    }
    const gap = perf.last ? now - perf.last : 0;
    perf.last = now;
    if (!gap || gap > 1000) {
      perf.acc = perf.n = 0;
      return;
    }
    perf.acc += gap;
    perf.n += 1;
    if (perf.acc < 3000 || perf.n < 4) return;
    const avg = perf.acc / perf.n;
    perf.acc = perf.n = 0;
    if (avg < 36 || watched >= MOST) return;
    watched += 1;
    settle();
  };

  const world = {
    rt,
    views,
    get renderer() {
      return gfx.renderer;
    },
    get level() {
      return level;
    },
    tick(fn, { el = null } = {}) {
      const t = { fn, el, on: false, last: 0 };
      ticks.add(t);
      return {
        start(last = 0) {
          if (t.on || disposed) return;
          t.on = true;
          t.last = last;
          ticks.delete(t);
          ticks.add(t);
          rt.invalidate?.();
        },
        stop() {
          t.on = false;
          t.last = 0;
        },
        get on() {
          return t.on;
        },
        dispose() {
          t.on = false;
          ticks.delete(t);
        },
      };
    },
    // a picture's quality steps (setLevel) and its loss (lose)
    stage(s) {
      stages.add(s);
      s.setLevel?.(level);
      return () => stages.delete(s);
    },
    resize() {
      views.resize();
    },
    step(dt, input, now) {
      if (disposed) return;
      views.frame();
      const on = [...ticks].filter((x) => x.on);
      watch(on.length ? now : null);
      for (const t of on) {
        if (!t.on || t.last === now) continue;
        const ms = t.last ? Math.min(50, now - t.last) : 16;
        t.last = now;
        if (t.el) views.enter(t.el);
        let more;
        try {
          more = t.fn(ms, now);
        } catch (err) {
          // (one picture's failure is its own: its loop stops, the other draws on)
          if (dev) console.error('[deathstar] a frame failed', err);
          more = false;
        }
        if (more === false) {
          t.on = false;
          t.last = 0;
        }
      }
    },
    draw() {
      if (!disposed) views.flush();
    },
    wants: () => [...ticks].some((t) => t.on),
    lowerQuality(l) {
      paced = l;
      settle();
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      doc?.removeEventListener?.('visibilitychange', onVis);
      if (up === world) up = null;
      const lost = Boolean(gfx?.lost);
      for (const s of [...stages]) {
        if (lost) s.lose?.();
        s.dispose?.();
      }
      stages.clear();
      ticks.clear();
      views.dispose();
    },
  };
  return world;
}

export default {
  id: 'deathstar',
  shading: 'nodes',
  mb: WORLD_MB['/deathstar'],
  label: 'The Death Star: the station and its superlaser over the page, and the trench run below it.',
  // (the sharpest a picture asks for: the trench's 1.75; each view draws at its own inside it)
  ratio: 1.75,
  // (each picture softens itself, as its watchdog did: the canvas keeps its size)
  sharpness: 'own',
  calibrate: false,
  async create(rt) {
    const { createViews } = await import('../../runtime/views');
    const world = makeWorld(rt, { createViews });
    up = world;
    refused = null;
    for (const w of waiting) w.resolve(world);
    waiting.clear();
    return world;
  },
};
