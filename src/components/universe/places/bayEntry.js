// How a ship comes into a bay and goes out of it, by how fast: as plain
// numbers, tested in Node, flown by the dock (dockRun.js's dockShipAt, and
// dockScene.js's launch). Pure (no React, DOM or three.js).
//
// In. The speed the ship had as the run in began picks the way it comes in
// (entryOf, ENTRY): under `fast` it glides in at the run's own pace, flares
// its nose and sets down on the deck (slow); from `fast` it keeps its speed
// to the mouth, hits the retros, drops onto the deck and skids to a stop,
// sparks under it (fast); from `hot`, boosting in, it slams onto the deck,
// bounces, slews round and skids most of the way to the back wall: a crash
// landing (hot). Past the mouth it stops in SETTLE[kind].reach of the mouth's
// radii (no further than the bay's room), braking evenly, or, given longer to
// be seen in than that takes, hard at first and sliding out the rest (settleOf's
// n: never a jump in its speed at the mouth; proofs/Proofs/BayLift.lean's
// `skid_mouth`, `skid_stops`, `skid_on`), and comes down onto the deck (the
// mouth's `deck`, map units under the mouth's middle; none in a trader's bay,
// whose run in is as it was: gunPull.js's sink).
//
// Out. The launch lifts the ship off the deck where it stopped and out along
// the mouth's face, nose out, in one of three ways (LAUNCH_WAYS): `slow`, a
// taxi out from still; `fast`, the boost held: off the deck at once and out
// at the boost's pace; `burst`, the boost held while the bay's doors are
// still opening (dockStates.js's vent): out between them before they are
// open, clipping them as it goes (scrapeAt). A slow launch the boost is
// pressed in goes fast from where it is (launchStep).
//
//   ENTRY = { fast, hot }: the speeds (map units a second) that start each way in
//   entryOf(speed) → 'slow' | 'fast' | 'hot'
//   SETTLE[kind] = { reach, least, land, flare, bounce, slew, drift, shake, list, dig }: how far in it stops
//     (mouth radii), the fewest seconds the stop takes, the share of them by which it is on the deck, its nose
//     up as it brakes (radians), how high it bounces (mouth radii), how far it slews round (radians) and
//     slides across (mouth radii), the camera's shake as it hits, and how it is left lying once it has
//     stopped: listing to the side it slewed (`list`, radians) with its nose dug in (`dig`, radians). A ship
//     that crashed in is not left standing level: where it stopped is how it is found, on the deck, on the
//     lift down and on the pad (restOf, liftRest), till the lift squares it on the way back up
//   settleOf(kind, v0, mouth, side) → { kind, v0, D, T, n, deck, side }: the stop past the mouth for a ship
//     coming through it at v0; side ±1, the way it slews (the side it came from). A mouth with measures of its
//     own (`mouth.settle[kind]`, any of SETTLE's: a station's own hangar, hangarRun.js) stops by those, and the
//     stop carries them (`S`)
//   settleAt(settle, over) → { s, v, drop, across, pitch, yaw, bank, touch, shake }, `over` seconds past the
//     mouth: s map units in, v its speed, drop under the mouth's middle, across to the side, its nose's
//     pitch, its yaw off the way in and its bank, whether it is skidding on the deck (touch), the shake
//   restOf(settle) → { kind, yaw, bank, pitch, across, r } | null: how it is left lying, off the way in (yaw),
//     in radians, and how far across the bay (map units), r the mouth's reach; null for no settle
//   liftRest(rest, { phase, k, room }) → { yaw, bank, pitch, x, z, up } the ship on the lift's deck or the pad
//     (metres, radians, off the deck's middle and its own heading there): as it was left on the way down and
//     on the pad ('lift', 'inside'), squared and levelled by the deck's jacks over the first LEVEL of the way
//     back up ('rise', k its share done); room: how far off the middle the deck has room for it; up: how far
//     its middle is lifted so its low side lies on the deck, in its own half-widths (times that, in metres)
//     (proofs/Proofs/BayLift.lean: `left_start`, `left_squared`, `pose_le`, `off_le`)
//   wrecked(rest) → 0 … 1: how hard it came in, for what the lift shows (smoke, scorch): 0 a glide, 1 a crash
//   (a mouth with ways out of its own, `mouth.launch`, a station's own hangar: launchStep's `ways`, and launchPose)
//   LAUNCH_WAYS = { slow, fast, burst } each { accel, speed, rise }: map units a second², a second, and the
//     seconds it takes to lift off the deck
//   launchWay(boost, opening) → 'slow' | 'fast' | 'burst'
//   launchStep(run, dt, way) → the run dt on: { t, s, v, way }, from { t: 0, s: 0, v: 0, way }
//   launchPose(from, mouth, run) → { x, y, z, heading?, pitch, bank, speed } the ship `run` along, `from`
//     where it stopped in the bay: lifted to the mouth's line, nose out
//   launchOut(from, mouth, run) → how far out past the mouth it is, along its face (map units)
//   scrapeAt(mouth, out, shut) → { k, at } while a ship going out is between doors not yet open (shut,
//     0 … 1 as dockStates.js's bayAt, SCRAPE or more), how hard, and where, else null

