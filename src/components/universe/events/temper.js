// How each kind of creature takes a pilot (species.js's tempers), as rules:
// a mood a group keeps, sensed each frame from how near the ship is, how
// fast it comes and whether it shoots, and how that mood bends each one off
// the way its own rules (herds.js, things/layout.js) have it going. Pure (no
// React, DOM or three.js), tested in Node.
//
// Each temper is its own steering, not one rule with other numbers (the
// research: seek, flee, pursue and wander, chosen by what the animal is):
// - curious: a slow ship near is paced by the nearest (it seeks a point
//   beside you and faces you); a fast one, or a shot, sends the group diving
//   and quickening, and a group shot at is never curious again that visit
// - jumper: a ship is let be, however it flies; a shot near sends them into
//   hyperspace one after another, each lunging forward in a flash
// - skittish: each keeps a flight distance that grows with the ship's speed
//   (and doubles once shot at); a ship coming in over a walking pace inside it
//   sends the whole school wheeling away as one and quickening, and even a
//   slow one leans them off
// - territorial: a slow ship grazes beside them; one that comes in hard, or
//   shoots near, is charged by the biggest, which stops short of it, holds and
//   goes back, the rest turning to face you; it won't charge again till it has
//   cooled
// - drawn: a slow ship's lights draw them in, never closer than they keep, and
//   their pulses fall into step; a boost or a shot through them is a flash, a
//   shrink and a scatter
// - seeker: a ship that boosts through is circled close for a while (they
//   chase a hot drive); a shot scatters them and ends it
//
// TEMPER: { [temper]: its numbers } (distances in a member's sizes, speeds in map units a second,
//   times in seconds)
// createMemory() → { mark(id), has(id), clear() }: the groups shot at; VISIT, the visit's own
// createMood(temper, { id, memory = VISIT }) → mood: { temper, t, alarm, lure, wary, flight, drift,
//   flash, charge, jumpAt, lead, cooled }; wary from the start for a group the memory has
// sense(mood, { dt, size, near, speed, shot, lead }) → mood: `near` how far the ship is from the
//   nearest of them (Infinity with none), `size` a member's, `speed` the ship's, `shot` whether a
//   bolt passed near one, `lead` the member that leads (the nearest for the curious, the biggest for
//   the territorial)
// bend(mood, member, ship, out = { at, size, glow, look, sync }) → out: `member` { at, size, i, up,
//   ahead, lead } where its own way has it (`lead` whether it's the one that leads, `up` and
//   `ahead` the group's), `ship` [x, y, z] or null; out.at where it is now, size and glow its
//   multipliers, look a way it turns to face (a unit vector) or null for its own, sync how far its
//   pulse is pulled into step (0 … 1)
// paceOf(mood) → how many times its own speed the group goes now
// gone(mood, n) → whether all n of a jumping group are gone

export const TEMPER = Object.freeze({
  curious: Object.freeze({ notice: 8, slow: 4, fast: 12, keep: 1.5, lure: 0.35, fade: 0.5, dive: 1.2, settle: 0.1, pace: 1.6 }),
  jumper: Object.freeze({ gap: 0.7, blink: 0.6, lunge: 6, flash: 3, settle: 0 }),
  skittish: Object.freeze({ flight: 4, perSpeed: 0.08, calm: 4, scatter: 3, lean: 0.5, settle: 0.25, pace: 2 }),
  territorial: Object.freeze({ ward: 5, fast: 12, out: 2.2, hold: 0.8, back: 3.5, stop: 1.5, cool: 10, settle: 0.1 }),
  drawn: Object.freeze({ reach: 120, slow: 4, fast: 12, pull: 3, keep: 4, lure: 0.4, fade: 0.6, scatter: 20, far: 60, relax: 0.3, flash: 1.5, swell: 2.5, shrink: 0.35, settle: 0.5 }),
  seeker: Object.freeze({ reach: 30, fast: 12, cling: 8, ring: 2.5, ease: 1.2, fade: 0.5, scatter: 1.5, settle: 0.3 }),
});

