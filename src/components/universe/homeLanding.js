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
//   }
//   store: { get(key, fallback), set(key, value) } (lib/hooks.js's local)

import { byId } from './universes';
import { WAY_KEY, crossesMouth, homeBerth, otherWay, wayOf } from './places/homeBays';
import { isHome } from './places/homePlan';

export function createHomeLanding({ planetOf, store }) {
  let way = wayOf(store?.get(WAY_KEY, 'walk'));
  const bays = Object.values(planetOf).filter(p => p.bay && isHome(p.id));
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
    crossed(from, to) {
      for (const p of bays) {
        const size = byId(p.id).size, at = p.group.position;
        // Discard distant stations before sampling the moving bay and its yaw.
        const room = 2 * size;
        if (Math.min(from.x, to.x) > at.x + room || Math.max(from.x, to.x) < at.x - room ||
            Math.min(from.z, to.z) > at.z + room || Math.max(from.z, to.z) < at.z - room ||
            Math.min(from.y, to.y) > at.y + room || Math.max(from.y, to.y) < at.y - room) continue;
        const b = berth(p.id);
        if (crossesMouth(from, to, b.mouth)) return b;
      }
      return null;
    },
    outOf(id) {
      const p = planetOf[id];
      if (!p?.bay || !isHome(id)) return null;
      const [x, , z] = p.group.position.toArray();
      p.bay.face(Math.hypot(x, z) > 1e-3 ? Math.atan2(x, z) : 0);
      hold(id);
      return berth(id);
    },
    hold,
  };
}
