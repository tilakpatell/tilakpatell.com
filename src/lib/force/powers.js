// The Force, as rules: what each power costs, how long it rests, what it
// reaches and how hard it moves what it reaches. Pure, knowing no world and
// no body: a world hands in where the one using it stands and faces, and the
// things near (each with its place, its mass and what it is), and is handed
// back who is touched and the push each one takes, which its physics applies.
// Our own design (the owner, 2026-12-15: “Force abilities, our own design”).
//
// The meter. One pool, `METER.max`, spent by each use; it fills again at
// `METER.regen` a second once `METER.pause` seconds have passed since the
// last spend, so a run of powers empties it and a breath refills it. A
// held grip drains it while it holds.
//
// The powers (POWERS):
// - push: a wave down a cone ahead; everything in it is shoved away, harder
//   the nearer and the lighter it is, with a little lift.
// - pull: the one best aimed at, drawn in.
// - grip: the one best aimed at, lifted to `rise` metres and held (draining
//   the meter) for `hold` seconds at most, then let fall, or thrown along the
//   facing at `fling` metres a second.
// - throw: the blade thrown and returned, out along the facing to `range`
//   and back to the hand; only for a body whose rig holds a blade.
// - slam: a wide push all round, with more lift; a long rest.
// - sense: the hidden and the hostile within `radius` shown, for `duration`
//   seconds, by in-world light (senseLight is its envelope).
//
//   METER, POWERS
//   createMeter() → { value, last }
//   refill(meter, now) → meter                     the pool as it stands at `now`
//   ready(state, name, now, { blade }) → true | the reason not ('rest', 'meter', 'blade', 'unknown')
//   spend(state, name, now, opts) → { ok, why?, state }   spends and starts the rest
//   aimOf(caster, at) → { distance, angle }        how far and how far off the facing
//   targetsOf(name, caster, bodies) → bodies touched, the best aimed first
//   impulseOf(name, caster, body) → [x, y, z]      the push it takes, in newton seconds
//   gripAt(t, from, rise) → the held body's height over where it was, at t seconds into the grip
//   bladeAt(t, { from, facing, range, speed }) → { at, out, home }   the thrown blade at t seconds
//   senseLight(t, duration) → 0 … 1                how lit what is sensed is, t seconds in

const DEG = Math.PI / 180;

export const METER = Object.freeze({ max: 100, regen: 14, pause: 1 });

export const POWERS = Object.freeze({
  push: Object.freeze({ cost: 18, rest: 1.2, range: 9, cone: 35 * DEG, impulse: 9, lift: 0.18 }),
  pull: Object.freeze({ cost: 15, rest: 1, range: 14, cone: 12 * DEG, impulse: 8, lift: 0.12, one: true }),
  grip: Object.freeze({ cost: 20, rest: 4, range: 12, cone: 10 * DEG, rise: 1.6, hold: 4, drain: 9, fling: 14, one: true }),
  throw: Object.freeze({ cost: 25, rest: 3, range: 16, speed: 18, width: 0.6, blade: true }),
  slam: Object.freeze({ cost: 45, rest: 12, range: 7, cone: Math.PI, impulse: 14, lift: 0.35 }),
  sense: Object.freeze({ cost: 10, rest: 8, range: 30, cone: Math.PI, duration: 4 }),
});

export const createMeter = () => ({ value: METER.max, last: -Infinity });

export function refill(meter, now) {
  const since = now - meter.last;
  if (since <= METER.pause) return meter;
  const from = Math.max(meter.last + METER.pause, meter.at ?? -Infinity);
  const gained = Number.isFinite(from) ? (now - from) * METER.regen : METER.max;
  return { ...meter, value: Math.min(METER.max, meter.value + Math.max(0, gained)), at: now };
}

// state: { meter, rests: { [name]: the time it can be used again } }
export function ready(state, name, now, { blade = false } = {}) {
  const p = POWERS[name];
  if (!p) return 'unknown';
  if (p.blade && !blade) return 'blade';
  if ((state.rests?.[name] ?? -Infinity) > now) return 'rest';
  if (refill(state.meter, now).value < p.cost) return 'meter';
  return true;
}

export function spend(state, name, now, opts) {
  const why = ready(state, name, now, opts);
  if (why !== true) return { ok: false, why, state };
  const p = POWERS[name];
  const meter = refill(state.meter, now);
  return {
    ok: true,
    state: {
      ...state,
      meter: { value: meter.value - p.cost, last: now, at: now },
      rests: { ...state.rests, [name]: now + p.rest },
    },
  };
}

