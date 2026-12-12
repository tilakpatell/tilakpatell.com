// The fire through a great portal, as numbers (the owner, 2026-12-11: “make
// the Star destroyer shoot at us and we can deflect it in the animation.
// Same with Rick and Morty but with gromfolimites for that tunnel and it’s
// random”): who shoots at the ship riding a crossing, when and from where,
// and whether a bolt is turned away. Pure, so it’s tested in Node;
// crossingBolts.js draws it and deflect.js takes the presses.
//
// Through the Star Wars gates the traffic’s Star Destroyer (crossing.js’s
// TRAFFIC) fires its turbolasers as it comes over, green: a shot at each of
// FIRE[look].at, shares of its pass, each a little off its mark every
// crossing; then TIE interceptors scream out of the tunnel in pairs, a
// leader and its wingman, hang ahead firing their twin cannons and peel off
// past the camera (the owner, 2026-12-12: the gate’s ride had none of the
// Rift’s length and its fire was “super limited”), and the crossing holds
// its tunnel till their wave is done, as the Rift holds for its Gromflomites.
// Through the Rift and home through Rick’s portal, Gromflomites,
// the Federation’s fly-headed soldiers, buzz out of the goo at random: how
// many, when, on which side, how each weaves and when each fires, from the
// crossing’s own random numbers (foesOf), and round again after the volley clears
// while the inside is held for the next page.
//
// The clock is the crossing’s own seconds from its pull (the traffic’s, `s`),
// Not every shot is at the ship: strays (straysBy) go wide of it and whip
// past the camera, there to be seen and not parried. And nothing is fired
// till the ship is inside and at its place
// (FIRE[look].from). A press (Space, a click, a tap) raises the deflector for
// GUARD.up s; a bolt that reaches the ship while it
// is up is turned back at whoever fired it, and one that doesn’t splashes on
// the shields (the ship takes nothing: it’s a cutscene). A press that turned
// nothing leaves it to cool a while (GUARD.cool), so it’s a parry, timed.
//
// Places are in the crossing’s ride units, as the traffic’s: the camera at
// the middle looking down −z, the ship riding SHIP_NEAR ahead.

import { TRAFFIC, passOf, placeOf } from './crossing';
import { clamp } from './timeline';

// each crossing’s fire: `colour` its bolts’ (linear rgb, over 1 for the glow),
// `flight` the seconds a bolt takes to reach the ship, `from` the pull’s
// second the first may be fired (the ship inside, at its place: crossing.js’s
// chaseAt has it there by the flash, 0.85 s into the pull), and either the
// traffic’s ship that fires (`shooter`, the kind, and `at` the shares of its
// pass it fires at, each moved up to `jitter` either way) or `foes`
// (foesOf’s numbers)
export const FIRE = Object.freeze({
  gate: Object.freeze({ shooter: 'destroyer', at: Object.freeze([0.36, 0.48, 0.6, 0.7]), jitter: 0.03, flight: 0.55, from: 1.1, colour: Object.freeze([0.35, 1.6, 0.45]), foes: 'tie' }),
  gatehome: Object.freeze({ shooter: 'destroyer', at: Object.freeze([0.38, 0.5, 0.62, 0.72]), jitter: 0.03, flight: 0.55, from: 1.1, colour: Object.freeze([0.35, 1.6, 0.45]), foes: 'tie' }),
  rift: Object.freeze({ foes: 'gromflomite', flight: 0.5, from: 1.1, colour: Object.freeze([0.45, 1.25, 1.7]) }),
  rifthome: Object.freeze({ foes: 'gromflomite', flight: 0.5, from: 1.1, colour: Object.freeze([0.45, 1.25, 1.7]) }),
});
export const firesIn = (look) => Boolean(FIRE[look]);
// the kind of foe that comes at the ship through a crossing ('tie', 'gromflomite'), or null
export const foeKindOf = (look) => FIRE[look]?.foes ?? null;

