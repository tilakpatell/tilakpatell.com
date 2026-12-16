// The module contract, checked, and the wrap that makes a scene module
// written for lib/three/useScene (create(canvas, ctx) → { render(ms, now)
// → bool, ... }) into a world module without changing it.
//
// A world module: { id, shading: 'glsl' | 'nodes', mb, label?, ratio?, sharpness?, canvas?, ultra4k?, calibrateAs?, antialias?, pace?, fenceFirstDraw?, create(rt, props) }
// (`label` says what the canvas shows, for a screen reader; `ratio` caps its
// pixel ratio; `sharpness: 'own'`: when frames run late its world draws
// softer through its own passes, told the level by lowerQuality, and the
// runtime keeps the canvas at its size rather than resize it for each
// level, which cost a cleared buffer and a jump in sharpness each time;
// `canvas: 'screen'`, with it: the canvas at the screen's own pixels, the
// budget's least and the visitor's render resolution drawn inside the
// world's passes (more pixels there, folded down to the screen's, or fewer,
// brought up to it), so a canvas bigger than the screen never costs a weak
// chip its last passes and the browser's own fold down;
// `ultra4k` requests at least 3840 pixels on the long edge at Ultra
// wherever the renderer and any module cap permit it.
// `calibrateAs`: the name its calibration is kept under, where not its id
// (a new one when its picture is drawn another way, lib/three/calibrate);
// `antialias`: the classic canvas multisampled or not, whatever the
// budget's, for a module whose pictures drew on canvases of their own;
// `fenceFirstDraw`: wait for a fresh mount’s first real frame on WebGL
// before fading out the loader (the two flight maps),
// `pace`: the runtime pace's own settings for its worlds, lib/three/pace's
// tune, for a module with `sharpness: 'own'`, whose steps cost no canvas
// resize: a frame time to hold, `target`, and climbing back, `climb`).
// A world: { ready?, resize(w, h), step?(dt, input, now), draw(frame),
//   wants?(), update?(props), setVisible?(on), setColors?(colors),
//   lowerQuality?(level), warmUp?(timeLeft), prepare?(onProgress, { alive }),
//   handoff?(), attached?(), anchor?(), tune?(), onVideo?(values), drawnRatio?(), dispose() } (`attached`: the
//   page showing it is listening to its events; `anchor`: the player's world
//   position, for the floating origin; `tune() → groups` (lib/debugPanel's),
//   asked once the world is ready when the address has ?debug, and shown in
//   the one tuning panel under the module's id: runtime/debug.js;
//   `drawnRatio() → the pixels it draws for each of the page's now`, for a
//   world that softens through its own passes: the settings panel says it).

import { STEPS } from '../lib/three/pace';

export const SHADINGS = ['glsl', 'nodes'];

export function validateModule(mod) {
  const missing = [];
  if (!mod || typeof mod.id !== 'string' || !mod.id) missing.push('id');
  if (!mod || typeof mod.create !== 'function') missing.push('create');
  if (missing.length) throw new Error(`world module needs ${missing.join(', ')}`);
  const shading = mod.shading ?? 'glsl';
  if (!SHADINGS.includes(shading)) throw new Error(`world module ${mod.id}: shading must be glsl or nodes`);
  // (a getter stays one: a module's ratio is read as each world starts, after
  // the renderer tier has set the level, not when the mount began)
  const live = Object.fromEntries(Object.entries(Object.getOwnPropertyDescriptors(mod)).filter(([k, d]) => d.get && k !== 'shading' && k !== 'mb'));
  return Object.defineProperties({ ...mod, shading, mb: mod.mb ?? 0 }, live);
}

export function validateWorld(world) {
  if (!world || typeof world !== 'object') throw new Error('a world module must return a world');
  const missing = ['draw', 'resize', 'dispose'].filter((k) => typeof world[k] !== 'function');
  if (missing.length) throw new Error(`a world needs ${missing.join(', ')}`);
  return world;
}

