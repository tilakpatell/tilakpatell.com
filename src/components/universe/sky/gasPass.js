// The regions' gas, made into a sky where the ship is: ./gas.js's bodies
// marched by the nebulae's own field (./shaders.js's gasFrag) into a small
// cube, a strip of a face a frame (gasParts: a pixel of this is two dozen
// steps through every body its way crosses, the dearest pixel the sky has,
// so a whole face in one frame was the map's worst frame on a cruise), so
// no frame pays for a sky. Two cubes: the one shown and the one being made;
// when the new is whole the look eases across to it over a second
// (./index.js's setGas), and only then can the next be started: a sky begun
// in the open is finished even if the ship has flown on to want another,
// or a slow chip at speed would begin for ever and show none. A jump's sky
// is made a whole face a frame behind the tunnel's dark (step's `whole`),
// and finished at once when the tunnel can wait no longer (finish).
//
// createGasPass({ renderer, small, level, tier }) → {
//   textures() → { a, b, mix }: the sky eased from (a) and to (b), mix 0 … 1
//   shown() → the key of the sky in b (null before the first)
//   want(gas): the gas a sky should be made of (gasFor's); made when its key is not the shown one's
//   step(dt, renderer, whole) → true while there is making or easing left: one strip (a whole
//     face when `whole`: in a jump's dark, where an ease still going is ended for a sky wanted
//     since, and a part-made sky no longer wanted is dropped for
//     the one that is), or a little of the ease
//   drew() → whether the last step drew a face (so the frame has had its making)
//   setSlow(k): each face in k times the strips from the next sky on (the pace has stepped the
//     quality down: ../mapSky.js's setStep)
//   finish(): what is wanted made whole now and shown with no ease
//   prepare() → Promise: its shader linking ahead
//   dispose() }
// LIGHT → how bright the gas is on the sky, of the nebulae's own light
// gasParts(size) → the strips a face is made in: about twenty-eight thousand pixels a frame

import * as THREE from 'three';
import { precompile } from '../../../lib/three/renderer';
import { nebulaBudget } from '../budget';
import { FORM_INDEX, seedOf } from '../nebula/rules';
import { FIELD } from '../nebula/shaders';
import { ABSORB, EMIT } from '../nebula/tone';
import { formUniforms, volumeTexture } from '../nebula/uniforms';
import { createNurseryTexture } from '../nebula/nurseryTexture';
import { createCubeDraw, cubeTarget } from './cube';
import { GAS_MOST, gasSize } from './gas';
import { gasFrag } from './shaders';

// the sky's gas is a backdrop to the map's own nebulae, which are places:
// fainter than they are, so a nebula you can fly into still stands out of it
export const LIGHT = 0.55;
// steps through a body (a face is drawn once and kept, so it can afford them)
const STEPS = 24;
const EASE = 1; // seconds from the old sky to the new
// (1, 5, 12 and 21 strips a face by tier: a sky in 6, 30, 72 and 126 frames)
export const gasParts = (size) => Math.max(1, Math.round((size * size) / 28000));

