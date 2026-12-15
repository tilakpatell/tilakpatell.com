// A giant derelict hulk, built from the hull's kit with the wreck field's own ship parts (places/shipWrecks.js):
// a capital ship long dead, its back broken in two places. A prow, eight hull sections down a truss spine
// (each torn open at an end, its decks showing, some knocked off line), a bridge tower, an engine block aft.
// It is drawn at a ship's own scale, a deck a deck and a window a window, and there is simply a great deal of
// it: no part is a small ship's blown up. Its length lies along z, its bridge up y, two units long (its
// gargantuan's size is its half length), which is the frame the shape it replaced had. Pure.
//   HULK: { length (in the plan's units), sections }; HULK_TILE: a repeat of the plating, in the plan's units
//   buildHulk({ detail, seed }) → { slots, triangles }
import { createHull } from '../../../lib/three/hull/build';
import { PAINT, truss } from '../places/stationParts';
import { bridge, engines, prow, section } from '../places/shipWrecks';

export const HULK = Object.freeze({ length: 440, sections: 8 });
export const HULK_TILE = 22;
const [W, H] = [34, 24];

function plan(h) {
  const step = 44;
  const x0 = -HULK.length / 2 + 46;
  // the spine, in three runs bent where the back broke
  h.at([x0 + step * 0.8, 0, 0], null, (q) => truss(q, step * 2.4, 4, { chord: 0.6 }));
  h.at([x0 + step * 3.6, -3, 2], [0.03, 0.05, -0.06], (q) => truss(q, step * 2.6, 4, { chord: 0.6 }));
  h.at([x0 + step * 6.3, 2, -3], [-0.04, -0.07, 0.05], (q) => truss(q, step * 2.2, 4, { chord: 0.6 }));
  h.at([x0 - 20, 0, 0], null, (q) => prow(q, 52, W * 0.9, H * 0.9, { paint: PAINT.bone, keel: 0.25 }));
  for (let i = 0; i < HULK.sections; i++) {
    // (the breaks: after the third section and after the sixth, what is aft of each knocked off line and adrift)
    const off = i < 3 ? [0, 0, 0, 0] : i < 6 ? [-3, 2, 0.05, 12] : [2, -3, -0.07, 24];
    const k = 1 - 0.3 * (Math.abs(i - 3) / 4); // (fullest amidships, finer to the bow and the stern)
    // one hull: each section runs on into the next, its torn end inside it, but at a break, where the tear shows
    const open = i < 3 || i === 5 ? '+x' : '-x';
    const jit = () => (h.rand() - 0.5) * 0.02;
    h.at([x0 + i * step + off[3], off[0], off[1]], [jit(), off[2] + jit(), jit()], (q) => {
      section(q, step + 12, W * k, H * k, { paint: i % 3 === 1 ? PAINT.steel : PAINT.bone, open, decks: 4, tear: 10 + (i % 3) * 3 });
      if (i === 2) q.at([-4, (H * k) / 2 + 6, 0], null, (p) => bridge(p, W * 0.5, 12, 16, { paint: PAINT.bone, lit: 0.08 }));
      // (a deckhouse along its back and a keel fairing under it, so its outline is a ship's and not a box's)
      if (i !== 2) q.at([0, (H * k) / 2 + 2, 0], null, (p) => p.box('plating', [step * 0.7, 4, W * k * 0.45], { bevel: 1.2, color: PAINT.steel }));
      q.at([0, -(H * k) / 2 - 1.5, 0], null, (p) => p.box('worn', [step * 0.9, 3, W * k * 0.3], { bevel: 1, color: PAINT.graphite }));
    });
  }
  h.at([x0 + HULK.sections * step + 14, -3, 2], [0.02, -0.07, 0.04], (q) => engines(q, W * 0.9, H * 0.85, { paint: PAINT.steel, bells: 4, len: 26 }));
}

export function buildHulk({ detail = 1, seed = 'hulk' } = {}) {
  // (its length to two units and its middle to the point it is put at, from the whole plan's bounds)
  const dry = createHull({ detail: 1, dry: true, seed: `hulk-${seed}` });
  plan(dry);
  const { bounds } = dry.done();
  const k = 2 / (bounds.max[0] - bounds.min[0]);
  const mid = (bounds.max[0] + bounds.min[0]) / 2;
  const h = createHull({ detail, texel: 1 / (HULK_TILE * k), seed: `hulk-${seed}` });
  // (the plan is drawn along x, bow to -x: turned so its length lies along z)
  h.at([0, 0, 0], [0, -Math.PI / 2, 0], (q) => q.at([-mid * k, 0, 0], null, (p) => plan(p), k));
  const { slots, triangles } = h.done();
  return { slots, triangles };
}
