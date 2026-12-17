// Every event a capital fight gives, as one table: its type, the fields of its own, and the common fields
// filled in one place (the engagement's design, §6: docs/superpowers/specs/2026-12-17-capital-engagement-design.md;
// the shape the combat UX and UI lane asks of every fight, #3001 7797711278 §0). Pure, no three.js. The table is
// only ever added to: a type is never renamed or removed, and a field never taken away (events.test.js holds its
// names). The destruction lane draws from it; the UX lane's reading and the decks' consoles read it.
//
//   COMMON: ['type', 't', 'at', 'by', 'to', 'weight']   every event's: `at` where it happened (metres in space,
//     null where it is no place), `by` who did it and `to` whom it was done ('flown', a foe's id, 'fighter',
//     'ship', 'foe'), `weight` 0 … 1 from the rules' own numbers (a hit's damage over the heaviest bolt's, a
//     ship's end by her length over the largest hull's). A phase's `to` is the phase it went to (piece 2's
//     field, kept as it landed): its `by` and its whom are the engagement's.
//   EVENTS: { [type]: { fields: [its own], by, to, weight(e) } }
//   shape(e, t, { seed }) → e   the common fields filled where the rule left them, and every type's but a hit's and a
//     strike's `seed` from the engagement's own (changes e in place and returns it)
//   attitude({ yaw, pitch }), attitudeOf(velocity) → [x, y, z, w]   a ship's full attitude, for an event's `q`
//   The destruction lane's fields (#3001, 7800149028): a hit and a strike carry `normal` (the way off the plating)
//     and `part`; a kill `velocity`, `q`, `spin` and `from` (where the blow came from); a section's break `ship`,
//     `velocity`, `q`, `spin`, `from` and `guns` (the ids that stood in it); the ship lost `q`, `spin`, `gone` and `how`
//     ('split' | 'burn', lib/combat/flight/breakup.js's death)
//   missing(e) → [field]   the fields an event lacks, common and its own ([] for a whole one; ['type'] for none)
import { KINDS } from './batteries';
import { HULLS } from '../../data/hulls';

export const COMMON = Object.freeze(['type', 't', 'at', 'by', 'to', 'weight']);

// the heaviest bolt's damage (a heavy turbolaser's) and the largest hull's length: what a weight is a share of
const HEAVIEST = Math.max(...Object.values(KINDS).map((k) => k.damage));
const LARGEST = Math.max(...Object.values(HULLS).map((h) => h.metres));
const clamp = (x) => Math.max(0, Math.min(1, Number(x) || 0));
const of = (kind) => (KINDS[kind]?.damage ?? 3) / HEAVIEST;
const foeId = (e) => (typeof e.foe === 'object' ? e.foe?.id : e.foe) ?? null;
const sized = (metres) => clamp(Math.sqrt((metres ?? 0) / LARGEST));

const row = (fields, by, to, weight) => Object.freeze({ fields: Object.freeze(fields), by, to, weight });

