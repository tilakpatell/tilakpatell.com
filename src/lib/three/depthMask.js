// A scene drawn over another (a cockpit over the flight) has walls the
// scene behind will never show through. Its big opaque parts are drawn to
// the depth buffer alone, with no colour, before anything is shaded:
//
// - at the near plane, before the scene behind it, so whatever the walls
//   will cover there fails the depth test and is never shaded (the map's
//   sky, planets and ships under the cabin's consoles);
// - at their own depth, before the foreground itself, so each of its
//   pixels is shaded once, by the surface in front, however its parts
//   overlap (a console over the hull, an arm over the console).
//
// Only what is big from where the camera is goes in (an angular radius of
// `least` or more): a knob or a rivet covers too little to pay for its draw.
// Nothing whose shader might move a vertex or discard a fragment goes in (a
// material with its own onBeforeCompile, unless it says `userData.maskSafe`;
// alpha tests, alpha maps, see-through), so the mask is never bigger than
// what is drawn over it. A vertex nearer than the near plane is left where
// it is, so it is clipped as the scene's own is.
//
//   createDepthMask({ layer = 31, least = 0.08, every = 30 }) → {
//     draw(renderer, scene, camera, { near }) → whether it drew (not before
//       its shaders are made, off the main thread, the first time: a part
//       of a kind it hadn't met, skinned or instanced, is made as it's met),
//     size → how many parts are in it, dispose() }
//   maskable(object, from, least) → whether `object` goes in, from the
//     camera's world position `from` (a Vector3; null: any size)
//
// The parts are found again every `every` draws (a cockpit's arm or droid
// that came late), and whenever the scene changes. The scene's lights are
// put in the mask's layer too, so the light setup three keeps per scene is
// the same for both draws and nothing is made again between them; its
// shadow maps are not drawn for the mask.

import * as THREE from 'three';

// (three’s own lit and unlit mesh materials, by the flag each sets: a
// shader of anyone else’s may move its vertices where this one would not;
// a node material copies those flags from its base, and is WebGPU’s)
const OPAQUE = ['isMeshStandardMaterial', 'isMeshToonMaterial', 'isMeshLambertMaterial', 'isMeshPhongMaterial', 'isMeshBasicMaterial', 'isMeshMatcapMaterial', 'isMeshNormalMaterial'];
const BASE = THREE.Material.prototype.onBeforeCompile;

const solid = (m) => Boolean(m) && !m.isNodeMaterial && OPAQUE.some((k) => m[k] === true) && m.visible && !m.transparent && m.opacity >= 1 && m.depthWrite && m.depthTest && m.colorWrite && !(m.alphaTest > 0) && !m.alphaMap && !m.alphaHash && !m.displacementMap && (m.onBeforeCompile === BASE || m.userData?.maskSafe === true);

const _c = new THREE.Vector3();
const _s = new THREE.Vector3();
export function maskable(o, from = null, least = 0.08) {
  if (!o.isMesh || o.isLine || o.isPoints || o.isSprite || Array.isArray(o.material) || o.userData?.noMask) return false;
  if (!solid(o.material) || !o.geometry?.attributes?.position) return false;
  if (!from) return true;
  if (!o.geometry.boundingSphere) o.geometry.computeBoundingSphere();
  const b = o.geometry.boundingSphere;
  _s.setFromMatrixScale(o.matrixWorld);
  const r = b.radius * Math.max(_s.x, _s.y, _s.z);
  const d = _c.copy(b.center).applyMatrix4(o.matrixWorld).distanceTo(from);
  return d <= r || r / d >= least;
}

// a depth-only material for each side, at the near plane or at its own depth
function maskMaterial(side, near) {
  const m = new THREE.MeshBasicMaterial({ colorWrite: false, side, fog: false });
  if (near) {
    // (only a vertex the near plane keeps moves to it: one in front of it is clipped as the scene's own is)
    m.onBeforeCompile = (s) => {
      s.vertexShader = s.vertexShader.replace(/}\s*$/, '\tif ( gl_Position.z > -gl_Position.w ) gl_Position.z = -gl_Position.w * 0.99999;\n}\n');
    };
    m.customProgramCacheKey = () => 'depth-mask-near';
  } else {
    // (a hair further than its own depth, so the surface shaded after it passes LessEqual however its shader rounds)
    m.polygonOffset = true;
    m.polygonOffsetFactor = 1;
    m.polygonOffsetUnits = 1;
  }
  return m;
}

