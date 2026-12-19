// The director's capital ship, as plain rules: a Star Destroyer (or a
// Federation cruiser, or a Madrigal freighter: sides.js's `capitalShip`)
// drops out of hyperspace by you, launches its fighters, and is something
// you can fight back against. Pure (no three.js), so it's tested in Node;
// setpieces.js draws it and scene.js voices it.
//
// How a jump looks (`jumpSmear`): coming out of hyperspace, the ship is a
// streak along its line of flight whose nose runs in from behind and stops
// where the ship stops: nothing of it is ever ahead of where it comes to
// rest. Going in, the stern never slides back: the nose streaks away ahead
// and the stern follows. (The first version stretched the hull about its
// middle, so the stern smeared backwards on the way out, and the ship
// looked as if it had left the wrong way.)
//
// The fight: its shield parts (a Star Destroyer's two shield domes on the
// bridge tower) cover the hull and the bridge; any gun knocks them out. With
// them gone the bridge is open, and the ship starts to run: it jumps away
// FLEE seconds after its shields go unless the bridge goes first, and
// then it's done for: it lists, goes up along its length and is gone.
// Meanwhile its turbolasers fire at you from along the hull whenever you're
// in range: slow fat bolts, easy to see, that hurt if they land. Its
// fighters come out of its belly a moment after it arrives; see them all
// off while its shields still stand and it launches a second wave before it
// gives up and goes. Nothing happens to the ship while it's a streak.
//
// With `hulls` (the ship's own shapes: the map's from what it draws,
// hitHulls.js; the galaxy's from the game, galaxy/hulls.js) the fight is on
// the hull you see. A shot meets the ship's surface or it misses: past a
// wing's edge is open space, and the wing itself is hit. Each part is
// seated on the hull (`seat`: the surface under where it was marked), and
// is hit by a shot that meets the hull within its zone (its `r` × ZONE of
// its seat), so a dome is the dome on the tower and not a ball standing off
// it. The turbolasers fire from the hull's skin too. A hit says where on
// the surface it landed and which way the surface faces there (`normal`),
// for the sparks. Without a hull, or for a part the hull has nothing under,
// the old rule: a ball for each part and a row of them for the hull.
//
// Where it comes in (`arrival`, `arrivalSpot`, `arrivalHeading`): well
// ahead of you and below, turned across your way with its bow swung toward
// you, so the chase camera looks down on its deck and has the whole dagger
// in view. (Dropped in level with you, close in and broadside on, it was a
// slab seen edge on, its bridge tower off the edge of the screen.) With
// something big in the way it tries further out before off to the side,
// and with nowhere clear it doesn't come.
//
// Its parts are seated on the hull it is drawn as. A hull that changes
// under it (the model takes over from the stand-in built in code, which has
// another shape) seats them again from their marks; so does `refit`, when
// the model drawn changes and its top with it.
//
// createCapital({ rand, hulls }) → {
//   arrive(kind, at: [x, y, z], heading, { len, top }) → { hangar: [x, y, z], heading },
//   refit({ top }) (the model drawn changed: its top, and its parts seated again),
//   leave(reason), cleared(), update(dt, you) → busy, hit(from, to, punch) → hit | null,
//   events (what happened, to be drained), targets, parts, bolts,
//   state ('in' | 'here' | 'out' | 'dying' | null), here, at, heading, len, roll, pitch, age,
//   solids (its hull, ship.js's solids, once it's here) }
// A hit: { type: 'shielded' | 'hull' | 'part' | 'bridge', part?, at: [x, y, z], normal?: [x, y, z], down, left }.
// Events: { type: 'launch', wave, from }, { type: 'volley', from, to },
// { type: 'hit', damage, from } (from: where the bolt met you, its side), { type: 'part', part, left }, { type: 'open' },
// { type: 'dying' }, { type: 'blast', at, size }, { type: 'dead' },
// { type: 'leaving', reason: 'left' | 'fled' | 'done' }, { type: 'gone', reason }.
// `you` is your ship ({ x, y, z, heading, speed }) or null. Everything is
// in the map's space; `top` is how high the model's top is above its
// middle, as a fraction of its length (the parts sit on it).

import { segmentSphere } from './siege';
import { HULLS, mapLength, mapSpeed } from '../../data/hulls';
import { segmentHit } from '../../lib/combat/hulls';
import { pieceCapitalPose } from '../../lib/combat/pose';
import { conj, fromAngles, rotate } from '../../lib/flight/orient';
import { WIDTH } from './battleKit';

export const JUMP = 0.7; // seconds to come out of (or go into) hyperspace
// a part on the hull: a shot that meets the hull within its `r` × ZONE of its seat is the part's
export const ZONE = 1.5;
// seating a part: the hull is looked for from this far outside where the part was marked to this far inside (fractions of the ship's length)
const SEAT = { out: 0.3, in: 0.12 };
const PEAK = 6; // (a `peak` is looked along in this many steps each way)
const UPWARD = [0, 1, 0];
const UNIT = { at0: [0, 0, 0], at1: [0, 0, 0], basis: new Float32Array([1, 0, 0, 0, 1, 0, 0, 0, 1]), scale: 1 };
// (the reach of its guns and where it comes in were tuned when a Star
// Destroyer was 16 units long, and grow with it to its true length, hulls.js)
const SPOT = mapLength('destroyer') / 16;
const WEDGE_HULLS = new Set(['destroyer', 'interdictor', 'venator', 'acclamator']);
const clampNum = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);

// Half-beam of a piloted ship in map units (used for dynamic keepOut clearance).
export const hullHalfBeam = (kind, len) => {
  if (kind === 'falcon') return len * 0.41;
  if (WEDGE_HULLS.has(kind)) return len * 0.28;
  return len * ((WIDTH[kind] ?? 0.42) * 0.5);
};

