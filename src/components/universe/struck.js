// What a hunter's shot does to you, the same on every map the ship flies in (lent to the galaxy by shared/flying.js): the universe map's, and since lane 2's
// slice 6 the galaxy's, whose laser was a bare hurt (docs/superpowers/specs/2026-12-13-lane-2-targeting-and-weapons-design.md).
// - A pack's bolts landing in the same breath cost you the biggest of them, not all (lib/combat/bucket.js).
// - The hit marked where it lands on your own plating (ownHull.js): a flash, and a mark that rides the ship, a ripple
//   off the shields while they hold, a scorch once they're low. None with motion reduced.
// - A bomb's burst, a missile's and a rammer's shake the ship, as a laser doesn't (none with motion reduced).
// - An ion bolt holds the boost and the pulse drive down a moment (ION.slow): `ionHeld()`, which the scene's input reads.
// - Who hit you (state.hitBy), for the wing to go after.
//
// createStruck({ parent, flashes, reduced, state, hurt, note, scars?, light? })
//   parent: what the ship's model hangs in (the map's group, or the galaxy's scene); flashes: the scene's flashes,
//   in `parent`'s frame; state: the scene's ({ model, shield, clock, shake, static });
//   hurt(n, from): the scene's (from: where it met you, for the HUD's arc); note(text): a word on the HUD; scars: () → the scene's hull scars when it keeps them for others too (else its own);
//   light({ point, normal, size, shield }): a hit's real light and sparks on your plating (lib/three/fx/hitFx.js's strike), in parent's space
// - Once the shields are low, the system that faced the shot (engines from astern, a wing from abeam, the guns from
//   ahead, the generator from above or below: lib/combat/flight/shipDamage.js), which the ship then flies, turns,
//   fires and mends by until the crew bring it back.
//   `reaches` (true): laser() itself takes the hit on to the systems; false where the scene's `hurt` calls reach()
//   → { reach(from, taken), laser(e, scale) → the damage taken, mark(from), ionHeld(), update(dt), clear(pivot), dispose(),
//     worn() → what is left of the ship, damage(), worst(), mend(dt, k), repair() }   (state.ship: where the ship is)

import * as THREE from 'three';
import { createBucket } from '../../lib/combat/bucket';
import { createHullScars, scarTexture } from '../../lib/three/fx/hullScars';
import { ION } from './hunterRules';
import { createOwnHull } from './ownHull';
import { conj, fromAngles, rotate } from '../../lib/flight/orient';
import { createDamage, effectsOf, hitPart, mend, partFacing, worst } from '../../lib/combat/flight/shipDamage';

// what the HUD says of the system a hit got through to
const WORDS = { engines: 'Engines hit', wings: 'Wing hit', guns: 'Guns hit', shields: 'Shield generator hit' };

// The flash where a shot marks your plating: a spark on the hull, not a ball round the ship. It was 0.3 across, twice
// the ship's own radius (ship.js's SHIP.radius, 0.15), and three times over white, so the bloom spread it into an
// orange cloud bigger than the X-wing that hid it whenever it was hit with the shields low. Now a third of the
// ship's radius, hot enough to bloom a little and no more; the shield's blue while they hold, the hull's orange after.
export const HIT_FLASH = Object.freeze({ size: 0.05, life: 0.25, shield: Object.freeze([0.6, 1.1, 2]), hull: Object.freeze([1.9, 1, 0.4]) });

