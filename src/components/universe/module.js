// The universe map, the world module: ./scene.js (a scene written for
// lib/three/useScene) on the world runtime, through fromScene, as the
// galaxy is (galaxy/module.js). It draws with the runtime’s renderer and
// softens through its post chain when frames run late, so the canvas is
// never resized for it (`sharpness: 'own'`: lowerQuality takes the
// runtime’s level, ./qualityStep.js). The canvas is the screen’s own
// pixels (`canvas: 'screen'`) or the larger 4K target at Ultra. The
// budget’s least and the visitor’s render resolution are drawn inside the post,
// folded down to the canvas or, softer than it, brought up by FSR 1
// (post.js’s finish), so a weak chip spends its time on the picture, not
// on a canvas bigger than its screen. Its own
// watchdog and pace went with the move: the runtime’s cadence and
// controller are its now; it calibrates itself, as it did (scene.js’s
// prepare), and hands the answer to the runtime’s quality level. What it
// tells the page comes out as rt.events; the page reaches the scene’s own calls (dive, travel, fire…)
// as rt.current.world.scene (UniverseMap.jsx). Still 'glsl': the port to
// the node renderer is a pull request of its own.

import { fromScene } from '../../runtime/module';

const base = fromScene('universe', (canvas, ctx) => import('./scene').then((m) => m.create(canvas, ctx)), {
  mb: 43, // (WORLD_MB['/universe']: the planets’ maps, the stations and the ships, and the most a home station adds as you dock)
  sharpness: 'own', // (the pace’s steps are the post’s: lowerQuality)
  fenceFirstDraw: true,
  canvas: 'screen', // (the least and the render resolution are the post’s: its finish)
});

export default {
  ...base,
  // (the flight as it is, asked by the runtime as the context is lost, runtime.js's lost(): the map made again
  // after the loss is handed it as `recoverState` and flies on from there, scene.js's snapshotState)
  async create(rt, props) {
    const world = await base.create(rt, props);
    world.snapshotState = () => world.scene?.snapshotState?.() ?? null;
    return world;
  },
  ultra4k: true,
  // (its own calibration, in its prepare: scene.js times its passes, the
  // runtime's tune() a whole frame)
  calibrate: false,
  // (kept under a classic page, whole and still, and shown again on its next
  // frame: runtime/park.js, the scene's own park(); let go after a while unseen)
  park: true,
  // (60 a second held: a run of frames slower than that, its hitches left
  // out, four runs in a row (over a second of it), is a step softer through
  // the post, and with room in the frame again it climbs back, since no step
  // resizes the canvas: lib/three/pace's target, runtime/module.js's `pace`.
  // Each step sheds the map's effects, so it holds a while either way: 2.5 s
  // after a step before another step down, 12 s of clean runs before a climb.
  // At two runs, 0.6 s and 4 s, a lag spike under stress stepped down and back
  // three times over, the effects with it, 2026-12-19's RTX 5090 run)
  pace: { target: 1000 / 60, strikes: 4, climb: true, settle: 2500, wait: 12000 },
};
