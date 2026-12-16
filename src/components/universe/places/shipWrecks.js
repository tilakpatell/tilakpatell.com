// The parts of a dead ship, and the three ships the wreck field is made of: built from the hull's kit
// (lib/three/hull/build.js) as stationParts.js's parts are, so a wreck reads as a ship one could name
// from far off (its prow, its bridge, its engines) and as a ship broken open from close by (decks
// and bulkheads where its back snapped, plating torn back ragged and scorched round the break).
// Pure, in the plan's own units (a ship about sixty-four long, along x, its prow to -x, up +y).
//
//   section(h, len, w, hgt, { paint, open, decks, tear })   a hull section along x, open and torn at
//       one end ('+x' or '-x') or both: plated outside, dark inside, its decks and bulkheads showing
//   prow(h, len, w, hgt, { paint, keel })   a ship's bow from x 0 out to -len: a chamfered section
//       lofted to a blunt point, its keel swept up
//   engines(h, w, hgt, { paint, bells })   an engine block from x 0 aft: a housing, bells, fins
//   bridge(h, w, hgt, d, { paint, lit })   a bridge tower: a block, a band of windows forward, a mast
//   containers(h, n, { box, colors })   a row of shipping containers on a deck
//   WRECK_SHIPS: { frigate, freighter, gunship }: the field's three, each a plan (hull) → nothing
//   dreadnought(h): a capital ship's hulk, ninety long and eight across (a giant's, things/gargantuans.js):
//       its back broken amidships, the stern drifting off its line; slim enough to lie in the capsule its
//       solid and its far image are (a radius of 0.14 of its half-length)

import { LIGHT, PAINT, truss, turret, windows } from './stationParts';

const times = (c, k) => [c[0] * k, c[1] * k, c[2] * k];
const SCORCH = [0.012, 0.011, 0.01];
const GUNMETAL = [0.16, 0.19, 0.24]; // (a warship's blue-grey, light enough to read under a far star)

// A cross-section of w by hgt with its corners cut (c), as eight points in y–z, round from the keel.
const ring8 = (w, hgt, c, x, dy = 0) => {
  const [a, b] = [w / 2, hgt / 2];
  return [
    [x, -b + dy, -a + c],
    [x, -b + dy, a - c],
    [x, -b + c + dy, a],
    [x, b - c + dy, a],
    [x, b + dy, a - c],
    [x, b + dy, -a + c],
    [x, b - c + dy, -a],
    [x, -b + c + dy, -a],
  ];
};

// faces between two rings of points (A at the near end, B at the far), and a cap on B
function loft(h, slot, A, B, color, cap = true) {
  for (let i = 0; i < A.length; i++) {
    const j = (i + 1) % A.length;
    h.quad(slot, A[i], A[j], B[j], B[i], { color });
  }
  if (cap) for (let i = 1; i + 1 < B.length; i++) h.quad(slot, B[0], B[i], B[i + 1], null, { color });
}

// A bow from x 0 to -len: the hull's full section at 0, narrowing to a blunt prow whose keel sweeps up.
export function prow(h, len, w, hgt, { paint = PAINT.bone, keel = 0.3 } = {}) {
  const c = Math.min(w, hgt) * 0.18;
  const mid = ring8(w * 0.86, hgt * 0.9, c * 0.9, -len * 0.55, hgt * keel * 0.3);
  const tip = ring8(w * 0.22, hgt * 0.34, c * 0.25, -len, hgt * keel);
  loft(h, 'plating', ring8(w, hgt, c, 0), mid, paint, false);
  loft(h, 'plating', mid, tip, times(paint, 0.92));
  // (a dark band where the two lofts meet, a prow cap, and strakes down its flanks: what reads close by)
  h.at([-len * 0.55, hgt * keel * 0.3, 0], null, (q) => q.box('dark', [0.5, hgt * 0.92, w * 0.88], { bevel: 0.1, color: PAINT.graphite }));
  h.fine((f) => {
    for (const s of [-1, 1])
      for (let k = 0; k < 3; k++) {
        const y = -hgt * 0.2 + k * hgt * 0.2;
        f.beam('worn', [-len * 0.08, y, s * (w / 2 + 0.06)], [-len * 0.5, y + hgt * keel * 0.25, s * (w * 0.43 + 0.08)], 0.12, { square: true, color: times(paint, 0.7) });
      }
  });
}

