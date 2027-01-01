// The wreck field's dead ships (deepspace.js's graveyard), built from the hull's kit
// (places/shipWrecks.js): a frigate snapped in two, its stern drifting off behind it; a freighter
// whose spine broke under its cargo; a gunship's bow torn off behind its bridge. Each is a ship one
// can name from its prow, bridge and engines, broken open where its decks show, a unit long.
//
// WRECKS: the three, each a plan (hull) → nothing
// buildWreck(i, { detail }) → { slots, triangles } (pure: lib/three/hull/build.js's buffers)
// wreckParts({ level, load }) → [[{ geometry, material }, …] × 3] and dispose(): a mesh a material a
//   wreck, the materials shared by all three
// wreckMesh(plan, { level, detail, scale, repeat, dead, seed, load }) → { group, materials, triangles,
//   dispose() }: one dead ship on its own, a mesh a material and the materials its own (a fight's
//   derelict, a giant's hulk), drawn `scale` world units long a plan unit; its plating a repeat every
//   `repeat` world units however big it is drawn, so its panels are a ship's beside a ship; `dead`
//   leaves out what gives light (no room lit, no lamp burning)

import * as THREE from 'three';
import { createHull } from '../../lib/three/hull/build';
import { GRIME, hullGeometry, hullMaterialsNow } from '../../lib/three/hull/materials';
import { WRECK_SHIPS } from './places/shipWrecks';
import { afterForeground } from './startAhead';

// (a field is sixty hulls, most of them far: Mid and Low take the light cut, the same hulls without their
// plates' chamfers and every other frame)
const DETAIL = { low: 0.3, mid: 0.45, high: 1, ultra: 1 };
const U = 1 / 64; // (a plan is drawn sixty-four to the unit: a wreck a unit long)
// (a repeat of the plating, in a plan's units: about a hull's width, so its panels are a deck's height;
// the texel is a repeat a TILE of the plan however small the plan is drawn)
export const TILE = 12;

export const WRECKS = Object.freeze([WRECK_SHIPS.frigate, WRECK_SHIPS.freighter, WRECK_SHIPS.gunship]);

export function buildWreck(i, { detail = 1 } = {}) {
  const hull = createHull({ detail, texel: 1 / (TILE * U), seed: `wreck-${i}` });
  hull.at([0, 0, 0], null, (q) => WRECKS[i](q), U);
  const { slots, triangles } = hull.done();
  return { slots, triangles };
}

export function wreckParts({ level = 'high', load } = {}) {
  const mats = hullMaterialsNow({ level, live: true, grime: GRIME.wreck, ...(load ? { load } : { defer: afterForeground }) });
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
      mats.cancel?.();
      for (const g of made) g.dispose();
      for (const m of Object.values(mats)) if (m?.isMaterial) m.dispose();
    },
  };
}

const LIT = new Set(['room', 'glow', 'blink']);

export function wreckMesh(plan, { level = 'high', detail, scale = U, repeat = TILE * U, dead = false, seed = 'wreck', load } = {}) {
  const hull = createHull({ detail: detail ?? DETAIL[level] ?? 1, texel: scale / repeat, seed });
  hull.at([0, 0, 0], null, (q) => plan(q), 1);
  const { slots, triangles } = hull.done();
  const mats = hullMaterialsNow({ level, live: true, grime: GRIME.wreck, ...(load ? { load } : { defer: afterForeground }) });
  const group = new THREE.Group();
  const used = new Set();
  for (const [slot, b] of Object.entries(slots)) {
    if (!mats[slot] || !b.position.length || (dead && LIT.has(slot))) continue;
    const m = new THREE.Mesh(hullGeometry(b), mats[slot]);
    m.name = `wreck:${slot}`;
    group.add(m);
    used.add(mats[slot]);
  }
  for (const m of Object.values(mats)) if (m?.isMaterial && !used.has(m)) m.dispose();
  group.scale.setScalar(scale);
  return {
    group,
    materials: [...used],
    triangles,
    dispose() {
      mats.cancel?.();
      group.removeFromParent();
      group.traverse((o) => o.isMesh && o.geometry.dispose());
      for (const m of used) m.dispose();
    },
  };
}
