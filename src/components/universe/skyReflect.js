// What the ship's metal reflects, taken from where it is. The map round it
// (the sky of mapSky.js: the band, its heart, the regions' gas, the deep
// field, the near galaxies and the stars; and the worlds, stations and ships
// near it) is drawn into a cube at the ship, the ship itself hidden, a face a frame,
// every so often and at once after a jump; ./spaceEnvironment.js makes the
// environment from that cube, with the key star's glint and the fill's glow
// over it, so the hull mirrors the gold of the heart flying at it, a nebula's
// colour inside one and the dark between the galaxies out there, and is lit
// by them in its shade (the environment is the scene's, which three's
// standard materials read for their diffuse light as well as their glints).
// Before, it was one picture of the home sky's glow wherever the ship was.
//
// It is the Battlefront port's local reflection volume, cut down to the map:
// BFEngine bakes a cube at each placed volume and filters it; this one has
// one volume, the ship's, and makes it again as the sky changes round it
// (the owner's bf2-web, `WebPort/tools/cook-original-world-reflections.mjs`).
//
// The cube is in the sky's own axes (the cameras ride in the sky's group,
// which turns with the map), so what's made from it turns with the map as the
// old environment did (scene.js's environmentRotation).
//
// SKY_REFLECT → { size by tier, every (seconds between captures), pmrem (the environment's own size, made
//   from the cube: ./spaceEnvironment.js's `size`), gain }
// reflectTier({ small, level }) → its row of SKY_REFLECT (every level has one: Low's small and slow)
// captureClock({ every }) → { tick(dt, { ready, soon, moved }) → the face to draw this
//   frame (0 … 5) or -1, whole() → true once, after the sixth face of a capture } (pure)
// createSkyReflect({ renderer, sky, root, size, every }) → { texture, step(dt, { ready, at, hide, drawn, moved }) → true
//   on the frame a capture is whole, soon() (the next frame starts one), dispose() }
//   sky: the sky's group (the cameras ride in it, for its axes); root: what is drawn (the scene; the sky
//   alone when none); at: where the ship is, in the world (the sky's middle when none); hide: what is not
//   to be in its own reflection (the ship, its exhaust), hidden for the face and shown again; drawn: the
//   frame has just been drawn (../universe/spaceLight.js steps it then), so the world's matrices are as
//   they were drawn and the shadow map is this frame's: the face neither works the one out again nor
//   draws the other

import * as THREE from 'three';

export const SKY_REFLECT = Object.freeze({
  // (Ultra’s own: twice High’s texels a side and its environment made at that size too, so a mirror-smooth
  // face shows the band’s lanes and a near ship’s lines rather than High’s blur; taken every 6 s. About
  // 55 MB more than High’s: the half-float cube and its depth, and the PMREM with its ping-pong)
  ultra: Object.freeze({ size: 512, every: 6, pmrem: 512 }),
  high: Object.freeze({ size: 256, every: 9, pmrem: 256 }),
  mid: Object.freeze({ size: 128, every: 15, pmrem: 256 }),
  // (Low takes the same sky and what’s near at Mid’s texels, slower (at 32 texels a face the sun’s
  // disc filled whole texels and flooded every reflection, its shade near white): the light in a
  // hull’s shade out in space is what this cube reflects, so without it Low’s ship is another picture)
  low: Object.freeze({ size: 128, every: 24, pmrem: 256 }),
  // (how bright the sky is in what metal reflects, against what it is on the
  // screen: once twice over, for the hull to catch the stars; in the one picture the sky's own light, as
  // it is seen, so a nebula is no brighter, and no pinker, on stone than in the sky)
  gain: 1,
});

export function reflectTier({ small = false, level = null } = {}) {
  if (level === 'low') return SKY_REFLECT.low;
  if (small || level === 'mid') return SKY_REFLECT.mid;
  return level === 'ultra' ? SKY_REFLECT.ultra : SKY_REFLECT.high;
}