// Oriented wedge/box hull containment test in the ship's own 3D frame, replacing
// the oversized spherical hit wrap on elongated capital ships (e.g. a Star
// Destroyer's 923 m radius sphere vs its 245 m wedge half-height).
export function hullContains(kind, len, ship, point, pad = 0) {
  if (!ship || !point || !(len > 0)) return false;
  const dx = (point.x ?? point[0]) - ship.x;
  const dy = (point.y ?? point[1]) - ship.y;
  const dz = (point.z ?? point[2]) - ship.z;
  const [lx, ly, lz] = rotate(conj(fromAngles(ship.heading || 0, ship.pitch || 0, ship.bank || 0)), [dx, dy, dz]);
  if (WEDGE_HULLS.has(kind)) {
    const u = 0.5 - lz / len; // 0 stern, 1 bow (nose is -Z)
    if (u < -pad / len || u > 1 + pad / len) return false;
    const uc = clampNum(u, 0, 1);
    const hw = len * (0.28 * (1 - uc) + 0.03 * uc) + pad;
    const hh = len * (0.072 * (1 - uc) + 0.025 * uc) + pad;
    const inTower = uc >= 0.06 && uc <= 0.3 && Math.abs(lx) <= len * 0.095 + pad;
    const top = inTower ? len * 0.151 + pad : hh;
    return Math.abs(lx) <= hw && ly >= -hh && ly <= top;
  }
  const hl = len * 0.5 + pad;
  const hw = hullHalfBeam(kind, len) + pad;
  const hh = len * (kind === 'falcon' ? 0.13 : 0.14) + pad;
  return Math.abs(lz) <= hl && Math.abs(lx) <= hw && Math.abs(ly) <= hh;
}

export const CAPITAL = {
  stay: 55, // seconds it stays before jumping away, fighters or no
  launchAt: 2.4, // seconds after it's here that its fighters come out
  waves: 2, // how many waves it launches while its shields stand and hangar holds
  relaunch: 3, // seconds after a wave's gone that the next comes out
  flee: 16, // seconds after its shields go (with combat quiet & engines intact) that it jumps away
  combatHold: 18, // active hits on hull/subsystems hold the flee clock paused
  die: 5.5, // seconds it takes to go up
  blastEvery: 0.32, // seconds between the blasts along it while it does
  range: 46 * SPOT, // map units its turbolasers reach
  volley: [1.2, 2.0], // seconds between volleys
  bolt: { speed: 23, life: 3.4 * SPOT, damage: 14, r: 0.12, spread: 0.38, lead: 0.95 }, // physical ~4.4 m bolt radius
  turret: { slew: (26 * Math.PI) / 180, aimCos: Math.cos((16 * Math.PI) / 180), arcCos: Math.cos((105 * Math.PI) / 180), salvoGap: 0.24 },
  drift: mapSpeed(HULLS.destroyer.cruise), // map units a second it crosses your way at: a Star Destroyer's cruise (hulls.js)
  list: 0.22, // radians a second it rolls over as it dies
  shieldHp: 10, // punches (weapons.js) a shield dome takes
  shieldMax: 100,
  shieldRegen: 4, // shield points/s at full domes (halved with one dome down)
  shieldDeflect: 0.88, // 88% deflection on hull hits while deflector shields stand
  hullHp: 60,
  bridgeHp: 12,
  reactorHp: 16,
  hangarHp: 14,
  engineHp: 14,
  batteryHp: 8,
  weakMult: 2.5, // critical multiplier on exposed bridge & ventral reactor
};
// how long each capital ship is, in map units: its true length (src/data/hulls.js)
// (a blockade runner the smallest: what jumps in on a Star Destroyer you fly yourself, sides.js's imperial side)
export const LENGTH = { destroyer: mapLength('destroyer'), fedcruiser: mapLength('fedcruiser'), madrigal: mapLength('madrigal'), corvette: mapLength('corvette') };

// where it drops in by your ship: `ahead` in front of you, `aside` off to
// one side and `below` under you (map units), its nose turned `turn` radians
// toward you from straight across your way. The chase camera (flight.js's
// CHASE, 34° tall, looking along your nose) then has the whole of it in
// the frame, over your ship and clear of the HUD, its bridge tower just
// under your eye: the deck seen from a little above, the domes on the tower
// open to a shot from you (seen in a browser: 2026-12-05)
// (grown with the Star Destroyer, SPOT, so it's framed as it was)
export const ARRIVAL = { ahead: 34 * SPOT, aside: 2 * SPOT, below: 3 * SPOT, turn: 0.55 };

// And where it tries next when something big is there (a planet, a sun):
// [ahead, aside], each on the side asked and then the other. First the
// spots still in the chase camera's frame, further out and a little more
// to the side; then out to the side, as far as it must (half out of the
// frame, but clear). Near the sun it was put straight out to the side:
// half of it off the screen.
export const ARRIVAL_TRIES = [[ARRIVAL.ahead, ARRIVAL.aside], [ARRIVAL.ahead, 10 * SPOT], [48 * SPOT, 4 * SPOT], [48 * SPOT, 14 * SPOT], [64 * SPOT, 6 * SPOT], [64 * SPOT, 18 * SPOT], [ARRIVAL.ahead, 30 * SPOT], [ARRIVAL.ahead, 60 * SPOT]];

// Where a capital ship `len` long drops in by a ship ({ x, y, z, heading }),
// on `side` (1 or −1), and which way it points: never inside anything solid
// (`solids`, ship.js's shape: { at, r }), clear of every solid by more than
// its own half-length, trying ARRIVAL_TRIES in turn. { at: [x, y, z] in the
// map's space, heading }, or null with nowhere clear (it doesn't come).
export function arrival(ship, side, solids, len = LENGTH.destroyer) {
  const fx = -Math.sin(ship.heading);
  const fz = -Math.cos(ship.heading);
  const clear = (p) => solids.every((o) => Math.hypot(p[0] - o.at[0], p[1] - o.at[1], p[2] - o.at[2]) > o.r + len * 0.6);
  for (const [ahead, aside] of ARRIVAL_TRIES) {
    for (const s of [side, -side]) {
      const p = [ship.x + fx * ahead - fz * s * aside, ship.y - ARRIVAL.below, ship.z + fz * ahead + fx * s * aside];
      if (clear(p)) return { at: p, heading: arrivalHeading(ship.heading, s) };
    }
  }
  return null;
}
// (where alone)
export const arrivalSpot = (ship, side, solids, len = LENGTH.destroyer) => arrival(ship, side, solids, len)?.at ?? null;

