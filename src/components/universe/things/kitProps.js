// The small built things an event brings, put together from the hull's kit as the lattice's things are
// (things/built.js): a drifting cache (a cargo container, ribbed, banded, its beacon lamp on top), a
// navigation buoy (a plated drum on a thruster cone, solar wings, a mast and its lamp) and an engine
// block a salvage tug tows (a housing, its bells, its mounts torn off the hull it came from). Each is the
// same thing on every level, lighter lower down, weathered as the kit's things are, and sized as the
// shape it replaced was.
//
// KIT_PROPS: { [kind]: { size, plan } }: its longest side in the world's units, and its plan
// buildKitProp(kind, { detail }) → { slots, triangles, k } (pure: k scales the plan to `size`, about its middle)
// kitProp(kind, { level, fade, grime, load }) → { group, materials, triangles, dispose() }: a mesh a
//   material, the materials its own (fade: they can be faded, transparent), the maps laid on as they come

import * as THREE from 'three';
import { createHull } from '../../../lib/three/hull/build';
import { GRIME, hullGeometry, hullMaterialsNow } from '../../../lib/three/hull/materials';
import { LIGHT, PAINT, drum, mast, navLight, solarWing } from '../places/stationParts';
import { engines } from '../places/shipWrecks';
import { afterForeground } from '../startAhead';

const TILE = 12; // (a repeat of the plating, in a plan's units)
// (what each is built to: these are a few thousand triangles whole, and a container's ribs or an engine's fins
// are what it is, so no level goes under the kit's FINE: Low and Mid are rounder curves' fewer segments alone)
const DETAIL = { low: 0.7, mid: 0.85, high: 1, ultra: 1 };
const times = (c, k) => [c[0] * k, c[1] * k, c[2] * k];

// a cargo container along x, 30 long: ribbed sides, dark end frames and corner castings, a latch, a lamp
function cache(h) {
  const [L, H, D] = [30, 17, 17];
  h.box('plating', [L, H, D], { bevel: 0.6, color: PAINT.olive }); // (panelled: the worn set reads flat close by)
  h.fine((f) => {
    for (const s of [-1, 1])
      for (let i = 0; i < 9; i++) f.at([-L / 2 + 2.5 + i * 3.1, 0, s * (D / 2 + 0.15)], null, (q) => q.box('worn', [1, H - 2.4, 0.5], { bevel: 0.15, color: times(PAINT.olive, 0.82) }));
  });
  for (const s of [-1, 1]) {
    h.at([s * (L / 2 - 0.8), 0, 0], null, (q) => q.box('dark', [1.8, H + 0.6, D + 0.6], { bevel: 0.25, color: PAINT.graphite }));
    for (const y of [-1, 1]) for (const z of [-1, 1]) h.at([s * (L / 2 - 0.4), y * (H / 2), z * (D / 2)], null, (q) => q.box('dark', [1.6, 1.6, 1.6], { bevel: 0.2, color: PAINT.dark }));
  }
  h.at([L / 2 + 0.25, -1, 3], null, (q) => q.box('worn', [0.4, 5, 2.2], { bevel: 0.1, color: PAINT.steel }));
  h.at([4, H / 2 + 0.6, 0], null, (q) => q.cyl('dark', 1.2, 1.2, { seg: 12, color: PAINT.graphite }));
  h.at([4, H / 2 + 1.5, 0], null, (q) => navLight(q, LIGHT.amber, 0.6));
}

// a navigation buoy up y, 30 high: a thruster cone, a plated drum, solar wings, a mast and its lamp
function buoy(h) {
  h.at([0, -10, 0], null, (q) => q.cyl('dark', 2.2, 6, { seg: 16, r2: 4.6, color: PAINT.graphite, bevel: 0.3 }));
  drum(h, 6, 12, { paint: PAINT.bone, accent: PAINT.hazard, cols: 10, window: false }); // (no one aboard: no windows)
  h.at([0, 6.4, 0], null, (q) => q.cyl('plating', 4, 1, { seg: 20, r2: 2.4, color: PAINT.steel, bevel: 0.2 }));
  for (const s of [-1, 1]) h.at([s * 6.2, 0, 0], [0, s < 0 ? Math.PI : 0, 0], (q) => solarWing(q, 14, 5));
  h.at([0, 7, 0], null, (q) => mast(q, 11, { r: 0.5, light: LIGHT.white }));
}

