// The scene's landings: the generated planets and moons dressed in the maps
// baked from the ground you'd walk on, kept by id while they're built, and,
// for a script, the ship put just outside a fandom planet's air. The air
// check, the dive and the hand-off to the planet flight's page come next.
//
// It wraps the build its caller already has (near.js's, handed to dress), so
// it imports nothing of the galaxy's: the universe reaches the bodies only
// through the expanse it already draws. The flight lends the maps through
// its one face, made here on one marked line; with the flight gone there is
// no link, nothing is dressed, and generated planets keep their own look.
//
// createSceneLanding({ map, workers, tier, small, reduced, ship, setShip, busy, dropAuto, invalidate, link }) → {
//   dress(look, opts, build) → build(look, opts), with opts.orbit the link's for opts.of (none
//     for a giant, a body with no context or no link); a body with a context kept till it goes,
//     and one that goes before its map comes lets the map go (link.release)
//   bodies() → [{ id, of, body }]: every built body with a context, by id
//   pending() → how many of their maps are still baking
//   fading() → a map that came in is part way through its fade: the scene draws on till none
//     is (at rest it draws only when asked, and a map that comes in asks: invalidate)
//   debug: { diveAt(id, speed, from), pending, settled() → nothing baking, and every map that
//     came in worn whole (orbitIn 1), so a measure shows the maps, not their fade }
//     (scripts/entry-check.mjs, scripts/universe-check.mjs)
//   dispose(): the link's maps and their asks let go, the registry cleared }
// ship() and setShip(s) read and write the scene's ship; busy() is on foot or crashing.
// link undefined is the flight's own; a test hands a fake, or null for none. workers and
// tier are read on the flight's marked line alone, so with it gone nothing is left unused.

import { createFlightLink } from '../../expanse/shared/flight'; // planet flight
import { LANDABLE, airTop } from '../entry';
import { SHIP, headingTo } from '../ship';

export function createSceneLanding(deps = {}) {
  const { ship, setShip, busy = () => false, dropAuto = () => {}, invalidate = () => {} } = deps;
  let link = deps.link;
  if (link === undefined) link = createFlightLink({ workers: deps.workers ?? null, tier: deps.tier ?? 'mid' }); // planet flight
  link ??= null;
  const kept = new Map(); // id → { id, of, body }, in the order built
  const wearing = new WeakSet(); // the bodies whose map came in
  const waiting = new WeakSet(); // the bodies whose map is still baking
  let baking = 0;

  // a body whose map came in, kept, and a frame asked for: its fade runs on drawn frames
  const wear = (map, body) => {
    if (!map) return;
    wearing.add(body);
    invalidate();
  };
  // the map counted till its promise settles, whichever way
  const count = (map, body) => {
    if (typeof map?.then !== 'function') return wear(map, body);
    baking++;
    waiting.add(body);
    const done = (m) => {
      baking--;
      waiting.delete(body);
      wear(m, body);
    };
    map.then(done, () => done(null));
  };

  function dress(look, opts, build) {
    const of = opts?.of ?? null;
    const orbit = of && link ? link.orbit(of) : null;
    const body = build(look, orbit ? { ...opts, orbit } : opts);
    if (orbit) count(orbit.map, body);
    if (of && typeof of.id === 'string' && body) {
      const entry = { id: of.id, of, body };
      kept.delete(of.id);
      kept.set(of.id, entry);
      const own = body.dispose;
      body.dispose = (...a) => {
        if (kept.get(of.id) === entry) kept.delete(of.id);
        // (gone before its map came: the bake let go, so it holds up no map still wanted)
        if (waiting.has(body)) {
          waiting.delete(body);
          link?.release(of);
        }
        return own?.apply(body, a);
      };
    }
    return body;
  }

  // (development: the ship put just outside a planet's air, level, flying at
  // its middle at `speed` from the way `from` points, for flying in from a
  // script: scripts/entry-check.mjs)
  const diveAt = (id, speed = SHIP.cruise, from = [1, 0, 0]) => {
    const p = LANDABLE.find((o) => o.id === id);
    const s = ship();
    if (!p || !s || busy()) return false;
    const l = Math.hypot(from[0], from[2]) || 1;
    const [ux, uz] = [from[0] / l, from[2] / l];
    const r = airTop(p) + 0.6;
    dropAuto();
    setShip({ ...s, x: p.at[0] + ux * r, y: p.at[1], z: p.at[2] + uz * r, heading: headingTo(-ux, -uz), pitch: 0, bank: 0, speed, vy: 0, lift: 0, rate: 0, tipRate: 0, rollRate: 0, lean: 0, edge: false });
    invalidate();
    return true;
  };
  const pending = () => baking;
  const settled = () => baking === 0 && [...kept.values()].every(({ body }) => !wearing.has(body) || typeof body.orbitIn !== 'function' || body.orbitIn() >= 1);
  // (begun, not whole: a map that came in but never took can't keep the scene drawing)
  const fading = () => {
    for (const { body } of kept.values()) {
      if (!wearing.has(body) || typeof body.orbitIn !== 'function') continue;
      const k = body.orbitIn();
      if (k > 0 && k < 1) return true;
    }
    return false;
  };

  return {
    dress,
    bodies: () => [...kept.values()],
    pending,
    fading,
    debug: { diveAt, pending, settled },
    dispose() {
      link?.dispose();
      link = null;
      kept.clear();
    },
  };
}
