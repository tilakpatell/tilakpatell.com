// The crews' planet powers, on B in flight on the universe map: one each,
// made for the generated worlds (cosmos.js moves them, play.js plays the
// power). They are rare: a use or two, and each comes back on its own long
// clock, minutes of the wall's time (kept across visits, so leaving the
// page doesn't stop the clock and reloading doesn't refill it).
//
// - Luke (the X-wing): Force lift. A world held in the Force ahead of the
//   nose, carried where you point, and thrown (B again, or when the hold
//   runs out).
// - Han and Chewie (the Falcon): the baradium payload. Flown in to the
//   world and set off: a crater, and the world knocked off its orbit; a
//   small one breaks apart.
// - Rick (the cruiser): the planet vaporiser. A beam that heats a world till
//   it boils away into gas and molten rock; a big one takes longer.
// - Walt and Jesse (the RV): the planet magnet. A world towed after the RV,
//   held off its back, and let go where you leave it, on whatever path it's on.
//
// Pure (no three.js).
//
//   PLANET_KEY ('b'), PLANET_KEPT (the storage key)
//   PLANET_POWERS   by id: { crew, name, short, about, uses, every (s a use takes to come back), range, …its own numbers }
//   planetPowerOf(crew) → id | null
//   createArms(crew, kept, now) → { id, crew, uses, next (ms the next use is back, 0 when full), active } | null
//   pressArms(st, now) → { ok, id } | { ok: false, why: 'none' | 'active' | 'empty' }
//   endArms(st)            the act is over (its use was spent at the press)
//   tickArms(st, now) → how many uses came back since the last tick
//   armsView(st, now) → { id, name, short, phase: 'ready' | 'active' | 'charging', uses, max, left (s), k (0…1) }
//   readArmsKept(raw) → { [id]: { uses, next } }; writeArmsKept(kept, st) → the string to store
//   clockWords(s) → 'm:ss'

export const PLANET_KEY = 'b';
export const PLANET_KEPT = 'tp:planet-powers';

// (the ranges are a system's scale: a world 18 to 140 across is a fair shot
// from two or three thousand; the clocks are long so a world broken is an
// event, not a habit)
export const PLANET_POWERS = {
  lift: {
    crew: 'xwing',
    name: 'Force lift',
    short: 'Lift',
    about: 'Luke takes a world in the Force, carries it where you point and throws it (B again to throw).',
    uses: 2,
    every: 480,
    range: 2600,
    hold: 10, // (seconds held at most, then thrown)
    reach: 2.6, // (held this many of its radii off the nose, and no nearer than its air)
    throw: 11, // (u/s along the nose, on top of the ship's own)
    stiff: 0.9,
    most: 12, // (u/s² at most, for a world 40 across; a bigger one is slower to answer)
  },
  payload: {
    crew: 'falcon',
    name: 'Baradium payload',
    short: 'Payload',
    about: 'Chewie’s payload, flown in to a world and set off: a crater, and the world knocked off its orbit. A small one breaks apart.',
    uses: 2,
    every: 420,
    range: 3000,
    speed: 90, // (the payload's u/s)
    kick: 6, // (u/s given a world 40 across: less to a bigger one)
    crater: 0.3, // (of a world 40 across: a bigger one's is a smaller part of it)
    breaks: 24, // (a world under this radius breaks)
  },
  vaporiser: {
    crew: 'cruiser',
    name: 'Planet vaporiser',
    short: 'Vaporiser',
    about: 'Rick’s beam on a world till it boils away into gas and molten rock. The bigger it is, the longer it takes.',
    uses: 1,
    every: 600,
    range: 2400,
    dur: 8, // (the beam's seconds at most)
    cone: 0.22, // (radians off the nose the beam holds a world in)
  },
  magnet: {
    crew: 'rv',
    name: 'Planet magnet',
    short: 'Magnet',
    about: 'Walt’s magnet on a world: it follows the RV, held off its back, and is let go wherever you leave it.',
    uses: 2,
    every: 480,
    range: 2200,
    dur: 14,
    gap: 50, // (held this far off the RV past its own radius: never pulled through it)
    stiff: 0.35,
    most: 10, // (u/s² at most, for a world 40 across)
  },
};
// (four of the five crews: the Star Destroyer has none, on purpose. Breaking a world is the Death Star's work,
// not a Destroyer's, and each of these four is a system of its own drawing, which nobody has built for it;
// B does nothing in it, as in a ship with no crew: planetPowerOf is null, and lines.js has no words for it)
const BY_CREW = Object.fromEntries(Object.entries(PLANET_POWERS).map(([id, p]) => [p.crew, id]));
export const planetPowerOf = (crew) => BY_CREW[crew] ?? null;

const whole = (v, lo, hi) => (Number.isFinite(v) ? Math.max(lo, Math.min(hi, Math.round(v))) : hi);

export function createArms(crew, kept = null, now = Date.now()) {
  const id = planetPowerOf(crew);
  if (!id) return null;
  const p = PLANET_POWERS[id];
  const k = kept?.[id];
  const uses = whole(k?.uses, 0, p.uses);
  // (a clock kept from before: a use comes back when it says, never further off than one use's time)
  const next = uses < p.uses && Number.isFinite(k?.next) && k.next > 0 ? Math.min(k.next, now + p.every * 1000) : 0;
  const st = { id, crew, uses, next: uses < p.uses && !next ? now + p.every * 1000 : next, active: false };
  tickArms(st, now);
  return st;
}

export function pressArms(st, now = Date.now()) {
  if (!st) return { ok: false, why: 'none' };
  tickArms(st, now);
  if (st.active) return { ok: false, why: 'active' };
  if (st.uses <= 0) return { ok: false, why: 'empty' };
  const p = PLANET_POWERS[st.id];
  st.uses--;
  if (!st.next) st.next = now + p.every * 1000;
  st.active = true;
  return { ok: true, id: st.id };
}

export function endArms(st) {
  if (st) st.active = false;
}

export function tickArms(st, now = Date.now()) {
  if (!st || !st.next) return 0;
  const p = PLANET_POWERS[st.id];
  let back = 0;
  while (st.next && now >= st.next) {
    st.uses++;
    back++;
    st.next = st.uses < p.uses ? st.next + p.every * 1000 : 0;
  }
  return back;
}

export function armsView(st, now = Date.now()) {
  if (!st) return null;
  const p = PLANET_POWERS[st.id];
  const left = st.next ? Math.max(0, Math.ceil((st.next - now) / 1000)) : 0;
  const k = st.next ? 1 - Math.max(0, Math.min(1, (st.next - now) / (p.every * 1000))) : 1;
  const phase = st.active ? 'active' : st.uses > 0 ? 'ready' : 'charging';
  return { id: st.id, name: p.name, short: p.short, phase, uses: st.uses, max: p.uses, left, k };
}

export function readArmsKept(raw) {
  try {
    const o = JSON.parse(raw ?? '{}');
    return o && typeof o === 'object' && !Array.isArray(o) ? o : {};
  } catch {
    return {};
  }
}

export function writeArmsKept(kept, st) {
  const out = { ...(kept ?? {}) };
  if (st) out[st.id] = { uses: st.uses, next: st.next };
  return JSON.stringify(out);
}

export function clockWords(s) {
  const n = Math.max(0, Math.ceil(s - 1e-9)); // (a countdown: up, so it never says a second early)
  return `${Math.floor(n / 60)}:${String(n % 60).padStart(2, '0')}`;
}