// which way it points, coming in on `side` of a ship heading `heading`:
// across its way, the bow swung toward it
export const arrivalHeading = (heading, side) => heading + side * (Math.PI / 2 + ARRIVAL.turn);

// each ship's parts, in its own frame: x and z as fractions of its length
// (nose +z, stern −z), y as a fraction of its length below its top; r as a
// fraction of its length. The hull is a chain of spheres down its middle
// (a shot into it splashes off the shield, or sparks), where the ship has
// no shapes of its own. Batteries are where the turbolasers fire from;
// blasts are where it goes up. `face` is the way a part looks out of the
// hull (up, unless given): the side its seat on the hull is looked for from.
// `peak` is how far fore and aft of its mark a part's seat is looked for,
// the highest of the hull along there taken: a Star
// Destroyer's domes stand on top of its tower, wherever a model has it.
export const PARTS = {
  destroyer: {
    shields: [
      { id: 'dome0', name: 'Shield dome', at: [0.065, 0.02, -0.44], r: 0.05, peak: 0.09 },
      { id: 'dome1', name: 'Shield dome', at: [-0.065, 0.02, -0.44], r: 0.05, peak: 0.09 },
    ],
    bridge: { id: 'bridge', name: 'Bridge', at: [0, 0.07, -0.39], r: 0.06, face: [0, 0, 1], weak: true, crit: 2.5 }, // (the tower's front, looking down the hull)
    subsystems: [
      { id: 'hangar', name: 'Hangar bay', kind: 'hangar', at: [0, 0.3, 0.08], r: 0.06, face: [0, -1, 0], hp: CAPITAL.hangarHp },
      { id: 'engines', name: 'Ion engines', kind: 'engines', at: [0, 0.18, -0.49], r: 0.07, face: [0, 0, -1], hp: CAPITAL.engineHp },
      { id: 'reactor', name: 'Ventral reactor', kind: 'reactor', at: [0, 0.31, -0.14], r: 0.065, face: [0, -1, 0], hp: CAPITAL.reactorHp, weak: true, crit: 2.5 },
    ],
    hull: [
      [0, 0.18, -0.36, 0.17],
      [0, 0.2, -0.16, 0.15],
      [0, 0.22, 0.06, 0.12],
      [0, 0.24, 0.26, 0.08],
    ],
    batteries: [
      [0.14, 0.14, -0.2],
      [-0.14, 0.14, -0.2],
      [0.1, 0.16, 0.08],
      [-0.1, 0.16, 0.08],
      [0.06, 0.18, 0.3],
      [-0.06, 0.18, 0.3],
    ],
  },
  fedcruiser: {
    shields: [
      { id: 'proj0', name: 'Shield projector', at: [0.11, 0.02, -0.12], r: 0.05 },
      { id: 'proj1', name: 'Shield projector', at: [-0.11, 0.02, -0.12], r: 0.05 },
    ],
    bridge: { id: 'bridge', name: 'Bridge', at: [0, 0.05, -0.4], r: 0.06 },
    hull: [
      [0, 0.14, -0.33, 0.13],
      [0, 0.15, -0.1, 0.13],
      [0, 0.16, 0.14, 0.1],
      [0, 0.17, 0.34, 0.06],
    ],
    batteries: [
      [0.1, 0.1, -0.25],
      [-0.1, 0.1, -0.25],
      [0.08, 0.12, 0.05],
      [-0.08, 0.12, 0.05],
      [0, 0.14, 0.3],
    ],
  },
  madrigal: {
    shields: [
      { id: 'emit0', name: 'Shield emitter', at: [0.09, 0.02, -0.08], r: 0.06 },
      { id: 'emit1', name: 'Shield emitter', at: [-0.09, 0.02, -0.08], r: 0.06 },
    ],
    bridge: { id: 'bridge', name: 'Cab', at: [0, 0.06, 0.36], r: 0.07 },
    hull: [
      [0, 0.12, -0.3, 0.14],
      [0, 0.12, -0.05, 0.14],
      [0, 0.12, 0.2, 0.12],
    ],
    batteries: [
      [0.14, 0.08, -0.2],
      [-0.14, 0.08, -0.2],
      [0.14, 0.08, 0.1],
      [-0.14, 0.08, 0.1],
    ],
  },
  // a Rebel blockade runner (what jumps in on a Star Destroyer you fly
  // yourself): a long thin hull, its projectors on its spine amidships and
  // its bridge in the hammerhead at its bow. Set out by a CR90's
  // proportions and seated on the model by the seat pass; not yet looked at
  // in a browser as the other three were.
  corvette: {
    shields: [
      { id: 'proj0', name: 'Shield projector', at: [0.035, 0.02, -0.04], r: 0.05, peak: 0.1 },
      { id: 'proj1', name: 'Shield projector', at: [-0.035, 0.02, -0.04], r: 0.05, peak: 0.1 },
    ],
    bridge: { id: 'bridge', name: 'Bridge', at: [0, 0.04, 0.4], r: 0.06 },
    hull: [
      [0, 0.08, -0.34, 0.1],
      [0, 0.08, -0.12, 0.07],
      [0, 0.08, 0.12, 0.06],
      [0, 0.08, 0.36, 0.07],
    ],
    batteries: [
      [0.04, 0.05, -0.16],
      [-0.04, 0.05, -0.16],
      [0, 0.03, 0.12],
      [0, 0.12, 0.04],
    ],
  },
};