// fromScene(id, create, { shading, mb, label, ratio, sharpness, canvas, calibrateAs }): the scene's
// render(ms, now) is the world's draw, its answer is wants(); ctx gets the
// runtime as `rt` (its renderer, saves, sounds, assets), the canvas's box
// as `el`, the runtime's invalidate and lost, and the quality floor as
// onSlow. `ratio` caps the module's pixel ratio, and `sharpness` is the
// module's (above). What the scene tells the
// page (its onEvent) goes out through rt.events, held until the page that
// shows it says it's listening (attached(), from useWorld): a world made at
// a handover, before its page is up, says nothing to the page it's
// replacing. The scene itself is `world.scene`, for the page's calls; a
// scene's `tune()` is the world's, for the ?debug panel.
const HELD = 200; // events kept at most before a page is listening
export function fromScene(id, create, { shading = 'glsl', mb = 0, label, ratio, sharpness, canvas, calibrateAs, fenceFirstDraw } = {}) {
  return {
    id,
    shading,
    mb,
    ...(label ? { label } : {}),
    ...(ratio ? { ratio } : {}),
    ...(sharpness ? { sharpness } : {}),
    ...(canvas ? { canvas } : {}),
    ...(fenceFirstDraw ? { fenceFirstDraw } : {}),
    ...(calibrateAs ? { calibrateAs } : {}),
    async create(rt, props = {}) {
      let scene = null;
      let held = [];
      const tell = (e) => {
        if (!e?.type) return;
        if (!held) rt.events?.emit(e.type, e);
        else if (held.length < HELD) held.push(e);
      };
      const ctx = {
        ...props,
        rt,
        onEvent: tell,
        el: rt.host,
        colors: props.colors,
        reduced: Boolean(props.reduced),
        invalidate: () => rt.invalidate(),
        onLost: () => rt.lost(),
        onSlow: () => scene?.lowerQuality?.(STEPS.length),
      };
      scene = await create(rt.gfx.canvas, ctx);
      let more = true;
      const world = {
        scene,
        resize: (w, h) => scene.resize(w, h),
        draw: (frame) => {
          // (a beat under a cover that hides the page whole, which nobody sees: said to a scene that
          // can step without its picture, runtime.js's `unseen`)
          more = (frame.unseen ? scene.render(frame.dt * 1000, frame.now, true) : scene.render(frame.dt * 1000, frame.now)) !== false;
        },
        wants: () => more,
        update: (p) => scene.update?.({ ...p, onEvent: tell }),
        attached: () => {
          const was = held;
          held = null;
          for (const e of was ?? []) rt.events?.emit(e.type, e);
        },
        setVisible: (on) => scene.setVisible?.(on),
        park: (on) => scene.park?.(on), // (kept under a page that does not show it: ./park.js)
        setColors: (c) => scene.setColors?.(c),
        lowerQuality: (level) => scene.lowerQuality?.(level),
        warmUp: (timeLeft) => (scene.warmUp ? scene.warmUp(timeLeft) : true),
        handoff: () => (scene.handoff ? scene.handoff() : null),
        dispose: () => scene.dispose(),
      };
      if (scene.ready) world.ready = scene.ready;
      if (scene.prepare) world.prepare = (onProgress, opts) => scene.prepare(onProgress, opts);
      // (a scene's own groups for the ?debug panel, asked as a world's are)
      if (scene.tune) world.tune = () => scene.tune();
      // (the video settings turned while it's up: the scene's, where it can
      // take them live; without, the runtime offers a reload, as ever)
      if (scene.onVideo) world.onVideo = (values) => scene.onVideo(values);
      // (the pixels it draws for each of the page's now, where it softens
      // through its own passes: the settings panel says it, settings/drawn.js)
      if (scene.drawnRatio) world.drawnRatio = () => scene.drawnRatio();
      return world;
    },
  };
}
