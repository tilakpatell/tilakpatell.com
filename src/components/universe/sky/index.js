// The map's sky: the galaxy's band and its heart, seen from where the ship
// is. Its shapes are baked (./fields.js: noise, no colour) and its colour is
// worked out every frame (./shaders.js), so it is sharp under the map's
// narrow lens whatever the cubes' size, and what depends on the place (how
// near the heart is and which way, the regions' gas) changes as you fly
// without a bake. The live stars are ./starField.js's, the place's own;
// ../mapSky.js puts the two together and feeds this.
//
// createBand({ renderer, small, level, seed, noise }) → { mesh,
//   prepare() → Promise, bake(drift), bakeFace(i, drift, renderer, part) (i 0 … 11; part: a strip
//   of it, ./cube.js's), parts (the strips a face is made in on a cruise),
//   setVantage({ core, near, side, inside, band, old, young, axis }), setGas(a, b, mix), setDeep(k), dispose() }
//   seed and noise are the galaxy sky's own (its seed for the home system,
//   its GLSL noise), handed in so this world reaches into no other; black
//   until the first bake

import * as THREE from 'three';
import { FIELD_FACES, createFields, fieldParts, fieldSize } from './fields';
import { FINE, fineCuts, skyFine } from './fine';
import { skyGrain } from './grain';
import { SKY_VERT, lookFrag, skyMaterial } from './shaders';
import { canSurvey, createSurvey } from './survey';

export { fieldSize } from './fields';

const SKY_R = 5200; // (galaxy/sky.js's: inside the camera's far plane, outside everything else)
const UP = new THREE.Vector3(0, 1, 0);
const turn = new THREE.Vector3();
const back = new THREE.Quaternion();

// how many times its share of the fine octaves a dark lane's, the dust's and
// a thread's edge take (./fine.js: the rest take their own; 1 is the whole
// fbm, as a bake big enough would hold it, where 2.5 broke a lane's edge into
// spots a few pixels across), how sharply the
// gas's thin edge is cut and how far the grain wears it, and how much of its
// blaze the heart keeps from close to (at home's distance, all of it), and
// how bright the thin scatter of stars over the dark is (galaxy/sky.js's
// LOOK_FRAG's own: the Star Wars galaxy's dark, with depth to it). And the
// heart, since 2026-12-11 (the owner's ask: darker, more natural; docs/superpowers/landed/universe.md):
// how far the band leans to its old gold toward it (heartGold), how wide its
// bulge grows at its nearest (heartSize, radians) and how bright (heartGlow),
// how much of its colour it keeps (heartSat), how much of the band's haze is
// left toward it at its nearest (heartDim), and how much deeper than the
// bake the dust lanes cut (dustDeep)
export const LOOK = Object.freeze({ fineEdge: 1, gasEdge: 6, gasWear: 1.4, coreDeep: 0.4, scatter: 0.16, heartGold: 0.6, heartSize: 0.55, heartGlow: 0.55, heartSat: 0.6, heartDim: 0.7, dustDeep: 1.35 });
// the fine octaves' scales a unit, across the disc and through it (./shaders.js's
// fieldsFrag: A's three fields' lattices and B's four, each an average)
export const FINE_SCALE = Object.freeze({ a: Object.freeze([6, 11.5]), b: Object.freeze([20, 23]) });

const glsl = (n) => (Number.isInteger(n) ? `${n}.0` : `${n}`);

