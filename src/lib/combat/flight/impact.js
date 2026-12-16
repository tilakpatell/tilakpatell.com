// What happens when two bodies in a fight collide: a ship and a ship, a rock, a
// piece of wreck, a capital ship's hull. One rule serves every pair. An impact
// has an energy, from the two masses and how fast they close along the contact's
// normal. A glancing one is a scrape: both keep most of their way and are spun.
// A square one throws the lighter back and can break a part. Shields are no
// shelter from mass. Momentum is kept and nothing gains speed from a crash.
// The design is
// docs/superpowers/specs/2026-12-15-space-combat-crash-and-destruction-design.md
// section 1. Pure: no imports, no three, no React; vectors are plain [x, y, z].

export const IMPACT = Object.freeze({
  square: 0.5, // (the cosine at or over which a hit is square; under it, a scrape)
  bounce: 0.25, // (the restitution along the normal of a square hit)
  scrapeKeep: 0.85, // (the share of the tangential speed each keeps in a scrape)
  scrapeShare: 0.25, // (the share of the energy a scrape turns into damage)
  perDamage: 40, // (energy: mass units times speed squared, that is one point of damage)
  most: 80, // (the most damage one impact gives one body)
  spinMost: 4, // (radians a second: the most spin an impact adds)
});

const positive = (m) => typeof m === 'number' && m > 0; // (NaN and a string are not a mass)

// how much of two masses takes part in a crash: a body that cannot be moved
// (Infinity) leaves the other as the whole of it
export function reducedMass(m1, m2) {
  if (!positive(m1) || !positive(m2)) return 0;
  if (!Number.isFinite(m1)) return m2;
  if (!Number.isFinite(m2)) return m1;
  return (m1 * m2) / (m1 + m2);
}

// how fast two bodies close along `normal` (a unit vector from body 2 toward body
// 1): nothing when they are parting
export function closing(v1, v2, normal) {
  const d = -((v1[0] - v2[0]) * normal[0] + (v1[1] - v2[1]) * normal[1] + (v1[2] - v2[2]) * normal[2]);
  return d > 0 ? d : 0;
}

// how head-on a hit is: the closing speed over the whole speed of one across the
// other, so 1 is square and 0 a pass along the surface
export function squareness(v1, v2, normal) {
  const dx = v1[0] - v2[0];
  const dy = v1[1] - v2[1];
  const dz = v1[2] - v2[2];
  const l = Math.sqrt(dx * dx + dy * dy + dz * dz);
  if (l < 1e-9) return 0;
  const s = closing(v1, v2, normal) / l;
  return s < 0 ? 0 : s > 1 ? 1 : s;
}

// the share of a crash's damage one body takes: the other's mass over the two
// together, so the lighter takes more; against a body that cannot be moved, the
// finite one takes all of it and the infinite one none
const damageShare = (self, other) => {
  if (!positive(self) || !Number.isFinite(self)) return 0;
  return Number.isFinite(other) ? other / (self + other) : 1;
};

// `a` and `b`: { mass, vel }, `normal` a unit vector from b toward a. Neither is
// touched: the new velocities are new arrays.
export function impact(a, b, normal) {
  const close = closing(a.vel, b.vel, normal);
  const square = squareness(a.vel, b.vel, normal);
  const va = [a.vel[0], a.vel[1], a.vel[2]];
  const vb = [b.vel[0], b.vel[1], b.vel[2]];
  const mu = reducedMass(a.mass, b.mass);
  // (parting; or a body with no mass, which is nothing to hit; or two that cannot be moved, which do not move)
  if (close === 0 || !(mu > 0) || !Number.isFinite(mu)) {
    return { kind: 'none', closing: 0, square, energy: 0, a: { vel: va, damage: 0 }, b: { vel: vb, damage: 0 } };
  }
  const energy = 0.5 * mu * close * close;
  const kind = square >= IMPACT.square ? 'square' : 'scrape';
  const ia = Number.isFinite(a.mass) ? 1 / a.mass : 0;
  const ib = Number.isFinite(b.mass) ? 1 / b.mass : 0;
  // the kick along the normal, shared so momentum is kept: what a gains, b loses
  const j = (1 + (kind === 'square' ? IMPACT.bounce : 0)) * mu * close;
  for (let i = 0; i < 3; i += 1) {
    va[i] += normal[i] * (j * ia);
    vb[i] -= normal[i] * (j * ib);
  }
  if (kind === 'scrape') {
    // the slip across the surface is rubbed down, the two bodies sharing it the
    // other way round to their masses, so the lighter is spun and dragged more
    const rx = a.vel[0] - b.vel[0];
    const ry = a.vel[1] - b.vel[1];
    const rz = a.vel[2] - b.vel[2];
    const rn = rx * normal[0] + ry * normal[1] + rz * normal[2];
    const tx = (rx - rn * normal[0]) * (IMPACT.scrapeKeep - 1);
    const ty = (ry - rn * normal[1]) * (IMPACT.scrapeKeep - 1);
    const tz = (rz - rn * normal[2]) * (IMPACT.scrapeKeep - 1);
    const both = ia + ib;
    if (both > 0) {
      va[0] += tx * (ia / both); va[1] += ty * (ia / both); va[2] += tz * (ia / both);
      vb[0] -= tx * (ib / both); vb[1] -= ty * (ib / both); vb[2] -= tz * (ib / both);
    }
  }
  let total = energy / IMPACT.perDamage;
  if (kind === 'scrape') total *= IMPACT.scrapeShare;
  return {
    kind,
    closing: close,
    square,
    energy,
    a: { vel: va, damage: Math.min(total * damageShare(a.mass, b.mass), IMPACT.most) },
    b: { vel: vb, damage: Math.min(total * damageShare(b.mass, a.mass), IMPACT.most) },
  };
}

// the turn an impulse gives a body when it lands off its middle: the arm from the
// middle to where it lands, crossed with the push, over the body's inertia
export function spin(point, centre, impulse, inertia) {
  if (!(inertia > 0) || !Number.isFinite(inertia)) return [0, 0, 0];
  const ax = point[0] - centre[0];
  const ay = point[1] - centre[1];
  const az = point[2] - centre[2];
  const t = [
    (ay * impulse[2] - az * impulse[1]) / inertia,
    (az * impulse[0] - ax * impulse[2]) / inertia,
    (ax * impulse[1] - ay * impulse[0]) / inertia,
  ];
  const l = Math.sqrt(t[0] * t[0] + t[1] * t[1] + t[2] * t[2]);
  if (l > IMPACT.spinMost) {
    const k = IMPACT.spinMost / l;
    return [t[0] * k, t[1] * k, t[2] * k];
  }
  return t;
}
