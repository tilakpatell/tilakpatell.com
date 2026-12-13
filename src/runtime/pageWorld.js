// The pages' pictures on the runtime (lane FL2, the page scenes): the
// scenes the portfolio's pages show (the contact page's paper plane, and
// one by one the rest), each a view of the runtime's one canvas
// (./views.js), where each made a WebGLRenderer and a loop of its own
// through lib/three/useScene. One world for them all, mounted by
// <PageWorld /> (./PageWorld.jsx) beside the ambience in App while any
// scene wants it; a scene's hook (./usePageScene.js) waits for it
// (`whenUp`), hands its scene a renderer that is a view of the world's
// (`viewRenderer`) and draws it on a tick of the world's loop.
//
// world: { views, renderer, level, tick(fn, { el }) → { start(), stop(), on,
//   dispose() }, stage(s) → off } with the runtime's step, draw, wants,
//   lowerQuality and dispose. A tick returns false to stop.
// viewRenderer(world, el, opts) → createRenderer's face (lib/three/renderer):
//   { renderer, lost, ratio, size, setSize, setRatio, watch, dispose,
//   draw(), drawnAt, asked }: `renderer` is the world's, its size and ratio the
//   view's; what the scene draws to the screen is kept, and drawn into the
//   view by `draw()` (the scene's own frame left out of the view's, which
//   is drawn again whenever another view drew over it: a frame that moves
//   the animation on can't be).

import * as THREE from 'three';
import { guardOf } from '../lib/three/frameGuard';
import { maxRatio } from '../lib/three/renderer';

let up = null;
let refused = null;
const waiting = new Set();
const wanting = new Set();
let wants = 0;

// The world, once it's up (at once if it is); refused when it won't come
// (its mount failed or was lost, or 3D went off), so the scene falls back
// as it would have. → Promise<world>
export function whenUp() {
  if (up) return Promise.resolve(up);
  if (refused) return Promise.reject(refused);
  return new Promise((resolve, reject) => waiting.add({ resolve, reject }));
}
export function refuse(why = 'no world') {
  refused = new Error(why);
  for (const w of waiting) w.reject(refused);
  waiting.clear();
}
export function askAgain() {
  refused = null;
}

// A scene wanting the world: <PageWorld /> mounts it while any does. → let go
export function want() {
  wants += 1;
  for (const fn of wanting) fn(wants);
  let gone = false;
  return () => {
    if (gone) return;
    gone = true;
    wants -= 1;
    for (const fn of wanting) fn(wants);
  };
}
export const wanted = () => wants;
export function onWanted(fn) {
  wanting.add(fn);
  return () => wanting.delete(fn);
}

// (for the tests: nothing up, nobody waiting or wanting)
export function reset() {
  up = null;
  refused = null;
  waiting.clear();
  wanting.clear();
  wants = 0;
}

export function makeWorld(rt, { createViews, doc = typeof document !== 'undefined' ? document : null } = {}) {
  const gfx = rt.gfx;
  const views = createViews(gfx);
  const ticks = new Set();
  const stages = new Set();
  let level = 0;
  let disposed = false;
  const dev = typeof import.meta !== 'undefined' && import.meta.env?.DEV;
  // (a hidden tab: every tick's next frame is a first frame, 16 ms, as a
  // scene's own loop had it)
  const onVis = () => {
    if (doc?.hidden) for (const t of ticks) t.last = 0;
    else rt.invalidate?.();
  };
  doc?.addEventListener?.('visibilitychange', onVis);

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
        start() {
          if (disposed) return;
          if (!t.on) {
            t.on = true;
            t.last = 0;
          }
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
    // a scene's quality step (setLevel) and its loss (lose)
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
      for (const t of [...ticks]) {
        if (!t.on || t.last === now) continue;
        const ms = t.last ? Math.min(50, now - t.last) : 16;
        t.last = now;
        if (t.el) views.enter(t.el);
        let more;
        try {
          more = t.fn(ms, now);
        } catch (err) {
          // (one scene's failure is its own: its tick stops, the others draw on)
          if (dev) console.error('[pages] a frame failed', err);
          more = false;
        }
        if (more === false) {
          t.on = false;
          t.last = 0;
        }
      }
      // (a scene at rest whose frame the guard held some of back: drawn
      // again as it's readied, as a scene drawing on would have been)
      for (const s of stages) s.again?.();
    },
    draw() {
      if (!disposed) views.flush();
    },
    wants: () => [...ticks].some((t) => t.on) || [...stages].some((s) => s.stale?.()),
    lowerQuality(l) {
      level = l;
      for (const s of stages) s.setLevel?.(l);
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      doc?.removeEventListener?.('visibilitychange', onVis);
      if (up === world) up = null;
      const lost = Boolean(gfx?.lost);
      for (const s of [...stages]) if (lost) s.lose?.();
      stages.clear();
      ticks.clear();
      views.dispose();
    },
  };
  return world;
}