export function createDepthMask({ layer = 31, least = 0.08, every = 30 } = {}) {
  const mats = {
    near: [THREE.FrontSide, THREE.BackSide, THREE.DoubleSide].map((s) => maskMaterial(s, true)),
    own: [THREE.FrontSide, THREE.BackSide, THREE.DoubleSide].map((s) => maskMaterial(s, false)),
  };
  const cam = new THREE.Camera();
  cam.matrixAutoUpdate = false;
  cam.matrixWorldAutoUpdate = false;
  cam.layers.set(layer);
  const from = new THREE.Vector3();
  let parts = [];
  let lit = [];
  let of = null;
  let since = 0;
  let ready = null; // null: its shaders not asked for; a promise: being made; true: made
  const saved = [];

  const forget = () => {
    for (const o of parts) o.layers.disable(layer);
    for (const l of lit) l.layers.disable(layer);
    parts = [];
    lit = [];
  };
  const find = (scene, camera) => {
    forget();
    scene.updateMatrixWorld();
    camera.getWorldPosition(from);
    scene.traverse((o) => {
      if (o.isLight) lit.push(o);
      else if (maskable(o, from, least)) parts.push(o);
    });
    for (const o of parts) o.layers.enable(layer);
    for (const l of lit) l.layers.enable(layer);
    of = scene;
    since = 0;
  };
  const swap = (near) => {
    const set = near ? mats.near : mats.own;
    saved.length = 0;
    for (const o of parts) {
      saved.push(o.material);
      // (a part whose own material has changed to one that can't be masked sits this draw out)
      if (solid(o.material)) o.material = set[o.material.side] ?? set[0];
      else o.layers.disable(layer);
    }
  };
  const back = () => {
    parts.forEach((o, i) => {
      o.material = saved[i];
      o.layers.enable(layer);
    });
    saved.length = 0;
  };

  return {
    draw(renderer, scene, camera, { near = false } = {}) {
      if (!scene || !camera) return false;
      if (scene !== of || ++since >= every) find(scene, camera);
      if (!parts.length) return false;
      camera.updateMatrixWorld();
      cam.matrixWorld.copy(camera.matrixWorld);
      cam.matrixWorldInverse.copy(camera.matrixWorldInverse);
      cam.projectionMatrix.copy(camera.projectionMatrix);
      cam.projectionMatrixInverse.copy(camera.projectionMatrixInverse);
      // the first time, its shaders made off the main thread; drawn once they are
      if (ready !== true) {
        if (ready === null && renderer.compileAsync) {
          const both = [];
          for (const n of [true, false]) {
            swap(n);
            both.push(renderer.compileAsync(scene, cam));
            back();
          }
          ready = Promise.all(both).then(
            () => (ready = true),
            () => (ready = true),
          );
        } else if (ready === null) ready = true;
        if (ready !== true) return false;
      }
      const shadows = renderer.shadowMap;
      const auto = shadows.autoUpdate;
      const needs = shadows.needsUpdate;
      const clear = renderer.autoClear;
      const bg = scene.background;
      shadows.autoUpdate = false;
      shadows.needsUpdate = false;
      renderer.autoClear = false;
      scene.background = null;
      swap(near);
      try {
        renderer.render(scene, cam);
      } finally {
        back();
        scene.background = bg;
        renderer.autoClear = clear;
        shadows.autoUpdate = auto;
        shadows.needsUpdate = needs;
      }
      return true;
    },
    get size() {
      return parts.length;
    },
    dispose() {
      forget();
      of = null;
      for (const m of [...mats.near, ...mats.own]) m.dispose();
    },
  };
}