export function createMemory() {
  const ids = new Set();
  return { mark: (id) => id != null && ids.add(id), has: (id) => ids.has(id), clear: () => ids.clear() };
}
export const VISIT = createMemory();

const ALARM_RISE = 16; // exponential approach rate when startled
const LURE_DROP = 12; // exponential drop rate when lure breaks

export function createMood(temper, { id = null, memory = VISIT } = {}) {
  return { temper, id, memory, t: 0, alarm: 0, alarmWant: 0, lure: 0, lureDrop: false, wary: Boolean(id != null && memory.has(id)), flight: 0, drift: 0, flash: 0, charge: null, jumpAt: null, lead: null, cooled: 0, clingUntil: -Infinity };
}

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const smooth = (a, b, v) => {
  const k = clamp((v - a) / (b - a), 0, 1);
  return k * k * (3 - 2 * k);
};
const ease = (k) => smooth(0, 1, k);

// how far into its charge the territorial’s leader is: 0 … 1 out, held, back
function chargeOf(mood) {
  if (!mood.charge) return 0;
  const T = TEMPER.territorial;
  const e = mood.t - mood.charge.at;
  if (e <= T.out) return ease(e / T.out);
  if (e <= T.out + T.hold) return 1;
  return 1 - ease((e - T.out - T.hold) / T.back);
}

const triggerAlarm = (mood) => {
  mood.alarmWant = 1;
};
const dropLure = (mood) => {
  if (mood.lure > 0) mood.lureDrop = true;
};

export function sense(mood, { dt = 0, size = 1, near = Infinity, speed = 0, shot = false, lead = null } = {}) {
  const T = TEMPER[mood.temper];
  mood.t += dt;
  if (shot && !mood.wary) {
    mood.wary = true;
    mood.memory?.mark(mood.id);
  }
  const r = near / Math.max(size, 1e-9);
  const v = Math.abs(speed);
  let lureStepped = false;
  switch (mood.temper) {
    case 'curious': {
      if (shot || (v >= T.fast && r < T.notice)) {
        triggerAlarm(mood);
        dropLure(mood);
        lureStepped = true;
      } else if (!mood.wary && mood.alarm < 0.1 && !mood.alarmWant && v <= T.slow && r < T.notice) {
        mood.lureDrop = false;
        // (the one that comes is the nearest when it starts, and stays the one)
        if (mood.lure === 0) mood.lead = lead;
        mood.lure = Math.min(1, mood.lure + T.lure * dt);
        lureStepped = true;
      } else if (!mood.lureDrop) {
        mood.lure = Math.max(0, mood.lure - T.fade * dt);
        lureStepped = true;
      }
      break;
    }
    case 'jumper': {
      if (shot && mood.jumpAt === null) {
        mood.jumpAt = mood.t;
        triggerAlarm(mood);
      }
      break;
    }
    case 'skittish': {
      mood.flight = (T.flight + T.perSpeed * v) * (mood.wary ? 2 : 1);
      if (shot || (r < mood.flight && v > T.calm)) triggerAlarm(mood);
      break;
    }
    case 'territorial': {
      mood.lead = lead ?? mood.lead;
      if (mood.charge && mood.t - mood.charge.at > T.out + T.hold + T.back) {
        mood.charge = null;
        mood.cooled = mood.t + T.cool;
      }
      const provoked = (shot && r < T.ward * 2) || (r < T.ward && (v >= T.fast || mood.wary));
      if (provoked) {
        triggerAlarm(mood);
        if (!mood.charge && mood.t >= mood.cooled) mood.charge = { at: mood.t };
      }
      break;
    }
    case 'drawn': {
      mood.flash = Math.max(0, mood.flash - dt / T.flash);
      if (shot || (r < T.reach && v >= T.fast)) {
        triggerAlarm(mood);
        mood.flash = 1;
        dropLure(mood);
        lureStepped = true;
      } else if (mood.alarm < 0.1 && !mood.alarmWant && r < T.reach && v <= T.slow) {
        mood.lureDrop = false;
        mood.lure = Math.min(1, mood.lure + T.lure * dt);
        lureStepped = true;
      } else if (!mood.lureDrop) {
        mood.lure = Math.max(0, mood.lure - T.fade * dt);
        lureStepped = true;
      }
      const relax = mood.lure === 0 && mood.alarm === 0 ? T.relax * mood.drift : 0;
      mood.drift = clamp(mood.drift + (T.pull * mood.lure - T.scatter * mood.alarm - relax) * dt, -T.far, T.reach);
      break;
    }
    case 'seeker': {
      if (shot) {
        triggerAlarm(mood);
        dropLure(mood);
        mood.clingUntil = -Infinity;
        lureStepped = true;
      } else if (r < T.reach && v >= T.fast) {
        mood.clingUntil = mood.t + T.cling;
        mood.lureDrop = false;
      }
      if (mood.t < mood.clingUntil) {
        mood.lure = Math.min(1, mood.lure + T.ease * dt);
        lureStepped = true;
      } else if (!mood.lureDrop) {
        mood.lure = Math.max(0, mood.lure - T.fade * dt);
        lureStepped = true;
      }
      break;
    }
    default:
      break;
  }
  if (mood.alarmWant) {
    if (dt > 0) mood.alarm += (1 - mood.alarm) * (1 - Math.exp(-ALARM_RISE * dt));
    if (mood.alarm >= 0.995) {
      mood.alarm = 1;
      mood.alarmWant = 0;
    }
  } else {
    mood.alarm = Math.max(0, mood.alarm - T.settle * dt);
  }
  if (mood.lureDrop) {
    if (dt > 0) mood.lure *= Math.exp(-LURE_DROP * dt);
    if (mood.lure < 0.005) {
      mood.lure = 0;
      mood.lureDrop = false;
    }
  } else if (!lureStepped && mood.lure > 0) {
    mood.lure = Math.max(0, mood.lure - T.fade * dt);
  }
  return mood;
}

