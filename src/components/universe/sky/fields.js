// The sky's shapes: the galaxy's noise (clouds, lanes, dust, knots, threads)
// drawn into two cubes with no colour in them, for ./shaders.js's look to
// colour every frame. Twelve faces make them; made whole under the intro,
// and again a face a frame behind a jump's dark (../mapSky.js), read at the
// drift of the place the ship will come out at.
//
// fieldSize({ small, level }) → a face's side in pixels (0.6 of the galaxy's
//   baked sky's a tier: with the gas's two cubes, the pixels of the one cube
//   these replace)
// fieldParts(size) → how many strips a face is made in on a cruise, so no
//   frame draws more of this noise than a weak chip's face (the lowest tier's)
// createFields({ size, seed, noise, held }) → { a, b (cube textures), size,
//   face(renderer, i, drift, part) (i 0 … 11: a's six, then b's; part: ./cube.js's strip), all(renderer, drift),
//   prepare(renderer) → Promise, dispose() }
//   held: { a, b }, the octaves each cube holds (./fine.js's fineCuts, the
//   rest left to the look); none, all of them

import { precompile } from '../../../lib/three/renderer';
import { createCubeDraw } from './cube';
import { fieldsFrag } from './shaders';

const SIZE = { ultra: 1216, high: 928, mid: 608, low: 304 };
export const fieldSize = ({ small = false, level = null } = {}) => (small ? SIZE.low : (SIZE[level] ?? SIZE.mid));

export const FIELD_FACES = 12;
// (about two hundred thousand pixels of it a frame: 1, 2, 4 and 7 strips a face by tier)
export const fieldParts = (size) => Math.max(1, Math.round((size * size) / 200000));

export function createFields({ size, seed = 0, noise, held = null }) {
  // (one seed and one drift between the two: they are one sky)
  const shared = { uSeed: { value: seed }, uDrift: { value: [0, 0, 0] } };
  const fragmentShader = fieldsFrag(noise);
  const cut = held ? { HELD_A: held.a, HELD_B: held.b } : {};
  const cubes = [createCubeDraw({ name: 'sky.fields.a', size, fragmentShader, uniforms: shared, defines: { ...cut } }), createCubeDraw({ name: 'sky.fields.b', size, fragmentShader, uniforms: shared, defines: { ...cut, FIELD_B: 1 } })];
  let gone = false;
  const face = (renderer, i, drift = [0, 0, 0], part = null) => {
    if (gone || !renderer) return;
    shared.uDrift.value = [drift[0], drift[1], drift[2]];
    const c = cubes[i < 6 ? 0 : 1];
    c.face(renderer, i % 6, c.target, part);
  };
  return {
    a: cubes[0].texture,
    b: cubes[1].texture,
    size,
    face,
    all(renderer, drift) {
      for (let i = 0; i < FIELD_FACES; i++) face(renderer, i, drift);
    },
    // both shaders linking now, in the background, so the first face is a
    // draw and not a wait (the noise is seven octaves deep through a twist)
    prepare(renderer) {
      if (gone || !renderer) return Promise.resolve();
      return Promise.all(cubes.map((c) => precompile(renderer, c.scene, c.camera, c.scene, c.target))).then(() => {});
    },
    dispose() {
      gone = true;
      for (const c of cubes) c.dispose();
    },
  };
}
