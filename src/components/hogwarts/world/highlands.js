// The far Highlands' colour, for the hills past the ground's edge (ground.js's `past`): in place of one grey-green
// band by height, a range read as mountains. Heather and moor grass on the low shoulders, bare rock above in cool
// slate and warm brown beds, snow lying on the high flats and streaking down the gullies of the crags above the
// snow line, and the air between: layers of cool blue-grey haze that thicken with distance and sit in the low
// ground, so each ridge behind is paler than the one in front. Pure TSL over a seed the module holds.
//
//   createHighlands() → { look(position, normal, { camera, snow }) → vec3 (the range's linear colour), seed }
//     snow: 0…1 how much the weather has laid on the whole land (uSnow), added to the high snow's reach

import * as THREE from 'three';
import { float, length, mix, normalize, smoothstep, uniform, vec3 } from 'three/tsl';
import { noiseWith } from '../../../lib/three/noiseNodes';

const C = (hex) => new THREE.Color(hex);
const col = (c) => vec3(c.r, c.g, c.b);
const HEATHER = C(0x4a3646);
const MOOR = C(0x555232);
const SLATE = C(0x363a44);
const BROWN = C(0x5b5148);
const SNOW = C(0xdbe6f4);
const HAZE = C(0x7f93b3); // (a cool blue-grey, the far ridges' air)

export const SNOW_LINE = 118; // m: where the high snow begins on a fair day, ragged by the noise
export const MIST = { from: 260, to: 2100, layer: [30, 230] };

export function createHighlands() {
  const seed = uniform(new THREE.Vector3(2.9, 8.3, 4.1));
  const { noise } = noiseWith(seed, { octaves: 3 });
  function look(position, normal, { camera, snow = float(0) }) {
    const p = position;
    const n = normalize(normal);
    const steep = smoothstep(0.3, 0.62, n.y.oneMinus());
    const grain = noise(p.mul(0.045)).mul(0.5).add(0.5);
    const fine = noise(p.mul(0.37)).mul(0.5).add(0.5);
    // the beds: tilted strata across the crags, a slate and a brown, so the faces are banded and not one grey
    const bed = noise(vec3(p.x.mul(0.012).add(p.z.mul(0.008)), p.y.mul(0.11), p.z.mul(0.012))).mul(0.5).add(0.5);
    const rock = mix(col(SLATE), col(BROWN), smoothstep(0.3, 0.72, bed.mul(0.7).add(grain.mul(0.3)))).mul(fine.mul(0.5).add(0.75));
    const low = mix(col(HEATHER), col(MOOR), smoothstep(0.4, 0.62, grain)).mul(fine.mul(0.4).add(0.8));
    const bare = smoothstep(46, 118, p.y.add(grain.sub(0.5).mul(46))).max(steep.mul(0.9));
    const ground = mix(low, rock, bare).toVar();
    // snow: on the flats above the line, in streaks down the gullies of the crags, thin where it is steep
    const line = float(SNOW_LINE).add(grain.sub(0.5).mul(52)).sub(snow.mul(80));
    const streak = smoothstep(0.38, 0.66, noise(p.mul(vec3(0.06, 0.016, 0.06))).mul(0.5).add(0.5).add(fine.mul(0.1)));
    const cover = smoothstep(line, line.add(46), p.y).mul(steep.mul(streak.mul(0.85)).add(steep.oneMinus().mul(0.95)));
    ground.assign(mix(ground, col(SNOW).mul(fine.mul(0.12).add(0.9)), cover.min(1)));
    // the air: cool haze thickening with distance, thicker in the low ground, so the ranges stand in layers
    const dist = length(p.sub(camera));
    const far = smoothstep(MIST.from, MIST.to, dist);
    const layer = smoothstep(MIST.layer[1], MIST.layer[0], p.y).mul(0.35).add(0.65);
    return mix(ground, col(HAZE).mul(0.62), far.mul(layer).mul(0.78));
  }
  return { seed, look };
}
