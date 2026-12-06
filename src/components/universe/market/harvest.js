// A generated planet's harvest into the crew's hold: what its traits give
// (yields.js's yieldOfPlanet), worked out for a while after PLANET_CAP
// harvests (store.js's empty and isEmpty, as a field is), the line to say
// with it. The planets' lane calls it from a landing or an orbit's action and
// shows `said`; one economy, the market's. Pure.
//
// harvest({ market, crew, room, traits, id, press, sector, d }) → { got: [{ good, n }], said }
// harvestRow({ market, crew, room, row, press }) → the same, from a generated
//   planet's row alone (its traits, lib/space/traits.js's; its sector and
//   distance from its id): the landed world's on the flight page, so a planet
//   worked out from orbit is worked out on the ground too, and the other way

import { parseSpaceId } from '../../../lib/space/address.js';
import { traitsOfPlanet } from '../../../lib/space/traits.js';
import { distanceOf } from './areas';
import { HOLD } from '../words';
import { goodName } from './goods';
import { PLANET_CAP, yieldOfPlanet } from './yields';

const key = (id) => `planet:${id}`;

export function harvest({ market, crew, room, traits, id, press = 0, sector = [0, 0, 0], d = 0 }) {
  if (!market || !crew || !id) return { got: [], said: HOLD.closed };
  if (market.isEmpty(key(id))) return { got: [], said: HOLD.workedOut };
  const hold = market.hold(crew, room);
  const from = { sector: Array.isArray(sector) ? sector : [0, 0, 0], pocket: null };
  const got = yieldOfPlanet(traits, { id, press, d })
    .map((g) => ({ ...g, n: hold.add(g.good, g.n, from) }))
    .filter((g) => g.n > 0);
  if (!got.length) return { got, said: HOLD.full };
  if (press + 1 >= PLANET_CAP) market.empty(key(id));
  return { got, said: HOLD.stowed(got.map((g) => `${g.n} ${goodName(g.good, g.n).toLowerCase()}`).join(', ')) };
}

export function harvestRow({ market, crew, room, row, press = 0 }) {
  const at = parseSpaceId(row?.id);
  if (!row || !at) return { got: [], said: HOLD.closed };
  const sector = [at.sx, at.sy, at.sz];
  const d = distanceOf(sector);
  return harvest({ market, crew, room, traits: traitsOfPlanet(row, { d }), id: row.id, press, sector, d });
}
