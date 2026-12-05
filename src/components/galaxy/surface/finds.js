// What you have found out in the free roam, kept: the camps, downed
// starfighters, outposts, ruins and small towns the endless ground holds
// (wayside.js, a kilometre square at a time) are found as you walk up to
// them, stay found on the device, and stand on the compass with what is
// near and not yet seen, so there is always somewhere to walk to and a way
// to find it. Pure (wayside.js's own maths, no three.js and no React); the
// scene steps it and the compass reads its marks (compassBar.js), the page
// keeps what it finds and free roam's far jobs are made from it (jobs.js).
//
//   FINDS_KEY: { [world]: ['rx,rz', …] }, the regions whose place you have found
//   readFinds(raw, world) → the world's keys, an empty list for anything else
//   keptFinds(all, world, key) → the whole record with one more key (never reshaped)
//   nameOf(kind) → 'A camp'; aboutOf(kind) → a line for its toast
//   bearingOf(from, to) → 'north-east' (the compass's own: N is +z, E is −x)
//   farText(metres) → '320 m', '1.2 km'
//   createFinds({ site, height, found, emit, pool, sight }) →
//     { update(x, z), marks: [{ at, kind, found } | null] (the nearest `pool`,
//       no more than UNSEEN of them not yet found, so the bar is not a row of
//       question marks; a slot kept while its place is near), around(x, z, reach) → [{ key,
//       kind, at, found, far }] nearest first, found: Set of keys }
//   (a place is found within FOUND metres of its middle, a town within
//   TOWN: emit({ type: 'wayside', key, kind, at }) once each)

import { NAMES as WAYSIDE_NAMES, REGION, regionsAround, waysideAt } from './wayside';

export const FINDS_KEY = 'tp-galaxy-finds';
export const POOL = 5; // marks on the compass at once
export const UNSEEN = 2; // of them, the most not yet found
export const SIGHT = 2200; // metres a place is known of from (the scene puts its things in at 1,600)
export const FOUND = 42;
const TOWN = 70;
const LOOK = 50; // metres walked before the regions round you are read again

// (the names are the ground's own, wayside.js's: what a world's far land holds, it names)
const NAMES = WAYSIDE_NAMES;
const SHORT = { camp: 'Camp', wreck: 'Wreck', outpost: 'Outpost', ruin: 'Ruin', town: 'Town', farm: 'Farm', bones: 'Bones', pod: 'Pod', shrine: 'Shrine', lookout: 'Lookout', dig: 'Works', shelter: 'Shelter', probe: 'Probe', hut: 'Hut' };
const ABOUT = {
  camp: 'Tents and a fire, a long way from anywhere. Whoever sleeps here is out.',
  wreck: 'It came down hard and has lain here since. The smoke gives it away for miles.',
  outpost: 'A bunker and two turrets, watching ground nobody crosses.',
  ruin: 'Stone figures, older than anyone’s map of this world.',
  town: 'A few houses round a well. Somebody lives out here after all.',
  farm: 'A house and its vaporators, pulling water out of dry air.',
  bones: 'A krayt dragon’s spine and ribs, half under the sand.',
  pod: 'An escape pod, its hatch blown. Whoever rode it down walked away.',
  shrine: 'A great stone head and its keepers, facing nothing you can see.',
  lookout: 'A tower over the hills, and a camp at its foot.',
  dig: 'A mining works, its crates stacked and nobody at them.',
  shelter: 'A shelter dug in against the cold, a gun set to cover it.',
  probe: 'A probe droid, burnt out where it fell.',
  hut: 'A hut of mud and roots, a fire still warm outside it.',
};
export const nameOf = (kind) => NAMES[kind] ?? 'Something out there';
export const shortOf = (kind) => SHORT[kind] ?? 'Place';
export const aboutOf = (kind) => ABOUT[kind] ?? 'Not on any map.';

const KEY = /^-?\d+,-?\d+$/;
export function readFinds(raw, world) {
  const list = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw[world] : null;
  return Array.isArray(list) ? [...new Set(list.filter((k) => typeof k === 'string' && KEY.test(k)))] : [];
}
export function keptFinds(all, world, key) {
  const was = all && typeof all === 'object' && !Array.isArray(all) ? all : {};
  const list = readFinds(was, world);
  return list.includes(key) || !KEY.test(key) ? was : { ...was, [world]: [...list, key] };
}

// (the compass's own bearings: its N mark is at +z and its E at −x, scene.js)
const WINDS = ['north', 'north-east', 'east', 'south-east', 'south', 'south-west', 'west', 'north-west'];
export function bearingOf(from, to) {
  const a = Math.atan2(-(to[0] - from[0]), to[1] - from[1]); // 0 north, π/2 east
  return WINDS[((Math.round(a / (Math.PI / 4)) % 8) + 8) % 8];
}
export const farText = (m) => (m >= 995 ? `${(m / 1000).toFixed(1)} km` : `${Math.max(0, Math.round(m / 10) * 10)} m`);

export function createFinds({ site, height = null, found = [], emit = () => {}, pool = POOL, sight = SIGHT }) {
  const got = new Set(found);
  const regions = new Map(); // 'rx,rz' → { key, kind, at, found } | null, read once each
  const marks = Array.from({ length: pool }, () => null);
  let near = []; // what's within sight, nearest first, as of the last look
  let looked = null;
  const read = (rx, rz) => {
    const key = `${rx},${rz}`;
    if (!regions.has(key)) {
      const w = waysideAt(site, rx, rz, height);
      regions.set(key, w ? { key, kind: w.kind, at: w.at, found: got.has(key) } : null);
    }
    return regions.get(key);
  };
  const around = (x, z, reach = sight) => {
    const out = [];
    for (const [rx, rz] of regionsAround(x, z, reach + REGION * 0.71)) {
      const w = read(rx, rz);
      if (!w) continue;
      const far = Math.hypot(w.at[0] - x, w.at[1] - z);
      if (far <= reach) out.push({ ...w, far });
    }
    return out.sort((a, b) => a.far - b.far);
  };
  // (a mark keeps its slot while its place is among the nearest, so a label
  // on the compass is not rewritten as you walk; a freed slot takes the next)
  const fill = () => {
    const want = [];
    let unseen = 0;
    for (const n of near) {
      if (want.length >= pool) break;
      const w = regions.get(n.key);
      if (!w.found && unseen++ >= UNSEEN) continue;
      want.push(w);
    }
    for (let i = 0; i < pool; i++) if (marks[i] && !want.includes(marks[i])) marks[i] = null;
    for (const w of want) {
      if (marks.includes(w)) continue;
      const i = marks.indexOf(null);
      if (i >= 0) marks[i] = w;
    }
  };
  return {
    marks,
    found: got,
    around,
    update(x, z) {
      if (!looked || Math.hypot(x - looked[0], z - looked[1]) >= LOOK) {
        looked = [x, z];
        near = around(x, z);
        fill();
      }
      // (each frame: only the marked few, and no list made)
      for (let i = 0; i < pool; i++) {
        const w = marks[i];
        if (!w || w.found) continue;
        if (Math.hypot(w.at[0] - x, w.at[1] - z) > (w.kind === 'town' ? TOWN : FOUND)) continue;
        w.found = true;
        got.add(w.key);
        emit({ type: 'wayside', key: w.key, kind: w.kind, at: w.at });
      }
    },
  };
}