const FACES = 6;
const spot = new THREE.Vector3();

// When to draw a face: none while the sky is being made (`ready` false: the
// first making, a jump’s), a capture at once when it is, then one every
// `every` seconds once `moved` is true, sooner when asked. A capture is six
// frames, a face each; asked for while one is drawing, the next starts once it is whole.
export function captureClock({ every = 3 } = {}) {
  let face = -1; // (the face this capture is on, -1 between them)
  let wait = 0; // (seconds till the next)
  let first = true;
  let asked = false;
  let done = false;
  let off = false; // (the sky was being made: a jump's, or the first; once it is, it is taken at once)
  return {
    tick(dt = 0, { ready = true, soon = false, moved = true } = {}) {
      done = false;
      if (soon) asked = true;
      if (!ready) {
        off = true;
        return -1;
      }
      if (off) asked = true;
      off = false;
      if (face < 0) {
        wait -= Math.max(0, dt);
        if (!first && !asked && (wait > 0 || !moved)) return -1;
        first = false;
        asked = false;
        face = 0;
      }
      const now = face;
      face += 1;
      if (face >= FACES) {
        face = -1;
        wait = every;
        done = true;
      }
      return now;
    },
    whole: () => done,
  };
}

export function createSkyReflect({ renderer, sky, root = sky, size = SKY_REFLECT.high.size, every = SKY_REFLECT.high.every } = {}) {
  const target = new THREE.WebGLCubeRenderTarget(size, { type: THREE.HalfFloatType, generateMipmaps: false, depthBuffer: true });
  const eyes = new THREE.CubeCamera(1, 20000, target);
  sky.add(eyes);
  const clock = captureClock({ every });
  let soon = false;
  let gone = false;
  return {
    texture: target.texture,
    // a face a frame while a capture runs; true on the frame its sixth is drawn
    step(dt = 0, { ready = true, at = null, hide = [], drawn = false, moved = true } = {}) {
      if (gone || !renderer) return false;
      const face = clock.tick(dt, { ready, soon, moved });
      soon = false;
      if (face < 0) return false;
      // (the cameras set for the renderer's axes, as CubeCamera.update does, then the one face drawn)
      if (eyes.coordinateSystem !== renderer.coordinateSystem) {
        eyes.coordinateSystem = renderer.coordinateSystem;
        eyes.updateCoordinateSystem();
      }
      if (!drawn) sky.updateMatrixWorld(true);
      // (at the ship, not the camera: the chase camera sits behind it)
      if (at) eyes.position.copy(sky.worldToLocal(spot.copy(at)));
      else eyes.position.set(0, 0, 0);
      eyes.updateMatrixWorld(true);
      const hidden = [];
      for (const o of hide) {
        if (o?.visible) {
          o.visible = false;
          hidden.push(o);
        }
      }
      const was = renderer.getRenderTarget();
      const wasFace = renderer.getActiveCubeFace();
      const wasMip = renderer.getActiveMipmapLevel();
      const xr = renderer.xr.enabled;
      renderer.xr.enabled = false;
      const shadows = renderer.shadowMap;
      const shadowsWere = shadows && shadows.autoUpdate;
      const worldWas = root.matrixWorldAutoUpdate;
      if (drawn) {
        if (shadows) shadows.autoUpdate = false;
        root.matrixWorldAutoUpdate = false;
      }
      renderer.setRenderTarget(target, face);
      renderer.clear();
      try {
        renderer.render(root, eyes.children[face]);
      } finally {
        for (const o of hidden) o.visible = true;
        if (shadows) shadows.autoUpdate = shadowsWere;
        root.matrixWorldAutoUpdate = worldWas;
        renderer.setRenderTarget(was, wasFace, wasMip);
      }
      renderer.xr.enabled = xr;
      return clock.whole();
    },
    soon() {
      soon = true;
    },
    dispose() {
      if (gone) return;
      gone = true;
      sky.remove(eyes);
      target.dispose();
    },
  };
}
