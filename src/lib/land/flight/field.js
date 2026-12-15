// A planet's ground: each biome's layer stack, weighted by where the point
// sits in the climate (biomes.js), summed; then the POIs levelled in last
// (lib/land/flats.js), so inside a POI's r the height is its h exactly,
// whatever the biomes round it do.
//
// A biome's relief is lib/land/layers.js's layers (the shapes the galaxy's
// surfaces and the planets' land share), plus one kind of its own, `fnl`:
// { type: 'fnl', noise: noiseFor's options, height } for the stylised
// planets' warped, ping-pong ground the value noise can't make.
//
// After the POIs, two things a world may have: `pits` ({ at, r, depth }: a
// cone dug into the land, the Pit of Carkoon's kind) and `step` (metres:
// every height snapped to that grid, so the pixel world is terraces).
//
// Pure: runs in Node and in the flight's terrain worker.
//
// A round spec (a generated planet's, `spec.round`) is its sphere's field
// (./sphereField.js) read through the chart round its landing spot
// (./sphere.js chartOf): the plane the flight flies is that chart.
//
//   planetField(spec) → { heightAt(x, z) → metres, biomeAt(x, z) → index of the heaviest,
//     tintAt(x, z) → [r, g, b, k] (./biomeTint.js's paint: the biomes' tint and the character's marks; a round planet's only),
//     groundAt(x, z) → { h, tint }: the two from one read of the climate (a round planet's only);
//     both take a third, `grain`: metres between the asker's samples (a leaf's step), past which a
//     mark finer than it fades (./characters.js's markFade) }
//   fieldKey(spec) → what a field is cached by: the id, and a round planet's spot

import { hostedField } from './hosted.js';
import { fieldAt } from '../layers.js';
import { flatten } from '../flats.js';
import { biomeWeights } from './biomes.js';
import { paintAt, paintOf } from './biomeTint.js';
import { noiseFor } from './fnl.js';
import { chartOf } from './sphere.js';
import { sphereField } from './sphereField.js';

export const fieldKey = (spec) => (spec.round ? `${spec.id}@${spec.round.at.join(',')}${spec.hosted ? '@astra' : ''}` : spec.id);

function roundField(spec) {
  const chart = chartOf(spec.round.at, spec.round.radius);
  const f = sphereField(spec);
  return {
    heightAt: (x, z) => f.heightAt(chart.toDir(x, z)),
    biomeAt: (x, z) => f.biomeAt(chart.toDir(x, z)),
    tintAt: (x, z, grain = 0) => paintAt(spec, chart.toDir(x, z), grain),
    groundAt: (x, z, grain = 0, climate = null, offset = 0) => {
      const g = f.groundAt(chart.toDir(x, z), grain);
      // Only the streamed surface asks for this. Reuse the climate and
      // deposits that set the vertex height, including its pad and shore.
      if (climate) {
        climate[offset] = Math.round(255 * (g.warm ?? 0.5));
        climate[offset + 1] = Math.round(255 * (g.moist ?? 0.5));
        climate[offset + 2] = Math.round(255 * Math.min(1, Math.max(0, g.rock)));
        climate[offset + 3] = Math.round(255 * Math.min(1, Math.max(0, g.sed)));
      }
      return { h: g.h, tint: paintOf(spec, g.w, g.rock, g.sed) };
    },
  };
}

function stackOf(spec, b, i) {
  const seed = spec.seed + i * 101;
  const own = { seed, base: b.base ?? 0, relief: b.relief.filter((l) => l.type !== 'fnl') };
  const fnl = b.relief.filter((l) => l.type === 'fnl').map((l, k) => ({ n: noiseFor(seed + 7 + k, l.noise), height: l.height }));
  return (x, z) => {
    let h = fieldAt(own, x, z);
    for (const f of fnl) h += f.n(x, z) * f.height;
    return h;
  };
}

export function planetField(spec) {
  // (a hosted planet stands on Astra's own height: ./hosted.js)
  if (spec.hosted) return hostedField(spec);
  if (spec.round) return roundField(spec);
  const stacks = spec.biomes.map((b, i) => stackOf(spec, b, i));
  const raw = (x, z) => {
    const w = biomeWeights(spec, x, z);
    let h = 0;
    for (let i = 0; i < w.length; i++) if (w[i] > 0) h += w[i] * stacks[i](x, z);
    return h;
  };
  const flat = flatten(raw, spec.pois);
  const pits = spec.pits ?? [];
  const dug = !pits.length
    ? flat
    : (x, z) => {
        let h = flat(x, z);
        for (const p of pits) {
          const d = Math.hypot(x - p.at[0], z - p.at[1]);
          if (d < p.r) h -= p.depth * (1 - d / p.r) ** 0.85;
        }
        return h;
      };
  const step = spec.step;
  // (+ 0: a −0 from Math.round(−0.4) is 0)
  const heightAt = step ? (x, z) => Math.round(dug(x, z) / step) * step + 0 : dug;
  const biomeAt = (x, z) => {
    const w = biomeWeights(spec, x, z);
    let best = 0;
    for (let i = 1; i < w.length; i++) if (w[i] > w[best]) best = i;
    return best;
  };
  return { heightAt, biomeAt };
}
