// What the UI reads of a capital fight: one read-only face over the rules, in the one shape the combat
// UX and UI lane asks of every fight (#3001, 7797711278 §0; the engagement's design, §6, "What the UI
// reads": docs/superpowers/specs/2026-12-17-capital-engagement-design.md). Pure, no three.js, no React;
// it works nothing out that the rules do not, and changes nothing it reads. A meter is { value, max }; a
// state is one name from its list in STATES; a refusal is a code (the rules' own `why`).
//
//   STATES: the closed lists each state is one of
//   read({ ship, battle, pose, now, station, outcome, hull, sections, fighter, mouth, facts, radius }) → reading
//     ship: lib/capital/orders.js's; battle: the fight's ({ foes, bolts }); pose: { at, yaw, pitch } in space;
//     now: the clock the ship's orders are given on; station: the one the player holds (or null);
//     outcome: { phase, end } (./outcome.js's); hull, sections: the hull sections' health ({ health(id),
//     broken() }) and their ids; fighter, mouth: the flown fighter ({ at, velocity }) and the bay's mouth
//     (./hangar.js's shape), both in the ship's frame, for the landing's tests; facts: the scene's facts for
//     the heavy attacks (./attacks.js's); radius: how near a bolt must pass to be coming at her (metres)
//   reading: {
//     ship: { heading, pitch, speed (meter), turn: { ordered, making, max }, ordered: { turn, pitch, throttle },
//       hull (meter: the sections together), last: { type, by, at } | null, engines (0 … 1), shields (meter),
//       systems: [{ id, value, max, state }], sections: [{ id, value, max, state }], alarm },
//     incoming: { foes: [{ id, kind, bearing, range }], bolts: [{ kind, by, bearing, range, seconds }] }
//       (bearing: radians off her bow, + to starboard; seconds: to the bolt's nearest pass),
//     batteries: [{ id, kind, at, heat (meter), reload (meter, seconds left), state, offArc, flight }]
//       (offArc: radians the target lies outside the arc, negative inside; flight: a bolt's seconds to it),
//     targets: [{ id, kind, metres, range, bearing, shields, hull (meters), guns: [{ index, state }], inArc }],
//     bay: { complement, ready, out, rows: [{ id, state, seconds }], landing: null | { speed, angle, off } (meters) },
//     attacks: { [id]: { ready, wait (meter: seconds left of its whole cooldown), why } },
//     engagement: { phase, objective: { code, id }, end },
//     orders: [{ type, why }]   the orders the held station may give, each with its refusal's code or null }
//   systemsAlarm(systems) → 'none' | 'alert' | 'red'   the systems' own alarm (the decks' rule, kept here so the
//     map reads the same one)
import { ATTACKS, available } from './attacks';
import { KINDS, inArc } from './batteries';
import { BAY } from './hangar';
import { STATION_OF, order } from './orders';
import { alarmAfter } from './outcome';
import { CORE, effectsOf } from './systems';

export const STATES = Object.freeze({
  system: Object.freeze(['whole', 'hurt', 'mending', 'out']),
  section: Object.freeze(['whole', 'hurt', 'broken']),
  battery: Object.freeze(['ready', 'loading', 'hot', 'locked', 'out']),
  gun: Object.freeze(['working', 'out']),
  bay: Object.freeze(['docked', 'launching', 'flying', 'landing']),
  alarm: Object.freeze(['none', 'alert', 'red']),
  phase: Object.freeze(['quiet', 'approach', 'exchange', 'decision', 'ended']),
  objective: Object.freeze(['target', 'abandon', 'none']),
});

// the decks' thresholds (src/runtime/imperial/shipState.js's ALERT_AT and RED_AT)
const ALERT_AT = 0.75;
const RED_AT = 0.4;
// a battery reads hot past this share of its heat
const HOT = 0.75;
// how near a bolt must pass to be coming at her, when the scene gives no radius (half a 1,600 m hull)
const RADIUS = 800;

const share = (s) => (s && s.max > 0 ? Math.max(0, Math.min(1, s.health / s.max)) : 0);
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const len = (a) => Math.hypot(a[0], a[1], a[2]);
const TAU = Math.PI * 2;
const wrap = (a) => ((((a + Math.PI) % TAU) + TAU) % TAU) - Math.PI;
// space → the ship's frame (bow −z, starboard +x), as src/runtime/imperial/capital/space.js's turnToShip
function toShip({ yaw = 0, pitch = 0 }, [x, y, z]) {
  const cp = Math.cos(pitch), sp = Math.sin(pitch), cy = Math.cos(yaw), sy = Math.sin(yaw);
  const x1 = x * cy + z * sy;
  const z1 = -x * sy + z * cy;
  return [x1, y * cp + z1 * sp, -y * sp + z1 * cp];
}
// the way off the bow of a direction in the ship's frame, + to starboard
const bearingOf = (d) => Math.atan2(d[0], -d[2]);