// The Gromflomites: how many (`count`, at least and at most), when each is
// first seen (`at`, the pull’s seconds), how long its pass takes, how far off
// they come from (`far`, ride units down the goo), how long one is, and
// their lanes: `side` how far off the middle at least and at most, `low` and
// `high` the lowest and highest, clear of the ship and of the lens. Each
// swoops out of the goo to `hold[0]` by the share `legs[0]` of its pass,
// hangs there drifting in to `hold[1]` while it fires (near enough to be
// seen doing it), and from `legs[1]` streaks past the camera; `shots` the
// shares of its pass it fires between, early enough that a bolt turned back
// still finds it in front of the camera
export const FOES = Object.freeze({
  kind: 'gromflomite',
  count: Object.freeze([3, 5]),
  at: Object.freeze([0.45, 3.2]),
  gap: 0.35,
  pass: Object.freeze([2.8, 3.6]),
  far: 70,
  len: 1.25,
  side: Object.freeze([2.2, 4.2]),
  low: -1.1,
  high: 2.4,
  hold: Object.freeze([-13, -7]),
  legs: Object.freeze([0.3, 0.8]),
  shots: Object.freeze([0.34, 0.56]),
});

// The TIE interceptors through the Star Wars gates, as FOES are the
// Gromflomites (each field the same), and more: they come in pairs
// (`leaders` how many leaders, each with a wingman `wing` off it: across,
// up and seconds behind), fire their twin cannons (`twin`: the two shots a
// press apart, from either wing, `cannon` across), weave harder, and as
// they go past peel off outward (`peel`, ride units at the camera).
// They come after the Star Destroyer’s volley (its shots are 1.4 to 2.5 s
// into the pull), so the gate’s ride holds for about eight seconds; each
// fires early enough in its pass that a bolt turned back finds it ahead.
export const TIES = Object.freeze({
  kind: 'tie',
  leaders: Object.freeze([2, 3]),
  wing: Object.freeze([0.95, -0.45, 0.14]),
  at: Object.freeze([2.1, 4.6]),
  gap: 0.45,
  pass: Object.freeze([2.8, 3.4]),
  far: 95,
  len: 0.9,
  side: Object.freeze([1.9, 3.9]),
  low: -1.3,
  high: 2.5,
  hold: Object.freeze([-17, -9]),
  legs: Object.freeze([0.25, 0.8]),
  shots: Object.freeze([0.27, 0.5]),
  twin: 0.03,
  cannon: 0.28,
  peel: 7,
});
// each kind of foe’s numbers
export const FOE_KINDS = Object.freeze({ gromflomite: FOES, tie: TIES });
const cfgOf = (foe) => FOE_KINDS[foe?.kind] ?? FOES;

// the deflector: up GUARD.up s from a press; raised again GUARD.again after
// one that turned a bolt, and only GUARD.cool after one that turned nothing,
// so a press must be timed: pressed all the while, it is down more than up
export const GUARD = Object.freeze({ up: 0.35, again: 0.12, cool: 0.55 });
// how long a bolt turned back takes to reach whoever fired it, and how long
// a Gromflomite it struck tumbles away for
export const BACK = 0.36;
export const TUMBLE = 1.3;

const lerp = (a, b, k) => a + (b - a) * k;

// The crossing’s Gromflomites, from `rand` (Math.random, or a seeded one in
// the tests): [{ kind, at, pass, x, y, len, roll, weave: [x, y, rate, phase],
// shots: [shares of its pass] }], in the order they come
export function foesOf(look, rand = Math.random) {
  const kind = foeKindOf(look);
  if (kind === 'tie') return tiesOf(rand);
  if (!kind) return [];
  const n = FOES.count[0] + Math.floor(rand() * (FOES.count[1] - FOES.count[0] + 1));
  const out = [];
  // (each in a slot of its own across FOES.at, somewhere in it, FOES.gap clear of the next)
  const slot = (FOES.at[1] - FOES.at[0]) / n;
  for (let i = 0; i < n; i++) {
    const at = FOES.at[0] + i * slot + rand() * Math.max(0, slot - FOES.gap);
    const side = rand() < 0.5 ? -1 : 1;
    const shots = rand() < 0.45 ? [lerp(...FOES.shots, 0.2 + rand() * 0.25), lerp(...FOES.shots, 0.65 + rand() * 0.3)] : [lerp(...FOES.shots, 0.25 + rand() * 0.5)];
    out.push({
      kind: FOES.kind,
      at,
      pass: lerp(...FOES.pass, rand()),
      x: side * lerp(...FOES.side, rand()),
      y: lerp(FOES.low, FOES.high, rand()),
      len: FOES.len * (0.9 + rand() * 0.25),
      roll: (rand() - 0.5) * 0.7,
      weave: [0.25 + rand() * 0.35, 0.15 + rand() * 0.25, 1.4 + rand() * 1.6, rand() * Math.PI * 2],
      shots,
    });
  }
  return out;
}

