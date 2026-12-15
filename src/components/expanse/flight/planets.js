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
//   planetSpecOf(id, { row = null, astra }) → the planet's spec, or null. With Astra's worlds on
//     (lib/land/flight/planetSpec.js's ASTRA_WORLDS, off until the map's systems are Astra's; `astra` for the
//     checks), a generated planet or moon is Astra's world at its address (lib/land/flight/astraSpec.js; an old
//     id through lib/space/oldIds.js), drawn by Astra and stood on Astra's height (lib/land/flight/hosted.js);
//     an authored planet is as it was. `row` is one the universe
//     sent with its route (the history's state): kept, and flown, only when it has a row's
//     shape (./rows.js's isRow) and names the same place as `id`; anything else is the
//     generator's. The last few kept (KEPT) answer expanseRow before the generator is
//     asked, so a planet the universe sent you to is flown, lived on and happened on
//     without a sector being made.
//   flightRoute(planet, { search, state }) → { spec, landing } | null: the page's route read (`?astra=1` Astra's
//     worlds before the switch is on, for the checks and the shots),
//     the router's search and state (never the window's: the app is under a HashRouter).
//     `landing` is where it starts (lib/land/flight/arrival.js's landingOf: null with no
//     spot it can read), and `spec` the one spec the page flies and shows, charted where it
//     lands, so the map's places are where the ground's are. Null is the 404.
//   lifeOf(spec) → what lives on it
//   occurrencesOf(spec), eventsOf(spec) → what is there to find, and what happens

import { makeSector } from '../gen/sector.js';
import { placeOf } from '../gen/space.js';
import { UNIVERSE } from '../gen/seed.js';
import { rogueContext } from '../shared/rogues.js';
import { parseSpaceId, sameSpaceId } from '../../../lib/space/address.js';
import { systemAtNumber } from '../../../lib/space/families';
import { canonicalId } from '../../../lib/land/flight/expanse';
import { ASTRA_WORLDS, planetSpecOf as specWith, planetsOf } from '../../../lib/land/flight/planetSpec';
import { lifeFor } from '../../../lib/land/flight/lifeTables';
import { occurrencesFor } from '../../../lib/land/flight/occurrences';
import { eventsFor } from '../../../lib/land/flight/eventTables';
import { landingOf, readSpot } from '../../../lib/land/flight/arrival';
// (the rows are their own light file, which the universe reads through the flight's face)
import { isRow, moonRowOf, rogueRowOf, rowOf, systemRowOf } from './rows';

export { moonRowOf };

const EXPANSE_COUNT = 13;
// the order the roster takes them in: sectors round home
const SECTORS = [[1, 0], [0, 1], [-1, 0], [0, -1], [1, 1]];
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
  const place = placeOf(UNIVERSE, a.moon === undefined ? canon : canon.slice(0, canon.lastIndexOf(':')));
  if (place?.kind !== 'planet') return null;
  const s = systemAtNumber(place.sector, a.system);
  return a.moon === undefined ? rowOf(place.row, s) : moonRowOf(place.row, systemRowOf(s), a.moon);
}

function expanseRows() {
  const rows = [];
  for (const [sx, sz] of SECTORS) {
    for (const s of makeSector(UNIVERSE, sx, sz).systems) for (const p of s.planets) if (rows.length < EXPANSE_COUNT) rows.push(rowOf(p, s));
    if (rows.length >= EXPANSE_COUNT) break;
  }
  return rows;
}

export const EXPANSE = expanseRows();
export const PLANETS = planetsOf(EXPANSE);

function keep(id, row) {
  const canon = canonicalId(id);
  if (!canon || !isRow(row) || !sameSpaceId(row.id, canon)) return;
  kept.delete(canon);
  kept.set(canon, { ...row, id: canon });
  while (kept.size > KEPT) kept.delete(kept.keys().next().value);
}

export function planetSpecOf(id, { row = null, astra = ASTRA_WORLDS, asAstra = false } = {}) {
  if (row !== null) keep(id, row);
  return specWith(id, { expanse: expanseRow, astra, asAstra });
}

export function flightRoute(planet, { search = '', state = null } = {}) {
  const astra = ASTRA_WORLDS || new URLSearchParams(search).get('astra') === '1';
  // (`?named=1`: a named world as Astra draws it, before its own switch is on: lib/land/flight/namedAstra.js)
  const asAstra = new URLSearchParams(search).get('named') === '1';
  const base = planetSpecOf(planet ?? 'hoth', { row: state?.row ?? null, astra, asAstra });
  if (!base) return null;
  const landing = landingOf(base, readSpot(search));
  return { spec: landing?.spec ?? base, landing };
}

export const lifeOf = (spec) => lifeFor(spec, { expanse: expanseRow });
export const occurrencesOf = (spec) => occurrencesFor(spec, null, { expanse: expanseRow });
export const eventsOf = (spec) => eventsFor(spec, null, { expanse: expanseRow });