export function createBand({ renderer = null, small = false, level = null, seed = 0, noise = '' } = {}) {
  const size = fieldSize({ small, level });
  // (not on the weakest tier: its cubes hold every octave, read as they always were)
  const fine = !small && level !== 'low';
  const held = fine ? fineCuts(size) : null;
  const fields = createFields({ size, seed, noise, held });
  const geometry = new THREE.SphereGeometry(SKY_R, 64, 32);
  const survey = canSurvey(renderer, small, level) ? createSurvey(renderer, level) : null;
  const defines = { GAS_EDGE: glsl(LOOK.gasEdge), GAS_WEAR: glsl(LOOK.gasWear), CORE_DEEP: glsl(LOOK.coreDeep), SCATTER: glsl(LOOK.scatter) };
  Object.assign(defines, { HEART_GOLD: glsl(LOOK.heartGold), HEART_SIZE: glsl(LOOK.heartSize), HEART_GLOW: glsl(LOOK.heartGlow), HEART_SAT: glsl(LOOK.heartSat), HEART_DIM: glsl(LOOK.heartDim), DUST_DEEP: glsl(LOOK.dustDeep) });
  if (fine) {
    Object.assign(defines, { SKY_FINE: 1, HELD_A: held.a, HELD_B: held.b, FINE_EDGE: glsl(LOOK.fineEdge), FINE_P: glsl(FINE.period) });
    Object.assign(defines, { FINE_XZ: glsl(FINE_SCALE.a[0]), FINE_Y: glsl(FINE_SCALE.a[1]), FINE_BXZ: glsl(FINE_SCALE.b[0]), FINE_BY: glsl(FINE_SCALE.b[1]) });
  }
  if (survey) defines.SKY_SURVEY = 1;
  if (!small && (level === 'high' || level === 'ultra')) defines.SKY_STABLE = 1;
  const material = skyMaterial({
    name: 'sky.look',
    vertexShader: SKY_VERT,
    fragmentShader: lookFrag(noise),
    defines,
    uniforms: {
      uFieldA: { value: fields.a },
      uFieldB: { value: fields.b },
      uGasA: { value: null },
      uGasB: { value: null },
      uGasMix: { value: 0 },
      uGas: { value: 0 },
      uGrain: { value: skyGrain() },
      ...survey?.uniforms,
      ...(fine ? { uFine: { value: skyFine() } } : {}),
      uCore: { value: new THREE.Vector3(1, 0, 0) },
      uNear: { value: 0.3 },
      uSide: { value: 0 },
      uInside: { value: 0 },
      uSeed: { value: seed },
      uTexel: { value: 2 / size },
      uLit: { value: 0 },
      uDeep: { value: 0 },
      uOld: { value: new THREE.Vector3(1, 0.64, 0.37) },
      uYoung: { value: new THREE.Vector3(0.46, 0.63, 1) },
      uBand: { value: 1 },
    },
    side: THREE.BackSide,
    depthTest: true,
  });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.renderOrder = -20;
  mesh.frustumCulled = false;
  const u = material.uniforms;
  let gone = false;
  let drawn = 0; // (faces made so far: lit once all twelve have been, the first time)

  const bakeFace = (i, drift = [0, 0, 0], r = renderer, part = null) => {
    if (gone || !r) return;
    fields.face(r, i, drift, part);
    // (a strip is part of a making over shapes already whole: it counts for nothing here)
    if (!part) drawn = Math.min(FIELD_FACES, drawn + 1);
    if (drawn >= FIELD_FACES) u.uLit.value = 1;
  };

  return {
    mesh,
    prepare(r = renderer) {
      if (gone || !r) return Promise.resolve();
      return fields.prepare(r);
    },
    // the shapes, whole: twelve faces at once (under the intro)
    bake(drift = [0, 0, 0], r = renderer) {
      if (gone || !r) return;
      for (let i = 0; i < FIELD_FACES; i++) bakeFace(i, drift, r);
    },
    // one of them (behind a jump's dark, a face a frame), or a strip of one (on a cruise)
    bakeFace,
    parts: fieldParts(size),
    setVantage(vantage) {
      if (gone) return;
      const { core, near, side, inside, band = 1, old = null, young = null, axis = null } = vantage;
      if (u.uLit.value) survey?.update(vantage);
      u.uCore.value.set(core[0], core[1], core[2]);
      // (the disc the band is lies as its galaxy does: home's on the map's level, another's as that one is turned,
      // so the band round you inside a galaxy is the disc you saw from outside it. The sphere is turned, and the
      // way to the heart given in the sphere's own frame)
      if (axis) {
        mesh.quaternion.setFromUnitVectors(UP, turn.set(axis[0], axis[1], axis[2]).normalize());
        u.uCore.value.applyQuaternion(back.copy(mesh.quaternion).invert());
      }
      u.uNear.value = near;
      u.uSide.value = side;
      u.uInside.value = inside;
      // (which galaxy's band it is, and how much of one there is out here: ./place.js; none given, home's)
      u.uBand.value = band;
      if (old) u.uOld.value.set(old[0], old[1], old[2]);
      if (young) u.uYoung.value.set(young[0], young[1], young[2]);
    },
    // the regions' gas (./gasPass.js's two cubes and how far between them); none: no gas
    setGas(a, b, mix = 0) {
      if (gone) return;
      u.uGasA.value = a ?? null;
      u.uGasB.value = b ?? a ?? null;
      u.uGasMix.value = mix;
      u.uGas.value = a ? 1 : 0;
    },
    setDeep(k) {
      u.uDeep.value = Math.max(0, Math.min(2, k));
    },
    dispose() {
      if (gone) return;
      gone = true;
      survey?.dispose();
      fields.dispose();
      geometry.dispose();
      material.dispose();
    },
  };
}
