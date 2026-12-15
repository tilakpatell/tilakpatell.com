// A capital ship's heavy attacks: each with a long cooldown, and each needing the systems that make
// it alive. Pure, no three.js; what is alive comes in as systems.js's effectsOf, and where the ship is
// (whether it holds over a world, what is in each beam's arc) as plain facts from the scene.
//
//   ATTACKS: { broadside, ionBarrage, tractor, squadrons, orbitalStrike } → { cooldown, lasts, needs, label }
//     broadside: every working heavy battery on one beam at one target (needs the bridge and at least
//       BROADSIDE_MIN heavy guns on that beam with the target in their arc)
//     ionBarrage: every working ion battery at once, stripping shields (needs the sensors and an ion gun)
//     tractor: holds one target fast for its time (needs the tractor and the bridge)
//     squadrons: the hangar launches its fighters to the target (needs the hangar)
//     orbitalStrike: a slow fall of fire on a ground target (needs the bridge, the sensors, and the ship
//       holding over the world: #2665's hover rule says when it does)
//   createAttacks() → { [id]: { ready: 0 } }   each ready at once
//   available(attacks, id, now, { effects, facts }) → { ok, why }
//     why: 'cooldown' | a system's id ('bridge', 'sensors', 'hangar', 'tractor', 'ion', 'heavy') | 'hover' | 'target'
//     facts: { target, inArc: { port: n, starboard: n } (the heavy guns that bear on the target), side,
//       holding (over a world), ground (a target on its surface) }
//   ready(attacks, id, now, ctx) → { attacks, ok, why, ends }   started (its cooldown from now) or refused

export const BROADSIDE_MIN = 2;

export const ATTACKS = Object.freeze({
  broadside: Object.freeze({ cooldown: 45, lasts: 6, label: 'Broadside' }),
  ionBarrage: Object.freeze({ cooldown: 60, lasts: 5, label: 'Ion barrage' }),
  tractor: Object.freeze({ cooldown: 90, lasts: 12, label: 'Tractor hold' }),
  squadrons: Object.freeze({ cooldown: 120, lasts: 0, label: 'Launch squadrons' }),
  orbitalStrike: Object.freeze({ cooldown: 240, lasts: 20, label: 'Orbital strike' }),
});

export const createAttacks = () => Object.fromEntries(Object.keys(ATTACKS).map((id) => [id, { ready: 0 }]));

// the first thing an attack lacks, or null
function lacks(id, { effects: e = {}, facts: f = {} } = {}) {
  const batteries = e.batteries ?? [];
  const has = (prefix) => batteries.some((b) => b.startsWith(prefix));
  switch (id) {
    case 'broadside':
      if (!e.bridge) return 'bridge';
      if (!f.target) return 'target';
      if ((f.inArc?.[f.side] ?? 0) < BROADSIDE_MIN) return 'heavy';
      return null;
    case 'ionBarrage':
      if (!e.sensors) return 'sensors';
      if (!has('ion')) return 'ion';
      return f.target ? null : 'target';
    case 'tractor':
      if (!e.tractor) return 'tractor';
      if (!e.bridge) return 'bridge';
      return f.target ? null : 'target';
    case 'squadrons':
      if (!e.launches) return 'hangar';
      return null;
    case 'orbitalStrike':
      if (!e.bridge) return 'bridge';
      if (!e.sensors) return 'sensors';
      if (!f.holding) return 'hover';
      return f.ground ? null : 'target';
    default:
      return 'unknown';
  }
}

export function available(attacks, id, now, ctx) {
  if (!Object.hasOwn(ATTACKS, id)) return { ok: false, why: 'unknown' };
  if (now < (attacks[id]?.ready ?? 0)) return { ok: false, why: 'cooldown' };
  const why = lacks(id, ctx);
  return { ok: !why, why };
}

export function ready(attacks, id, now, ctx) {
  const can = available(attacks, id, now, ctx);
  if (!can.ok) return { attacks, ...can, ends: null };
  const a = ATTACKS[id];
  return { attacks: { ...attacks, [id]: { ready: now + a.cooldown } }, ok: true, why: null, ends: now + a.lasts };
}
