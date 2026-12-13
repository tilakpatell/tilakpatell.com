// Loose cargo in space: the ore and ice a rock sheds when it's mined or shot,
// the canisters a wreck or a ship shot down spills. Each piece is one unit of
// one good, drifting out from where it broke off and turning slowly; the ship
// takes it aboard by flying through it, or, flown slowly near it, by the
// short tractor that draws it in. A piece not taken drifts on a while and is
// lost. Pure (no three.js): the scene draws what's here (draw.js) and puts
// what's taken in the hold.
//
// Why a short tractor that needs no key: gathering is flying, not pressing.
// A key a piece made a full hold a dozen presses; a long beam made it no
// flying at all. So pieces come to a ship that slows among them (under the
// boost) from a little way off, short beside the rocks they break from, and a
// ship going fast takes only what it flies through. It works the same by keys, by touch and by a pad, since
// nothing is pressed.
//
// DRIFT: the numbers (map units and seconds; the ship is 0.26 long, cruises
//   at 3.3 and boosts at 12)
// kindOf(good) → 'ore' | 'ice' | 'can' | 'rare': how a piece of it is drawn
// createDrift({ max }) → {
//   pieces: the live pieces [{ id, good, kind, at, v, size, age, life, spin, axis, from, held }],
//   spill({ at, goods: [{ good, n }], from, seed, toward, speed, cast, carry }) → pieces made: each unit a piece,
//     thrown out from `at` round `toward` (a unit vector, or none for every way) at about `speed`;
//     `cast`: jettisoned, so neither drawn in nor taken till the ship has been out of reach of it once;
//     `carry`: the speed of what it broke off ([x, y, z], a moon's spin at its rig), added to each piece's,
//   step(dt, ship, { accept, pull }) → { taken: [piece], lost: n, refused: n }: the pieces
//     moved; within DRIFT.take of the ship (x, y, z) a piece is offered to accept(piece) → boolean
//     (the hold: false when it's full, and the piece stays); with pull (the ship slow enough)
//     those within DRIFT.reach are drawn in; a piece past its life is lost
//   count, clear() }

export const DRIFT = Object.freeze({
  max: 64, // pieces loose at once: a spill past it loses the oldest
  life: 150, // seconds a piece drifts before it's lost
  fade: 8, // and the last of them it shrinks away
  drag: 0.35, // a share of its speed lost a second, drifting free: a spill slows to a drift round where it broke
  spill: 1.6, // map units a second a piece is thrown out at, about: with the drag, it comes about 4.5 out
  spread: 0.55, // how far off `toward` it's thrown, at most (a unit vector's worth)
  reach: 12, // the tractor's reach: short beside a field's rocks (3 to 30 across), so you fly in to the face you broke
  take: 0.45, // how close a piece is taken aboard
  most: 7, // map units a second the tractor draws a piece at, at most, over the ship's own speed
  grip: 5, // how quickly a drawn piece comes to that (a share a second)
  pullBelow: 12, // the ship's speed the tractor works under: the boost and slower
  size: { ore: 0.09, ice: 0.08, can: 0.075, rare: 0.08 }, // (a third of the ship)
});

// ore and ice from rocks, a canister for anything salvaged or made, the rares their own glow
export function kindOf(good) {
  if (good === 'iron' || good === 'titanium') return 'ore';
  if (good === 'ice' || good === 'cometwater' || good === 'gas') return 'ice';
  if (/^(exotic|voidcrystal|relics|silk)(-pure)?$/.test(good ?? '')) return 'rare';
  return 'can';
}