// the steps a scene's own watchdog took its sharpness down by (lib/three/
// renderer's: a quarter at a time, to three quarters)
const STEP_SCALE = [1, 0.75];

export function viewRenderer(world, el, { alpha = true, ratio = 2, toneMapping = THREE.NoToneMapping, exposure = 1, onLost, onSlow } = {}) {
  const real = world.renderer;
  let want = maxRatio(ratio);
  const view = world.views.add(el, { ratio: want, opaque: !alpha });
  // (the view's, from here: what createRenderer set on its own)
  real.outputColorSpace = THREE.SRGBColorSpace;
  real.toneMapping = toneMapping;
  real.toneMappingExposure = exposure;
  real.setClearColor(0x000000, alpha ? 0 : 1);
  const g = guardOf(real); // (the runtime's, if it has one)
  const size = { w: 1, h: 1 };
  const asked = { w: 1, h: 1 }; // (as the scene gave it, to size it again)
  let lost = false;
  let scale = 1;
  let screen = []; // this frame's draws to the canvas: [scene, camera, autoClear]
  let last = null;
  let stale = false;

  const render = (scene, camera) => {
    if (real.getRenderTarget() !== null) return real.render(scene, camera);
    screen.push([scene, camera, real.autoClear]);
    return undefined;
  };
  // (the world's renderer, sized as the view: what a scene or its composer
  // reads of the size and the ratio is the view's, and it never sizes the
  // canvas, which is the views')
  const renderer = new Proxy(real, {
    get(t, k) {
      if (k === 'render') return render;
      if (k === 'getPixelRatio') return () => view.ratio;
      if (k === 'getSize') return (target) => target.set(view.size.w, view.size.h);
      if (k === 'setSize' || k === 'setPixelRatio' || k === 'setDrawingBufferSize') return () => {};
      const v = t[k];
      return typeof v === 'function' ? v.bind(t) : v;
    },
    set(t, k, v) {
      t[k] = v;
      return true;
    },
  });

  const replay = (calls) => () => {
    const was = real.autoClear;
    for (const [scene, camera, autoClear] of calls) {
      real.autoClear = autoClear;
      real.render(scene, camera);
    }
    real.autoClear = was;
  };
  const off = world.stage({
    setLevel(l) {
      const s = STEP_SCALE[Math.min(l, STEP_SCALE.length - 1)];
      if (l >= STEP_SCALE.length) onSlow?.();
      if (s === scale) return;
      scale = s;
      view.setRatio(want * scale);
    },
    lose() {
      lost = true;
      onLost?.();
    },
    stale: () => stale,
    again() {
      if (!stale || !last) return;
      view.draw(last);
      stale = (g?.pending?.() ?? 0) > 0;
    },
  });

  return {
    renderer,
    get lost() {
      return lost;
    },
    get ratio() {
      return view.ratio;
    },
    // (the view's ratio when the scene was last sized: the view's moves as
    // the buffer grows to fit it, and the scene is sized again then)
    drawnAt: 0,
    size,
    asked,
    setSize(w, h) {
      asked.w = w;
      asked.h = h;
      size.w = Math.max(1, Math.round(w));
      size.h = Math.max(1, Math.round(h));
      view.resize(size.w, size.h);
      this.drawnAt = view.ratio;
    },
    setRatio(r) {
      want = r;
      view.setRatio(want * scale);
    },
    // (the world's governor watches the frames)
    watch() {},
    // what the scene drew to the screen this frame, into its view
    draw() {
      if (!screen.length) return false;
      last = replay(screen);
      screen = [];
      view.draw(last);
      stale = (g?.pending?.() ?? 0) > 0;
      return true;
    },
    dispose() {
      off();
      view.dispose();
    },
  };
}

export default {
  id: 'pages',
  shading: 'glsl',
  mb: 0,
  label: 'The pages',
  ratio: 2,
  sharpness: 'own',
  calibrate: false,
  async create(rt) {
    const { createViews } = await import('./views');
    const world = makeWorld(rt, { createViews });
    up = world;
    refused = null;
    for (const w of waiting) w.resolve(world);
    waiting.clear();
    return world;
  },
};