export const EVENTS = Object.freeze({
  // a bolt of the ship's (or a fighter of hers) on a foe
  hit: row(['kind', 'foe', 'shield', 'normal', 'part', 'from'], (e) => e.by ?? 'ship', foeId, (e) => of(e.kind) * (e.flak ? 0.5 : 1)),
  // a foe gone: kept for every foe, a capital's too (`breaks-up` comes beside it, never in its place)
  kill: row(['kind', 'foe', 'velocity', 'q', 'spin', 'from', 'seed'], (e) => e.by ?? 'ship', foeId, (e) => (e.foe?.small ? 0.3 : Math.max(0.5, sized(e.foe?.metres)))),
  spent: row(['kind', 'seed'], () => 'ship', () => null, () => 0),
  part: row(['part', 'out', 'foe', 'seed'], () => 'ship', foeId, (e) => (e.out ? 0.6 : of(e.kind))),
  // an enemy bolt on the flown ship
  struck: row(['system', 'local', 'kind', 'shield', 'normal', 'part'], (e) => e.by ?? 'foe', () => 'flown', (e) => of(e.kind) * (e.shield ? 0.5 : 1)),
  'fighter-hit': row(['kind', 'damage', 'from', 'seed'], (e) => e.by ?? 'foe', () => 'fighter', (e) => (e.damage ?? 0) / HEAVIEST),
  'section-break': row(['id', 'local', 'ship', 'velocity', 'q', 'spin', 'from', 'guns', 'seed'], () => 'foe', () => 'flown', () => 0.8),
  // piece 2: the fight's end
  phase: row(['from', 'to', 'seed'], () => 'engagement', null, (e) => (e.to === 'ended' ? 0.6 : e.to === 'exchange' ? 0.4 : 0.2)),
  'system-out': row(['ship', 'side', 'system', 'seed'], () => 'foe', (e) => e.ship, () => 0.5),
  'system-back': row(['ship', 'side', 'system', 'seed'], () => 'crew', (e) => e.ship, () => 0.2),
  'ship-lost': row(['ship', 'side', 'kind', 'metres', 'mass', 'sections', 'velocity', 'q', 'spin', 'gone', 'how', 'seed'], () => 'foe', (e) => e.ship, () => 1),
  'fight-end': row(['how', 'why', 'ship', 'seed'], () => 'engagement', (e) => e.ship, (e) => (e.how === 'lost' ? 1 : 0.6)),
  // piece 3: a heavy attack beginning and ending (which, on what): the tractor's hold and the orbital strike
  // are drawn and announced from these
  'attack-begin': row(['attack', 'target', 'ends', 'seed'], () => 'flown', (e) => e.target, (e) => (e.attack === 'broadside' || e.attack === 'orbitalStrike' ? 0.8 : 0.5)),
  'attack-end': row(['attack', 'target', 'seed'], () => 'flown', (e) => e.target, () => 0.2),
  // a launch: which ship and which bay (its mouth's place and axis in space), how many are coming out in it, and
  // whom they are sent at (`to`), so the fighters are seen coming out and not simply found on your tail
  launch: row(['ship', 'side', 'kind', 'count', 'mouth', 'seed'], (e) => e.ship, (e) => e.target ?? null, (e) => Math.min(1, 0.3 + (e.count ?? 1) / 24)),
});

// a hit and a strike come too fast and too many to play a break from: they carry no seed
const UNSEEDED = new Set(['hit', 'struck']);

export function shape(e, t, { seed = null } = {}) {
  const rule = EVENTS[e?.type];
  if (!rule) return e;
  if (e.t == null) e.t = t ?? 0;
  if (e.seed == null && seed != null && !UNSEEDED.has(e.type)) e.seed = seed >>> 0;
  if (e.at === undefined) e.at = null;
  if (e.by == null) e.by = rule.by(e);
  // (a phase's own `to` is the phase: it is kept)
  if (rule.to && e.to === undefined) e.to = rule.to(e) ?? null;
  if (e.weight == null) e.weight = clamp(rule.weight(e));
  return e;
}

// a ship's full attitude as a unit quaternion [x, y, z, w]: the pitch about her own beam, then the yaw about
// space's up (src/runtime/imperial/capital/space.js's turnFromShip), level and bow −z at nought
export function attitude({ yaw = 0, pitch = 0 } = {}) {
  const cy = Math.cos(-yaw / 2), sy = Math.sin(-yaw / 2), cp = Math.cos(pitch / 2), sp = Math.sin(pitch / 2);
  const q = [cy * sp, sy * cp, -sy * sp, cy * cp];
  return q.map((v) => (Object.is(v, -0) ? 0 : v));
}
// the attitude of a thing heading the way it moves (level and bow −z when it lies still)
export function attitudeOf(velocity = [0, 0, 0]) {
  const s = Math.hypot(velocity[0], velocity[1], velocity[2]);
  if (!(s > 1e-9)) return attitude();
  return attitude({ yaw: Math.atan2(velocity[0], -velocity[2]), pitch: Math.asin(Math.max(-1, Math.min(1, velocity[1] / s))) });
}

export function missing(e) {
  const rule = EVENTS[e?.type];
  if (!rule) return ['type'];
  return [...COMMON, ...rule.fields].filter((f) => !(f in e));
}
