// The wreck field's dead hulls (deepspace.js's graveyard), built from the hull's kit in place of
// three shapes of boxes and cones in one flat grey: a long hull broken open, a stub of one with its
// wing torn off beside it, and a raft of scrap plate on a snapped frame, each a unit long, plated in
// patches, dark inside, a lamp or two still lit.
//
// WRECKS: the three, each a plan (hull) → nothing
// buildWreck(i, { detail }) → { slots, triangles } (pure: lib/three/hull/build.js's buffers)
// wreckParts({ level, load }) → [[{ geometry, material }, …] × 3] and dispose(): a mesh a material a
//   wreck, the materials shared by all three

import { createHull } from '../../lib/three/hull/build';
import { hullGeometry, hullMaterialsNow } from '../../lib/three/hull/materials';
import { PAINT, hulk, truss } from './places/stationParts';

// (a field is sixty hulls, most of them far: Mid and Low take the light cut, the same hulls without their
// plates' chamfers and every other frame)
const DETAIL = { low: 0.3, mid: 0.45, high: 1, ultra: 1 };
const U = 1 / 64; // (a plan is drawn sixty-four to the unit: a wreck a unit long)

export const WRECKS = Object.freeze([
  (h) => hulk(h, 62, 9.5, { paint: PAINT.bone, lamps: 3 }),
  (h) => {
    h.at([8, 0, 0], null, (q) => hulk(q, 38, 12, { paint: PAINT.steel, lamps: 2 }));
    // its wing, torn off and turning beside it
    h.at([-18, 9, 16], [0.5, 0.4, 0.3], (q) => {
      q.box('worn', [26, 1, 14], { bevel: 0.2, color: PAINT.steel });
      q.at([0, 0.6, 0], [-Math.PI / 2, 0, 0], (p) => p.plates('plating', 25, 13, { min: 3, color: PAINT.bone, gap: 0.3, lift: 0.3, thick: 0.12, tone: 0.2 }));
      q.beam('dark', [-13, 0, -7], [-20, -3, -12], 0.5, { seg: 6, color: PAINT.graphite });
    });
  },
  (h) => {
    truss(h, 56, 3.2, { chord: 0.4 });
    for (let i = 0; i < 6; i++)
      h.at([-22 + i * 9 + h.rand() * 3, (h.rand() - 0.5) * 8, (h.rand() - 0.5) * 10], [h.rand() * 1.2, h.rand() * 2, h.rand() * 1.2], (q) => {
        q.box('worn', [8 + q.rand() * 7, 0.5, 6 + q.rand() * 5], { bevel: 0.1, color: [PAINT.rust, PAINT.steel, PAINT.olive][i % 3] });
        q.fine((f) => f.at([0, 0.3, 0], [-Math.PI / 2, 0, 0], (p) => p.plates('plating', 7, 5, { min: 2, color: PAINT.bone, gap: 0.3, tone: 0.25, thick: 0.1 })));
      });
    h.at([20, 4, 0], [0.3, 0, 0.5], (q) => q.cyl('dark', 3.2, 10, { seg: 16, color: PAINT.graphite }));
  },
]);

export function buildWreck(i, { detail = 1 } = {}) {
  const hull = createHull({ detail, texel: 1 / 30, seed: `wreck-${i}` });
  hull.at([0, 0, 0], null, (q) => WRECKS[i](q), U);
  const { slots, triangles } = hull.done();
  return { slots, triangles };
}

export function wreckParts({ level = 'high', load } = {}) {
  const mats = hullMaterialsNow({ level, live: true, ...(load ? { load } : {}) });
  const made = [];
  const wrecks = WRECKS.map((_, i) =>
    Object.entries(buildWreck(i, { detail: DETAIL[level] ?? 1 }).slots)
      .filter(([slot, b]) => mats[slot] && b.position.length)
      .map(([slot, b]) => {
        const geometry = hullGeometry(b);
        made.push(geometry);
        return { geometry, material: mats[slot] };
      }),
  );
  return {
    wrecks,
    dispose() {
      for (const g of made) g.dispose();
      for (const m of Object.values(mats)) if (m?.isMaterial) m.dispose();
    },
  };
}
