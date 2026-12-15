// A ship too big for any bay holds station outside: a Star Destroyer, at
// its true 1,600 m (src/data/hulls.js), is longer than a home station is
// wide and docks at none, lands on no world and goes down no trench. The
// owner, 2026-12-15: “Star Destroyer should be scaled correctly, and if we
// can't dock we can't; we just linger outside”. Pure, tested.
//
// holdOff(ship, bodies, length) → { ship, body }: `ship` ({ x, y, z,
// heading, pitch, speed }) kept `length` (its own, map units) clear of each
// body's air (`bodies`: [{ id, at: [x, y, z], r, air }], `air` the top of its
// air, its radius where it has none), put back on that line if it is inside
// it and stopped if its nose is into the body; `body`, the id of the one it
// is holding off, or null.

const noseOf = (s) => {
  const h = s.heading ?? 0;
  const p = s.pitch ?? 0;
  return [-Math.sin(h) * Math.cos(p), Math.sin(p), -Math.cos(h) * Math.cos(p)];
};

// what it says, holding off a station (dock), a world it can't come down to (land), a world it comes down to hover over when
// you land (descend: the map's own, footScene.js), or anything else (in)
export const HOLD_LINES = Object.freeze({
  dock: 'Too large to dock: holding station outside.',
  land: 'Too large to land: holding station outside.',
  descend: 'Holding over the air: land to come down and hover.',
  in: 'Too large to go in: holding station outside.',
});

// how far from a body's middle a ship `length` long holds off it
export const holdAt = (body, length) => (body.air ?? body.r) + length;

export function holdOff(ship, bodies, length) {
  if (!ship || !(length > 0)) return { ship, body: null };
  for (const b of bodies) {
    const R = holdAt(b, length);
    const dx = ship.x - b.at[0];
    const dy = ship.y - b.at[1];
    const dz = ship.z - b.at[2];
    const d = Math.sqrt(dx * dx + dy * dy + dz * dz);
    if (d >= R || d === 0) continue;
    const k = R / d;
    const f = noseOf(ship);
    const into = f[0] * -dx + f[1] * -dy + f[2] * -dz > 0; // (its nose toward the body's middle)
    return { ship: { ...ship, x: b.at[0] + dx * k, y: b.at[1] + dy * k, z: b.at[2] + dz * k, speed: into ? 0 : ship.speed }, body: b.id };
  }
  return { ship, body: null };
}