// The TIEs: TIES.leaders pairs, each leader in a slot of its own across
// TIES.at as the Gromflomites are, its wingman off its outer side and a
// little behind, on the same pass, weaving with it; each fires once or
// twice, its wingman just after
function tiesOf(rand) {
  const n = TIES.leaders[0] + Math.floor(rand() * (TIES.leaders[1] - TIES.leaders[0] + 1));
  const out = [];
  const slot = (TIES.at[1] - TIES.at[0]) / n;
  const [wx, wy, wt] = TIES.wing;
  for (let i = 0; i < n; i++) {
    const at = TIES.at[0] + i * slot + rand() * Math.max(0, slot - TIES.gap - wt);
    const side = i % 2 === 0 ? (rand() < 0.5 ? -1 : 1) : -Math.sign(out[out.length - 1].x);
    const twice = rand() < 0.55;
    const shots = twice ? [lerp(...TIES.shots, 0.1 + rand() * 0.25), lerp(...TIES.shots, 0.7 + rand() * 0.3)] : [lerp(...TIES.shots, 0.3 + rand() * 0.4)];
    const lead = {
      kind: TIES.kind,
      at,
      pass: lerp(...TIES.pass, rand()),
      x: side * lerp(...TIES.side, rand()),
      y: lerp(TIES.low, TIES.high - 0.6, rand()),
      len: TIES.len * (0.92 + rand() * 0.16),
      roll: side * (0.15 + rand() * 0.25),
      weave: [0.45 + rand() * 0.4, 0.2 + rand() * 0.25, 1.8 + rand() * 1.4, rand() * Math.PI * 2],
      shots,
    };
    out.push(lead);
    out.push({ ...lead, at: at + wt, x: lead.x + Math.sign(lead.x) * wx, y: lead.y + wy, shots: shots.map((u) => Math.min(TIES.shots[1], u + 0.03)), wing: true });
  }
  return out;
}

// How far down the goo a foe is along its pass `u`: slowing as it comes
// out to its hold, drifting in while it fires, then quicker and quicker
// past the camera (to its length and more behind it)
function laneZ(u, len, cfg = FOES) {
  const [a, b] = cfg.legs;
  const [near, nearer] = cfg.hold;
  if (u < a) return lerp(-cfg.far, near, 1 - (1 - u / a) ** 2);
  if (u < b) return lerp(near, nearer, (u - a) / (b - a));
  return lerp(nearer, len + 3, ((u - b) / (1 - b)) ** 2);
}

// Where a foe is along its pass `u`: down its lane from its kind’s `far` off
// to past the camera, weaving as it comes (a TIE peeling off outward as it
// goes by); `fade` brings it out of the goo or the tunnel’s light
export function foePlace(foe, u) {
  const cfg = cfgOf(foe);
  const [wx, wy, rate, phase] = foe.weave;
  const a = u * foe.pass * rate + phase;
  const peel = cfg.peel ? Math.sign(foe.x || 1) * cfg.peel * clamp((u - cfg.legs[1]) / (1 - cfg.legs[1])) ** 2 : 0;
  return { x: foe.x + wx * Math.sin(a) + peel, y: foe.y + wy * Math.sin(a * 1.3 + 1), z: laneZ(u, foe.len, cfg), fade: clamp(u / 0.12) };
}

// How a foe banks along its pass: into its weave and its peel, as a fighter
// turning does (its sideways speed, ride units a second, times `k`)
export function foeBank(foe, u, k = 0.09) {
  const du = 0.01;
  const a = foePlace(foe, clamp(u - du));
  const b = foePlace(foe, clamp(u + du));
  const vx = (b.x - a.x) / (2 * du * foe.pass);
  return Math.max(-1.1, Math.min(1.1, -vx * k));
}

