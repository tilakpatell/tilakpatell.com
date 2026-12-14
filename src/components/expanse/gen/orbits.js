// Orbits on the shared clock: where a generated planet or moon is at a given
// time, worked out from the time alone so every pilot sees it in the same
// place. Each goes round a whole number of times in FINE cycles of
// ORBIT_CYCLE seconds, so the end of them meets the start of the next with no
// jump. Pure (no three.js), so it runs in Node.
//
// Everything in a system goes round one way: anticlockwise seen from above
// (about +Y, right-handed), a planet round its star, a moon round its planet
// and a companion round its star (companions.js) alike, as a system made from
// one spinning disc does.
//
// ORBIT_CYCLE (seconds, a power of two so the phase is exact), REV_K (the turns
// a cycle at an orbit of 1000), FINE (the cycles a phase is taken over)
// revsFor(orbit) → turns a cycle, a whole number of 1/FINE (at least one); nearer in, faster
// turnAt(revs, t) → radians round at t, in [0, 2π): 0 at the start of every FINE cycles
// spaceTime(nowMs) → the shared clock, in seconds
// orbitAt(planet, t) → [x, y, z]: the planet round its star
// moonAt(moon, planet, t) → [x, y, z]: the moon round its planet
// bodiesAt(system, t) → [{ id, kind: 'star' | 'planet' | 'moon', at, r }]

export const ORBIT_CYCLE = 65536;
export const REV_K = 4;
// (whole turns a cycle would round a year past 1,900 out to one turn, and give
// neighbours one year between them: in sixty-four cycles, 2^22 s, the law holds
// to a part in a hundred out to the generator's edge at 2,600. The hand-made
// worlds' WORLD_CYCLE, lib/space/year.js, is the same sixty-four)
export const FINE = 64;

const TAU = 2 * Math.PI;

// Kepler's: the period goes with the orbit to the 3/2, so the turns a cycle
// go with its inverse.
export function revsFor(orbit) {
  return Math.max(1, Math.round(REV_K * FINE * Math.pow(1000 / orbit, 1.5))) / FINE;
}

export function spaceTime(nowMs) {
  return nowMs / 1000;
}

// Only the fraction of FINE cycles matters. Dividing by a power of two is
// exact, so the fraction keeps its precision however far t has run; revs · FINE
// is whole, so a turn on whole turns a cycle is where it was before FINE.
export function turnAt(revs, t) {
  const f = t / (ORBIT_CYCLE * FINE);
  const k = revs * FINE * (f - Math.floor(f));
  return TAU * (k - Math.floor(k));
}

// Rodrigues' formula: v turned by theta about the unit axis n.
function rotate(v, n, theta) {
  const c = Math.cos(theta);
  const s = Math.sin(theta);
  const d = (n[0] * v[0] + n[1] * v[1] + n[2] * v[2]) * (1 - c);
  return [
    v[0] * c + (n[1] * v[2] - n[2] * v[1]) * s + n[0] * d,
    v[1] * c + (n[2] * v[0] - n[0] * v[2]) * s + n[1] * d,
    v[2] * c + (n[0] * v[1] - n[1] * v[0]) * s + n[2] * d,
  ];
}

// Solve Kepler's equation relative to apoapsis, where the saved orbit starts.
// The outputs scale the original radial vector and its tangent. The outer
// radius is one. Four steps reach floating-point accuracy for these orbits.
function apoapsisPosition(turn, inwardShare) {
  const eccentricity = inwardShare / (2 - inwardShare);
  const major = 1 / (1 + eccentricity);
  let anomaly = turn;
  for (let i = 0; i < 4; i++) {
    const cos = Math.cos(anomaly);
    anomaly -= (anomaly + eccentricity * Math.sin(anomaly) - turn) / (1 + eccentricity * cos);
  }
  return [
    major * (Math.cos(anomaly) + eccentricity),
    major * Math.sqrt(1 - eccentricity * eccentricity) * Math.sin(anomaly),
  ];
}

export function orbitAt(planet, t) {
  const { at, centre } = planet;
  const r0 = [at[0] - centre[0], at[1] - centre[1], at[2] - centre[2]];
  // Y × r0, then r0 × that: the part of up that is square to r0, so a level
  // orbit turns about Y. Straight above or below, there is no plane to keep.
  const yx = [r0[2], 0, -r0[0]];
  const m = [r0[1] * yx[2] - r0[2] * yx[1], r0[2] * yx[0] - r0[0] * yx[2], r0[0] * yx[1] - r0[1] * yx[0]];
  const ml = Math.hypot(m[0], m[1], m[2]);
  const n = ml > 0 ? [m[0] / ml, m[1] / ml, m[2] / ml] : [0, 1, 0];
  const angle = turnAt(planet.revs, t);
  if (ml > 0 && planet.inwardShare > 0) {
    const [along, across] = apoapsisPosition(angle, planet.inwardShare);
    return [
      centre[0] + r0[0] * along + (n[1] * r0[2] - n[2] * r0[1]) * across,
      centre[1] + r0[1] * along + (n[2] * r0[0] - n[0] * r0[2]) * across,
      centre[2] + r0[2] * along + (n[0] * r0[1] - n[1] * r0[0]) * across,
    ];
  }
  const p = rotate(r0, n, angle);
  return [centre[0] + p[0], centre[1] + p[1], centre[2] + p[2]];
}

export function moonAt(moon, planet, t) {
  // (back from its phase: anticlockwise from above, as its planet goes)
  const a = moon.phase - turnAt(moon.revs, t);
  const x = moon.orbit * Math.cos(a);
  const z = moon.orbit * Math.sin(a);
  const c = Math.cos(moon.tilt);
  const s = Math.sin(moon.tilt);
  const [px, py, pz] = orbitAt(planet, t);
  // The circle lies in the x-z plane, then tilts about x.
  return [px + x, py - z * s, pz + z * c];
}

export function bodiesAt(system, t) {
  const out = [{ id: system.id, kind: 'star', at: system.at, r: system.star.size }];
  for (const planet of system.planets) {
    out.push({ id: planet.id, kind: 'planet', at: orbitAt(planet, t), r: planet.radius });
    for (const moon of planet.moonList || []) {
      out.push({ id: moon.id, kind: 'moon', at: moonAt(moon, planet, t), r: moon.radius });
    }
  }
  return out;
}
