// where(): what the nav map reads of the scene, four times a second. Where
// the ship is and which way it points, where it's going and how, whether
// the hyperdrive's charged, and what's round it: the other pilots online
// and the traffic (each at its height), the far fights, the events going
// on, whose space it is, where you came in from far away,
// the generated place it's at, docked or not, with the shared clock, and the
// generated planets round it, and the rich fields scanned near it.
// Out of scene.js, and pure: it reads what the scene hands it.
//
// createWhere({ state, wall, onFoot, pilots, traffic, places, events,
//   holder, label, generated, ore, law, pod, wake, hunters }) → () → Where
//   state: the scene's own (ship, at, jump, auto, then, crash, interdicted,
//     hyperAt, stats, fights, spaceT), read at each ask
//   wall() → seconds, the hyperdrive's clock; onFoot() → boolean
//   pilots: { chart }, online/pilots.js's; traffic: { chart }, traffic.js's,
//     or null (with reduced motion there's none)
//   holder() → whose space it is (events' setHolder) or null: a thunk, as
//     the scene reassigns it
//   places: lane 3's scenePlaces (here(), docked()), or null
//   events: lane 4b's sceneEvents (running(), cameFrom()), or null
//   label(at) → a far fight's name when it has none of its own (the scene
//     passes farFights.js's fightLabel: that file imports three.js)
//   generated() → the planets round the ship for the nav map's marks, or
//     none (the scene passes places/planetsAround.js's, which reaches the
//     generator: places/genMarks.js makes them marks)
//   pod() → your cargo pod in this space, { at, units }, or null (signatures/pod.js: the scene's podMine)
//   hunters() → the hunters still after you ([{ id, at, faction }], hunters.js's targets), drawn on
//     the nav map at their heights (chart/marks.js), or none
//   wake() → the Maw's wake, { path: [[x, y, z], …], r }: where it has been in the last day, oldest
//     first, and how far each side of it it tears up (mawEats.js's path, EAT.tear), or null
//   ore() → the rich fields scanned round the ship with ore left (the scene
//     passes cargo/richFields.js's: chart/marks.js makes them marks), or none
//   law() → what the law has on you where the ship is (the scene's, from
//     wanted.js: { stars, bounty, lawless, elsewhere: [{ key, name, bounty }] }),
//     or null
// Where: { ship: { x, y, z, heading, speed } | null, at, going: { id, drive,
//   via? } | null, foot, crashed, interdicted, hyper: nav.js's hyperState,
//   pilots: [{ id, name, x, y, z }], farFights: [{ id, x, y, z, label }],
//   events: [{ id, kind, name, x, y, z, big }], holder: { id, name, side } |
//   null, cameFrom: { id, name, at, key } | null, place: id | null,
//   docked, t, traffic: [{ id, kind, x, y, z }], generated: [{ id, name, at,
//   color, tags }], ore: [{ id, name, type, at }], law }, every point in the map's frame.

import { HYPER, hyperState } from './nav';

// (each hunter where it is, its place hunterRules.js's { x, y, z }, or an array; none with no place)
const huntersAt = (list) => {
  const out = [];
  for (const h of list ?? []) {
    const a = h?.at;
    const [x, y, z] = Array.isArray(a) ? a : [a?.x, a?.y, a?.z];
    if (h?.id != null && Number.isFinite(x) && Number.isFinite(z)) out.push({ id: h.id, x, y: Number.isFinite(y) ? y : 0, z, faction: h.faction ?? null });
  }
  return out;
};

export function createWhere({ state, wall, onFoot, pilots, traffic = null, places = null, events = null, holder = () => null, label = () => '', generated = () => [], ore = () => [], law = () => null, pod = () => null, wake = () => null, hunters = () => [] }) {
  return function where() {
    const s = state.ship;
    const leg = state.jump ? { id: state.jump.id, drive: 'hyper' } : state.auto ? { id: state.auto.id, drive: (state.auto.od ?? 1) > 1 ? 'super' : 'cruise' } : null;
    // (bound for the other sector: where it's going, and the portal it's going by)
    const going = leg && state.then ? { ...leg, id: state.then.id, via: leg.id } : leg;
    const h = holder();
    return {
      ship: s ? { x: s.x, y: s.y, z: s.z, heading: s.heading, speed: s.speed } : null,
      at: state.at,
      going,
      foot: onFoot(),
      crashed: Boolean(state.crash),
      interdicted: state.interdicted,
      hyper: hyperState({ last: state.hyperAt, now: wall(), interdicted: state.interdicted, recharge: HYPER.recharge * (state.stats.jump ?? 1) }),
      pilots: pilots.chart.map((p) => ({ id: p.id, name: p.name, x: p.x, y: p.y, z: p.z })),
      farFights: (state.fights ?? []).map((f) => ({ id: f.id, x: f.at[0], y: f.at[1], z: f.at[2], label: f.label ?? label(f.at) })), // (Fighting near …)
      // (what's going on, whose space, and where you came in from far away: events/sceneEvents.js)
      events: events ? events.running().map((r) => ({ id: r.id, kind: r.kind, name: r.name, x: r.at[0], y: r.at[1], z: r.at[2], big: r.big })) : [],
      holder: h && { id: h.id, name: h.name, side: h.side },
      cameFrom: events ? events.cameFrom() : null,
      // (the generated place it's at, docked or not, and the shared clock)
      place: places?.here()?.id ?? null,
      docked: places ? places.docked() : null,
      t: state.spaceT,
      traffic: traffic?.chart ?? [], // (each group by its lead)
      generated: generated() ?? [], // (the generated planets round the ship: places/genMarks.js)
      ore: ore() ?? [], // (the rich fields scanned round the ship: cargo/richFields.js)
      pod: pod() ?? null, // (your cargo pod, where you went down: signatures/pod.js)
      wake: wake() ?? null, // (the Maw's wake, drawn on the nav map: chart/wake.js)
      hunters: huntersAt(hunters()), // (the hunters after you, at { x, y, z } or [x, y, z]: chart/marks.js)
      law: law() ?? null, // (the stars and the bounty known in this sector, and the bounties elsewhere: wanted.js)
    };
  };
}
