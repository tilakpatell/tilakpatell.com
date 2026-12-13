// The planet powers' arithmetic that needs no scene (play.js's): which
// world the nose is on, where a held world is carried and a towed one
// trails, how long a world takes to boil away, and how loud and how hard a
// blow is felt from where the ship is. Pure (no three.js).
//
//   pickTarget(bodies, from, nose, range) → the body the nose is most on (near.js's records), or null
//     (a world counts while the nose is within CONE of its edge; the one nearest the nose's line wins)
//   liftPoint(from, nose, r, d0, age, reach) → where Luke carries a world: ahead of the nose, drawn in as the hold goes on
//   towPoint(from, at, r, gap) → where Walt's magnet holds a world: on the line to it, `gap` off the RV's back
//   boilTime(r, dur) → seconds of the beam a world of radius r takes to boil away
//   feel(d, r, big) → { k (loudness, 0…1), shake (0…1) } for a blow d away to a world of radius r
//   offNose(from, nose, at, r) → radians the nose is off the world's edge (0 on it)
//   bySize(v, r, lo, hi) → v for a world 40 across (r 20), less for a bigger one, more for a smaller (by the root, kept in lo…hi times)

export const CONE = 0.2; // (radians past a world's edge that still count as on it)
const BOIL_R = 40; // (a world this big takes the beam's own time; a smaller less, a bigger more)

const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const len = (v) => Math.hypot(v[0], v[1], v[2]);
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

export function offNose(from, nose, at, r) {
  const d = sub(at, from);
  const dist = len(d);
  if (dist <= r) return 0;
  const cos = Math.max(-1, Math.min(1, dot(d, nose) / dist));
  return Math.max(0, Math.acos(cos) - Math.asin(Math.min(1, r / dist)));
}

export function pickTarget(bodies, from, nose, range) {
  let best = null;
  let bestOff = Infinity;
  for (const b of bodies) {
    if (b.gone || b.ready === false) continue;
    const at = b.at ?? b.solid?.at;
    const r = b.row?.radius ?? 0;
    if (!at || !(r > 0)) continue;
    const d = sub(at, from);
    const dist = len(d) - r;
    if (dist > range || dot(d, nose) <= 0) continue;
    const off = offNose(from, nose, at, r);
    if (off > CONE) continue;
    // (nearest the line first; a world the line runs through, the nearest of those)
    const score = off + (off === 0 ? dist / range / 100 : 0);
    if (score < bestOff) {
      bestOff = score;
      best = b;
    }
  }
  return best;
}

export function liftPoint(from, nose, r, d0, age, reach = 2.6) {
  const d = Math.max(reach * r, d0 - 40 * age);
  return [from[0] + nose[0] * d, from[1] + nose[1] * d, from[2] + nose[2] * d];
}

export function towPoint(from, at, r, gap = 50) {
  const d = sub(at, from);
  const dist = len(d) || 1;
  const k = (gap + r) / dist;
  return [from[0] + d[0] * k, from[1] + d[1] * k, from[2] + d[2] * k];
}

export function boilTime(r, dur = 8) {
  return dur * Math.max(0.7, Math.min(2, r / BOIL_R));
}

export function bySize(v, r, lo = 0.3, hi = 1.5) {
  return v * Math.max(lo, Math.min(hi, Math.sqrt(20 / Math.max(1, r))));
}

export function feel(d, r, big = true) {
  const k = Math.max(0, Math.min(1, 1 - d / (5000 + r * 20)));
  const shake = Math.max(0, Math.min(1, 1 - d / (r * 18 + 400))) * (big ? 1 : 0.4);
  return { k: Math.max(k, d < 9000 ? 0.05 : 0), shake };
}
