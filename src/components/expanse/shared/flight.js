// The planet flight's face for the universe: the one way the universe reaches
// the flight. It sits on the flight's island (scripts/lib/flight-island.mjs's
// ISLAND.files), so it goes when the flight goes; the one file that imports it
// marks that import and the line that uses it, and with them gone generated
// planets keep their own look and simply don't land.
//
// Light, by a test of its imports: the universe's page loads it, so it reaches
// only the flight's rows (../flight/rows.js), the spot's query, the sphere's
// arithmetic, the orbit maps' asker (the bake runs in its worker) and
// lib/space's variety. Never the flight's planets.js (its EXPANSE makes sectors
// when it's imported), the bake, the field, the noise or the planet tables.
// It never makes a spec on the calling thread: the orbit map's worker does.
//
//   createFlightLink({ renderer, workers, tier = 'mid', maps }) → link (no workers, no maps):
//     canEnter(kind) → the landing choices for the hull
//     shots(of, gate, hull) → the descent through the body's air with this hull (metres)
//     rowFor(of) → the flight's row, or null. `of` is a build's context, the generator's own
//       rows: { id, row, system } for a planet, and its `planet` too for a moon; for a rogue
//       world, the context from shared/rogues.js, { id, row, rogue: true, type }. The
//       last 128 kept.
//     landable(of) → a moon, or a planet or rogue whose family isn't a giant's (gas, ringed)
//     orbit(of) → { map: Promise<map | null>, fine, ultra, glow } | null:
//       the map baked from its ground (on High and Ultra its first, 512 × 256), the ask for its
//       finer one (High and Ultra's 2,048 × 1,024, asked by the body once it is big on the screen;
//       null on a tier with one map), ultra() for its 4K close view on those
//       same tiers, and whether what's wet glows (lava). None for a giant (a gas rogue too),
//       with no maps, or once disposed. A rocky rogue wears one, as a
//       planet does: it is a body of its own near (expanse/scene/rogues.js).
//     release(of, { fine, ultra }): one orbit(of)'s map no longer wanted (its body went before it came):
//       once no ask waits on it, its bake is let go and its map settles null; with fine, one
//       ask of its fine() the same way
//     air(of) → the air it is come down through (lib/space/descentAir.js, from Astra's profile of its
//       row): { airless, burn, deck, gust, glow, cloud }, what the map's dive plays; null with no row
//     cover(of) → '#rrggbb': the colour of the clouds it wears from orbit, so the entry's cloud
//       is the one you dove through; with no air to wear any, its engines' braking glare (air's `cloud`)
//     world(to, state, { reduced }) → Promise<{ module, props } | null>: the flight's world for a route
//       of route()'s, for the page that makes it behind the dive (the runtime's handover): its module,
//       and the props the flight's own page would give it (pages/Fly.jsx, which then adopts it). Null
//       for a route it can't read. The flight's code is fetched at the first ask, never with the map's
//     warm(of): prepare the shared Astra renderer near an Astra body
//     ahead(): that code asked for ahead, as the ship comes to a world it can land on, and the flight's
//       page with it (lib/pageAhead.js's '/fly'): else the route waits on the page's chunk after the
//       hand-back, the map's HUD standing over the flight's world and the flight's own controls not there
//     route(of, { dir, track, sun, arrival }) → { to: '/fly/<id>?at=<lat>,<lon>,<bearing>[,<noon lat>,<noon
//       lon>]', state: { from: 'universe', row, cover, arrival? } } | null. arrival, 'smooth' or
//       'crash', is the way in the flight flies (a calm dive's, a hot one's), kept only when it is
//       one. dir is the spot, track the way the ship was heading there and sun the way to its star (none for a rogue), all in the body's
//       own frame; the bearing is clockwise from north, and the noon the spot under the sun.
//       state is plain data, for the history's state, never stored.
//     dispose() → its maps go, and their asks with them

import { moonRowOf, rogueRowOf, rowOf, systemRowOf } from '../flight/rows.js';
import { HULLS, bayOf } from '../../../data/hulls.js';
import { canEnter, capitalOf } from '../../../lib/land/flight/entry.js';
import { createEntryShots } from '../../../lib/land/flight/entryShots.js';
import { spotQuery } from '../../../lib/land/flight/spot.js';
import { frameAt, latLonOfDir } from '../../../lib/land/flight/sphere.js';
import { createOrbitMaps } from '../../../lib/land/flight/orbitMaps.js';
import { hasFirstMap } from '../../../lib/land/flight/orbitMapSize.js';
import { varietyOf } from '../../../lib/space/variety.js';
import { familyOf } from '../../../lib/space/worldTables.js';
import { parseSpaceId } from '../../../lib/space/address.js';
import { pageAhead } from '../../../lib/pageAhead.js';
import { astraOf } from '../../../lib/space/astra.js';
import { descentAir } from '../../../lib/space/descentAir.js';

const KEEP = 128;
const GIANTS = new Set(['gas', 'ringed']);
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

// the row a build's context names, or null for anything else
function rowOfContext(of) {
  if (of?.rogue === true) return rogueRowOf(of.row, of.type);
  if (!of?.row || !of.system || typeof of.row.id !== 'string') return null;
  if (!of.planet) return rowOf(of.row, of.system);
  const k = parseSpaceId(of.id)?.moon ?? of.row.k;
  return Number.isInteger(k) ? moonRowOf(of.planet, systemRowOf(of.system), k) : null;
}

