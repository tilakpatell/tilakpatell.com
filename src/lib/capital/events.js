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
//   shape(e, t) → e   the common fields filled where the rule left them (changes e in place and returns it)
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
  hit: row(['kind', 'foe', 'shield'], (e) => e.by ?? 'ship', foeId, (e) => of(e.kind) * (e.flak ? 0.5 : 1)),
  // a foe gone: kept for every foe, a capital's too (`breaks-up` comes beside it, never in its place)
  kill: row(['kind', 'foe'], (e) => e.by ?? 'ship', foeId, (e) => (e.foe?.small ? 0.3 : Math.max(0.5, sized(e.foe?.metres)))),
  spent: row(['kind'], () => 'ship', () => null, () => 0),
  part: row(['part', 'out', 'foe'], () => 'ship', foeId, (e) => (e.out ? 0.6 : of(e.kind))),
  // an enemy bolt on the flown ship
  struck: row(['system', 'local', 'kind', 'shield'], (e) => e.by ?? 'foe', () => 'flown', (e) => of(e.kind) * (e.shield ? 0.5 : 1)),
  'fighter-hit': row(['kind', 'damage', 'from'], (e) => e.by ?? 'foe', () => 'fighter', (e) => (e.damage ?? 0) / HEAVIEST),
  'section-break': row(['id', 'local'], () => 'foe', () => 'flown', () => 0.8),
  // piece 2: the fight's end
  phase: row(['from', 'to'], () => 'engagement', null, (e) => (e.to === 'ended' ? 0.6 : e.to === 'exchange' ? 0.4 : 0.2)),
  'system-out': row(['ship', 'side', 'system'], () => 'foe', (e) => e.ship, () => 0.5),
  'system-back': row(['ship', 'side', 'system'], () => 'crew', (e) => e.ship, () => 0.2),
  'ship-lost': row(['ship', 'side', 'kind', 'metres', 'mass', 'sections', 'velocity'], () => 'foe', (e) => e.ship, () => 1),
  'fight-end': row(['how', 'why', 'ship'], () => 'engagement', (e) => e.ship, (e) => (e.how === 'lost' ? 1 : 0.6)),
  // piece 3: a heavy attack beginning and ending (which, on what): the tractor's hold and the orbital strike
  // are drawn and announced from these
  'attack-begin': row(['attack', 'target', 'ends'], () => 'flown', (e) => e.target, (e) => (e.attack === 'broadside' || e.attack === 'orbitalStrike' ? 0.8 : 0.5)),
  'attack-end': row(['attack', 'target'], () => 'flown', (e) => e.target, () => 0.2),
  // a launch: which ship and which bay (its mouth's place and axis in space), how many are coming out in it, and
  // whom they are sent at (`to`), so the fighters are seen coming out and not simply found on your tail
  launch: row(['ship', 'side', 'kind', 'count', 'mouth'], (e) => e.ship, (e) => e.target ?? null, (e) => Math.min(1, 0.3 + (e.count ?? 1) / 24)),
});

export function shape(e, t) {
  const rule = EVENTS[e?.type];
  if (!rule) return e;
  if (e.t == null) e.t = t ?? 0;
  if (e.at === undefined) e.at = null;
  if (e.by == null) e.by = rule.by(e);
  // (a phase's own `to` is the phase: it is kept)
  if (rule.to && e.to === undefined) e.to = rule.to(e) ?? null;
  if (e.weight == null) e.weight = clamp(rule.weight(e));
  return e;
}

export function missing(e) {
  const rule = EVENTS[e?.type];
  if (!rule) return ['type'];
  return [...COMMON, ...rule.fields].filter((f) => !(f in e));
}
