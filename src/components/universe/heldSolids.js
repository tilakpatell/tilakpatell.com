// What a world holds round it that a ship meets, not flies through: the
// models parked on its orbits or its spots (Marvel's gauntlet, Optimus and
// Megatron, the Black Pearl, the RV, Mario on his pole …), the things built
// for it that go round it (the One Ring, Michael's mug, Invincible's broken
// moon and its pieces, the two flyers), and what a builder sets as its own
// (the Infinity Stones: infinityStones.js). The owner, 2026-12-09: moons,
// the ships held in a world's orbit and Invincible's debris ring were
// “still not solid … fix this”. (The debris ring's rocks are a rock field,
// glanced off and broken as the belt's are: planets.js's `rockRing`, joined
// to the scene's rock fields.)
//
// Each is a ball where it was last drawn. A slot's model is fitted to its
// slot's size along its longest side (kit.js's `fit`), centred on its holder,
// so its ball is half that across and counts once the model's in (not while
// the slot waits on it). What a builder makes itself it names with its own
// radius (`p.held`). A model that is the planet itself (a slot's `skin`)
// is the planet's own solid already.
//
// heldBalls(p, group) → (out) => pushes { id, at, r, reach } in the world's
//   own axes (the planet's middle at the origin), or null when it holds none
// orbitSolids(planets, ship, out) → the balls round the worlds near the ship,
//   in the map's axes, for the scene's step and its autopilot

import * as THREE from 'three';

// the slots a planet parks models in, and what it built and named itself
function heldOf(p) {
  const slots = [p.slot, ...Object.values(p.slots ?? {})].filter((s) => s?.holder && !s.skin);
  return [...slots.map((s) => ({ obj: s.holder, r: s.size / 2, wait: true })), ...(p.held ?? [])];
}

export function heldBalls(p, group, id = 'world') {
  const held = heldOf(p);
  if (!held.length) return null;
  const v = new THREE.Vector3();
  return (out) => {
    held.forEach((h, i) => {
      // (a slot's ball only once its model's in it)
      if (h.wait && !h.obj.children.length) return;
      if (!h.obj.visible) return;
      group.worldToLocal(h.obj.getWorldPosition(v));
      out.push({ id: `held:${id}:${i}`, at: [v.x, v.y, v.z], r: h.r, reach: h.r * 2 });
    });
    return out;
  };
}

// what goes round the worlds near a ship that it meets (each built planet's
// `solids`), for the scene's step and its autopilot to steer round: within
// three of a world's radii, out past where it parks
export function orbitSolids(planets, ship, out = []) {
  out.length = 0;
  for (const p of planets) {
    if (!p.solids) continue;
    const at = p.group.position;
    if (Math.hypot(ship.x - at.x, ship.y - at.y, ship.z - at.z) < p.radius * 3) p.solids(out);
  }
  return out;
}