export function createStruck({ parent, flashes, reduced, state, hurt, note = () => {}, scars = null, reaches = true, light = null }) {
  const ownHull = createOwnHull();
  const bucket = createBucket();
  const at = new THREE.Vector3();
  const sc = new THREE.Vector3();
  const sc2 = new THREE.Vector3();
  let own = null; // (its own scars, where the scene keeps none)
  let ionUntil = -1;
  // Battle damage (lib/combat/flight/shipDamage.js): once the shields are low a hit reaches the system that faces
  // it, and the ship flies, turns, fires and mends by what is left (worn(), read by the scene each frame)
  const damage = createDamage();
  const fx = effectsOf(damage, {});
  const way = [0, 0, 0];
  const reach = (from, taken) => {
    const s = state.ship;
    if (!s || !from || !(taken > 0)) return;
    way[0] = from.x - s.x;
    way[1] = from.y - s.y;
    way[2] = from.z - s.z;
    const [x, y, z] = rotate(conj(fromAngles(s.heading || 0, s.pitch || 0, s.bank || 0)), way);
    const part = partFacing(x, y, z);
    if (hitPart(damage, part, taken, state.shield) > 0) {
      effectsOf(damage, fx);
      note(`${WORDS[part]}: ${Math.round(damage[part] * 100)}%`);
    }
  };
  const scarsOf = () => (scars ? scars() : (own ??= createHullScars({ texture: scarTexture() })));

  const mark = (from) => {
    if (!from || !state.model || reduced) return;
    const on = ownHull.landed(state.model, parent.localToWorld(at.set(from.x, from.y, from.z)));
    if (!on) return;
    const up = state.shield >= 35;
    parent.worldToLocal(at.copy(on.point));
    flashes.at(at, { size: HIT_FLASH.size, life: HIT_FLASH.life, color: up ? HIT_FLASH.shield : HIT_FLASH.hull });
    // (and real light there, off the plating toward where the bolt came from: a flare on the shields while they hold)
    if (light) {
      // (the hull's reach in the map's units: the pivot's own, through its scale and the map's)
      const k = state.model.pivot.getWorldScale(sc).x / Math.max(1e-9, parent.getWorldScale(sc2).x);
      light({ point: at, normal: { x: from.x - at.x, y: from.y - at.y, z: from.z - at.z }, size: on.size * k, shield: up });
    }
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
      const kind = e.ion ? 'ion' : e.ram ? 'ram' : e.missile || e.bomb ? 'missile' : 'fighter';
      if (taken > 0) hurt(taken, e.from ?? null, kind); // (and where it met you: the HUD's arc, lane 2's slice 7)
      if (reaches) reach(e.from, taken); // (and, the shields low, the system that faced it; a scene whose every hit takes one road, its `hurt`, calls reach there)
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
    // what battle damage has left of the ship: { speed, accel, turn, roll, boost, cadence, regen } (the same object,
    // kept up to date), and the systems themselves for a readout
    // any hit that met you at `from` and cost `taken`: the system that faced it, the shields low. A scene calls this
    // from the one place every hit passes (its `hurt`: a hunter's shot, another pilot's, a turbolaser's, a
    // character's bolt, a rock), and makes the sight with `reaches: false` so a hunter's is not counted twice
    reach,
    // a crash: mass is no respecter of shields, so the system the contact faced takes `damage` whatever they hold
    // (lib/combat/flight/impact.js's share of the crash, from shipHits.js); → the system, or null
    crash(from, amount) {
      const s = state.ship;
      if (!s || !from || !(amount > 0)) return null;
      way[0] = from.x - s.x;
      way[1] = from.y - s.y;
      way[2] = from.z - s.z;
      const [x, y, z] = rotate(conj(fromAngles(s.heading || 0, s.pitch || 0, s.bank || 0)), way);
      const part = partFacing(x, y, z);
      if (!(hitPart(damage, part, amount, 0) > 0)) return null;
      effectsOf(damage, fx);
      note(`${WORDS[part]}: ${Math.round(damage[part] * 100)}%`);
      return part;
    },
    worn: () => fx,
    damage: () => damage,
    worst: () => worst(damage),
    // the crew mending it, a frame (`k`: a droid's hand, quicker)
    mend(dt, k = 1) {
      mend(damage, dt, k);
      effectsOf(damage, fx);
    },
    // whole again (a new ship, a dock's repair)
    repair() {
      Object.assign(damage, createDamage());
      effectsOf(damage, fx);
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