// a small seeded stream (mulberry32), from a string or a number
function rngOf(seed) {
  let h = 2166136261 >>> 0;
  for (const c of String(seed)) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  let a = h >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const norm = (v) => {
  const l = Math.hypot(v[0], v[1], v[2]);
  return l > 1e-9 ? [v[0] / l, v[1] / l, v[2] / l] : [0, 1, 0];
};

export function createDrift({ max = DRIFT.max } = {}) {
  const pieces = [];
  let made = 0;
  let lastShip = null; // (the ship's place last step, for its speed: a drawn piece keeps up with it)
  const shipV = [0, 0, 0];

  const spill = ({ at, goods, from = null, seed = made, toward = null, speed = DRIFT.spill, cast = false, carry = null }) => {
    const c = Array.isArray(carry) && carry.length >= 3 && carry.slice(0, 3).every(Number.isFinite) ? carry : null;
    if (!Array.isArray(at) || !Array.isArray(goods)) return [];
    const r = rngOf(seed);
    const out = [];
    for (const g of goods)
      for (let k = 0; k < (Number.isFinite(g?.n) ? Math.floor(g.n) : 0); k++) {
        // a way out: round `toward` when there is one, any way when not
        const any = norm([r() * 2 - 1, r() * 2 - 1, r() * 2 - 1]);
        const dir = toward ? norm([toward[0] + any[0] * DRIFT.spread, toward[1] + any[1] * DRIFT.spread, toward[2] + any[2] * DRIFT.spread]) : any;
        const s = speed * (0.6 + 0.8 * r());
        const kind = kindOf(g.good);
        const p = {
          id: made++,
          good: g.good,
          kind,
          at: [at[0] + dir[0] * 0.05, at[1] + dir[1] * 0.05, at[2] + dir[2] * 0.05],
          v: [dir[0] * s + (c?.[0] ?? 0), dir[1] * s + (c?.[1] ?? 0), dir[2] * s + (c?.[2] ?? 0)], // (and whatever it broke off was going: a moon's spin)
          size: DRIFT.size[kind] * (0.8 + 0.4 * r()),
          age: 0,
          life: DRIFT.life,
          spin: 0.6 + r() * 1.6,
          axis: norm([r() - 0.5, r() - 0.5, r() - 0.5]),
          from,
          held: false,
          cast, // (jettisoned: left alone till the ship's been out of its reach once)
        };
        if (pieces.length >= max) pieces.shift();
        pieces.push(p);
        out.push(p);
      }
    return out;
  };

  const step = (dt, ship, { accept = () => true, pull = true } = {}) => {
    const taken = [];
    let lost = 0;
    let refused = 0;
    if (!(dt > 0)) return { taken, lost, refused };
    if (ship && lastShip) {
      shipV[0] = (ship.x - lastShip[0]) / dt;
      shipV[1] = (ship.y - lastShip[1]) / dt;
      shipV[2] = (ship.z - lastShip[2]) / dt;
      // (a teleport or a jump: no speed to keep up with)
      if (Math.hypot(shipV[0], shipV[1], shipV[2]) > 400) shipV.fill(0);
    } else shipV.fill(0);
    lastShip = ship ? [ship.x, ship.y, ship.z] : null;
    const free = Math.exp(-DRIFT.drag * dt);
    const grip = 1 - Math.exp(-DRIFT.grip * dt);
    for (let i = pieces.length - 1; i >= 0; i--) {
      const p = pieces[i];
      p.age += dt;
      if (p.age >= p.life) {
        pieces.splice(i, 1);
        lost++;
        continue;
      }
      let d = Infinity;
      let to = null;
      if (ship) {
        to = [ship.x - p.at[0], ship.y - p.at[1], ship.z - p.at[2]];
        d = Math.hypot(to[0], to[1], to[2]);
      }
      // (drawn in: toward the ship at up to `most` over its own speed, slower the closer, so it meets it)
      if (p.cast && d > DRIFT.reach * 1.5) p.cast = false; // (flown off and back: it's cargo again)
      p.held = Boolean(pull && !p.full && !p.cast && d < DRIFT.reach);
      if (p.held) {
        const u = d > 1e-6 ? [to[0] / d, to[1] / d, to[2] / d] : [0, 0, 0];
        const s = Math.min(DRIFT.most, 1 + d * 3);
        for (let a = 0; a < 3; a++) p.v[a] += (shipV[a] + u[a] * s - p.v[a]) * grip;
      } else for (let a = 0; a < 3; a++) p.v[a] *= free;
      // the way it goes this step, and whether it meets the ship on it (a fast ship flies through a piece in a frame)
      const was = [p.at[0], p.at[1], p.at[2]];
      for (let a = 0; a < 3; a++) p.at[a] += p.v[a] * dt;
      if (ship && !p.cast && near(was, p.at, ship, dt, shipV)) {
        if (accept(p)) {
          pieces.splice(i, 1);
          taken.push(p);
          continue;
        }
        // (the hold's full: it stays where it is, and the tractor lets it go)
        if (!p.full) refused++;
        p.full = true;
      } else if (p.full && d > DRIFT.reach * 1.5) p.full = false; // (flown off and back: tried again)
    }
    return { taken, lost, refused };
  };

  return {
    pieces,
    spill,
    step,
    get count() {
      return pieces.length;
    },
    clear() {
      pieces.length = 0;
      lastShip = null;
    },
  };
}

// whether a piece, moving from `a` to `b` this step, came within DRIFT.take of the ship moving
// at shipV and now at `ship`: the nearest the two came, in the piece's frame against the ship's
function near(a, b, ship, dt, shipV) {
  // (the ship's place at the step's start)
  const s0 = [ship.x - shipV[0] * dt, ship.y - shipV[1] * dt, ship.z - shipV[2] * dt];
  // the piece relative to the ship, at the start and the end of the step
  const r0 = [a[0] - s0[0], a[1] - s0[1], a[2] - s0[2]];
  const r1 = [b[0] - ship.x, b[1] - ship.y, b[2] - ship.z];
  const dv = [r1[0] - r0[0], r1[1] - r0[1], r1[2] - r0[2]];
  const dd = dv[0] * dv[0] + dv[1] * dv[1] + dv[2] * dv[2];
  const t = dd > 1e-12 ? Math.min(1, Math.max(0, -(r0[0] * dv[0] + r0[1] * dv[1] + r0[2] * dv[2]) / dd)) : 1;
  return Math.hypot(r0[0] + dv[0] * t, r0[1] + dv[1] * t, r0[2] + dv[2] * t) < DRIFT.take;
}