// How the ship is drawn `k` (0…1) of the way into a jump: how far it's
// stretched along its length, and how far its middle is shifted along its
// nose from where it rests, in map units for a ship `len` long. Arriving
// ('in'), the nose is never ahead of where it comes to rest; leaving
// ('out'), the stern is never behind where it was. Any other state: as it
// is.
export function jumpSmear(state, k, len) {
  k = Math.min(1, Math.max(0, k));
  if (state === 'in') {
    const back = (1 - k) ** 3;
    const stretch = 1 + back * 14;
    // the middle sits behind the rest by half the extra length (so the nose
    // comes no further than its rest), and further back again, closing in
    return { stretch, shift: -(len * (stretch - 1)) / 2 - back * len * 4 + 0 }; // (+ 0: never −0)
  }
  if (state === 'out') {
    const stretch = 1 + k * k * 18;
    // the middle runs ahead by half the extra length (so the stern stays
    // where it was), and further ahead again, pulling away
    return { stretch, shift: (len * (stretch - 1)) / 2 + k * k * len * 6 };
  }
  return { stretch: 1, shift: 0 };
}

const between = (rand, [a, b]) => a + rand() * (b - a);

const NO_SOLIDS = [];

// (`hulls`: galaxy/hulls.js's, get(kind) → the kind's hull or null: with it a
// shot meets the ship on the game's shapes, turned as it's drawn, and only
// where there's none on its chain of spheres)
export function createCapital({ rand = Math.random, hulls = null } = {}) {
  const events = [];
  const bolts = [];
  const targets = [];
  const c = {
    state: null,
    kind: null,
    age: 0, // seconds in this state
    at: [0, 0, 0],
    heading: 0,
    len: LENGTH.destroyer,
    top: 0.14,
    roll: 0,
    pitch: 0,
    parts: [], // { id, name, kind: 'shield' | 'bridge' | 'hangar' | 'engines' | 'reactor', local, r, hp, hpMax, at, alive, weak?, crit? }
    hull: [], // { local, r, at }
    hullHp: CAPITAL.hullHp,
    hullMax: CAPITAL.hullHp,
    shield: CAPITAL.shieldMax,
    shieldMax: CAPITAL.shieldMax,
    batteries: [], // { id, name, mark, local, at, side, deck, normal, dir, hp, hpMax, alive }
    waves: 0,
    relaunchAt: null, // age at which the next wave comes out
    openAt: null, // age at which its shields went
    lastCombatHit: null, // age of the last hit after shields collapsed (holds flee clock)
    fleeClock: 0, // quiet seconds elapsed since shields dropped with engines intact
    cool: 0, // seconds to the next volley
    salvoLeft: 0,
    salvoWait: 0,
    salvoBat: null,
    salvoAim: null,
    nextBlast: 0,
    reason: null,
  };

  // a point in the ship's frame carried into the map's: the ship's nose is
  // along forward(heading) (−z at heading 0: ship.js), so its +z is turned
  // by heading + π about y
  const place = (local, out) => {
    const a = c.heading + Math.PI;
    const cs = Math.cos(a);
    const sn = Math.sin(a);
    const x = local[0] * c.len;
    const y = (c.top - local[1]) * c.len;
    const z = local[2] * c.len;
    out[0] = c.at[0] + x * cs + z * sn;
    out[1] = c.at[1] + y;
    out[2] = c.at[2] - x * sn + z * cs;
    return out;
  };
  const placeAll = () => {
    for (const p of c.parts) place(p.local, p.at);
    for (const h of c.hull) place(h.local, h.at);
    for (const b of c.batteries) place(b.local, b.at);
  };
  // a point marked in the ship's frame put on its hull: the surface met
  // looking in along `face` (then from above), as a new `local`; null where
  // the hull has nothing there
  const seatOn = (shapes, local, face, peak = 0) => {
    const x = local[0];
    const y = c.top - local[1];
    const z = local[2];
    if (peak) {
      // the highest of the hull within `peak` fore and aft of the mark, as far off the ship's middle as the mark is
      let best = null;
      for (let j = -PEAK; j <= PEAK; j++) {
        const pz = z + (j / PEAK) * peak;
        const r = segmentHit(shapes, UNIT, [x, y + SEAT.out, pz], [x, y - SEAT.out, pz]);
        if (r && (!best || r.point[1] > best[1] + 1e-4)) best = r.point;
      }
      if (best) return [best[0], c.top - best[1], best[2]];
    }
    for (const f of face ? [face, UPWARD] : [UPWARD]) {
      const r = segmentHit(shapes, UNIT, [x + f[0] * SEAT.out, y + f[1] * SEAT.out, z + f[2] * SEAT.out], [x - f[0] * SEAT.in, y - f[1] * SEAT.in, z - f[2] * SEAT.in]);
      if (r) return [r.point[0], c.top - r.point[1], r.point[2]];
    }
    return null;
  };
  // its parts and batteries seated on its hull, from where they were marked,
  // when its shapes are here; and again on a hull that has changed since
  // (the stand-in's, then the model's), or a top that has
  const seat = (shapes = hulls?.get(c.kind) ?? null) => {
    c.seatedOn = shapes;
    for (const p of c.parts) {
      p.local = p.mark;
      p.seated = false;
      const on = shapes ? seatOn(shapes, p.mark, p.face, p.peak) : null;
      if (!on) continue;
      p.local = on;
      p.seated = true;
    }
    for (const b of c.batteries) b.local = (shapes ? seatOn(shapes, b.mark, null) : null) ?? b.mark;
    placeAll();
  };
  const shieldsUp = () => c.parts.some((p) => p.kind === 'shield' && p.alive);
  const shieldRatio = () => {
    const all = c.parts.filter((p) => p.kind === 'shield');
    return all.length ? all.filter((p) => p.alive).length / all.length : 0;
  };
  const enginesPart = () => c.parts.find((p) => p.kind === 'engines') ?? null;
  const hangarPart = () => c.parts.find((p) => p.kind === 'hangar') ?? null;
  const enginesDown = () => Boolean(enginesPart() && !enginesPart().alive);
  const hangarDown = () => Boolean(hangarPart() && !hangarPart().alive);
  const live = () => c.state === 'here';
  const go = (reason) => {
    if (c.state !== 'here' && c.state !== 'in') return;
    if (enginesDown()) return;
    c.state = 'out';
    c.age = 0;
    c.reason = reason;
    bolts.length = 0;
    events.push({ type: 'leaving', reason });
  };
  const worldVec = (v) => {
    const a = c.heading + Math.PI;
    const cs = Math.cos(a);
    const sn = Math.sin(a);
    return [v[0] * cs + v[2] * sn, v[1], -v[0] * sn + v[2] * cs];
  };
  const batteryInArc = (b, dir) => {
    const n = worldVec(b.normal);
    if (n[0] * dir[0] + n[1] * dir[1] + n[2] * dir[2] < CAPITAL.turret.arcCos) return false;
    const right = worldVec([1, 0, 0]);
    const sideDot = right[0] * dir[0] + right[1] * dir[1] + right[2] * dir[2];
    if (b.side === -1 && sideDot > 0.25) return false;
    if (b.side === 1 && sideDot < -0.25) return false;
    return true;
  };
  const slewVec = (cur, target, maxAngle) => {
    const d = clampNum(cur[0] * target[0] + cur[1] * target[1] + cur[2] * target[2], -1, 1);
    const ang = Math.acos(d);
    if (ang <= maxAngle || ang < 1e-6) return [target[0], target[1], target[2]];
    const k = maxAngle / ang;
    const x = cur[0] + (target[0] - cur[0]) * k;
    const y = cur[1] + (target[1] - cur[1]) * k;
    const z = cur[2] + (target[2] - cur[2]) * k;
    const l = Math.hypot(x, y, z) || 1;
    return [x / l, y / l, z / l];
  };
  const computeLead = (from, you, spread = CAPITAL.bolt.spread) => {
    const v = you.speed ?? 0;
    const vx = -Math.sin(you.heading ?? 0) * Math.cos(you.pitch ?? 0) * v;
    const vy = Math.sin(you.pitch ?? 0) * v;
    const vz = -Math.cos(you.heading ?? 0) * Math.cos(you.pitch ?? 0) * v;
    const d0 = Math.hypot(you.x - from[0], you.y - from[1], you.z - from[2]);
    const t0 = (d0 / CAPITAL.bolt.speed) * CAPITAL.bolt.lead;
    const tx = you.x + vx * t0 + (spread ? (rand() - 0.5) * spread : 0);
    const ty = you.y + vy * t0 + (spread ? (rand() - 0.5) * spread * 0.6 : 0);
    const tz = you.z + vz * t0 + (spread ? (rand() - 0.5) * spread : 0);
    const dx = tx - from[0], dy = ty - from[1], dz = tz - from[2];
    const l = Math.hypot(dx, dy, dz) || 1;
    return { dir: [dx / l, dy / l, dz / l], to: [tx, ty, tz] };
  };
  const emitBolt = (from, dir, to) => {
    const sp = CAPITAL.bolt.speed;
    bolts.push({ x: from[0], y: from[1], z: from[2], vx: dir[0] * sp, vy: dir[1] * sp, vz: dir[2] * sp, life: CAPITAL.bolt.life });
    events.push({ type: 'volley', from: [...from], to: [...to] });
  };

  // its turbolasers: alive, outboard-arc-checked, slewing onto computed lead in readable 2-bolt salvos
  const fire = (you, dt = 1 / 60) => {
    let bestBat = null;
    let bestD = Infinity;
    let bestLead = null;
    for (const b of c.batteries) {
      if (!b.alive) continue;
      const dx = you.x - b.at[0], dy = you.y - b.at[1], dz = you.z - b.at[2];
      const d = Math.hypot(dx, dy, dz) || 1;
      const rawDir = [dx / d, dy / d, dz / d];
      if (!batteryInArc(b, rawDir)) continue;
      const lead = computeLead(b.at, you);
      if (!batteryInArc(b, lead.dir)) continue;
      b.dir = slewVec(b.dir, lead.dir, CAPITAL.turret.slew * dt * 8);
      if (d < bestD) {
        bestD = d;
        bestBat = b;
        bestLead = lead;
      }
    }
    if (!bestBat || !bestLead) return false;
    bestBat.dir = slewVec(bestBat.dir, bestLead.dir, CAPITAL.turret.slew * 1.4);
    if (bestBat.dir[0] * bestLead.dir[0] + bestBat.dir[1] * bestLead.dir[1] + bestBat.dir[2] * bestLead.dir[2] < CAPITAL.turret.aimCos) {
      return false;
    }
    emitBolt(bestBat.at, bestLead.dir, bestLead.to);
    c.salvoLeft = 1; // readable staggered 2-bolt salvo
    c.salvoWait = CAPITAL.turret.salvoGap;
    c.salvoBat = bestBat;
    c.salvoAim = bestLead;
    return true;
  };
  const sFrom = [0, 0, 0];
  const sTo = [0, 0, 0];
  let solids = NO_SOLIDS; // (its hull's, made as it arrives: their `at` is the hull's own, placed as it moves)

  return {
    events,
    bolts,
    get state() {
      return c.state;
    },
    get here() {
      return c.state === 'here' || c.state === 'in' || c.state === 'dying';
    },
    // its hull as ship.js's solids, so flying into it is a planet's bump or
    // crash: once it's here (or going up), never while it jumps in or out
    get solids() {
      return c.state === 'here' || c.state === 'dying' ? solids : NO_SOLIDS;
    },
    get at() {
      return c.at;
    },
    get heading() {
      return c.heading;
    },
    get len() {
      return c.len;
    },
    get kind() {
      return c.kind;
    },
    get age() {
      return c.age;
    },
    get roll() {
      return c.roll;
    },
    get pitch() {
      return c.pitch;
    },
    get parts() {
      return c.parts;
    },
    get reason() {
      return c.reason;
    },
    get shielded() {
      return shieldsUp();
    },
    get shield() {
      return c.shield;
    },
    get shieldMax() {
      return c.shieldMax;
    },
    get hullHp() {
      return c.hullHp;
    },
    get enginesDown() {
      return enginesDown();
    },
    get hangarDown() {
      return hangarDown();
    },
    get stage() {
      if (shieldsUp()) return 1;
      if (c.parts.some((p) => (p.kind === 'hangar' || p.kind === 'engines') && p.alive)) return 2;
      return 3;
    },
    get batteries() {
      return c.batteries;
    },

    // it drops out of hyperspace at `at`, pointing along `heading`, `len`
    // long with its top `top` above its middle (fractions of its length)
    arrive(kind, at, heading, { len = LENGTH[kind] ?? LENGTH.destroyer, top = 0.14 } = {}) {
      if (c.state) return null;
      const def = PARTS[kind] ?? PARTS.destroyer;
      c.state = 'in';
      c.kind = kind;
      c.age = 0;
      c.at = [...at];
      c.heading = heading;
      c.len = len;
      c.top = top;
      c.roll = 0;
      c.pitch = 0;
      c.waves = 0;
      c.relaunchAt = null;
      c.openAt = null;
      c.lastCombatHit = null;
      c.fleeClock = 0;
      c.reason = null;
      c.seatedOn = null;
      c.cool = between(rand, CAPITAL.volley) + 1.5;
      c.salvoLeft = 0;
      c.salvoWait = 0;
      c.salvoBat = null;
      c.salvoAim = null;
      c.hullHp = CAPITAL.hullHp;
      c.hullMax = CAPITAL.hullHp;
      c.shieldMax = CAPITAL.shieldMax;
      c.shield = CAPITAL.shieldMax;
      c.nextBlast = 0;
      bolts.length = 0;
      events.length = 0;
      // Keep dome0, dome1 and bridge as indices 0..2 so setpieces.js's fire sprites align 1:1
      c.parts = [
        ...def.shields.map((p) => ({ id: p.id, name: p.name, kind: 'shield', mark: p.at, local: p.at, face: p.face, peak: p.peak, r: p.r, hp: CAPITAL.shieldHp, hpMax: CAPITAL.shieldHp, at: [0, 0, 0], alive: true })),
        { id: def.bridge.id, name: def.bridge.name, kind: 'bridge', mark: def.bridge.at, local: def.bridge.at, face: def.bridge.face, r: def.bridge.r, hp: CAPITAL.bridgeHp, hpMax: CAPITAL.bridgeHp, weak: Boolean(def.bridge.weak), crit: def.bridge.crit ?? 1, at: [0, 0, 0], alive: true },
        ...(def.subsystems ?? []).map((p) => ({ id: p.id, name: p.name, kind: p.kind, mark: p.at, local: p.at, face: p.face, peak: p.peak, r: p.r, hp: p.hp, hpMax: p.hp, weak: Boolean(p.weak), crit: p.crit ?? 1, at: [0, 0, 0], alive: true })),
      ];
      c.hull = def.hull.map(([x, y, z, r]) => ({ local: [x, y, z], r, at: [0, 0, 0] }));
      solids = c.hull.map((h, i) => ({ id: `cap:hull:${i}`, at: h.at, r: h.r * len, reach: h.r * len, ship: true }));
      c.batteries = def.batteries.map((b, i) => {
        const side = Math.abs(b[0]) > 0.02 ? (b[0] < 0 ? -1 : 1) : 0;
        const deck = b[1] > 0.2 ? -1 : 1;
        const nx = side ? side * 0.94 : 0;
        const ny = deck * 0.34;
        const nl = Math.hypot(nx, ny) || 1;
        const normal = [nx / nl, ny / nl, 0];
        return { id: `bat${i}`, name: 'Turbolaser battery', kind: 'battery', mark: b, local: b, at: [0, 0, 0], side, deck, normal, dir: worldVec(normal), hp: CAPITAL.batteryHp, hpMax: CAPITAL.batteryHp, alive: true };
      });
      seat();
      return { hangar: this.hangar, heading };
    },
    // the model drawn for it changed while it's here (the loaded one took
    // over from the stand-in): its top, and its parts seated on it again
    refit({ top = c.top } = {}) {
      if (!c.state) return;
      c.top = top;
      seat();
    },
    // where its fighters come out: its belly
    get hangar() {
      return [c.at[0], c.at[1] - 2.2 * (c.len / LENGTH.destroyer), c.at[2]];
    },
    // and it jumps away
    leave(reason = 'left') {
      go(reason);
    },
    // its fighters are all gone (shot down, or given up): another wave while
    // its shields stand and it has one left, else it goes
    cleared() {
      if (!live()) return;
      if (c.waves < CAPITAL.waves && shieldsUp()) c.relaunchAt = c.age + CAPITAL.relaunch;
      else go('done');
    },

    update(dt, you) {
      if (!c.state) return false;
      c.age += dt;
      // (its shapes came since it arrived, or changed: the model's in place of the stand-in's)
      if (hulls && (c.state === 'in' || c.state === 'here')) {
        const shapes = hulls.get(c.kind) ?? null;
        if (shapes && shapes !== c.seatedOn) seat(shapes);
      }
      if (c.state === 'in') {
        if (c.age >= JUMP) {
          c.state = 'here';
          c.age = 0;
        }
      } else if (c.state === 'here') {
        const eng = enginesPart();
        const driftScale = eng ? (eng.alive ? 0.35 + 0.65 * (eng.hp / eng.hpMax) : 0.1) : 1;
        const [fx, fz] = [-Math.sin(c.heading), -Math.cos(c.heading)];
        c.at[0] += fx * CAPITAL.drift * driftScale * dt;
        c.at[2] += fz * CAPITAL.drift * driftScale * dt;
        placeAll();
        // shield regen scales linearly with surviving shield generator domes (50% per dome)
        const sRatio = shieldRatio();
        if (sRatio > 0 && c.shield < c.shieldMax) c.shield = Math.min(c.shieldMax, c.shield + CAPITAL.shieldRegen * sRatio * dt);
        // the fighters: disabled hangar halts reinforcement launches
        if (c.waves === 0 && c.age >= CAPITAL.launchAt && !hangarDown()) {
          c.waves = 1;
          events.push({ type: 'launch', wave: 1, from: this.hangar });
        } else if (c.relaunchAt !== null && c.age >= c.relaunchAt && !hangarDown()) {
          c.relaunchAt = null;
          c.waves += 1;
          events.push({ type: 'launch', wave: c.waves, from: this.hangar });
        }
        // flee clock only ticks while shields are down, engines intact and player is not actively attacking
        if (c.openAt !== null && !enginesDown()) {
          const quiet = c.lastCombatHit === null || c.age - c.lastCombatHit >= CAPITAL.combatHold;
          if (quiet) c.fleeClock += dt;
          if (c.fleeClock >= CAPITAL.flee) go('fled');
        } else if (c.age >= CAPITAL.stay && !enginesDown()) go('left');
        // slewing arc-checked turbolasers with staggered 2-bolt salvos
        if (you && c.state === 'here' && c.age > CAPITAL.launchAt) {
          const d = Math.hypot(you.x - c.at[0], you.y - c.at[1], you.z - c.at[2]);
          if (c.salvoLeft > 0) {
            c.salvoWait -= dt;
            if (c.salvoWait <= 0 && c.salvoBat?.alive && c.salvoAim && batteryInArc(c.salvoBat, c.salvoAim.dir)) {
              c.salvoLeft -= 1;
              c.salvoWait = CAPITAL.turret.salvoGap;
              emitBolt(c.salvoBat.at, c.salvoAim.dir, c.salvoAim.to);
            }
          }
          c.cool -= dt;
          if (d < CAPITAL.range) {
            for (const b of c.batteries) {
              if (!b.alive) continue;
              const ld = computeLead(b.at, you, 0);
              if (batteryInArc(b, ld.dir)) b.dir = slewVec(b.dir, ld.dir, CAPITAL.turret.slew * dt);
            }
            if (c.cool <= 0 && c.salvoLeft <= 0) {
              const fired = fire(you, dt);
              c.cool = fired ? between(rand, CAPITAL.volley) : 0.25;
            }
          }
        }
      } else if (c.state === 'out') {
        if (c.age >= JUMP) {
          const reason = c.reason;
          c.state = null;
          events.push({ type: 'gone', reason });
        }
      } else if (c.state === 'dying') {
        c.roll += CAPITAL.list * dt;
        c.pitch += CAPITAL.list * 0.4 * dt;
        placeAll();
        if (c.age >= c.nextBlast && c.age < CAPITAL.die - 0.4) {
          c.nextBlast = c.age + CAPITAL.blastEvery;
          // somewhere along the hull, a little off its middle
          const z = -0.45 + rand() * 0.85;
          const at = place([(rand() - 0.5) * 0.2 * (0.5 - z), 0.1 + rand() * 0.1, z], [0, 0, 0]);
          events.push({ type: 'blast', at, size: c.len * (0.05 + rand() * 0.07) });
        }
        if (c.age >= CAPITAL.die) {
          c.state = null;
          events.push({ type: 'dead' });
        }
      }
      // the bolts fly on, and one that passes within physical bolt radius + target ship radius lands
      const hitPad = CAPITAL.bolt.r + (you?.hitR ?? 0.2);
      for (let i = bolts.length - 1; i >= 0; i--) {
        const b = bolts[i];
        b.life -= dt;
        if (b.life <= 0) {
          bolts.splice(i, 1);
          continue;
        }
        const x1 = b.x + b.vx * dt;
        const y1 = b.y + b.vy * dt;
        const z1 = b.z + b.vz * dt;
        if (you) {
          sFrom[0] = b.x;
          sFrom[1] = b.y;
          sFrom[2] = b.z;
          sTo[0] = x1;
          sTo[1] = y1;
          sTo[2] = z1;
          if (segmentSphere(sFrom, sTo, [you.x, you.y, you.z], hitPad) !== null) {
            bolts.splice(i, 1);
            events.push({ type: 'hit', damage: CAPITAL.bolt.damage, from: { x: b.x, y: b.y, z: b.z } }); // (from: where the bolt was, the side it came from)
            continue;
          }
        }
        b.x = x1;
        b.y = y1;
        b.z = z1;
      }
      return Boolean(c.state);
    },

    // a shot of yours from `from` to `to` ([x, y, z]) this frame, worth
    // `punch`: what it hit, or null. Only while it's here (a streak can't be hit)
    hit(from, to, punch = 1) {
      if (!live()) return null;
      // (nowhere near it: nothing to test)
      const reach = Math.hypot(to[0] - from[0], to[1] - from[1], to[2] - from[2]) + c.len * 1.2;
      if (Math.hypot(from[0] - c.at[0], from[1] - c.at[1], from[2] - c.at[2]) > reach) return null;
      const up = shieldsUp();
      let hit = null;
      let hitBat = null;
      let first = Infinity;
      const shapes = hulls?.get(c.kind) ?? null;
      for (const p of c.parts) {
        if (!p.alive || (p.kind !== 'shield' && up)) continue;
        if (shapes && p.seated) continue; // (met through the hull, below)
        const k = segmentSphere(from, to, p.at, p.r * c.len);
        if (k !== null && k < first) {
          first = k;
          hit = p;
          hitBat = null;
        }
      }
      if (!up) {
        for (const b of c.batteries) {
          if (!b.alive) continue;
          const k = segmentSphere(from, to, b.at, 0.032 * c.len);
          if (k !== null && k < first) {
            first = k;
            hit = null;
            hitBat = b;
          }
        }
      }
      let hull = false;
      let on = null; // (where the hull was met, where its shapes decided)
      if (shapes) {
        const r = segmentHit(shapes, pieceCapitalPose(c), from, to);
        if (r && r.t < first) {
          first = r.t;
          hull = true;
          hit = null;
          hitBat = null;
          on = r;
          // the part whose zone that point of the hull is in, the nearest if two
          let near = Infinity;
          for (const p of c.parts) {
            if (!p.seated || !p.alive || (p.kind !== 'shield' && up)) continue;
            const d = (r.point[0] - p.at[0]) ** 2 + (r.point[1] - p.at[1]) ** 2 + (r.point[2] - p.at[2]) ** 2;
            if (d <= (p.r * c.len * ZONE) ** 2 && d < near) {
              near = d;
              hit = p;
              hull = false;
            }
          }
        }
      } else
        for (const h of c.hull) {
          const k = segmentSphere(from, to, h.at, h.r * c.len);
          if (k !== null && k < first) {
            first = k;
            hull = true;
            hit = null;
            hitBat = null;
          }
        }
      if (hit === null && hitBat === null && !hull) return null;
      const at = [from[0] + (to[0] - from[0]) * first, from[1] + (to[1] - from[1]) * first, from[2] + (to[2] - from[2]) * first];
      if (c.openAt !== null) c.lastCombatHit = c.age; // active player attack pauses flee timer
      if (hitBat) {
        hitBat.hp -= punch;
        const down = hitBat.hp <= 0;
        if (down) {
          hitBat.alive = false;
          hitBat.hp = 0;
          events.push({ type: 'part', part: hitBat.id, left: c.batteries.filter((b) => b.alive).length });
        }
        return { type: 'part', part: hitBat.id, at, down, left: c.parts.filter((p) => p.kind === 'shield' && p.alive).length, ...(on ? { normal: on.normal } : {}) };
      }
      if (hull) {
        const left = c.parts.filter((p) => p.kind === 'shield' && p.alive).length;
        if (up) {
          const bleed = punch * (1 - CAPITAL.shieldDeflect);
          c.hullHp = Math.max(0, c.hullHp - bleed);
          c.shield = Math.max(0, c.shield - punch * 0.5);
          return { type: 'shielded', at, down: false, left, deflected: CAPITAL.shieldDeflect, bleed, ...(on ? { part: on.part, property: on.property, normal: on.normal } : {}) };
        }
        c.hullHp = Math.max(0, c.hullHp - punch);
        const down = c.hullHp <= 0;
        if (down) {
          c.state = 'dying';
          c.age = 0;
          c.nextBlast = 0;
          bolts.length = 0;
          events.push({ type: 'dying', cause: 'hull' });
        }
        return { type: 'hull', at, down, left, ...(on ? { part: on.part, property: on.property, normal: on.normal } : {}) };
      }
      const mult = hit.weak && !up ? (hit.crit ?? CAPITAL.weakMult) : 1;
      hit.hp -= punch * mult;
      const down = hit.hp <= 0;
      if (down) {
        hit.alive = false;
        hit.hp = 0;
        if (hit.kind === 'shield') {
          const left = c.parts.filter((p) => p.kind === 'shield' && p.alive).length;
          const total = c.parts.filter((p) => p.kind === 'shield').length || 1;
          c.shieldMax = CAPITAL.shieldMax * (left / total);
          c.shield = Math.min(c.shield, c.shieldMax);
          events.push({ type: 'part', part: hit.id, left });
          if (left === 0) {
            c.openAt = c.age;
            c.fleeClock = 0;
            events.push({ type: 'open' });
          }
        } else if (hit.kind === 'bridge' || hit.kind === 'reactor') {
          c.state = 'dying';
          c.age = 0;
          c.nextBlast = 0;
          bolts.length = 0;
          events.push({ type: 'dying', cause: hit.kind });
        } else {
          events.push({ type: 'part', part: hit.id, left: c.parts.filter((p) => p.kind === 'shield' && p.alive).length });
        }
      }
      return {
        type: hit.kind === 'bridge' || hit.kind === 'reactor' ? 'bridge' : 'part',
        part: hit.id,
        at,
        down,
        crit: mult > 1,
        mult,
        left: c.parts.filter((p) => p.kind === 'shield' && p.alive).length,
        ...(on ? { normal: on.normal } : {}),
      };
    },

    // what the guns may lock on to: the shield domes while shields stand,
    // then tactical subsystems and exposed weak points (bridge & reactor)
    get targets() {
      targets.length = 0;
      if (!live()) return targets;
      const up = shieldsUp();
      for (const p of c.parts) {
        if (!p.alive || (p.kind !== 'shield' && up)) continue;
        p.target ??= { id: `cap:${p.id}`, at: { x: 0, y: 0, z: 0 }, vel: { x: 0, y: 0, z: 0 }, size: p.r * c.len * 1.4, kind: 'capital', name: p.name, hp: p.hp, hpMax: p.hpMax, faction: c.kind, threat: 0 };
        p.target.at.x = p.at[0];
        p.target.at.y = p.at[1];
        p.target.at.z = p.at[2];
        p.target.vel.x = -Math.sin(c.heading) * CAPITAL.drift;
        p.target.vel.z = -Math.cos(c.heading) * CAPITAL.drift;
        p.target.hp = p.hp;
        p.target.size = p.r * c.len * 1.4;
        targets.push(p.target);
      }
      return targets;
    },
  };
}
