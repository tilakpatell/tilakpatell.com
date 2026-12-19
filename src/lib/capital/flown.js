// The one ship of a flown hull: whoever looks at it (the bridge, a battery's seat, the fighter outside,
// the hull flown from the map) holds the same `ship` (./orders.js's), so an order given in one place
// is the ship's state in every other. Pure, no three.js; a holder is kept by the hull's id for the
// page's life, and every order, the player's and the bridge officer's, goes through its `give`.
//
//   flown(hull, make) → holder   the holder for that hull, made on first asking (`make()` → a ship;
//     createShip of HULLS[hull]'s length where none is given)
//   holder.ship() → ship
//   holder.give(o, now, ctx) → { ok, why }   ./orders.js's `order`; the ship kept when accepted
//   holder.step(dt, now, opts) → ship        ./orders.js's `stepShip`, once a frame by whoever draws
//   holder.hurt(id, amount) → ship           ./orders.js's `damage`
//   holder.end(end) → ship                   ./orders.js's `endShip`: the engagement's end, once
//   holder.begin() → ship                    a new engagement: the last one's end taken off (./orders.js's
//     `beginShip`), her damage kept; a ship that was lost is made again whole, as at first
//   holder.subscribe(fn) → off               told of every accepted order and every refusal:
//     fn({ ok, why, order, ship })
//   release(hull)   the holder forgotten (a test, or a hull that is gone)

import { HULLS } from '../../data/hulls';
import { partsOf } from '../combat/shipParts';
import { beginShip, createShip, damage, endShip, order, stepShip } from './orders';
import { createSectionHealth, sectionsOf } from './sections';

const held = new Map();

export function flown(hull, make) {
  if (held.has(hull)) return held.get(hull);
  const fresh = () => (make ? make() : createShip({ length: HULLS[hull]?.metres }));
  const sections = sectionsOf(partsOf(hull));
  let ship = fresh();
  let hullState = createSectionHealth(sections);
  const hullHealth = {
    health: (id) => hullState.health(id),
    hurt: (id, amount) => hullState.hurt(id, amount),
    broken: () => hullState.broken(),
  };
  const heard = new Set();
  const holder = {
    hull,
    sections,
    sectionHealth: hullHealth,
    ship: () => ship,
    give(o, now, ctx) {
      const r = order(ship, o, now, ctx);
      if (r.ok) ship = r.ship;
      for (const fn of heard) fn({ ok: r.ok, why: r.why, order: o, ship });
      return { ok: r.ok, why: r.why };
    },
    step(dt, now, opts) {
      ship = stepShip(ship, dt, now, opts);
      return ship;
    },
    hurt(id, amount) {
      ship = damage(ship, id, amount);
      return ship;
    },
    end(end) {
      ship = endShip(ship, end);
      return ship;
    },
    begin() {
      if (ship.end?.how === 'lost') {
        ship = fresh();
        hullState = createSectionHealth(sections);
      } else ship = beginShip(ship);
      return ship;
    },
    subscribe(fn) {
      heard.add(fn);
      return () => heard.delete(fn);
    },
  };
  held.set(hull, holder);
  return holder;
}

export const release = (hull) => held.delete(hull);
