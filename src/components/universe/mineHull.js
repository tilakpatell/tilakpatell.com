// A mine built from the hull's kit (lib/three/hull/build.js), a unit across its ball: an armoured sphere
// in two pressed shells, banded at its waist and its tropics, twelve contact horns at an icosahedron's
// corners (a collar, a tapered horn, a cap: what sets it off), plates bolted over its seams, and a lamp's
// housing on its pole (the lamp is drawn by createMines, blinking). Pure.
//   buildMine({ detail }) → { slots, triangles }
//   MINE_TILE: a repeat of the plating, in the plan's units
import { createHull } from '../../lib/three/hull/build';
import { PAINT } from './places/stationParts';

const U = 1 / 16; // (the plan is drawn sixteen to the unit: its ball's radius 8, half a unit)
export const MINE_TILE = 6;
const R = 8;
const times = (c, k) => [c[0] * k, c[1] * k, c[2] * k];

export function buildMine({ detail = 1 } = {}) {
  const h = createHull({ detail, texel: 1 / (MINE_TILE * U), seed: 'mine' });
  h.at([0, 0, 0], null, (q) => {
    // the two shells, pressed: a little flattened at the seam, darker steel
    for (const s of [-1, 1]) {
      const arc = [];
      for (let i = 0; i <= 8; i++) {
        const a = (i / 8) * (Math.PI / 2);
        arc.push([Math.max(0.2, R * Math.cos(a)), s * (0.3 + R * Math.sin(a) * 0.98)]);
      }
      // (panelled plate: the dark set has no seams to read close by)
      q.lathe('plating', s > 0 ? arc : arc.reverse(), { seg: 24, color: times(PAINT.graphite, 1.6), soft: true });
    }
    // the bands: the seam's flange, and two at its tropics
    q.ring('worn', R + 0.15, 1.2, 1.4, { seg: 32, color: PAINT.steel });
    for (const s of [-1, 1]) q.at([0, s * R * 0.62, 0], null, (m) => m.ring('dark', R * 0.8, 0.5, 0.5, { seg: 28, color: times(PAINT.graphite, 0.8) }));
    // the horns at an icosahedron's corners: collar, horn, cap with a hazard band
    const t = (1 + Math.sqrt(5)) / 2;
    const corners = [
      [-1, t, 0], [1, t, 0], [-1, -t, 0], [1, -t, 0],
      [0, -1, t], [0, 1, t], [0, -1, -t], [0, 1, -t],
      [t, 0, -1], [t, 0, 1], [-t, 0, -1], [-t, 0, 1],
    ];
    for (const c of corners) {
      const l = Math.hypot(...c);
      const d = c.map((v) => v / l);
      if (d[1] > 0.95) continue; // (the pole is the lamp's)
      const p = (r) => d.map((v) => v * r);
      q.beam('worn', p(R - 0.4), p(R + 1), 0.9, { seg: 10, color: PAINT.steel });
      q.beam('dark', p(R + 1), p(R + 4.2), 0.42, { seg: 8, color: PAINT.graphite });
      q.beam('plating', p(R + 4.1), p(R + 4.9), 0.55, { seg: 8, color: PAINT.hazard });
    }
    // plates bolted over the seam, between the horns
    q.fine((f) => {
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2 + 0.2;
        f.at([Math.sin(a) * (R + 0.75), 0, Math.cos(a) * (R + 0.75)], [0, a, 0], (m) => m.box('worn', [2.4, 2.2, 0.3], { bevel: 0.08, color: times(PAINT.steel, 0.8) }));
      }
    });
    // the lamp's housing on its pole
    q.at([0, R + 0.4, 0], null, (m) => m.cyl('dark', 1.4, 1.2, { seg: 14, color: PAINT.graphite, bevel: 0.15 }));
  }, U);
  const { slots, triangles } = h.done();
  return { slots, triangles };
}