export const ENTRY = Object.freeze({ fast: 4, hot: 9 });

export const SETTLE = Object.freeze({
  slow: Object.freeze({ reach: 0.7, least: 1.4, land: 0.75, flare: 0.14, bounce: 0, slew: 0, drift: 0, shake: 0, list: 0, dig: 0 }),
  fast: Object.freeze({ reach: 1.5, least: 1.3, land: 0.2, flare: 0.22, bounce: 0.05, slew: 0.3, drift: 0.12, shake: 0.45, list: 0.03, dig: 0 }),
  hot: Object.freeze({ reach: 2.2, least: 2, land: 0.09, flare: 0.3, bounce: 0.2, slew: 1.2, drift: 0.35, shake: 1.1, list: 0.16, dig: 0.07 }),
});
// (the share of the way back up by which the lift has squared a ship left lying askew)
export const LEVEL = 0.6;

export const LAUNCH_WAYS = Object.freeze({
  slow: Object.freeze({ accel: 2.5, speed: 3.3, rise: 1.1 }),
  fast: Object.freeze({ accel: 11, speed: 10, rise: 0.45 }),
  burst: Object.freeze({ accel: 14, speed: 12, rise: 0.3 }),
});

// (how shut the doors still are, at the least, for a ship going out between them to clip them)
const SCRAPE = 0.15;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const smooth = (k) => {
  const x = clamp(k, 0, 1);
  return x * x * (3 - 2 * x);
};
const easeOut = (k) => 1 - (1 - clamp(k, 0, 1)) ** 2;

export const entryOf = (speed) => {
  const v = Math.abs(speed || 0);
  return v >= ENTRY.hot ? 'hot' : v >= ENTRY.fast ? 'fast' : 'slow';
};

export function settleOf(kind, v0, mouth, side = 1) {
  const k = SETTLE[kind] ? kind : 'slow';
  // (a bay of another size has its own measures for some of these: a station's own hangar, hangarRun.js)
  const own = mouth?.settle?.[k] ?? null;
  const S = own ? { ...SETTLE[k], ...own } : SETTLE[k];
  const r = mouth?.r ?? 1;
  // (no further than the bay has room for: its back wall, less a ship's length or so)
  const D = Math.min(S.reach * r, mouth?.room ?? Infinity);
  const v = Math.max(0.1, v0 || 0);
  const T = Math.max(S.least, (2 * D) / v);
  // (n: how its braking is shaped. Braked evenly it stops in 2D/v seconds, n 1; given longer than that to be
  // seen stopping in, it still crosses the mouth at the speed it came at, loses most of it at once, as a hull
  // on a deck does, and slides out the rest: its speed v·(1 − u)ⁿ, which covers D in T when n is vT/D − 1)
  return { kind: k, v0: v, D, T, n: D > 0 ? Math.max(1, (v * T) / D - 1) : 1, deck: Math.max(0, mouth?.deck ?? 0), side: side < 0 ? -1 : 1, r, ...(own ? { S } : null) };
}

export function settleAt(st, over) {
  const S = st.S ?? SETTLE[st.kind];
  const u = clamp(over / st.T, 0, 1);
  // braking to a stop at D: evenly (n 1), or hard first and sliding out (settleOf's n)
  const n = st.n ?? 1;
  const s = st.D * (1 - (1 - u) ** (n + 1));
  const v = (((n + 1) * st.D) / st.T) * (1 - u) ** n;
  // down onto the deck: eased (a glide), or falling onto it (fast, hot), then its bounces
  const landed = u >= S.land;
  const w = landed ? (u - S.land) / Math.max(1e-6, 1 - S.land) : 0; // (how far through the skid)
  let drop;
  if (st.kind === 'slow') drop = st.deck * smooth(u / S.land);
  else if (!landed) drop = st.deck * (u / S.land) ** 2;
  else drop = Math.max(0, st.deck - S.bounce * st.r * Math.abs(Math.sin(2 * Math.PI * w)) * (1 - w) ** 2);
  const up = st.deck - drop; // (off the deck)
  // the nose: up as it brakes; down hard as it hits, rocking out (fast and hot)
  let pitch;
  if (st.kind === 'slow') pitch = S.flare * Math.sin(Math.PI * clamp(u / S.land, 0, 1)); // (up, and level again as it touches)
  else if (!landed) pitch = S.flare * Math.sin((Math.PI / 2) * (u / S.land));
  else pitch = S.flare * (1 - w) ** 2 * Math.cos(2.5 * Math.PI * w) - S.dig * smooth(w); // (continuous from +S.flare at touchdown to -S.dig at rest)
  const yaw = landed ? st.side * S.slew * easeOut(w) : 0;
  const across = landed ? st.side * S.drift * st.r * easeOut(w) : 0;
  // (rocking as it slews, and left listing to the side it slewed)
  const bank = landed ? 0.35 * S.slew * Math.sin(4 * Math.PI * w) * (1 - w) + st.side * S.list * smooth(w) : 0;
  const touch = st.kind !== 'slow' && st.deck > 0 && landed && up < 0.02 * st.r && v > 0.05;
  const shake = landed && st.kind !== 'slow' ? S.shake * (1 - w) ** 2 : 0;
  return { s, v, drop, across, pitch, yaw, bank, touch, shake };
}