// The grip's drain: what holding costs over dt, and whether it can go on.
export function holdOn(state, dt, now) {
  const meter = refill(state.meter, now);
  const value = meter.value - POWERS.grip.drain * dt;
  return { held: value > 0, state: { ...state, meter: { value: Math.max(0, value), last: now, at: now } } };
}

// caster: { at: [x, y, z], facing: [x, z] (unit) }
export function aimOf({ at, facing }, to) {
  const dx = to[0] - at[0];
  const dz = to[2] - at[2];
  const flat = Math.hypot(dx, dz);
  const distance = Math.hypot(dx, to[1] - at[1], dz);
  if (flat < 1e-9) return { distance, angle: 0 };
  const cos = (dx * facing[0] + dz * facing[1]) / flat;
  return { distance, angle: Math.acos(Math.max(-1, Math.min(1, cos))) };
}

// bodies: [{ id, at: [x, y, z], mass, hostile?, hidden? }]
export function targetsOf(name, caster, bodies) {
  const p = POWERS[name];
  if (!p || name === 'throw') return [];
  const touched = [];
  for (const body of bodies) {
    const { distance, angle } = aimOf(caster, body.at);
    if (distance > p.range || angle > p.cone) continue;
    if (name === 'sense' && !(body.hostile || body.hidden)) continue;
    touched.push({ body, distance, angle });
  }
  // the best aimed first: the angle off the facing, then the nearer
  touched.sort((a, b) => a.angle - b.angle || a.distance - b.distance);
  return (p.one ? touched.slice(0, 1) : touched).map((t) => t.body);
}

// How hard a power moves a body: its impulse, falling off to two fifths at
// its range, and a heavier body moved less (a crate of 40 kg takes it whole,
// a droid of 160 kg half; nothing takes more than its share).
export const falloff = (distance, range) => 1 - 0.6 * Math.min(1, (distance / range) ** 2);
export const massShare = (mass) => Math.min(1, Math.sqrt(40 / Math.max(1, mass)));

export function impulseOf(name, caster, body) {
  const p = POWERS[name];
  if (!p?.impulse) return [0, 0, 0];
  const dx = body.at[0] - caster.at[0];
  const dz = body.at[2] - caster.at[2];
  const flat = Math.hypot(dx, dz) || 1;
  const sign = name === 'pull' ? -1 : 1;
  const { distance } = aimOf(caster, body.at);
  const k = p.impulse * falloff(distance, p.range) * massShare(body.mass ?? 80) * (body.mass ?? 80);
  return [(sign * dx * k) / flat, p.lift * k, (sign * dz * k) / flat];
}

// The grip's rise: eased up to `rise` metres over the first second, held.
export function gripAt(t, rise = POWERS.grip.rise) {
  const u = Math.min(1, Math.max(0, t));
  return rise * u * u * (3 - 2 * u);
}

// The thrown blade: out along the facing at `speed` to `range`, then back
// at the same speed to the hand (from), which a world moves as it walks.
export function bladeAt(t, { from, facing, range = POWERS.throw.range, speed = POWERS.throw.speed }) {
  const outFor = range / speed;
  const reach = t <= outFor ? t * speed : Math.max(0, range - (t - outFor) * speed);
  return {
    at: [from[0] + facing[0] * reach, from[1], from[2] + facing[1] * reach],
    out: t <= outFor,
    home: t >= 2 * outFor,
  };
}

// The bodies the blade passes within `width` of, between two of its places.
export function bladeHits(a, b, bodies, width = POWERS.throw.width) {
  const ab = [b[0] - a[0], b[2] - a[2]];
  const len2 = ab[0] ** 2 + ab[1] ** 2;
  return bodies.filter(({ at }) => {
    const t = len2 ? Math.max(0, Math.min(1, ((at[0] - a[0]) * ab[0] + (at[2] - a[2]) * ab[1]) / len2)) : 0;
    return Math.hypot(at[0] - (a[0] + ab[0] * t), at[2] - (a[2] + ab[1] * t)) <= width;
  });
}

// Sense's light on what it finds: up over a third of a second, held, down
// over the last second.
export function senseLight(t, duration = POWERS.sense.duration) {
  if (t <= 0 || t >= duration) return 0;
  const up = Math.min(1, t / 0.33);
  const down = Math.min(1, (duration - t) / 1);
  return Math.min(up, down);
}
