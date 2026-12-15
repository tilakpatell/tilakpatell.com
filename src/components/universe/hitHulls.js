// The hit shapes of the ships this map flies, made from what it draws. The
// galaxy’s ships have hull files of their own (galaxy/hulls.js); the map’s
// are built in code or cut down for it, in sixty kinds and more, so each
// kind’s hull is taken from the model the fleet hands out for it
// (lib/three/drawnHull.js): a shot meets the wing it is aimed at, and misses
// through the gap beside it. Without one a ship is a ball round its middle,
// and a capital ship a row of them.
//
// The same face as galaxy/hulls.js, so the hunters, the director’s capital
// ship and the rest take either: want(kinds) asks, get(kind) answers a Hull
// or null (not made yet, or a kind with nothing to draw: the ball stays). A
// hull is in the model’s unit frame (nose +z, 1 long, or 1 at its biggest
// side for the kinds shipFit.js fits so): times the size a ship flies at, it
// is the ship drawn. Made one to a slice of the page’s spare time, never in
// a frame; and made again once a kind’s loaded model takes over from its
// built stand-in, since the shape drawn has changed. The triangles are
// gathered in that slice, a few milliseconds; the hull made from them, 30 to
// 70 ms of a fast laptop’s main thread for a capital ship (a frame or four
// dropped as a pack came in), is `build`’s: the scene’s makes it in a worker
// (lib/combat/hullBuilds.js), the next kind’s slice waiting for its answer.
//
// createHitHulls({ fleet, big, capital, idle, build }) → { want(kinds), get(kind), dispose() }
//   fleet: glbFleet.js’s (make, stock, has, loaded)
//   big(kind) → whether it’s a ship you fly along (more triangles kept)
//   capital(kind) → whether it’s a capital ship you fight part by part (every
//     triangle kept, up to HULL_TRIS.capital: a Star Destroyer’s shield domes
//     are a few hundredths of its length across, and the grid that thins a hull
//     to HULL_TRIS.big melts them into the tower, so a shot down onto one passed
//     through where it is drawn)
//   idle(fn) → runs fn later (a test hands in its own)
//   build(positions, indices, { maxTris, name }) → a Hull, or a Promise of one
//     (lib/combat/hulls.js’s hullFromTriangles, here and now, unless given)

import { hullFromTriangles } from '../../lib/combat/hulls';
import { partsOf } from '../../lib/combat/shipParts';
import { drawnTriangles } from '../../lib/three/drawnHull';

// triangles kept: a fighter is a few pixels long, a big ship fills the screen, and a capital ship is fought up close, part by part
export const HULL_TRIS = { small: 900, big: 4000, capital: 16000 };

const later = (fn) => (typeof requestIdleCallback === 'function' ? requestIdleCallback(fn, { timeout: 1500 }) : setTimeout(fn, 0));

export function createHitHulls({ fleet, big = () => false, capital = () => false, idle = later, build = hullFromTriangles } = {}) {
  // (a kind measured in lib/combat/shipParts.js keeps the least that fits its model to 97%, never fewer than its class's)
  const tris = (kind) => Math.max(capital(kind) ? HULL_TRIS.capital : big(kind) ? HULL_TRIS.big : HULL_TRIS.small, partsOf(kind)?.hull.tris ?? 0);
  const made = new Map(); // kind → { hull, model: whether it was the loaded model’s }
  const making = new Set(); // kinds whose hull is out with `build`
  const queue = [];
  let dead = false;
  let busy = false;

  const failed = (kind, e) => {
    console.warn(`hull ${kind}: not made, the ship keeps its sphere (${e?.message ?? e})`);
    made.set(kind, { hull: null, model: true });
  };
  // (the kind's hull made, or a promise for when it is, while `build` makes it)
  const make = (kind) => {
    if (!fleet.has(kind)) return null; // (nothing to draw yet: asked again when it’s wanted)
    let m = null;
    let out = null;
    try {
      m = fleet.make(kind);
      // (a built one is out of sight while its shaders are made, glbFleet.js’s
      // `preparing`: its shape is the one it will show, so it is measured shown.
      // Measured hidden it had no triangles, and a kind that is only ever built,
      // never made again, was hit as a ball for the rest of the visit)
      const held = [];
      m.group.traverse((o) => {
        if (o.visible === false && o.userData?.preparing) {
          o.visible = true;
          held.push(o);
        }
      });
      let t;
      try {
        // (own: false: in the model's own frame, wherever a ship that flew it before left its group)
        t = drawnTriangles(m.group, { scale: m.fit ?? 1, own: false });
      } finally {
        for (const o of held) o.visible = false;
      }
      const model = Boolean(m.model);
      const hull = t ? build(t.positions, t.indices, { maxTris: tris(kind), name: kind }) : null;
      if (typeof hull?.then === 'function') {
        making.add(kind);
        out = hull.then(
          (h) => {
            making.delete(kind);
            if (!dead) made.set(kind, { hull: h, model });
          },
          (e) => {
            making.delete(kind);
            if (!dead) failed(kind, e);
          },
        );
      } else made.set(kind, { hull, model });
    } catch (e) {
      failed(kind, e);
    }
    // (a built one goes back for the next ship of its kind; a copy of a loaded model owns nothing)
    if (m && !m.model) fleet.stock(kind, m);
    return out;
  };
  // made already as the fleet draws it now (a built stand-in’s hull goes once the model’s here)
  const fresh = (kind) => {
    if (making.has(kind)) return true; // (on its way)
    const have = made.get(kind);
    return Boolean(have) && (have.model || !fleet.loaded(kind));
  };
  const more = () => {
    if (dead || !queue.length) return;
    busy = true;
    idle(next);
  };
  const next = () => {
    busy = false;
    if (dead) return;
    const kind = queue.shift();
    if (kind === undefined) return;
    const out = fresh(kind) ? null : make(kind);
    // (the next slice once this one's hull is back: one out at a time)
    if (out) {
      busy = true;
      out.then(() => {
        busy = false;
        more();
      });
    } else more();
  };

  // (a key with a slash is the galaxy’s, `hunter/<kind>`: this map has none of its own)
  const want = (kinds) => {
    if (dead) return;
    for (const kind of kinds) {
      if (typeof kind !== 'string' || kind.includes('/') || fresh(kind) || queue.includes(kind)) continue;
      queue.unshift(kind); // (the last asked for first: a hunter that has just come in is nearer a shot than the traffic asked for at the start)
    }
    if (queue.length && !busy) {
      busy = true;
      idle(next);
    }
  };

  return {
    want,
    get(kind) {
      const have = made.get(kind);
      if (!have) {
        // (asked for before there was anything to draw of it: asked again now there is)
        if (typeof kind === 'string' && !kind.includes('/') && fleet.has(kind)) want([kind]);
        return null;
      }
      // (the model came since: this hull is the stand-in’s, good until its own is made)
      if (!have.model && fleet.loaded(kind)) want([kind]);
      return have.hull;
    },
    dispose() {
      dead = true;
      queue.length = 0;
      made.clear();
      making.clear();
    },
  };
}