export function systemsAlarm(systems) {
  let alarm = 'none';
  for (const id of Object.keys(CORE)) {
    const s = systems?.[id];
    if (!s) continue;
    if (s.out || ((id === 'bridge' || id === 'shields') && share(s) < RED_AT)) return 'red';
    if (share(s) < ALERT_AT) alarm = 'alert';
  }
  return alarm;
}

const systemState = (s) => (s.out ? (s.health > 0 ? 'mending' : 'out') : s.health < s.max ? 'hurt' : 'whole');

function readShip(ship, { pose, now, hull, sections }) {
  const effects = effectsOf(ship.systems);
  const sys = ship.systems ?? {};
  return {
    heading: pose.yaw ?? 0,
    pitch: pose.pitch ?? 0,
    speed: { value: ship.motion?.speed ?? 0, max: ship.helm.speedMax },
    turn: { ordered: (ship.course?.yaw ?? 0) * ship.helm.turnMax, making: ship.motion?.yawRate ?? 0, max: ship.helm.turnMax },
    // what the helm was told, beside what she is doing: the turn and pitch in radians a second, the throttle 0 … 1
    ordered: { turn: (ship.course?.yaw ?? 0) * ship.helm.turnMax, pitch: (ship.course?.pitch ?? 0) * ship.helm.turnMax, throttle: ship.course?.throttle ?? 0 },
    // the hull is her sections together (the systems are not the hull)
    hull: { value: (sections ?? []).reduce((n, id) => n + (hull?.health(id) ?? 1), 0), max: (sections ?? []).length },
    last: ship.last ? { type: ship.last.type, by: ship.last.by, at: ship.lastAt ?? null } : null,
    engines: effects.turn,
    shields: { value: sys.shields?.health ?? 0, max: sys.shields?.max ?? 0 },
    systems: Object.entries(sys).map(([id, s]) => ({ id, value: s.health, max: s.max, state: systemState(s) })),
    sections: (sections ?? []).map((id) => {
      const value = hull?.health(id) ?? 1;
      const broken = hull?.broken().includes(id);
      return { id, value, max: 1, state: broken ? 'broken' : value < 1 ? 'hurt' : 'whole' };
    }),
    alarm: alarmAfter(ship.end, now) ?? systemsAlarm(sys),
  };
}

function readIncoming(battle, pose, radius) {
  const foes = battle.foes.map((f) => {
    const d = toShip(pose, sub(f.at, pose.at));
    return { id: f.id, kind: f.kind, bearing: bearingOf(d), range: len(d) };
  });
  const bolts = [];
  for (const b of battle.bolts) {
    if (b.by === 'ship' || b.by === 'friend' || b.by === 'fighter') continue;
    const p = sub(b.at, pose.at);
    const vv = dot(b.velocity, b.velocity);
    if (!(vv > 0)) continue;
    const t = -dot(p, b.velocity) / vv;
    if (t <= 0) continue;
    const near = len([p[0] + b.velocity[0] * t, p[1] + b.velocity[1] * t, p[2] + b.velocity[2] * t]);
    if (near > radius) continue;
    const d = toShip(pose, p);
    bolts.push({ kind: b.kind, by: b.by, bearing: bearingOf(d), range: len(d), seconds: t });
  }
  return { foes, bolts };
}

function batteryState(b, now, works) {
  if (!works) return 'out';
  if (b.locked) return 'locked';
  if (b.heat >= HOT * KINDS[b.kind].heatMax) return 'hot';
  return now < b.next ? 'loading' : 'ready';
}

function readBatteries(ship, { pose, now, target }) {
  const working = new Set(effectsOf(ship.systems).batteries);
  return Object.values(ship.batteries).map((b) => {
    const k = KINDS[b.kind];
    let offArc = null, flight = null;
    if (target) {
      const d = sub(toShip(pose, sub(target.at, pose.at)), b.at);
      offArc = Math.abs(wrap(bearingOf(d) - b.facing)) - b.arc.yaw;
      flight = len(d) / k.speed;
    }
    return { id: b.id, kind: b.kind, at: [...b.at], heat: { value: b.heat, max: k.heatMax }, reload: { value: Math.max(0, b.next - now), max: k.reload }, state: batteryState(b, now, working.has(b.id)), offArc, flight };
  });
}

function readTargets(ship, battle, pose) {
  const guns = Object.values(ship.batteries);
  return battle.foes.map((f) => {
    const d = toShip(pose, sub(f.at, pose.at));
    return {
      id: f.id, kind: f.kind, metres: f.metres ?? null, range: len(d), bearing: bearingOf(d),
      shields: { value: f.shields, max: f.shieldsMax ?? f.shields }, hull: { value: f.hull, max: f.hullMax ?? f.hull },
      guns: (f.gunHealth ?? []).map((h, index) => ({ index, state: h > 0 ? 'working' : 'out' })),
      inArc: guns.some((b) => KINDS[b.kind].small === Boolean(f.small) && inArc(b, sub(d, b.at))),
    };
  });
}

