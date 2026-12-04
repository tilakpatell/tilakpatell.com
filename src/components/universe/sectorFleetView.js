// The Rick and Morty sector's standing ships, drawn (sectorFleet.js has
// where they are): the wars' Meshy flagships (galaxy/models.js's
// `fedbattleship` and `councildread`), each in a slot of the scene's battle
// models, so the files are the ones the fleet war already loads. Nothing is
// loaded till the ship's first in the sector (`update`'s `here`).
//
// They are met on their hulls where the models have one (galaxy/models.js's
// `hulls`: made from what is drawn of each): shapes(out) for the scene to
// keep your ship out of (lib/combat/keepOut.js), in place of the one ball
// at each one's middle, and hit(from, to) for a shot, which does them no
// harm (they're scenery) but lands on the plating it was aimed at.
//
// createSectorFleet(parent, models: () => createModels()) → { update(t, here), solids
//   (sectorFleet.js's sectorSolids while the ship's in the sector, else none),
//   shapes(out) → out with { id, hull, pose, reach } pushed for each with a hull,
//   hit(from, to) → { id, kind, at, normal, on (its drawn holder), size } | null, dispose() }

import * as THREE from 'three';
import { sectorShips, sectorSolids } from './sectorFleet';
import { segmentHit } from '../../lib/combat/hulls';
import { drawnPose } from '../../lib/three/drawnHull';

export function createSectorFleet(parent, models) {
  const group = new THREE.Group();
  group.name = 'sector-fleet';
  group.visible = false;
  parent.add(group);
  let slots = null;
  let now = 0;
  let inSector = false;
  let ships = null; // (as last drawn)
  const POSE = drawnPose(group, 1);
  const hullOf = (kind) => models().hulls?.get(kind) ?? null;
  return {
    update(t, here) {
      now = t;
      inSector = here;
      group.visible = here;
      if (!here && !slots) return;
      if (!slots) {
        const m = models();
        slots = sectorShips(0).map((s) => {
          const slot = m.slot(s.kind, s.size);
          group.add(slot.holder);
          return slot;
        });
      }
      if (!here) return;
      models().update?.(t); // (a stand-in's moving parts, till the model's here)
      ships = sectorShips(t);
      for (let i = 0; i < ships.length; i++) {
        const s = ships[i];
        slots[i].holder.position.set(s.at[0], s.at[1], s.at[2]);
        // (a slot's model points its nose along +z; ship.js's heading 0 is −z)
        slots[i].holder.rotation.set(0, s.heading + Math.PI, 0);
      }
    },
    get solids() {
      return inSector ? sectorSolids(now) : [];
    },
    shapes(out = []) {
      if (!inSector || !ships) return out;
      for (let i = 0; i < ships.length; i++) {
        const s = ships[i];
        const hull = hullOf(s.kind);
        if (hull) out.push({ id: s.id, hull, pose: drawnPose(slots[i].holder, s.size), reach: hull.radius * s.size });
      }
      return out;
    },
    hit(from, to) {
      if (!inSector || !ships) return null;
      let best = null;
      for (let i = 0; i < ships.length; i++) {
        const s = ships[i];
        const hull = hullOf(s.kind);
        if (!hull) continue;
        // (nowhere near it: its hull isn't asked)
        if (Math.hypot(to.x - s.at[0], to.y - s.at[1], to.z - s.at[2]) > hull.radius * s.size + Math.hypot(to.x - from.x, to.y - from.y, to.z - from.z)) continue;
        const h = segmentHit(hull, drawnPose(slots[i].holder, s.size, POSE), from, to);
        if (h && (!best || h.t < best.h.t)) best = { h, s, on: slots[i].holder };
      }
      if (!best) return null;
      const { h, s, on } = best;
      return { id: s.id, kind: s.kind, at: new THREE.Vector3(h.point[0], h.point[1], h.point[2]), normal: new THREE.Vector3(h.normal[0], h.normal[1], h.normal[2]), on, size: s.size };
    },
    dispose() {
      parent.remove(group);
    },
  };
}