export function createGasPass({ renderer = null, small = false, level = null, tier = level } = {}) {
  const size = gasSize({ small, level });
  const base = gasParts(size);
  let parts = base; // (the strips a face of the sky being made is in)
  let slow = 1;
  const volume = volumeTexture(nebulaBudget(small ? 'low' : tier).volume);
  const nurseryTexture = volume.image.width >= 48 ? createNurseryTexture(volume) : null;
  const list = (make) => Array.from({ length: GAS_MOST }, make);
  const uniforms = {
    uVolume: { value: volume },
    ...(nurseryTexture && { uNurseryNoise: { value: volume }, uNurseryReady: { value: 0 } }),
    ...formUniforms(),
    uTime: { value: 0 }, // (no clock: the same place is the same sky)
    uEmit: { value: EMIT * LIGHT },
    uAbsorb: { value: ABSORB },
    uCount: { value: 0 },
    uBody: { value: list(() => new THREE.Vector4(0, 0, 0, 1)) },
    uKind: { value: list(() => new THREE.Vector4()) },
    uTraits: { value: list(() => new THREE.Vector4(1, 0, 0, 0)) },
    uC0: { value: list(() => new THREE.Color(0)) },
    uC1: { value: list(() => new THREE.Color(0)) },
    uC2: { value: list(() => new THREE.Color(0)) },
  };
  // (8 bits in sRGB, as the galaxy's baked sky: the dark end keeps its steps fine)
  const made = { type: THREE.UnsignedByteType, colorSpace: THREE.SRGBColorSpace };
  const draw = createCubeDraw({ name: 'sky.gas', size, fragmentShader: gasFrag(FIELD), uniforms, defines: { GAS_MOST, GAS_STEPS: STEPS, ...(nurseryTexture && { ASTRA_NURSERY: 1 }) }, ...made });
  const cubes = [draw.target, cubeTarget(size, made)];

  let gone = false;
  let front = 0; // the cube shown (eased to)
  let from = 0; // the cube eased from
  let mix = 1;
  let shown = null; // the key of the sky in the front cube
  let shownNeedsNoise = false;
  let wanted = null; // gasFor's answer, the latest asked for
  let making = null; // { gas, face, part }: the back cube, part made
  let drew = false; // the last step drew a face

  const load = (gas) => {
    const n = Math.min(GAS_MOST, gas.bodies.length);
    let needsVolume = false;
    uniforms.uCount.value = n;
    for (let i = 0; i < n; i++) {
      const b = gas.bodies[i];
      const form = FORM_INDEX[b.form] ?? 0;
      if (form <= FORM_INDEX.nursery) needsVolume = true;
      uniforms.uBody.value[i].set(b.centre[0], b.centre[1], b.centre[2], b.r);
      const s = seedOf(b.seed);
      uniforms.uKind.value[i].set(s[0], s[1], s[2], form);
      uniforms.uTraits.value[i].set(b.fine, b.dust, b.glow, 0);
      uniforms.uC0.value[i].set(b.colours[0]);
      uniforms.uC1.value[i].set(b.colours[1]);
      uniforms.uC2.value[i].set(b.colours[2]);
    }
    if (!needsVolume || !nurseryTexture) return false;
    nurseryTexture.load();
    // A cube takes up to 126 strips. Keep every face on the same noise field.
    uniforms.uNurseryNoise.value = nurseryTexture.uniforms.uNurseryNoise.value;
    uniforms.uNurseryReady.value = nurseryTexture.uniforms.uNurseryReady.value;
    return !uniforms.uNurseryReady.value;
  };
  const pending = () => Boolean(wanted) && wanted.key !== making?.gas.key
    && (wanted.key !== shown || (shownNeedsNoise && nurseryTexture.uniforms.uNurseryReady.value));
  const face = (r, whole) => {
    // (the uniforms are the making's own: nothing else draws with them between its faces)
    if (whole || parts === 1) {
      // (a face part made in strips is drawn again whole: the same picture)
      draw.face(r, making.face, cubes[1 - front]);
      making.part = 0;
      making.face += 1;
      return;
    }
    draw.face(r, making.face, cubes[1 - front], [making.part, parts]);
    making.part += 1;
    if (making.part >= parts) {
      making.part = 0;
      making.face += 1;
    }
  };
  const swap = (eased) => {
    from = eased ? front : 1 - front;
    front = 1 - front;
    mix = eased ? 0 : 1;
    shown = making.gas.key;
    shownNeedsNoise = making.needsNoise;
    making = null;
  };
  const start = () => {
    parts = base * slow; // (only ever changed between skies: a strip's place is by this)
    making = { gas: wanted, face: 0, part: 0, needsNoise: load(wanted) };
  };

  return {
    size,
    textures: () => ({ a: cubes[from].texture, b: cubes[front].texture, mix }),
    shown: () => shown,
    want(gas) {
      if (gone || !gas) return;
      wanted = gas;
    },
    drew: () => drew,
    get parts() {
      return parts;
    },
    setSlow(k) {
      slow = Math.max(1, Math.floor(k) || 1);
      if (!making) parts = base * slow;
    },
    step(dt = 0, r = renderer, whole = false) {
      drew = false;
      if (gone || !r) return false;
      drew = Boolean(making) || (mix >= 1 && pending());
      if (making) {
        // (in a jump's dark, a sky no longer wanted is dropped part made, and the wanted one begun in its place)
        if (whole && wanted.key !== making.gas.key && wanted.key !== shown) start();
        face(r, whole);
        if (making.face >= 6) swap(true);
        return true;
      }
      if (mix < 1) {
        // (in a jump's dark, an ease still going is ended now, unseen, so the
        // wanted sky begins this frame, a face a frame: left to finish, a jump
        // landing in the second after another made all six of it at once)
        if (whole && pending()) {
          mix = 1;
          from = front;
        } else {
          mix = Math.min(1, mix + Math.max(0, dt) / EASE);
          return true;
        }
      }
      if (pending()) {
        start();
        face(r, whole);
        return true;
      }
      return false;
    },
    finish(r = renderer) {
      if (gone || !r) return;
      mix = 1;
      from = front;
      if (making && wanted.key !== making.gas.key) making = null;
      if (!making && pending()) start();
      if (!making) return;
      while (making.face < 6) face(r, true);
      swap(false);
    },
    prepare(r = renderer) {
      if (gone || !r) return Promise.resolve();
      return precompile(r, draw.scene, draw.camera, draw.scene, draw.target);
    },
    dispose() {
      if (gone) return;
      gone = true;
      draw.dispose();
      cubes[1].dispose();
      volume.dispose();
      nurseryTexture?.dispose();
    },
  };
}
