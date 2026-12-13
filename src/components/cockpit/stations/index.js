// The gun stations: where a ship's gunner sits (the design's B5,
// docs/superpowers/specs/2026-12-09-ship-interiors-and-crewed-ships-design.md),
// one a ship, built from code on demand as the cockpits are.
//
//   STATIONS: { [kind]: () => import(its station) }
//   buildStation(kind, { tier }) → a station, or null for a ship with none
//
// A station: { kind, inside (its Group, in the ship's frame: −z ahead, +y up,
// in metres, the turret's pivot at the origin), turn (the Group that turns
// with the guns' yaw; what pitches is the station's own), eye ([x, y, z] in
// `turn`'s frame: where the gunner's eye is), rig (rigLights.js's: the
// cabin's light, set from the map's each frame), envLook (cabin.js's look for
// its probe), update(dt, t, { aim: { y, p }, heat, locked, firing, read }),
// dispose() }. `read` is what the sight screen shows: parts.js's sight.

export const STATIONS = {
  falcon: () => import('./falcon'),
  xwing: () => import('./xwing'),
  cruiser: () => import('./cruiser'),
  rv: () => import('./rv'),
};

export async function buildStation(kind, opts = {}) {
  const load = STATIONS[kind];
  if (!load) return null;
  const mod = await load();
  return mod.build(opts);
}