// an engine block towed: its housing and bells along +x, its mounts torn off the hull it was cut from
function engine(h) {
  engines(h, 10, 9, { paint: PAINT.steel, bells: 2, len: 12 });
  // each bell's skirt, flared past its throat, and the feed lines run back along the housing to it
  const r = Math.min(10 / 2.6, 9) * 0.42;
  for (const z of [-2.5, 2.5]) {
    h.at([12.6 + r * 1.8, 0, z], [0, 0, -Math.PI / 2], (q) =>
      q.lathe('worn', [[r, 0], [r * 1.12, r * 0.5], [r * 1.38, r * 1.1], [r * 1.56, r * 1.7], [r * 1.5, r * 1.72], [r * 0.9, r * 0.3]], { seg: 20, color: times(PAINT.steel, 0.7), soft: true }),
    );
    for (const y of [-1, 1]) h.beam('worn', [3, y * 4.9, z + y * 0.6], [13.4, y * 1.5, z + y * 0.4], 0.28, { seg: 8, color: PAINT.steel });
    h.at([12.9, 0, z], [0, 0, -Math.PI / 2], (q) => q.ring('dark', r * 0.74, 0.5, 0.5, { seg: 20, color: PAINT.graphite }));
  }
  h.at([-0.6, 0, 0], null, (q) => q.box('dark', [1.2, 9.6, 10.6], { bevel: 0.2, color: [0.012, 0.011, 0.01] }));
  for (const [y, z] of [
    [3.5, 3.5],
    [-3.5, 3.5],
    [3.5, -3.5],
    [-3.5, -3.5],
  ])
    h.beam('dark', [0, y, z], [-3 - Math.abs(y + z) * 0.2, y * 1.1, z * 1.1], 0.5, { square: true, color: PAINT.graphite });
}

export const KIT_PROPS = Object.freeze({
  cache: { size: 3.2, plan: cache },
  buoy: { size: 11, plan: buoy },
  engine: { size: 9, plan: engine },
});

const frames = new Map();
// the plan's scale to its size and its middle, from the whole plan's bounds (so every cut of it is the same
// size, about the same point: where it is put is its middle, which a tow line or a beam is drawn to)
function frameOf(kind) {
  if (!frames.has(kind)) {
    const h = createHull({ detail: 1, dry: true, seed: `prop-${kind}` });
    KIT_PROPS[kind].plan(h);
    const { bounds } = h.done();
    const k = KIT_PROPS[kind].size / Math.max(...[0, 1, 2].map((i) => bounds.max[i] - bounds.min[i]));
    frames.set(kind, { k, middle: [0, 1, 2].map((i) => (bounds.max[i] + bounds.min[i]) / 2) });
  }
  return frames.get(kind);
}

export function buildKitProp(kind, { detail = 1 } = {}) {
  const { k, middle } = frameOf(kind);
  const h = createHull({ detail, texel: 1 / (TILE * k), seed: `prop-${kind}` });
  h.at(middle.map((v) => -v * k), null, (q) => KIT_PROPS[kind].plan(q), k);
  const { slots, triangles } = h.done();
  return { slots, triangles, k };
}

export const PROP_DETAIL = DETAIL;

export function kitProp(kind, { level = 'mid', fade = false, grime = GRIME.thing, load } = {}) {
  const mats = hullMaterialsNow({ level, live: true, grime, ...(load ? { load } : { defer: afterForeground }) });
  const { slots, triangles } = buildKitProp(kind, { detail: DETAIL[level] ?? 1 });
  const group = new THREE.Group();
  group.name = `kit-${kind}`;
  const used = new Set();
  for (const [slot, b] of Object.entries(slots)) {
    if (!mats[slot] || !b.position.length) continue;
    const m = new THREE.Mesh(hullGeometry(b), mats[slot]);
    m.name = `${kind}:${slot}`;
    group.add(m);
    used.add(mats[slot]);
  }
  const materials = [...used];
  if (fade) for (const m of materials) m.transparent = true;
  return {
    group,
    materials,
    triangles,
    dispose() {
      mats.cancel?.();
      group.removeFromParent();
      group.traverse((o) => o.isMesh && o.geometry.dispose());
      for (const m of Object.values(mats)) if (m?.isMaterial) m.dispose();
    },
  };
}
