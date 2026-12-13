// The sky as a light: a world's own sky baked into the environment its
// materials reflect and are lit by, in place of three's RoomEnvironment (a
// studio's softboxes, which made metal and glass under an open sky read as
// grey and flat). The galaxy's surfaces do the same once, with their dome
// (galaxy/surface/scene.js); this is that, lifted to be shared, and made to
// bake again as a world's hour turns.
//
//   createSkyEnv(renderer, { size = 128, near = 1, far = 4000 }) → {
//     texture: the environment (null until the first bake; the same object
//       after every bake, so materials never re-link for a new one),
//     bake(material, { ground }) → texture: the sky drawn by `material` on a
//       dome round the origin (its own uniforms, as the world's dome has
//       them now), a `ground` colour under the horizon if given, into a cube
//       of `size` and filtered for every roughness,
//     due(value, now, { force }) → whether a bake is owed (skyEnvDue's
//       throttle, against the last bake),
//     dispose() }
//   skyEnvDue(last, value, now, { step, period, minMs, big }) → boolean, pure
//   spanOf(a, b, period) → the distance between two values, round a period
//
// A world keeps its dome and hands its material (or a variant of it without
// the sun's disc, whose light the world's sun already gives) to bake. The
// cost is a cube of six small faces and three's prefilter, a millisecond or
// two of the chip, so it is throttled and never runs every frame.

import * as THREE from 'three';

// How far apart two values are, the short way round `period` if one is given
// (the time of day, 0 to 1: 0.98 and 0.02 are 0.04 apart).
export function spanOf(a, b, period = 0) {
  const d = Math.abs(a - b);
  if (!(period > 0)) return d;
  const m = d % period;
  return Math.min(m, period - m);
}

// Whether a bake is owed: never baked; or the sky has moved `step` since the
// last and `minMs` have passed; or it has jumped by `big` (a time asked for).
export function skyEnvDue(last, value, now, { step = 0.01, period = 0, minMs = 2000, big = Infinity } = {}) {
  if (!last) return true;
  const span = spanOf(value, last.value, period);
  if (span >= big) return true;
  return span >= step && now - last.at >= minMs;
}

export function createSkyEnv(renderer, { size = 128, near = 1, far = 4000, step, period, minMs, big } = {}) {
  const cube = new THREE.WebGLCubeRenderTarget(size, { type: THREE.HalfFloatType, generateMipmaps: false });
  const camera = new THREE.CubeCamera(near, far, cube);
  const scene = new THREE.Scene();
  // the dome between the planes, and the ground's half under it
  const r = Math.sqrt(near * far);
  const domeGeo = new THREE.SphereGeometry(r, 32, 16);
  const dome = new THREE.Mesh(domeGeo);
  dome.frustumCulled = false;
  const groundGeo = new THREE.SphereGeometry(r * 0.9, 32, 8, 0, Math.PI * 2, Math.PI / 2 + 0.02, Math.PI / 2 - 0.02);
  const groundMat = new THREE.MeshBasicMaterial({ side: THREE.BackSide, fog: false, toneMapped: false });
  const ground = new THREE.Mesh(groundGeo, groundMat);
  ground.frustumCulled = false;
  ground.renderOrder = 1;
  scene.add(dome, ground);
  const pmrem = new THREE.PMREMGenerator(renderer);
  let target = null;
  let last = null;
  const api = {
    texture: null,
    bake(material, { ground: under = null, value = null, now = 0 } = {}) {
      dome.material = material;
      ground.visible = under != null;
      if (under != null) groundMat.color.set(under);
      camera.update(renderer, scene);
      target = pmrem.fromCubemap(cube.texture, target);
      api.texture = target.texture;
      if (value != null) last = { value, at: now };
      return api.texture;
    },
    due: (value, now, { force = false } = {}) => force || skyEnvDue(last, value, now, { step, period, minMs, big }),
    dispose() {
      cube.dispose();
      domeGeo.dispose();
      groundGeo.dispose();
      groundMat.dispose();
      target?.dispose();
      pmrem.dispose();
      api.texture = null;
    },
  };
  return api;
}
