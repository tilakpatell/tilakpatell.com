// The galaxy, the world module: ./scene.js (a scene written for
// lib/three/useScene) on the world runtime, through fromScene. It draws
// with the runtime's renderer, the scene at 1.5× at most as it always has,
// and softens through its post chain when frames run late, as the universe map
// does, so the canvas is never resized for it (`sharpness: 'own'`). Its
// canvas is the screen's own pixels, 2× at most (`canvas: 'screen'`): the
// scene is folded down to it, or brought up to it by FSR 1 (universe/
// post.js's finish), so a Retina screen isn't stretched from 1.5 by the
// browser, and its calibration is kept afresh for that (`calibrateAs`); what it
// tells the page comes out as rt.events; the page reaches the scene's own
// calls (jump, goTo, fire…) as rt.current.world.scene. Landing on a planet
// is a handover to ./surface/module.js (pages/Galaxy.jsx), and taking off
// is one back (pages/GalaxySurface.jsx).
//
// Wave 2's light in orbit (./rtPtAdapter.js) rides on the world from here,
// so ./scene.js is left as it is: its session, loaded with the world, is
// stepped each frame drawn, and a frame its tracer drew is the frame (the
// scene then steps without its picture, as under a cover); it is let go
// before the scene. Its scene and camera are the development handle's
// (__galaxyDebug), none in a build: there it reports, and draws nothing.

import { fromScene } from '../../runtime/module';

const base = fromScene('galaxy', (canvas, ctx) => import('./scene').then((m) => m.create(canvas, ctx)), {
  mb: 37, // (WORLD_MB['/galaxy']: the galaxy and its worlds' surfaces)
  ratio: 2, // (the canvas's most; the scene's is 1.5, scene.js's mostRatio)
  sharpness: 'own', // (the pace's steps are the post's: lowerQuality)
  fenceFirstDraw: true,
  canvas: 'screen', // (the least and the render resolution are the post's: its finish)
  calibrateAs: 'galaxy-fsr', // (a level kept from the stretched canvas says nothing of this one)
});

export default {
  ...base,
  async create(rt, props = {}) {
    const [world, { createGalaxyRtPtAdapter, reflectionsAsked }] = await Promise.all([base.create(rt, props), import('./rtPtAdapter')]);
    const planetId = props.system ?? 'naboo';
    const own = globalThis.__galaxyDebug;
    const rtPt = createGalaxyRtPtAdapter({ renderer: rt.gfx?.renderer, scene: own?.scene ?? null, camera: own?.camera ?? null, gfx: rt.gfx, planetId, view: 'orbit', rtEnabled: reflectionsAsked() });
    rtPt.init().catch(() => {});
    const { draw, dispose } = world;
    const canvas = rt.gfx?.canvas;
    return Object.assign(world, {
      draw(frame) {
        const traced = !frame.unseen && rtPt.step({ dt: Math.min(0.05, frame.dt), width: canvas?.width || 1, height: canvas?.height || 1, nowMs: frame.now, state: { view: 'orbit', planetId } }).renderedPathTraced;
        draw(traced ? { ...frame, unseen: true } : frame);
      },
      dispose() {
        rtPt.dispose();
        dispose();
      },
    });
  },
};
