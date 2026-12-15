// A capital ship's systems: each with its own health, what the ship loses when one is knocked out,
// the marks damage leaves on the hull, and the crew's repairs. Pure, no three.js.
//
//   CORE: the systems every capital hull has (shields, bridge, engines, hangar, sensors, tractor),
//     each { max, weight } (weight: how soon the crew sees to it, higher first)
//   createSystems({ batteries = [] }) → systems   { [id]: { health, max, out } }, a battery a system of
//     its own as `battery:<id>`
//   OUT_AT, BACK_AT: a system is knocked out at OUT_AT of its max and works again only once repaired
//     past BACK_AT (a knock-out is not undone by the first rivet)
//   hit(systems, id, amount) → systems   health taken, `out` set when it falls to OUT_AT
//   effectsOf(systems) → { shields, bridge, turn, thrust, launches, sensors, tractor, batteries: [id] }
//     shields, bridge, launches, tractor: whether each works; turn and thrust 0 … 1 (the engines'
//     share left, never under ENGINE_FLOOR while any is; 0 when out); sensors: 1 at full, falling
//     with the sensors' health, 0 when out (blind); batteries: the ids of those that work
//   repair(systems, dt, { crews = 2, rate = REPAIR }) → systems   each crew works on one damaged
//     system at `rate` health a second, the weightiest first, then the most hurt
//   scarsOf(systems, mounts) → [{ id, kind: 'scorch' | 'hole' | 'fire', at, size }]
//     the marks on the hull for each system, at the system's mount ({ [id]: { at: [x, y, z], size } }):
//     a scorch under three quarters, a hole under half, a fire on a knocked-out one

export const CORE = Object.freeze({
  shields: Object.freeze({ max: 100, weight: 5 }),
  bridge: Object.freeze({ max: 100, weight: 6 }),
  engines: Object.freeze({ max: 100, weight: 4 }),
  hangar: Object.freeze({ max: 100, weight: 2 }),
  sensors: Object.freeze({ max: 100, weight: 3 }),
  tractor: Object.freeze({ max: 100, weight: 1 }),
});
const BATTERY = Object.freeze({ max: 60, weight: 2 });
export const OUT_AT = 0;
export const BACK_AT = 0.25;
export const ENGINE_FLOOR = 0.2;
export const REPAIR = 2.5;

const ruleOf = (id) => CORE[id] ?? (id.startsWith('battery:') ? BATTERY : null);

export function createSystems({ batteries = [] } = {}) {
  const out = {};
  for (const [id, r] of Object.entries(CORE)) out[id] = { health: r.max, max: r.max, out: false };
  for (const b of batteries) out[`battery:${b.id ?? b}`] = { health: BATTERY.max, max: BATTERY.max, out: false };
  return out;
}

export function hit(systems, id, amount) {
  const s = systems[id];
  if (!s || !(amount > 0)) return systems;
  const health = Math.max(0, s.health - amount);
  return { ...systems, [id]: { ...s, health, out: s.out || health <= OUT_AT * s.max } };
}

const share = (s) => (s ? s.health / s.max : 0);
const works = (s) => Boolean(s) && !s.out;

export function effectsOf(systems) {
  const engines = systems.engines;
  const drive = works(engines) ? ENGINE_FLOOR + (1 - ENGINE_FLOOR) * share(engines) : 0;
  return {
    shields: works(systems.shields),
    bridge: works(systems.bridge),
    turn: drive,
    thrust: drive,
    launches: works(systems.hangar),
    sensors: works(systems.sensors) ? Math.max(0.25, share(systems.sensors)) : 0,
    tractor: works(systems.tractor) && works(systems.bridge),
    batteries: Object.keys(systems).filter((id) => id.startsWith('battery:') && works(systems[id])).map((id) => id.slice(8)),
  };
}

export function repair(systems, dt, { crews = 2, rate = REPAIR } = {}) {
  const hurt = Object.entries(systems)
    .filter(([, s]) => s.health < s.max)
    .sort(([a, s], [b, t]) => (ruleOf(b)?.weight ?? 0) - (ruleOf(a)?.weight ?? 0) || share(s) - share(t) || (a < b ? -1 : 1));
  const next = { ...systems };
  for (const [id, s] of hurt.slice(0, Math.max(0, crews | 0))) {
    const health = Math.min(s.max, s.health + rate * Math.max(0, dt));
    next[id] = { ...s, health, out: s.out && health < BACK_AT * s.max };
  }
  return next;
}

export function scarsOf(systems, mounts = {}) {
  const out = [];
  for (const [id, s] of Object.entries(systems)) {
    const m = mounts[id];
    if (!m) continue;
    const k = share(s);
    if (s.out) out.push({ id, kind: 'fire', at: m.at, size: m.size });
    if (k < 0.5) out.push({ id, kind: 'hole', at: m.at, size: m.size * (1 - k) });
    if (k < 0.75) out.push({ id, kind: 'scorch', at: m.at, size: m.size * 1.6 * (1 - k) });
  }
  return out;
}
