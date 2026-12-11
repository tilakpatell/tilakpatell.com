// Landing at a home station, for the map (scene.js): which bay, which way,
// and holding the bay still while a ship goes in or comes out of it. The
// dock flies it (places/dockScene.js); places/homeBays.js says how it goes.
//
//   createHomeLanding({ planetOf, store }) → {
//     way: the way you’ll land, the last one taken (homeBays.js’s WAY_KEY); pick(way) keeps it; flip()
//     berth(id) → homeBays.js’s homeBerth for the station there, its bay as it’s turned now, or null
//     outOf(id) → { station, mouth } for a launch out of its bay: the bay turned away from the sun (out
//       to clear space) and held, or null
//     hold(id) → that station’s bay held still (null: whichever was let go)
//     moves(id) → () → where its bay’s mouth is now, in the map’s frame (the station goes round the sun:
//       the dock’s run in and launch ride along with it, dockScene.js’s moves)
//   }
//   store: { get(key, fallback), set(key, value) } (lib/hooks.js's local)

import { byId } from './universes';
import { WAY_KEY, homeBerth, otherWay, wayOf } from './places/homeBays';
import { isHome } from './places/homePlan';

export function createHomeLanding({ planetOf, store }) {
  let way = wayOf(store?.get(WAY_KEY, 'walk'));
  let held = null;
  const hold = (id) => {
    if (held && held !== id) planetOf[held]?.bay?.hold(false);
    held = id ?? null;
    if (held) planetOf[held]?.bay?.hold(true);
  };
  const berth = (id) => {
    const p = planetOf[id];
    if (!p?.bay || !isHome(id)) return null;
    return homeBerth(byId(id), p.bay.yaw(), p.group.position.toArray());
  };
  return {
    get way() {
      return way;
    },
    pick(w) {
      way = wayOf(w);
      store?.set(WAY_KEY, way);
      return way;
    },
    flip() {
      return this.pick(otherWay(way));
    },
    berth,
    outOf(id) {
      const p = planetOf[id];
      if (!p?.bay || !isHome(id)) return null;
      const [x, , z] = p.group.position.toArray();
      p.bay.face(Math.hypot(x, z) > 1e-3 ? Math.atan2(x, z) : 0);
      hold(id);
      return berth(id);
    },
    hold,
    moves: (id) => () => planetOf[id]?.bay?.mouth().at ?? null,
  };
}
