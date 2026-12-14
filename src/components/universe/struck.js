// What a hunter's shot does to you, the same on every map the ship flies in (lent to the galaxy by shared/flying.js): the universe map's, and since lane 2's
// slice 6 the galaxy's, whose laser was a bare hurt (docs/superpowers/specs/2026-12-13-lane-2-targeting-and-weapons-design.md).
// - A pack's bolts landing in the same breath cost you the biggest of them, not all (lib/combat/bucket.js).
// - The hit marked where it lands on your own plating (ownHull.js): a flash, and a mark that rides the ship, a ripple
//   off the shields while they hold, a scorch once they're low. None with motion reduced.
// - A bomb's burst, a missile's and a rammer's shake the ship, as a laser doesn't (none with motion reduced).
// - An ion bolt holds the boost and the pulse drive down a moment (ION.slow): `ionHeld()`, which the scene's input reads.
// - Who hit you (state.hitBy), for the wing to go after.
//
// createStruck({ parent, flashes, reduced, state, hurt, note, scars? })
//   parent: what the ship's model hangs in (the map's group, or the galaxy's scene); flashes: the scene's flashes,
//   in `parent`'s frame; state: the scene's ({ model, shield, clock, shake, static });
//   hurt(n, from): the scene's (from: where it met you, for the HUD's arc); note(text): a word on the HUD; scars: () → the scene's hull scars when it keeps them for others too (else its own)
//   → { laser(e, scale) → the damage taken, mark(from), ionHeld(), update(dt), clear(pivot), dispose() }

import * as THREE from 'three';
import { createBucket } from '../../lib/combat/bucket';
import { createHullScars, scarTexture } from '../../lib/three/fx/hullScars';
import { ION } from './hunterRules';
import { createOwnHull } from './ownHull';

export function createStruck({ parent, flashes, reduced, state, hurt, note = () => {}, scars = null }) {
  const ownHull = createOwnHull();
  const bucket = createBucket();
  const at = new THREE.Vector3();
  let own = null; // (its own scars, where the scene keeps none)
  let ionUntil = -1;
  const scarsOf = () => (scars ? scars() : (own ??= createHullScars({ texture: scarTexture() })));

  const mark = (from) => {
    if (!from || !state.model || reduced) return;
    const on = ownHull.landed(state.model, parent.localToWorld(at.set(from.x, from.y, from.z)));
    if (!on) return;
    const up = state.shield >= 35;
    parent.worldToLocal(at.copy(on.point));
    flashes.at(at, { size: 0.3, life: 0.3, color: up ? [0.9, 1.7, 3.2] : [3.0, 1.6, 0.6] });
    try {
      scarsOf().add(state.model.pivot, on.local, on.normal, { size: on.size * (up ? 0.5 : 0.3), life: up ? 0.6 : 8, shield: up });
    } catch {
      /* (no canvas to draw the mark on: the flash stands alone) */
    }
  };

  return {
    mark,
    // a hunter's laser, bomb, missile or ram landing on you (hunterRules' 'laser' event), its damage × `scale`
    // (the map's difficulty); → what the bucket let through
    laser(e, scale = 1) {
      const taken = bucket.take(e.damage * scale, state.clock);
      if (taken > 0) hurt(taken, e.from ?? null); // (and where it met you: the HUD's arc, lane 2's slice 7)
      mark(e.from);
      state.hitBy = e.by ?? null;
      if ((e.bomb || e.missile || e.ram) && !reduced) state.shake = Math.max(state.shake, e.ram ? 0.8 : 0.5);
      if (e.ion) {
        ionUntil = state.clock + ION.slow;
        if (!reduced) state.static = Math.max(state.static ?? 0, 0.6);
        note('Ion hit: drives down');
      }
      return taken; // (what got past the bucket: the cast notes who hit you only when it was something)
    },
    ionHeld: () => state.clock < ionUntil,
    update(dt) {
      own?.update(dt);
    },
    clear(pivot) {
      own?.clear(pivot);
    },
    dispose() {
      ownHull.dispose();
      own?.dispose();
      own = null;
    },
  };
}
