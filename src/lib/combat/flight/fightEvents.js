// The flown ship's fight, as events for the screen: the seven the combat UX and UI lane asked for and the ships'
// detail and destruction lane agreed (#3001 7800882614), in the one shape every fight gives (7797711278 §0, the
// capital fight's lib/capital/events.js, #3330): the common fields, then a type's own. A type the capital fight
// already has keeps its name, so one table of the UX lane's reads both fights. Pure, no three.js; the rules hand in
// their own numbers, and nothing here works out a fight again. The table is only ever added to.
//
//   COMMON: ['type', 't', 'at', 'by', 'to', 'weight']   `at` where it happened (the map's space, null where it is
//     no place), `by` who did it and `to` whom ('flown', a foe's id, 'foe'), `weight` 0 … 1 from the blow's own
//     share of a hull, a system's loss, a ship's length, a blast's nearness
//   EVENTS[type] → { fields, by(e), to(e), weight(e) }
//     struck        an enemy bolt on your ship: from (the way it came, your ship's frame), shield, system, part, kind
//                   (weight: damage over your hull, halved on a shield; hand in `damage`, `hull`)
//     system-hurt, system-out, system-back   a system of yours changes: system, left (0 … 1)
//     part-lost     a part of your ship gone until you fly again: part, system (weight from its `mass` share)
//     ship-lost     your ship destroyed: ship ('flown'), how ('split' | 'burn', breakup.js's death), velocity, q, spin,
//                   metres, again (seconds until you fly)
//     hit           your shot lands: foe, part, shield, weak (weight: damage over its hull; hand in `damage`, `hull`)
//     kill          yours: foe, kind, metres, mass (weight from its length on a log scale up to the largest hull's)
//     blast         a blast near you: metres (the fireball's last radius); its distance is the screen's, from `at`
//                   (weight from how near it is: hand in `near`, your place, or it is weighed by its size alone)
//   event(type, fields, t) → a whole event (throws on a type not in the table)
//   missing(e) → [field] the fields an event lacks, common and its own ([] when whole, ['type'] for none)
import { HULLS } from '../../../data/hulls';

export const COMMON = Object.freeze(['type', 't', 'at', 'by', 'to', 'weight']);

const LARGEST = Math.max(...Object.values(HULLS).map((h) => h.metres));
const clamp = (x) => Math.max(0, Math.min(1, Number(x) || 0));
const share = (e) => clamp((e.damage ?? 1) / Math.max(1e-6, e.hull ?? 1));
const foe = (e) => (typeof e.foe === 'object' ? (e.foe?.id ?? null) : (e.foe ?? null));
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

const row = (fields, by, to, weight) => Object.freeze({ fields: Object.freeze(fields), by, to, weight });

export const EVENTS = Object.freeze({
  struck: row(['from', 'shield', 'system', 'part', 'kind'], (e) => e.by ?? 'foe', () => 'flown', (e) => Math.sqrt(share(e)) * (e.shield ? 0.5 : 1)),
  'system-hurt': row(['system', 'left'], (e) => e.by ?? 'foe', () => 'flown', (e) => 0.2 + 0.4 * (1 - clamp(e.left))),
  'system-out': row(['system', 'left'], (e) => e.by ?? 'foe', () => 'flown', () => 0.6),
  'system-back': row(['system', 'left'], () => 'crew', () => 'flown', () => 0.2),
  'part-lost': row(['part', 'system'], (e) => e.by ?? 'foe', () => 'flown', (e) => 0.5 + 0.5 * clamp(e.mass ?? 0)),
  'ship-lost': row(['ship', 'how', 'velocity', 'q', 'spin', 'metres', 'again'], (e) => e.by ?? 'foe', () => 'flown', () => 1),
  hit: row(['foe', 'part', 'shield', 'weak'], (e) => e.by ?? 'flown', foe, (e) => clamp(Math.sqrt(share(e)) * (e.shield ? 0.5 : 1) * (e.weak ? 1.5 : 1))),
  kill: row(['foe', 'kind', 'metres', 'mass'], (e) => e.by ?? 'flown', foe, (e) => 0.3 + 0.7 * clamp(Math.log(Math.max(1, e.metres ?? 1)) / Math.log(LARGEST))),
  blast: row(['metres'], (e) => e.by ?? null, () => null, (e) => {
    const r = Math.max(1e-6, e.metres ?? 1);
    if (!e.near || !e.at) return Math.sqrt(clamp(r / 100));
    return clamp(r / Math.max(r, dist(e.at, e.near)));
  }),
});

// the fields a type is whole without: a hit on a foe or yours may meet no part or no shield, a ship lost no spin
const OPTIONAL = Object.freeze({ struck: ['system', 'part', 'kind'], hit: ['part'], 'ship-lost': ['q', 'spin', 'velocity'] });
const DEFAULTS = Object.freeze({ shield: false, weak: false, part: null, system: null, kind: null, ship: 'flown', again: 0 });

export function event(type, fields = {}, t = 0) {
  const rule = EVENTS[type];
  if (!rule) throw new Error(`fightEvents: no event “${type}”`);
  const e = { type, t, at: null, ...fields };
  for (const f of rule.fields) if (e[f] === undefined && (Object.hasOwn(DEFAULTS, f) || OPTIONAL[type]?.includes(f))) e[f] = DEFAULTS[f] ?? null;
  if (e.by == null) e.by = rule.by(e);
  if (e.to === undefined) e.to = rule.to(e) ?? null;
  if (e.weight == null) e.weight = clamp(rule.weight(e));
  return e;
}

export function missing(e) {
  const rule = EVENTS[e?.type];
  if (!rule) return ['type'];
  return [...COMMON, ...rule.fields].filter((f) => e[f] === undefined);
}