// One run of a broken slab: plated strips from the closed end, each torn off at its own length, a
// scorched edge where it ends. The slab lies in x–z at y 0 (its outside +y), `w` across.
function torn(h, len, w, { paint, strips, tear, dir }) {
  const sw = w / strips;
  for (let i = 0; i < strips; i++) {
    const l = len - h.rand() * tear;
    const z = -w / 2 + sw * (i + 0.5);
    const x = dir * (-len / 2 + l / 2);
    h.at([x, 0, z], null, (q) => {
      // the slab (dark: what is seen of it from inside), the plates on its outside, the scorched edge
      q.box('worn', [l, 0.4, sw - 0.05], { bevel: 0.05, color: times(paint, 0.22) });
      q.at([0, 0.2, 0], [-Math.PI / 2, 0, 0], (p) => p.plates('plating', l - 0.2, sw - 0.15, { min: 2.2, color: paint, gap: 0.1, lift: 0.05, thick: 0.05, tone: 0.07 }));
      q.at([dir * (l / 2 - 0.5), 0.12, 0], null, (p) => p.box('dark', [1.2, 0.72, sw - 0.02], { bevel: 0.1, color: SCORCH }));
    });
  }
}

// A hull section along x, w wide (z) and hgt high: open and torn at `open` ('+x', '-x' or 'both').
export function section(h, len, w, hgt, { paint = PAINT.bone, open = '+x', decks = 2, tear = 6 } = {}) {
  const dir = open === '-x' ? -1 : 1;
  const both = open === 'both';
  const slab = (pos, rot, span) => h.at(pos, rot, (q) => torn(q, len, span, { paint, strips: Math.max(2, Math.round(span / 4)), tear: both ? tear * 0.6 : tear, dir }));
  // roof and floor, the two sides (each slab turned so its outside looks out)
  slab([0, hgt / 2, 0], null, w);
  slab([0, -hgt / 2, 0], [Math.PI, 0, 0], w);
  slab([0, 0, w / 2], [Math.PI / 2, 0, 0], hgt);
  slab([0, 0, -w / 2], [-Math.PI / 2, 0, 0], hgt);
  // the closed end's bulkhead
  if (!both) h.at([-dir * (len / 2 - 0.2), 0, 0], null, (q) => q.box('worn', [0.4, hgt, w], { bevel: 0.1, color: times(paint, 0.3) }));
  // the decks inside, each torn shorter than the hull round it, its edge a dark girder; bulkheads between
  // them, rooms seen into from the break
  for (let k = 1; k <= decks; k++) {
    const y = -hgt / 2 + (hgt * k) / (decks + 1);
    const l = len - tear * (0.4 + h.rand() * 0.8);
    h.at([dir * (-len / 2 + l / 2), y, 0], null, (q) => {
      q.box('worn', [l, 0.3, w - 0.9], { bevel: 0.05, color: times(paint, 0.32) });
      q.at([dir * (l / 2 - 0.15), -0.25, 0], null, (g) => g.box('dark', [0.3, 0.5, w - 1], { bevel: 0.05, color: PAINT.graphite }));
    });
  }
  h.fine((f) => {
    const rooms = Math.max(2, Math.round(len / 7));
    for (let i = 1; i < rooms; i++) {
      const x = -len / 2 + (len * i) / rooms;
      if (dir * x > len / 2 - tear * 1.4) continue; // (none where the decks are torn away)
      for (const s of [-1, 1]) f.at([x, 0, s * w * 0.22], null, (q) => q.box('dark', [0.25, hgt - 0.8, w * 0.3], { bevel: 0.04, color: PAINT.dark }));
    }
    // a lamp or two still burning in the rooms
    for (let i = 0; i < 2; i++) {
      const x = dir * (len / 2 - tear * (1.6 + f.rand() * 2));
      f.at([x, -hgt / 2 + (hgt * (1 + Math.floor(f.rand() * decks))) / (decks + 1) - 0.4, (f.rand() - 0.5) * w * 0.6], null, (q) => q.box('glow', [0.8, 0.12, 0.3], { bevel: 0, color: times(LIGHT.amber, 0.25 + f.rand() * 0.3) }));
    }
  });
  // the frames at the break: the hull's ribs standing out past its torn skin, some of them gone
  const end = dir * (len / 2);
  for (let i = 0; i < 3; i++) {
    const x = end - dir * (i * 1.8 + 0.6);
    const keep = (k) => (i === 0 ? k % 2 === 0 : h.rand() > 0.25);
    const c = [
      [x, -hgt / 2, -w / 2],
      [x, -hgt / 2, w / 2],
      [x, hgt / 2, w / 2],
      [x, hgt / 2, -w / 2],
    ];
    for (let k = 0; k < 4; k++) if (keep(k)) h.beam('dark', c[k], c[(k + 1) % 4], 0.22, { square: true, color: PAINT.graphite });
  }
  // plates peeled back at the break, bent out from the hull
  h.fine((f) => {
    for (let i = 0; i < 4; i++) {
      const side = i % 2 ? 1 : -1;
      const up = i < 2;
      f.at([end - dir * 0.8, up ? hgt / 2 : side * 0.2 * hgt, up ? side * w * 0.25 : side * (w / 2)], [up ? dir * (0.4 + f.rand() * 0.5) : 0, up ? 0 : side * dir * (0.5 + f.rand() * 0.5), 0], (q) =>
        q.at([dir * 1.6, 0, 0], null, (p) => p.box('worn', [3.2, 0.14, 2.6], { bevel: 0.03, color: times(paint, 0.5) })),
      );
    }
  });
}