// clockwise from north, in degrees; north when the track runs straight up or down
function bearingOf(dir, track) {
  if (!Array.isArray(track)) return 0;
  const { east, north } = frameAt(dir);
  const e = dot(track, east);
  const n = dot(track, north);
  if (!(Math.hypot(e, n) > 1e-9 * Math.hypot(track[0], track[1], track[2]))) return 0;
  return (Math.atan2(e, n) * 180) / Math.PI;
}

export function createFlightLink({ renderer = null, workers = null, tier = 'mid', maps = workers ? createOrbitMaps({ workers, textureOrder: true }) : null } = {}) {
  let open = maps, disposed = false, warming = null;
  const kept = new Map(); // id → { row, variety }, the most recent last

  function entry(of) {
    if (typeof of?.id !== 'string') return null;
    let e = kept.get(of.id);
    if (e) kept.delete(of.id);
    else {
      const row = rowOfContext(of);
      if (!row) return null;
      e = { row, variety: null };
    }
    kept.set(of.id, e);
    while (kept.size > KEEP) kept.delete(kept.keys().next().value);
    return e;
  }
  const varietyFor = (of) => {
    const e = entry(of);
    if (!e) return null;
    e.variety ??= varietyOf(e.row);
    return e.variety;
  };

  const rowFor = (of) => entry(of)?.row ?? null;

  function landable(of) {
    const row = rowFor(of);
    if (!row) return false;
    return Boolean(row.parent) || !GIANTS.has(familyOf(row.type));
  }

  // the air it is come down through (lib/space/descentAir.js, from Astra's profile of the same row the
  // ground is made from): what the map's dive plays, and the colour the view goes to at its thickest
  const air = (of) => {
    const e = entry(of);
    if (!e) return null;
    e.air ??= descentAir(astraOf(e.row), { cloud: varietyFor(of)?.sky.cloudColour ?? null });
    return e.air;
  };
  const cover = (of) => air(of)?.cloud ?? null;

  return {
    rowFor,
    landable,
    canEnter: (kind) => canEnter(kind, HULLS, bayOf),
    shots(of, gate, hull) {
      const p = astraOf(rowFor(of));
      const top = p?.air * p?.radiusKm * 1000;
      return createEntryShots({ gate, hull, air: air(of)?.airless ? 0 : top || undefined });
    },
    orbit(of) {
      // Mined moons keep the rigs and tailings on top of the same terrain as the landing.
      if (!open || !landable(of)) return null;
      const row = rowFor(of);
      const maps = open;
      return {
        map: maps.forRow(row, tier, { first: true }),
        fine: hasFirstMap(tier) ? () => maps.forRow(row, tier) : null,
        ultra: hasFirstMap(tier) ? () => maps.forRow(row, tier, { ultra: true }) : null,
        glow: varietyFor(of).water?.kind === 'lava',
      };
    },
    release(of, { fine = false, ultra = false } = {}) {
      const row = open && rowFor(of);
      if (row) open.release(row, tier, ultra ? { ultra: true } : { first: !fine });
    },
    cover,
    air,
    world: flightWorld,
    warm(of) {
      if (!renderer || disposed || !of?.row?.address) return;
      warming ??= import('../flight/hosted/astra.js')
        .then(({ warmAstra }) => !disposed && warmAstra({ renderer, tier }))
        .catch(() => (warming = null));
      return warming;
    },
    ahead() {
      load().catch(() => {});
      void pageAhead('/fly');
    },
    route(of, { dir, track, sun = null, arrival = null } = {}) {
      const row = rowFor(of);
      if (!row || !Array.isArray(dir)) return null;
      const [lat, lon] = latLonOfDir(dir);
      const toSun = Array.isArray(sun) && sun.every(Number.isFinite) && Math.hypot(sun[0], sun[1], sun[2]) > 0 ? latLonOfDir(sun) : null;
      const noon = toSun ? { lat: toSun[0], lon: toSun[1] } : null;
      const to = `/fly/${row.id}?${spotQuery({ lat, lon, bearing: bearingOf(dir, track), noon })}`;
      // (the way in the flight flies, as the dive came: './flight/arrive/'s; none asked, none given)
      return { to, state: { from: 'universe', row, cover: cover(of), ...(arrival === 'smooth' || arrival === 'crash' ? { arrival } : null) } };
    },
    dispose() {
      disposed = true;
      open?.dispose();
      open = null;
      kept.clear();
    },
  };
}

// The flight's world for a route the link gave (route()'s `to` and `state`), for the page that makes it
// behind the map's dive (pages/Universe.jsx, the runtime's handover): the module, and the props the
// flight's own page would give it (pages/Fly.jsx's, which then adopts the world made). The flight's
// code is fetched here, at the first ask, never with the map's (the link's world() and ahead()).
const ARRIVALS = ['smooth', 'crash'];
const COLOUR = /^#[0-9a-f]{6}$/i;
let code = null;
const load = () => (code ??= Promise.all([import('../flight/module.js'), import('../flight/planets.js')]).catch((e) => ((code = null), Promise.reject(e))));

async function flightWorld(to, state = null, { reduced = false } = {}) {
  const m = /^\/fly\/([^?#]+)(\?[^#]*)?$/.exec(typeof to === 'string' ? to : '');
  if (!m) return null;
  const [{ default: module }, { flightRoute }] = await load();
  const row = state?.row ?? null;
  const route = flightRoute(decodeURIComponent(m[1]), { search: m[2] ?? '', state: { row } });
  if (!route) return null;
  const cover = typeof state?.cover === 'string' && COLOUR.test(state.cover) ? state.cover : null;
  const arrival = ARRIVALS.includes(state?.arrival) ? state.arrival : null;
  return { module, props: { spec: route.spec, landing: route.landing, from: state?.from === 'universe' ? 'universe' : null, arrival, reduced, cover, capital: capitalOf(state) } };
}
