// The deck's light as the kit's lamps give it: each wall light a tall panel
// of light, each stretch of the roof's bars a long strip of it. A panel is
// not a point: its light is soft, it wraps round what it lights, and on the
// polished deck and on lacquer it lies as a long streak, not a dot. So the
// lamps are area lights (three's RectAreaLight, lit through its fitted
// tables), the size of the kit's own lit faces, and they throw no shadow of
// their own: the one shadow is the pool's spot over you
// (../places/homeLamps.js), and what a corner keeps from the light is the
// deck's baked occlusion (kitScene.js).
//
// A fixed pool of them, as the lamps' pool is: so many by the level, handed
// each frame to the fixtures nearest you, each faded to nothing by the
// distance at which the pool runs out, so a light changes fixture only while
// it is dark and nothing is ever seen to switch. Handed out again only when
// you have moved or another room has come into sight or gone from it: a
// visitor standing still sorts the deck's fixtures no more.
//
//   nearestOf(fixtures, me, n) → [{ fixture, k }]   the n nearest and how lit each is, 0 … 1 (pure, tested)
//   distanceTo(fixture, me) → metres to the nearest point of a fixture's face, along the deck (pure)
//   createDeckLights(fixtures, { count }) → { root, update(me, shows) → bool, dispose() }
//     fixtures: destroyer.js's FIXTURES; me: { x, z } | null (null: all dark); shows(room): only the rooms in sight light;
//     update says whether it handed the pool out again (false: you stood where you stood, the same rooms in sight)

import * as THREE from 'three';
import { RectAreaLightUniformsLib } from 'three/examples/jsm/lights/RectAreaLightUniformsLib.js';

// along the deck: to the fixture's middle, less half its length where you stand beside it
export function distanceTo(f, me) {
  const along = f.along === 'x' ? 'x' : 'z';
  const across = along === 'x' ? 'z' : 'x';
  const half = (f.long ?? 0) / 2;
  const a = Math.max(0, Math.abs(me[along] - f.at[along === 'x' ? 0 : 2]) - half);
  const b = me[across] - f.at[across === 'x' ? 0 : 2];
  return Math.hypot(a, b);
}

const smooth = (t) => {
  const x = Math.min(1, Math.max(0, t));
  return x * x * (3 - 2 * x);
};

// the n nearest, each lit by how far inside the pool's reach it is: the reach is where the first fixture left out
// stands (or, with none left out, twice the furthest), so the last one in is at nothing as it is swapped for another
export function nearestOf(fixtures, me, n) {
  if (!me || !(n > 0)) return [];
  const all = fixtures.map((fixture) => ({ fixture, d: distanceTo(fixture, me) })).sort((a, b) => a.d - b.d);
  const taken = all.slice(0, n);
  if (!taken.length) return [];
  const reach = all.length > n ? all[n].d : Math.max(1, taken[taken.length - 1].d * 2);
  return taken.map(({ fixture, d }) => ({ fixture, k: reach > 0 ? 1 - smooth((d - reach * 0.55) / (reach * 0.45)) : 1 }));
}

let tables = false;

export function createDeckLights(fixtures, { count = 6 } = {}) {
  if (!tables) {
    RectAreaLightUniformsLib.init();
    tables = true;
  }
  const root = new THREE.Group();
  root.name = 'deck-area-lights';
  const n = Math.min(count, fixtures.length);
  const lights = Array.from({ length: n }, (_, i) => {
    const l = new THREE.RectAreaLight('#ffffff', 0, 1, 1);
    l.name = `deck-area-light-${i}`;
    root.add(l);
    return l;
  });
  const to = new THREE.Vector3();
  // what the pool was last handed out for: where you stood, and which fixtures' rooms were in sight
  const seen = new Uint8Array(fixtures.length);
  let handed = false, had = false, lastX = NaN, lastZ = NaN;
  const same = (me, shows) => {
    let changed = !handed || had !== Boolean(me) || (me && (me.x !== lastX || me.z !== lastZ));
    if (me) {
      for (let i = 0; i < fixtures.length; i++) {
        const s = shows(fixtures[i].room) ? 1 : 0;
        if (seen[i] !== s) {
          seen[i] = s;
          changed = true;
        }
      }
    }
    handed = true;
    had = Boolean(me);
    lastX = me?.x;
    lastZ = me?.z;
    return !changed;
  };
  return {
    root,
    count: n,
    update(me, shows = () => true) {
      if (same(me, shows)) return false;
      const lit = nearestOf(me ? fixtures.filter((_, i) => seen[i]) : [], me, n);
      lights.forEach((l, i) => {
        const got = lit[i];
        if (!got || got.k <= 0) return void (l.intensity = 0);
        const f = got.fixture;
        l.width = f.size[0];
        l.height = f.size[1];
        l.color.set(f.colour);
        l.intensity = f.strength * got.k;
        l.position.set(...f.at);
        // (its lit side toward what it faces; a roof strip's long side along the passage)
        l.up.set(...(f.up ?? [0, 1, 0]));
        l.lookAt(to.set(f.at[0] + f.face[0], f.at[1] + f.face[1], f.at[2] + f.face[2]));
      });
      return true;
    },
    dispose() {
      root.removeFromParent();
      for (const l of lights) l.dispose?.();
    },
  };
}