const UP = [0, 1, 0];
const distance = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
function face(out, dir, sign = 1) {
  const look = out._look ?? (out._look = [0, 0, 0]);
  for (let c = 0; c < 3; c++) look[c] = dir[c] * sign;
  out.look = look;
}

// Whatever its temper, a creature never lets the ship through it: inside
// twice its clearance (GIVE), a C1 radial cushion parts it smoothly round the
// ship so it never sits still and teleports out at the boundary (the owner,
// 2026-12-08: the ship “phasing through” things). A jumper mid-lunge and one
// already gone keep their way.
export const GIVE = Object.freeze({ reach: 0.5, pad: 0.3 });
export function bend(mood, m, ship, out = { at: [0, 0, 0], size: 1, glow: 1, look: null, sync: 0 }) {
  steer(mood, m, ship, out);
  if (!ship || !(out.size > 0) || (mood.temper === 'jumper' && mood.jumpAt !== null)) return out;
  const clear = (m.size ?? 1) * out.size * GIVE.reach + GIVE.pad;
  const outer = clear * 2;
  const d = distance(out.at, ship);
  if (d >= outer) return out;
  // C1 cushion over [0, 2 * clear]: clear at d = 0, outer with unit slope at d = outer, always >= max(d, clear)
  const u = d / outer;
  const want = clear * (1 + u * u);
  // (dead on the ship: out along the group’s up, its own way’s least likely to cross the ship’s)
  const up = m.up ?? UP;
  for (let c = 0; c < 3; c++) {
    const dir = d > 1e-9 ? (out.at[c] - ship[c]) / d : up[c];
    out.at[c] = ship[c] + dir * want;
  }
  return out;
}

