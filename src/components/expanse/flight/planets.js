// The flight's planets, composed: the pure tables (lib/land/flight) given
// the Expanse they fly over. This is the one file of the flight that reads
// the Expanse's generator, so the tables stay pure (lib knows no page) and
// the flight can be lifted out without the Expanse noticing.
//
//   EXPANSE → the thirteen Expanse rows the roster flies, in sector order
//   expanseRow(id) → any Expanse planet's, moon's or rogue world's row, or null (a typed
//     /fly/e:… URL reaches past the thirteen, as it always has; any layer of the space,
//     through the generator's placeOf). Rogues keep the type and radius drawn in orbit,
//     including the original middle-layer wonders. A gas rogue has only a cloud deck.
//   moonRowOf(planet, systemRow, k) → the row of a planet's k-th moon (its moonList's), or null
//     (./rows.js's, lent on)
//   PLANETS → the fifty, { id, name, type, seed }
//   planetSpecOf(id, { row }) → the world's spec or null. Generated planets and moons
//     are Astra's, addressed directly or through old links. Authored worlds and rogue
//     rows keep their own fields. A valid row sent by the map is kept for traffic.
//   flightRoute(planet, { search, state }) → { spec, landing } | null: the page's route read,
//     the router's search and state (never the window's: the app is under a HashRouter).
//     `landing` is where it starts (lib/land/flight/arrival.js's landingOf: null with no
//     spot it can read), and `spec` the one spec the page flies and shows, charted where it
//     lands, so the map's places are where the ground's are. Null is the 404.
//   lifeOf(spec) → what lives on it
//   occurrencesOf(spec), eventsOf(spec) → what is there to find, and what happens

import { legacyLead } from '../gen/sector.js';
import { placeOf } from '../gen/space.js';
import { UNIVERSE } from '../gen/seed.js';
import { rogueContext } from '../shared/rogues.js';
import { parseSpaceId, sameSpaceId } from '../../../lib/space/address.js';
import { worldOf } from '../../../lib/space/world';
import { SEEDED_EXPANSE } from '../../../lib/land/flight/planetTables';
import { familyOf, systemAtNumber } from '../../../lib/space/families';
import { canonicalId } from '../../../lib/land/flight/expanse';
import { planetSpecOf as specWith, planetsOf } from '../../../lib/land/flight/planetSpec';
import { lifeFor } from '../../../lib/land/flight/lifeTables';
import { occurrencesFor } from '../../../lib/land/flight/occurrences';
import { eventsFor } from '../../../lib/land/flight/eventTables';
import { landingOf, readSpot } from '../../../lib/land/flight/arrival';
// (the rows are their own light file, which the universe reads through the flight's face)
import { isRow, moonRowOf, rogueRowOf, rowOf, systemRowOf } from './rows';

export { moonRowOf };

const KEPT = 16;
const kept = new Map(); // canonical id → a row the universe sent, the most recent last

export function expanseRow(id) {
  const canon = canonicalId(id);
  if (!canon) return null;
  if (kept.has(canon)) return kept.get(canon);
  const a = parseSpaceId(canon);
  if (a.wonder !== undefined) {
    const place = placeOf(UNIVERSE, canon);
    if (place?.kind !== 'thing' && place?.kind !== 'wonder') return null;
    const rogue = rogueContext(place.kind === 'wonder' ? { wonder: place.row } : { row: place.row });
    return rogue ? rogueRowOf(rogue.row, rogue.type) : null;
  }
  const place = placeOf(UNIVERSE, canon);
  if (place?.kind !== 'planet' && place?.kind !== 'moon') return null;
  const s = systemAtNumber(place.sector, a.system);
  const row = place.kind === 'planet' ? rowOf(place.row, s)
    : moonRowOf(s.planets[parseSpaceId(place.row.id).planet], systemRowOf(s), place.row.k);
  // A legacy planet or moon index may have wrapped onto an earlier body.
  return row && { ...row, id: canon };
}

// The buildable addresses are permanent. Astra may make more or fewer
// planets in their systems, so taking the first thirteen would move saves.
function expanseRows() {
  const systems = legacyLead(UNIVERSE, 1, 0, 3, { whole: true });
  return SEEDED_EXPANSE.map(([id]) => {
    const a = parseSpaceId(id);
    const system = systems[a.system];
    const planet = system.planets[a.planet % system.planets.length];
    return { ...rowOf(planet, system), id };
  });
}

export const EXPANSE = expanseRows();
export const PLANETS = planetsOf(EXPANSE);

function keep(id, row) {
  const canon = canonicalId(id);
  if (!canon || !isRow(row) || !sameSpaceId(row.id, canon)) return;
  if (!row.rogue && !familyOf(canon) && (!row.address || row.address !== worldOf(canon)?.id)) return;
  kept.delete(canon);
  kept.set(canon, { ...row, id: canon });
  while (kept.size > KEPT) kept.delete(kept.keys().next().value);
}

export function planetSpecOf(id, { row = null, asAstra = false, handMade = false } = {}) {
  if (row !== null) keep(id, row);
  return specWith(id, { expanse: expanseRow, asAstra, handMade });
}

export function flightRoute(planet, { search = '', state = null } = {}) {
  // (`?named=1`: a named world as Astra draws it, before its own switch is on: lib/land/flight/namedAstra.js)
  const asAstra = new URLSearchParams(search).get('named') === '1';
  const base = planetSpecOf(planet ?? 'hoth', { row: state?.row ?? null, asAstra });
  if (!base) return null;
  const landing = landingOf(base, readSpot(search));
  return { spec: landing?.spec ?? base, landing };
}

export const lifeOf = (spec) => lifeFor(spec, { expanse: expanseRow });
export const occurrencesOf = (spec) => occurrencesFor(spec, null, { expanse: expanseRow });
export const eventsOf = (spec) => eventsFor(spec, null, { expanse: expanseRow });