export function restOf(st) {
  if (!st) return null;
  const end = settleAt(st, st.T);
  return { kind: st.kind, yaw: end.yaw, bank: end.bank, pitch: end.pitch, across: end.across, r: st.r };
}

export const wrecked = (rest) => (rest?.kind === 'hot' ? 1 : rest?.kind === 'fast' ? 0.35 : 0);

export function liftRest(rest, { phase = 'lift', k = 0, room = 0 } = {}) {
  const square = { yaw: 0, bank: 0, pitch: 0, x: 0, z: 0, up: 0 };
  if (!rest || rest.kind === 'slow') return square;
  // (as it was left, till the way back up: then squared, levelled and turned by the deck's jacks)
  const left = phase === 'rise' ? 1 - smooth(k / LEVEL) : phase === 'lift' || phase === 'inside' ? 1 : 0;
  if (!(left > 0)) return square;
  // (off the deck's middle the way it slid, by its share of the bay's width, no further than the deck has room)
  const off = clamp(rest.across / Math.max(1e-6, rest.r), -1, 1) * Math.max(0, room);
  return { yaw: rest.yaw * left, bank: rest.bank * left, pitch: rest.pitch * left, x: off * left, z: 0, up: Math.sin(Math.abs(rest.bank * left)) };
}

export const launchWay = (boost, opening = false) => (boost ? (opening ? 'burst' : 'fast') : 'slow');

export function launchStep(run, dt, way = run.way, ways = LAUNCH_WAYS) {
  // (the boost pressed mid-taxi: on from where it is, at the boost's pace; never back to a taxi)
  const w = run.way === 'slow' && way !== 'slow' ? way : run.way;
  const L = ways[w] ?? ways.slow;
  const v = Math.min(L.speed, run.v + L.accel * dt);
  return { t: run.t + dt, s: run.s + ((run.v + v) / 2) * dt, v, way: w, rise: run.rise ?? L.rise };
}

const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

export function launchPose(from, mouth, run) {
  const f = mouth.face;
  const p = [from.x, from.y, from.z];
  // (off the mouth's line where it stopped: below it on the deck, and to one side after a slew)
  const along = dot([p[0] - mouth.at[0], p[1] - mouth.at[1], p[2] - mouth.at[2]], f);
  const onLine = [mouth.at[0] + f[0] * along, mouth.at[1] + f[1] * along, mouth.at[2] + f[2] * along];
  const off = [p[0] - onLine[0], p[1] - onLine[1], p[2] - onLine[2]];
  const ways = mouth.launch ?? LAUNCH_WAYS;
  const rise = run.rise ?? (ways[run.way] ?? ways.slow).rise;
  const up = smooth(run.t / rise); // (off the deck)
  const side = smooth(run.t / (rise * 2)); // (back onto the mouth's middle as it goes)
  const keep = [off[0] * (1 - side), off[1] * (1 - up), off[2] * (1 - side)];
  const x = onLine[0] + f[0] * run.s + keep[0];
  const y = onLine[1] + f[1] * run.s + keep[1];
  const z = onLine[2] + f[2] * run.s + keep[2];
  // (its nose lifted as it comes off the deck, the more the harder it goes)
  const L = ways[run.way] ?? ways.slow;
  const pitch = Math.asin(clamp(f[1], -1, 1)) + (L.accel / ways.burst.accel) * 0.12 * Math.sin(Math.PI * clamp(run.t / (rise * 1.5), 0, 1));
  return { x, y, z, pitch, bank: 0, speed: run.v, vy: f[1] * run.v };
}

export const launchOut = (from, mouth, run) => {
  const f = mouth.face;
  return dot([from.x - mouth.at[0], from.y - mouth.at[1], from.z - mouth.at[2]], f) + run.s;
};

export function scrapeAt(mouth, out, shut) {
  // (the doors close in from the roof and the floor: a ship in the mouth's own depth is scraping them while they
  // are still SCRAPE shut or more)
  if (!(shut > SCRAPE) || Math.abs(out) > mouth.r * 0.3) return null;
  const k = clamp((shut - SCRAPE) / (1 - SCRAPE), 0, 1) * 0.6 + 0.4;
  return { k, at: [...mouth.at] };
}
