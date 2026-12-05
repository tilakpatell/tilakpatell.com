// Moons that share a lane keep step. moonsOf (systems.js) gives each moon a
// slot of its planet's span, and a giant's eight moons in a span of two or
// three of its radii come closer than a ship parked off one needs: a sibling
// on a different rate of turn comes round and sweeps the park, or passes
// through the moon itself. Spacing them out would move the planet's extent,
// and with it every station, field, comet and thing placed by that extent,
// each an address a live link names. So the orbits stay where they are, and
// moons too close to pass each other don't pass: a lane's moons take one
// rate of turn (its innermost's), as co-orbital moons do, and stand far
// enough apart round the planet that no park of one is reached by another.
// Only `revs` and, where two stood too close in angle, `phase` change; a
// moon with room keeps both. Pure (no three.js).
//
// MOON_PARK = { reach, gap, lift, ship, skin, least, more }: the park the universe gives a moon
//   (places/cards.js's reach of 1.9 radii, ship.js's MOON_PARK of 4 past it and SHIP.height above), and
//   how far off a moving body's middle a stop is left be (ship.js's clearOf); moonLanes.test.js
//   holds them equal to the universe's own
// moonParkOff(r) → how far from a moon's middle the ship parks
// moonKeepOff(r) → how far from a moon's middle a parked ship must stay
// moonRoom(ra, rb) → the least distance between two moons' middles with either's park clear of the other
// laneAngle(a, b) → the least angle between two moons of one lane (radians), or Infinity where
//   no angle is enough; from a bound on their distance that holds all the way round, tilts and all
// lanesOf(moons) → [[k, …], …]: the moons (by index) in lanes, a lane every moon within
//   moonRoom of another of it, in the order they come
// inStep(moons) → the same moons, each lane's on its first moon's revs and clear in angle

export const MOON_PARK = Object.freeze({ reach: 1.9, gap: 4, lift: 0.3, ship: 0.15, skin: 1, least: 1, more: 0.3 });
const SLACK = 0.5; // (past the bare need, so a rounding never leaves a park on the line)
const TAU = 2 * Math.PI;

export const moonParkOff = (r) => Math.hypot(MOON_PARK.reach * r + MOON_PARK.gap, MOON_PARK.lift);
export const moonKeepOff = (r) => r + MOON_PARK.ship + Math.max(MOON_PARK.least, r * MOON_PARK.more) + MOON_PARK.skin;
export const moonRoom = (ra, rb) => Math.max(moonParkOff(ra) + moonKeepOff(rb), moonParkOff(rb) + moonKeepOff(ra)) + SLACK;

// Two moons on one rate of turn, Δ apart in angle, their circles tilted about
// the same line by δ of each other: the angle between them seen from the
// planet is never under the one whose half-sine is sin(Δ/2)·√((1 + cos δ)/2)
// (it is Δ in one plane, and least where they straddle the line the tilts
// turn about). So their distance d has d² ≥ (a − b)² + 2ab(1 + cos δ)sin²(Δ/2).
export function laneAngle(a, b) {
  const need = moonRoom(a.radius, b.radius);
  const gap = a.orbit - b.orbit;
  const k = (need * need - gap * gap) / (2 * a.orbit * b.orbit * (1 + Math.cos(a.tilt - b.tilt)));
  if (k <= 0) return 0;
  return k >= 1 ? Infinity : 2 * Math.asin(Math.sqrt(k));
}

export function lanesOf(moons) {
  const lane = moons.map((_, k) => k);
  const find = (k) => (lane[k] === k ? k : (lane[k] = find(lane[k])));
  for (let i = 0; i < moons.length; i++) {
    for (let j = i + 1; j < moons.length; j++) {
      if (Math.abs(moons[i].orbit - moons[j].orbit) < moonRoom(moons[i].radius, moons[j].radius)) lane[find(j)] = find(i);
    }
  }
  const out = new Map();
  moons.forEach((_, k) => {
    const root = find(k);
    if (!out.has(root)) out.set(root, []);
    out.get(root).push(k);
  });
  return [...out.values()];
}

// the angle from one phase round to another, either way: 0 … π
const apart = (p, q) => {
  const d = Math.abs(p - q) % TAU;
  return d > Math.PI ? TAU - d : d;
};
const clear = (m, phase, placed) => placed.every((o) => apart(phase, o.phase) >= laneAngle(m, o));
const STEPS = 720; // (half a degree a step: a moon turned no further than it needs)

export function inStep(moons) {
  const out = moons.map((m) => ({ ...m }));
  for (const lane of lanesOf(out)) {
    if (lane.length < 2) continue;
    const revs = out[lane[0]].revs;
    const placed = [];
    let fits = true;
    for (const k of lane) {
      const m = out[k];
      m.revs = revs;
      // (its own phase if that is clear of the lane's moons before it; else the nearest that is, either way round)
      let phase = clear(m, m.phase, placed) ? m.phase : null;
      for (let s = 1; phase === null && s <= STEPS / 2; s++) {
        for (const side of [1, -1]) {
          const p = (((m.phase + (side * s * TAU) / STEPS) % TAU) + TAU) % TAU;
          if (clear(m, p, placed)) {
            phase = p;
            break;
          }
        }
      }
      if (phase === null) fits = false;
      else m.phase = phase;
      placed.push(m);
    }
    // (no room left for the last of them where each took its nearest: the lane shares the round out evenly)
    if (!fits) lane.forEach((k, i) => (out[k].phase = (out[lane[0]].phase + (i * TAU) / lane.length) % TAU));
  }
  return out;
}