function readBay(ship, { now, fighter, mouth }) {
  const bay = ship.bay;
  const left = bay.phase === 'launching' ? BAY.launch - (now - bay.at) : bay.phase === 'landing' ? BAY.land - (now - bay.at) : 0;
  let landing = null;
  if (fighter && mouth) {
    const off = sub(fighter.at, mouth.at);
    const along = dot(off, mouth.axis);
    const side = sub(off, mouth.axis.map((v) => v * along));
    const widen = 1 + (BAY.flare * Math.max(0, along)) / Math.max(1, mouth.width);
    const speed = len(fighter.velocity);
    const angle = speed > 1e-6 ? Math.acos(Math.max(-1, Math.min(1, -dot(fighter.velocity, mouth.axis) / speed))) : 0;
    landing = { speed: { value: speed, max: BAY.slow }, angle: { value: angle, max: BAY.cone }, off: { value: Math.hypot(side[0], side[2]), max: (mouth.width / 2) * widen } };
  }
  return { complement: bay.fighters, ready: bay.ready, out: bay.fighters - bay.ready, rows: [{ id: 'own', state: bay.phase, seconds: Math.max(0, left) }], landing };
}

function readAttacks(ship, now, facts) {
  const effects = effectsOf(ship.systems);
  return Object.fromEntries(Object.keys(ATTACKS).map((id) => {
    const r = available(ship.attacks, id, now, { effects, facts: { target: ship.target, ...facts } });
    // (the wait a meter, its whole cooldown its greatest: the ring round the attack's glyph)
    return [id, { ready: r.ok, wait: { value: Math.max(0, (ship.attacks[id]?.ready ?? 0) - now), max: ATTACKS[id].cooldown }, why: r.why }];
  }));
}

function objectiveOf(ship) {
  if (ship.end?.how === 'lost') return { code: 'abandon', id: 'hangar' };
  if (ship.end) return { code: 'none', id: null };
  return { code: 'target', id: ship.target ?? null };
}

// a representative order of each type, given as the player at the held station would, to read its refusal
function sample(type, ship, { station, fighter, mouth }) {
  const o = { type, by: 'player', station };
  if (type === 'course') return { ...o, yaw: 0, pitch: 0, throttle: ship.course?.throttle ?? 0 };
  if (type === 'target') return { ...o, id: ship.target };
  if (type === 'land') return { ...o, mouth, fighter };
  return o;
}

function readOrders(ship, { station, now, fighter, mouth, facts }) {
  if (!station) return [];
  const types = Object.keys(STATION_OF).filter((t) => STATION_OF[t] === station);
  return types.map((type) => {
    if (type === 'attack') {
      // (the station may order an attack when any is ready; else the first one's refusal)
      const first = Object.keys(ATTACKS).map((id) => order(ship, { type, by: 'player', station, id, facts }, now));
      return { type, why: first.some((r) => r.ok) ? null : first[0].why };
    }
    if (type === 'fire') {
      const b = Object.keys(ship.batteries)[0];
      return { type, why: b ? order(ship, { type, by: 'player', station, battery: b }, now).why : 'battery' };
    }
    if (type === 'land' && !(fighter && mouth)) return { type, why: order(ship, { type, by: 'player', station, mouth: { at: [0, 0, 0], axis: [0, -1, 0], width: 1, height: 1 }, fighter: { at: [0, 1e9, 0], velocity: [0, 0, 0] } }, now).why };
    return { type, why: order(ship, sample(type, ship, { station, fighter, mouth }), now).why };
  });
}

export function read({ ship, battle = { foes: [], bolts: [] }, pose = { at: [0, 0, 0], yaw: 0, pitch: 0 }, now = 0, station = null, outcome = null, hull = null, sections = null, fighter = null, mouth = null, facts = {}, radius = RADIUS } = {}) {
  const target = ship.target ? battle.foes.find((f) => f.id === ship.target) ?? null : null;
  return {
    ship: readShip(ship, { pose, now, hull, sections }),
    incoming: readIncoming(battle, pose, radius),
    batteries: readBatteries(ship, { pose, now, target }),
    targets: readTargets(ship, battle, pose),
    bay: readBay(ship, { now, fighter, mouth }),
    attacks: readAttacks(ship, now, facts),
    engagement: { phase: outcome?.phase ?? 'quiet', objective: objectiveOf(ship), end: ship.end ?? outcome?.end ?? null },
    orders: readOrders(ship, { station, now, fighter, mouth, facts }),
  };
}