// Who fires through a crossing: its shooters, each { i, pass, every, place(u),
// shots }: the traffic’s ship of FIRE[look].shooter (its shots its own, put a
// little off each crossing by `rand`), or the Gromflomites `foes`
export function shootersOf(look, foes = [], rand = Math.random) {
  const fire = FIRE[look];
  if (!fire) return [];
  const out = [];
  if (fire.shooter) {
    const every = TRAFFIC[look]?.every ?? 0;
    const ships = TRAFFIC[look]?.ships ?? [];
    const i = ships.findIndex((s) => s.kind === fire.shooter);
    if (i >= 0) {
      const ship = ships[i];
      const shots = fire.at.map((u) => clamp(u + (rand() * 2 - 1) * fire.jitter));
      // (from its underside, toward its prow: its batteries face the ship below it)
      const muzzle = (u, k) => {
        const p = placeOf(ship, u);
        return { ...p, x: p.x + ship.len * 0.12 * Math.sin(k * 2.4), y: p.y - Math.sign(p.y || 1) * ship.len * 0.06, z: p.z + ship.len * (0.12 + 0.05 * (k % 3)) };
      };
      // (and its strays, between its aimed shots: batteries firing wide)
      const strays = fire.at.slice(1).map((u, k) => ({ u: clamp((u + fire.at[k]) / 2 + (rand() - 0.5) * 0.04), off: strayOff(rand) }));
      out.push({ i, ship, every, foe: false, place: (u) => placeOf(ship, u), muzzle, shots, strays });
    }
  }
  if (foes.length) {
    // Leave a quiet exit between waves, after every pass and every possible return hit.
    const feedback = fire.flight + BACK + TUMBLE;
    const waveEnd = foes.reduce((end, foe) => {
      const lastShot = Math.max(...foe.shots) * foe.pass;
      return Math.max(end, foe.at + Math.max(foe.pass, lastShot + feedback));
    }, 0);
    const every = waveEnd + cfgOf(foes[0]).gap;
    foes.forEach((foe, i) => {
      const cfg = cfgOf(foe);
      // (twin cannons: each shot two, a breath apart, from either wing)
      const shots = cfg.twin ? foe.shots.flatMap((u) => [u, u + cfg.twin / foe.pass]) : foe.shots;
      const muzzle = cfg.twin
        ? (u, k) => {
            const p = foePlace(foe, u);
            return { ...p, x: p.x + (k % 2 ? 1 : -1) * cfg.cannon * foe.len };
          }
        : null;
      // (a stray a foe, now and then, fired wide as it comes on)
      const strays = rand() < 0.6 ? [{ u: lerp(cfg.legs[0], cfg.legs[1], 0.25 + rand() * 0.5), off: strayOff(rand) }] : [];
      out.push({ i, ship: foe, every, waveEnd, foe: true, place: (u) => foePlace(foe, u), muzzle, shots, strays });
    });
  }
  // (each its place in the list: a shot’s `by`)
  out.forEach((sh, by) => (sh.by = by));
  return out;
}

// where a stray goes wide of the ship: across and up from it, at least a
// ship’s length and more clear, so it’s plainly a miss
function strayOff(rand) {
  const a = rand() * Math.PI * 2;
  const r = 1 + rand() * 0.8;
  return [Math.cos(a) * r * 1.4, Math.sin(a) * r * 0.85];
}

// Every shot fired by `s` seconds into the pull, each { id, by (the
// shooter’s), round (its time round), launch, arrive, from: [x, y, z] }:
// none before FIRE[look].from, nor any whose shooter isn’t on its pass then
export function shotsBy(look, shooters, s) {
  const fire = FIRE[look];
  if (!fire || !(s >= fire.from)) return [];
  const out = [];
  for (const sh of shooters) {
    const rounds = sh.every > 0 ? Math.floor(Math.max(0, s - sh.ship.at) / sh.every) : 0;
    for (let n = 0; n <= rounds; n++) {
      sh.shots.forEach((u, k) => {
        const launch = sh.ship.at + n * sh.every + u * sh.ship.pass;
        if (launch < fire.from || launch > s) return;
        const p = sh.muzzle ? sh.muzzle(u, k) : sh.place(u);
        out.push({ id: `${sh.by ?? sh.i}:${n}:${k}`, by: sh.by ?? sh.i, round: n, launch, arrive: launch + fire.flight, from: [p.x, p.y, p.z] });
      });
    }
  }
  return out.sort((a, b) => a.launch - b.launch);
}

