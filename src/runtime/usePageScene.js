// A page's 3D scene on the runtime (lane FL2, the page scenes):
// lib/three/useScene itself, made near the viewport, drawn only on screen
// and only while it asks, its theme, size and props followed as they were,
// with the pages' world as its drive (useScene's `drive`): its frames on a
// tick of the world's loop, its renderer a view of the world's canvas
// (./pageWorld.js). Same face, same scene modules: a scene that moves onto
// it calls `ctx.createRenderer` where it called lib/three/renderer's
// (`(ctx.createRenderer ?? createRenderer)(canvas, opts)`) and is drawn as
// a view.
//
// Not on a handheld (lib/handheld's test, the Universe gate's): there every
// scene keeps a renderer and a loop of its own (useScene's own drive) until
// the owner rules whether the pages' world may run on a phone with 3D
// turned on (docs/health/RULES.md, the device rule). `onRuntimeHere` is
// that switch, and the only one.

import { handheld } from '../lib/handheld';
import { useScene } from '../lib/three/useScene';
import { want, whenUp } from './pageWants';

// whether the pages' world draws the page scenes here: not on a handheld
export const onRuntimeHere = () => !handheld();

// the world's tick for one scene: waits for the world (and asks for it while
// it's made), hands the scene a renderer that is a view, draws that view
// after each of its frames and sizes the scene again as the view's ratio
// moves (the buffer grew to fit it)
export const worldDrive = {
  open({ frame, canvas }) {
    const letGo = want();
    let tick = null;
    let gl = null;
    let dead = false;
    let drawing = false;
    let again = false; // asked for a frame while drawing one: folded into it
    const step = (ms, now) => {
      drawing = true;
      again = false;
      let more = false;
      try {
        more = frame(now);
      } finally {
        drawing = false;
      }
      return Boolean(more) || again;
    };
    // (three.js and the world's code come with the world, not with the page)
    const ctx = Promise.all([whenUp(), import('./pageWorld')]).then(([world, { viewRenderer }]) => {
      if (dead) throw new Error('gone');
      tick = world.tick(step, { el: canvas });
      return { createRenderer: (c, opts) => (gl = viewRenderer(world, c, opts)) };
    });
    return {
      ctx,
      kick() {
        if (drawing) again = true;
        else tick?.start();
      },
      stop: () => tick?.stop(),
      before(v) {
        if (gl && gl.ratio !== gl.drawnAt) v.resize(gl.asked.w, gl.asked.h);
      },
      after: () => gl?.draw(),
      dispose() {
        dead = true;
        tick?.dispose();
        tick = null;
        letGo();
      },
    };
  },
};

// one or the other for the whole visit: whether this is a handheld doesn't change
const here = onRuntimeHere();
export function usePageScene(load, opts = {}) {
  return useScene(load, here ? { ...opts, drive: worldDrive } : opts);
}