// An engine block from x 0 aft (+x): a housing, its bells out of the back, radiator fins off its flanks.
export function engines(h, w, hgt, { paint = PAINT.steel, bells = 3, len = 12 } = {}) {
  h.at([len / 2, 0, 0], null, (q) => {
    q.box('plating', [len, hgt, w], { bevel: Math.min(w, hgt) * 0.12, color: paint });
    q.at([0, hgt / 2 + 0.02, 0], [-Math.PI / 2, 0, 0], (p) => p.plates('plating', len - 0.8, w - 0.8, { min: 2.2, color: paint, gap: 0.1, lift: 0.05, thick: 0.05, tone: 0.07 }));
    q.at([len / 2 + 0.3, 0, 0], null, (p) => p.box('dark', [0.6, hgt * 0.9, w * 0.9], { bevel: 0.15, color: PAINT.graphite }));
  });
  const r = Math.min(w / (bells + 0.6), hgt) * 0.42;
  for (let i = 0; i < bells; i++) {
    const z = (i - (bells - 1) / 2) * (w / bells);
    h.at([len + 0.6 + r * 0.9, 0, z], [0, 0, -Math.PI / 2], (q) => {
      q.cyl('dark', r * 0.6, r * 1.8, { seg: 16, r2: r, color: PAINT.graphite, bevel: 0.08 });
      // (a bell's throat, burnt dark)
      q.fine((f) => f.at([0, r * 0.88, 0], null, (m) => m.cyl('dark', r * 0.86, 0.1, { seg: 16, color: SCORCH })));
    });
  }
  for (const s of [-1, 1])
    h.at([len * 0.25, 0, s * (w / 2 + 0.15)], [0, 0, 0], (q) =>
      q.fine((f) => {
        for (let k = 0; k < 4; k++) f.at([k * len * 0.18, 0, s * 0.65], null, (m) => m.box('dark', [0.2, hgt * 0.7, 1.3], { bevel: 0.04, color: PAINT.graphite }));
      }),
    );
}

