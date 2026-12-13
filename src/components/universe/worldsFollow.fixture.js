// What the tests use to ask of the map's own tables: is anything left
// pointing at where a world was? Every place a module exports (an [x, y, z],
// or an { x, y, z }) near a world's laid place is found, the world is stepped
// on round its star, and each is sorted: gone with the world keeping its
// offset, gone round with it (as far from the world and from its star as it
// was), or still where it was. What stands still must be meant to (a laid
// place, a neighbourhood's middle, a beacon): the tests name those.
// Pure (no React, DOM or three.js). A fixture: only the tests import it
// (worldsFollow.test.js, worldsFollow.scenario.test.js).
//
// placesIn(root, name) → [{ path, read() → [x, y, z] }]: every place under an exported value
// followed(mods, ids, { near, t, at }) → [{ id, path, how: 'rides' | 'turns' | 'still' }]: what lay within
//   `near` of each world's laid place (a number, or a world's own by its id: nearOf), and what it did when
//   the worlds were stepped to t by `at` (mods: { name: module }); the worlds are put back where they were
//   laid before it returns
// nearOf(id) → how far round a world its own things are looked for: a fandom's world 3,000 (its moons,
//   its ramps, its wars' lines, out past them), and a spread less in the Curve's pocket, whose layout is
//   a spread smaller (layout.js); a station four of its reaches (its ramp, its park, its label: what is a
//   station's lies within its keep, and past that is the home system's, the sun's and the other stations')
// laidOf(id) → where a world was laid: a body's LAID, a wonder world's its row's (systems.js: its own
//   `at` is moved in place)

import { LAID, REACH, SECTOR_OF } from './layout';
import { ringAt, systemOf } from './systems';
import { setWorldsTime, worldsLaid } from './worldsNow';
import { SPREAD } from './scale';

const num = (n) => typeof n === 'number' && Number.isFinite(n);

export function placesIn(root, name) {
  const out = [];
  const seen = new Set();
  const walk = (v, path, depth) => {
    if (v === null || typeof v !== 'object' || depth > 7 || seen.has(v) || ArrayBuffer.isView(v)) return;
    seen.add(v);
    if (Array.isArray(v) && v.length === 3 && v.every(num)) {
      out.push({ path, read: () => [v[0], v[1], v[2]] });
      return;
    }
    if (!Array.isArray(v) && num(v.x) && num(v.y) && num(v.z)) out.push({ path, read: () => [v.x, v.y, v.z] });
    if (v instanceof Map) {
      let i = 0;
      for (const [k, x] of v) walk(x, `${path}<${typeof k === 'string' ? k : i++}>`, depth + 1);
      return;
    }
    if (v instanceof Set) {
      let i = 0;
      for (const x of v) walk(x, `${path}{${i++}}`, depth + 1);
      return;
    }
    let keys;
    try {
      keys = Object.keys(v);
    } catch {
      return;
    }
    if (keys.length > 4000) return;
    for (const k of keys) {
      let x;
      try {
        x = v[k];
      } catch {
        continue;
      }
      walk(x, `${path}.${k}`, depth + 1);
    }
  };
  walk(root, name, 0);
  return out;
}

const far = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

export const nearOf = (id) => (systemOf(id)?.kind === 'station' ? 4 * REACH[id] : SECTOR_OF[id] === 'rickmorty' ? 3000 / SPREAD : 3000);
export const laidOf = (id) => LAID[id] ?? systemOf(id).at;

export function followed(mods, ids, { near = nearOf, t = 1_800_030_000, at = ringAt } = {}) {
  const found = [];
  const within = typeof near === 'function' ? near : () => near;
  for (const [name, mod] of Object.entries(mods)) {
    for (const p of placesIn(mod, name)) {
      const was = p.read();
      for (const id of ids) if (far(was, laidOf(id)) < within(id)) found.push({ ...p, id, was });
    }
  }
  setWorldsTime(t, { at, ids });
  const out = found.map(({ id, path, read, was }) => {
    const now = read();
    const world = at(id, t);
    const laid = laidOf(id);
    const off = [was[0] - laid[0], was[1] - laid[1], was[2] - laid[2]];
    const rides = far(now, [world[0] + off[0], world[1] + off[1], world[2] + off[2]]) < 1e-6;
    const c = systemOf(id).ring.centre;
    const out2 = (p) => Math.hypot(p[0] - c[0], p[2] - c[2]);
    const turns = !rides && far(now, was) > 1e-6 && Math.abs(far(now, world) - far(was, laid)) < 1e-6 && Math.abs(out2(now) - out2(was)) < 1e-6;
    return { id, path, how: rides ? 'rides' : turns ? 'turns' : 'still' };
  });
  worldsLaid();
  return out;
}