function steer(mood, m, ship, out) {
  const T = TEMPER[mood.temper];
  for (let c = 0; c < 3; c++) out.at[c] = m.at[c];
  out.size = 1;
  out.glow = 1;
  out.look = null;
  out.sync = 0;
  const s = m.size;
  // (the jumpers go whether or not a ship's still there)
  if (mood.temper === 'jumper') {
    if (mood.jumpAt === null) return out;
    const p = (mood.t - (mood.jumpAt + (m.i ?? 0) * T.gap)) / T.blink;
    if (p <= 0) return out;
    if (p >= 1) {
      out.size = 0;
      return out;
    }
    const ahead = m.ahead ?? [0, 0, -1];
    for (let c = 0; c < 3; c++) out.at[c] += ahead[c] * T.lunge * s * p * p;
    out.size = 1 - p * p;
    out.glow = 1 + T.flash * p;
    return out;
  }
  if (!ship) return out;
  const d = distance(m.at, ship);
  if (!(d > 1e-9)) return out;
  const dir = out._dir ?? (out._dir = [0, 0, 0]); // shared by successive members on the drawing’s scratch result
  for (let c = 0; c < 3; c++) dir[c] = (m.at[c] - ship[c]) / d;
  switch (mood.temper) {
    case 'curious': {
      if (m.lead && mood.lure > 0) {
        const k = ease(mood.lure);
        const keep = Math.min(d, T.keep * s);
        for (let c = 0; c < 3; c++) out.at[c] += (ship[c] + dir[c] * keep - m.at[c]) * k;
        if (mood.lure > 0.5) face(out, dir, -1);
      }
      if (mood.alarm > 0) {
        const up = m.up ?? UP;
        for (let c = 0; c < 3; c++) out.at[c] -= up[c] * T.dive * s * mood.alarm;
      }
      return out;
    }
    case 'skittish': {
      const flight = Math.max(mood.flight, T.flight) * s;
      const push = T.scatter * s * mood.alarm + T.lean * s * smooth(flight, 0, d);
      for (let c = 0; c < 3; c++) out.at[c] += dir[c] * push;
      if (mood.alarm > 0.1) face(out, dir);
      return out;
    }
    case 'territorial': {
      const f = m.lead ? chargeOf(mood) : 0;
      if (f > 0) {
        for (let c = 0; c < 3; c++) out.at[c] += (ship[c] + dir[c] * T.stop * s - m.at[c]) * f;
        face(out, dir, -1);
      } else if (mood.alarm > 0.05 || mood.charge) face(out, dir, -1);
      return out;
    }
    case 'drawn': {
      const move = Math.min(mood.drift * s, d - T.keep * s);
      for (let c = 0; c < 3; c++) out.at[c] -= dir[c] * move;
      out.size = 1 - T.shrink * mood.flash;
      out.glow = 1 + T.swell * mood.flash;
      out.sync = mood.lure;
      return out;
    }
    case 'seeker': {
      if (mood.lure > 0) {
        // (round the ship, each on its own place of the ring, going round)
        const a = mood.t * 1.3 + (m.i ?? 0) * 2.39996;
        const ring = T.ring * s;
        const target = [ship[0] + Math.cos(a) * ring, ship[1] + Math.sin(a * 1.7) * ring * 0.3, ship[2] + Math.sin(a) * ring];
        const k = ease(mood.lure);
        for (let c = 0; c < 3; c++) out.at[c] += (target[c] - m.at[c]) * k;
      }
      if (mood.alarm > 0) for (let c = 0; c < 3; c++) out.at[c] += dir[c] * T.scatter * s * mood.alarm;
      return out;
    }
    default:
      return out;
  }
}

export function paceOf(mood) {
  const T = TEMPER[mood.temper];
  return T.pace ? 1 + mood.alarm * (T.pace - 1) : 1;
}

export function gone(mood, n) {
  if (mood.temper !== 'jumper' || mood.jumpAt === null) return false;
  const T = TEMPER.jumper;
  return mood.t >= mood.jumpAt + Math.max(0, n - 1) * T.gap + T.blink;
}