// A bridge tower: a block over the hull, a band of windows across its front (-x) and a mast on top.
export function bridge(h, w, hgt, d, { paint = PAINT.bone, lit = 0.25 } = {}) {
  h.box('plating', [d, hgt, w], { bevel: Math.min(w, hgt, d) * 0.14, color: paint });
  h.at([-d / 2 - 0.02, hgt * 0.15, 0], [0, -Math.PI / 2, 0], (q) => windows(q, w * 0.8, hgt * 0.28, { cols: Math.max(4, Math.round(w / 1.2)), lit, light: LIGHT.cool, proud: 0.12 }));
  h.at([0, hgt / 2, 0], null, (q) => {
    q.box('dark', [d * 0.6, 0.5, w * 0.5], { bevel: 0.1, color: PAINT.graphite });
    q.beam('dark', [0, 0, 0], [0, hgt * 1.1, 0], 0.14, { seg: 6, color: PAINT.steel });
    q.fine((f) => f.beam('dark', [0, hgt * 0.7, -w * 0.25], [0, hgt * 0.7, w * 0.25], 0.08, { seg: 5, color: PAINT.steel }));
  });
}

// A row of n shipping containers along x on a spine's deck, each banded at its ends, one or two gone.
export function containers(h, n, { box = [3.6, 3, 4], colors = [PAINT.rust, PAINT.olive, PAINT.amber, PAINT.steel] } = {}) {
  const [bx, by, bz] = box;
  for (let i = 0; i < n; i++) {
    if (h.rand() < 0.15) continue;
    const c = colors[Math.floor(h.rand() * colors.length)];
    h.at([(i - (n - 1) / 2) * (bx + 0.3), 0, 0], [0, 0, (h.rand() - 0.5) * 0.06], (q) => {
      q.box('worn', [bx, by, bz], { bevel: 0.12, color: c });
      for (const s of [-1, 1]) q.at([s * (bx / 2 - 0.2), 0, 0], null, (m) => m.box('dark', [0.3, by + 0.08, bz + 0.08], { bevel: 0.05, color: PAINT.graphite }));
    });
  }
  // the deck they stand on
  h.at([0, -by / 2 - 0.2, 0], null, (q) => q.box('dark', [n * (bx + 0.3) + 0.4, 0.4, bz + 0.6], { bevel: 0.08, color: PAINT.graphite }));
}

// ── The three ships of the field ──

// A frigate snapped in two: its fore half (prow, bridge, decks showing aft), its stern drifting off
// behind, the engines still on it.
function frigate(h) {
  const [w, hgt] = [9, 7.5];
  h.at([-6, 0, 0], null, (q) => {
    q.at([-10, 0, 0], null, (p) => prow(p, 16, w, hgt, { paint: PAINT.bone }));
    section(q, 20, w, hgt, { paint: PAINT.bone, open: '+x', decks: 2, tear: 7 });
    q.at([-4, hgt / 2 + 2.2, 0], null, (p) => bridge(p, w * 0.55, 4, 6, { paint: PAINT.bone, lit: 0.3 }));
    q.at([4, hgt / 2 + 0.4, 0], null, (p) => turret(p, 1.4));
  });
  // the stern, turned a little as it drifted apart
  h.at([19, -1.5, 1.5], [0.12, 0.22, -0.1], (q) => {
    section(q, 12, w, hgt, { paint: PAINT.bone, open: '-x', decks: 2, tear: 4 });
    q.at([6, 0, 0], null, (p) => engines(p, w * 0.95, hgt * 0.9, { paint: PAINT.steel, bells: 3, len: 5 }));
  });
}

