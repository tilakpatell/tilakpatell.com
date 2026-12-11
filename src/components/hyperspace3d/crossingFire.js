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
// crossing. Through the Rift and home through Rick’s portal, Gromflomites,
// the Federation’s fly-headed soldiers, buzz out of the goo at random: how
// many, when, on which side, how each weaves and when each fires, from the
// crossing’s own random numbers (foesOf), and round again after the volley clears
// while the inside is held for the next page.
//
// The clock is the crossing’s own seconds from its pull (the traffic’s, `s`),
// and nothing is fired till the ship is inside and at its place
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
  gate: Object.freeze({ shooter: 'destroyer', at: Object.freeze([0.36, 0.48, 0.6, 0.7]), jitter: 0.03, flight: 0.55, from: 1.1, colour: Object.freeze([0.35, 1.6, 0.45]) }),
  gatehome: Object.freeze({ shooter: 'destroyer', at: Object.freeze([0.38, 0.5, 0.62, 0.72]), jitter: 0.03, flight: 0.55, from: 1.1, colour: Object.freeze([0.35, 1.6, 0.45]) }),
  rift: Object.freeze({ foes: true, flight: 0.5, from: 1.1, colour: Object.freeze([0.45, 1.25, 1.7]) }),
  rifthome: Object.freeze({ foes: true, flight: 0.5, from: 1.1, colour: Object.freeze([0.45, 1.25, 1.7]) }),
});
export const firesIn = (look) => Boolean(FIRE[look]);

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
  if (!FIRE[look]?.foes) return [];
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

// How far down the goo a Gromflomite is along its pass `u`: slowing as it
// comes out to FOES.hold, drifting in while it fires, then quicker and
// quicker past the camera (to its length and more behind it)
function laneZ(u, len) {
  const [a, b] = FOES.legs;
  const [near, nearer] = FOES.hold;
  if (u < a) return lerp(-FOES.far, near, 1 - (1 - u / a) ** 2);
  if (u < b) return lerp(near, nearer, (u - a) / (b - a));
  return lerp(nearer, len + 3, ((u - b) / (1 - b)) ** 2);
}

// Where a Gromflomite is along its pass `u`: down its lane from FOES.far off
// to past the camera, weaving as it comes; `fade` brings it out of the goo
export function foePlace(foe, u) {
  const [wx, wy, rate, phase] = foe.weave;
  const a = u * foe.pass * rate + phase;
  return { x: foe.x + wx * Math.sin(a), y: foe.y + wy * Math.sin(a * 1.3 + 1), z: laneZ(u, foe.len), fade: clamp(u / 0.12) };
}

// Who fires through a crossing: its shooters, each { i, pass, every, place(u),
// shots }: the traffic’s ship of FIRE[look].shooter (its shots its own, put a
// little off each crossing by `rand`), or the Gromflomites `foes`
export function shootersOf(look, foes = [], rand = Math.random) {
  const fire = FIRE[look];
  if (!fire) return [];
  if (fire.foes) {
    // Leave a quiet exit between waves, after every pass and every possible return hit.
    const feedback = fire.flight + BACK + TUMBLE;
    const waveEnd = foes.reduce((end, foe) => {
      const lastShot = Math.max(...foe.shots) * foe.pass;
      return Math.max(end, foe.at + Math.max(foe.pass, lastShot + feedback));
    }, 0);
    const every = waveEnd + FOES.gap;
    return foes.map((foe, i) => ({ i, ship: foe, every, waveEnd, foe: true, place: (u) => foePlace(foe, u), shots: foe.shots }));
  }
  const every = TRAFFIC[look]?.every ?? 0;
  const ships = TRAFFIC[look]?.ships ?? [];
  const i = ships.findIndex((s) => s.kind === fire.shooter);
  if (i < 0) return [];
  const ship = ships[i];
  const shots = fire.at.map((u) => clamp(u + (rand() * 2 - 1) * fire.jitter));
  // (from its underside, toward its prow: its batteries face the ship below it)
  const muzzle = (u, k) => {
    const p = placeOf(ship, u);
    return { ...p, x: p.x + ship.len * 0.12 * Math.sin(k * 2.4), y: p.y - Math.sign(p.y || 1) * ship.len * 0.06, z: p.z + ship.len * (0.12 + 0.05 * (k % 3)) };
  };
  return [{ i, ship, every, foe: false, place: (u) => placeOf(ship, u), muzzle, shots }];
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
        out.push({ id: `${sh.i}:${n}:${k}`, by: sh.i, round: n, launch, arrive: launch + fire.flight, from: [p.x, p.y, p.z] });
      });
    }
  }
  return out.sort((a, b) => a.launch - b.launch);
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