// Every stray fired by `s` seconds into the pull, as shotsBy’s shots, and
// `off`: how wide of the ship it goes (across and up, ride units). A stray
// flies on past the ship and the camera (strayAt), turned by nothing.
export function straysBy(look, shooters, s) {
  const fire = FIRE[look];
  if (!fire || !(s >= fire.from)) return [];
  const out = [];
  for (const sh of shooters) {
    if (!sh.strays?.length) continue;
    const rounds = sh.every > 0 ? Math.floor(Math.max(0, s - sh.ship.at) / sh.every) : 0;
    for (let n = 0; n <= rounds; n++) {
      sh.strays.forEach((st, k) => {
        const launch = sh.ship.at + n * sh.every + st.u * sh.ship.pass;
        if (launch < fire.from || launch > s) return;
        const p = sh.muzzle ? sh.muzzle(st.u, k) : sh.place(st.u);
        out.push({ id: `s${sh.by ?? sh.i}:${n}:${k}`, by: sh.by ?? sh.i, round: n, launch, arrive: launch + fire.flight, from: [p.x, p.y, p.z], off: st.off });
      });
    }
  }
  return out;
}

// A stray `s` seconds into the pull: as boltAt’s, aimed `off` wide of the
// ship and flying on past it, out behind the camera by twice its flight
// (null before it’s fired or once it’s gone)
export function strayAt(shot, s, target) {
  if (!(s >= shot.launch) || s >= shot.launch + 2 * (shot.arrive - shot.launch)) return null;
  const aim = [target[0] + shot.off[0], target[1] + shot.off[1], target[2]];
  const k = (s - shot.launch) / (shot.arrive - shot.launch);
  const [x0, y0, z0] = shot.from;
  const d = [aim[0] - x0, aim[1] - y0, aim[2] - z0];
  const len = Math.hypot(...d) || 1;
  return { k, at: [lerp(x0, aim[0], k), lerp(y0, aim[1], k), lerp(z0, aim[2], k)], dir: d.map((v) => v / len) };
}

// Where a shooter is `s` seconds into the pull, on its latest time round
// (null off its pass): for a bolt turned back at it
export function shooterAt(sh, s) {
  const u = passOf(sh.ship, s, sh.every);
  return u === null ? null : { u, ...sh.place(u) };
}

// A bolt `s` seconds into the pull: on its way from its shooter to the ship
// (`target`, where the ship is now), `k` 0 … 1, and its heading; null before
// it’s fired or once it has reached the ship (crossingBolts.js plays what
// comes after: the splash or the bolt turned back)
export function boltAt(shot, s, target) {
  if (!(s >= shot.launch) || s >= shot.arrive) return null;
  const k = (s - shot.launch) / (shot.arrive - shot.launch);
  const [x0, y0, z0] = shot.from;
  const [x1, y1, z1] = target;
  const d = [x1 - x0, y1 - y0, z1 - z0];
  const len = Math.hypot(...d) || 1;
  return { k, at: [lerp(x0, x1, k), lerp(y0, y1, k), lerp(z0, z1, k)], dir: d.map((v) => v / len) };
}

// The deflector: press(s) → whether the press raised it (not GUARD.again
// after the last that did, nor while that one, which turned nothing, cools);
// turns(arrive) → whether it was up as a bolt reached the ship (raised at
// most GUARD.up before), asked as each bolt reaches it, in order
export function createGuard() {
  const raised = []; // { at, used }
  const last = () => raised[raised.length - 1];
  return {
    press(s) {
      if (!Number.isFinite(s)) return false;
      const p = last();
      if (p && (s - p.at < GUARD.again || (!p.used && s - p.at < GUARD.up + GUARD.cool))) return false;
      raised.push({ at: s, used: false });
      return true;
    },
    turns(arrive) {
      const p = raised.find((r) => arrive >= r.at && arrive <= r.at + GUARD.up);
      if (p) p.used = true;
      return Boolean(p);
    },
    // (how much it’s up now, 1 as it’s raised: the shield’s glow)
    up(s) {
      const p = last();
      return p && s >= p.at && s <= p.at + GUARD.up ? 1 - (s - p.at) / GUARD.up : 0;
    },
    get presses() {
      return raised.length;
    },
  };
}

// What the prompt says, `s` seconds into the pull: 'ready' while a bolt is
// on its way or about to be (from `lead` s before it’s fired till just after
// it reaches the ship), else null
export function promptAt(look, shooters, s, lead = 0.6) {
  return shotsBy(look, shooters, s + lead).some((sh) => s >= sh.launch - lead && s <= sh.arrive + 0.15) ? 'ready' : null;
}