// A freighter whose spine broke: its bridge and crew block forward, a truss spine snapped in the
// middle with its cargo racks, the engines aft on what is left of it.
function freighter(h) {
  h.at([-22, 0, 0], null, (q) => {
    q.at([-5, 0, 0], null, (p) => prow(p, 9, 8, 6.5, { paint: PAINT.steel, keel: 0.15 }));
    section(q, 10, 8, 6.5, { paint: PAINT.steel, open: '+x', decks: 2, tear: 3 });
    q.at([-2, 4.6, 0], null, (p) => bridge(p, 5, 2.8, 4.5, { paint: PAINT.steel, lit: 0.2 }));
  });
  // the spine, in two pieces bent off line where it snapped, a rack of cargo on each
  h.at([-12, 0, 0], [0, 0.04, 0.05], (q) => {
    q.at([7, 0, 0], null, (p) => truss(p, 14, 1.3, { chord: 0.3 }));
    q.at([6, 3.4, 0], null, (p) => containers(p, 3));
  });
  h.at([7, -0.8, 0.6], [0.06, -0.12, -0.12], (q) => {
    q.at([0, 0, 0], null, (p) => truss(p, 12, 1.3, { chord: 0.3 }));
    q.at([-1, -3.4, 0], [Math.PI, 0, 0], (p) => containers(p, 2, { colors: [PAINT.rust, PAINT.steel, PAINT.bone] }));
    q.at([6, 0, 0], null, (p) => engines(p, 8, 6, { paint: PAINT.steel, bells: 2, len: 9 }));
  });
}

// A gunship's bow: its prow and forward guns, torn off behind its bridge, the decks open aft, a run of
// its hull plating drifting beside it.
function gunship(h) {
  const [w, hgt] = [10, 6];
  h.at([-4, 0, 0], null, (q) => {
    q.at([-14, 0, 0], null, (p) => prow(p, 22, w, hgt, { paint: GUNMETAL, keel: 0.2 }));
    section(q, 28, w, hgt, { paint: GUNMETAL, open: '+x', decks: 1, tear: 9 });
    q.at([2, hgt / 2 + 2, 0], null, (p) => bridge(p, w * 0.5, 3.4, 7, { paint: GUNMETAL, lit: 0.15 }));
    for (const x of [-10, -3]) q.at([x, hgt / 2 + 0.3, 0], null, (p) => turret(p, 1.6, { color: PAINT.graphite }));
  });
  // a run of its plating, torn away whole, drifting beside it
  h.at([16, 5, -9], [0.5, 0.7, 0.3], (q) => {
    q.box('worn', [12, 0.4, 7], { bevel: 0.08, color: times(GUNMETAL, 0.3) });
    q.at([0, 0.2, 0], [-Math.PI / 2, 0, 0], (p) => p.plates('plating', 11.6, 6.6, { min: 2.4, color: GUNMETAL, gap: 0.14, lift: 0.12, thick: 0.08 }));
    for (const z of [-2, 2]) q.beam('dark', [-6, -0.3, z], [6, -0.3, z], 0.2, { square: true, color: PAINT.graphite });
  });
}

// A capital ship's hulk, its prow to -x: a long prow, the fore hull broken open amidships with its bridge
// and gun houses along its back, and the stern drifted off its line behind it with its engines.
export function dreadnought(h) {
  const [w, hgt] = [8, 6];
  h.at([-12, 0, 0], null, (q) => {
    q.at([-15, 0, 0], null, (p) => prow(p, 18, w, hgt, { paint: GUNMETAL, keel: 0.18 }));
    section(q, 30, w, hgt, { paint: GUNMETAL, open: '+x', decks: 2, tear: 8 });
    q.at([-2, hgt / 2 + 1.2, 0], null, (p) => bridge(p, w * 0.45, 2.2, 7, { paint: GUNMETAL, lit: 0 }));
    for (const x of [-12, -7, 6]) q.at([x, hgt / 2 + 0.3, 0], null, (p) => turret(p, 1.3, { color: PAINT.graphite }));
  });
  // the stern, its keel bent off line where the back broke
  h.at([18, -0.6, 0.5], [0.05, 0.08, -0.04], (q) => {
    section(q, 24, w, hgt, { paint: GUNMETAL, open: '-x', decks: 2, tear: 6 });
    q.at([12, 0, 0], null, (p) => engines(p, w * 0.95, hgt * 0.9, { paint: PAINT.steel, bells: 3, len: 8 }));
  });
}

export const WRECK_SHIPS = Object.freeze({ frigate, freighter, gunship });
