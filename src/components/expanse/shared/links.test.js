import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { UNIVERSE, fullSector, thingRow } from './gen';
import { addBodies } from '../gen/systems';

// A shared link from the live site opens what it did there. The endless
// lanes (4b, 5b, 6b) merged main at b676d71f5 with gen.js and things/index.js
// in conflict: neither may move a place main makes. So every row main made,
// in the core and out past it, near and far, is held here by its count and a
// digest of what a link reads of it (its id, its name, its kind or type, and
// where it is): each digest below was taken on main at f5dcee827 (after
// #1391, whose regions shape how many of each list a sector makes: only
// `extras` moved from b676d71f5's), with the same code as `digest` here. A change that moves, renames or renumbers one
// of main's places fails this; one that adds a new kind of row needs its own
// list, never a change to these. (Once since, on purpose and with the owner's yes, 2026-12-05: the `planets` and
// `extras` digests of every sector but the Core's were taken again when planets were spaced by their whole reach,
// so none passes through a neighbour's moons, and a system's fields went out with them. No count moved; `systems`,
// `moons`, `stations`, `things` and `wonders` are main's still. And once more, 2026-12-06, the Core's `things` alone:
// the home sun's two giants and the Wanderer go round it, by the owner's word that every world has a sun and goes
// round it, the home system's too, and the 59 things that lay in the bands they sweep, 37 rocks, 6 ice, 7 derelicts,
// 6 rogues, 2 relays and an outpost, are made no more; every other thing is main's still, by its id and its place,
// none renumbered, and every other list is main's: decisions/2026-12-06-every-world-goes-round-a-sun.md. And again,
// 2026-12-08, the Core's `things` alone: the Maw was made supermassive at the owner's word, its disk out to 2160,
// and the 6 things that lay inside it, a beacon and 5 rocks (w2259, w2277, w2677, w2679, w2698, w3078), are made no
// more; none other moved or was renumbered: decisions/2026-12-08-the-maw-is-traced.md.)
// So the arrival's list (w4, lane 4c's Tempest),
// which main left empty in every sector, is held by its own test below and
// left out of `extras`: main's list rows hash as they did.
const MAIN = {
  'E:0,0': { systems: '113:058430df10fc012b', planets: '433:00e4ce8de916cc17', moons: '776:e6a317964e0540ba', stations: '50:187434ea9b7e194d', things: '7877:54e75f4eb64c99bc', extras: '64:67d8794d05471008', wonders: '0:4f53cda18c2baa0c' },
  'E:1,0': { systems: '276:1e83246db3f7c95d', planets: '1091:8642e04e61452bf3', moons: '1891:a36ed50544a8002f', stations: '87:3183f747b9c06b28', things: '7957:6e23075e67158a66', extras: '256:ce9742b23a6f8745', wonders: '0:4f53cda18c2baa0c' },
  'E:-1,0': { systems: '236:ec7e72a1089645b4', planets: '871:6cdfda22d13d3c8f', moons: '1538:5c394d36dd0333b8', stations: '81:72b3f7c7d1dff1cb', things: '7962:041669aab5ec51db', extras: '256:c7c861f1b631242c', wonders: '2:029c8981959f055d' },
  'E:0,1': { systems: '302:b2b115f75fc5c9d7', planets: '1134:dcd8592ad3db8642', moons: '2085:bed5505abc4e46b6', stations: '101:1dd6a3386aacc561', things: '7964:a368469751b90869', extras: '296:386037758610cf9e', wonders: '0:4f53cda18c2baa0c' },
  'E:0,-1': { systems: '271:a54223419d508dc3', planets: '992:ffe03a67a280334d', moons: '1847:49859a8c3f10c8b5', stations: '90:7630cbf3560bb782', things: '7923:c445da68c56bd4f8', extras: '298:9d100bca9d338ec8', wonders: '1:64add61391aa5bab' },
  'E:2,1': { systems: '297:a8e8e92488845ee4', planets: '1149:e2148d62d0331e91', moons: '2174:a284f2c8bce33dda', stations: '106:bf963fedb5024bdc', things: '7953:c473afa19d122fb0', extras: '307:834374394059bb75', wonders: '1:ca78423a69562a0a' },
  'E:1,0,1': { systems: '221:2906ba248fbdb0f3', planets: '858:56c6ddb3c5abaeea', moons: '1598:18887c059d3e4216', stations: '69:f79d44b12fe50d7f', things: '7961:3243414a41ed8d31', extras: '220:c0d13f267b0b53cb', wonders: '0:4f53cda18c2baa0c' },
  'E:-3,2': { systems: '318:d039158540839bba', planets: '1246:85461dde6fb3ed78', moons: '2276:f44ed0fe3e25b9da', stations: '105:23899f6a0d6fdbd0', things: '7949:e9751f6aff76f08b', extras: '335:1d3bc1e2644752b7', wonders: '2:8d8553754347c183' },
  'E:5,-3': { systems: '311:cce8929c2be1267b', planets: '1151:2696846e45ac17c9', moons: '2172:851fb1b5dc7009ce', stations: '104:7c0fac07e3be2d19', things: '7943:1a8c891f374e9923', extras: '120:ecc65bbcd865c41a', wonders: '1:92b8f9cff61ea366' },
  'E:40,-3': { systems: '290:485738c30c27aada', planets: '1114:a7f4f5ca9bb5909b', moons: '2146:b424c7630669a4f8', stations: '90:1a52a76f0078d3c9', things: '7954:06cb127d8bd9c13a', extras: '285:daf8f044b90bb658', wonders: '3:6b98801a15c5fb96' },
};

const r = (a) => (Array.isArray(a) ? a.map((n) => Math.round(n * 1000) / 1000) : (a ?? null));
const hash = (v) => `${v.length}:${createHash('sha256').update(JSON.stringify(v)).digest('hex').slice(0, 16)}`;
function digest(s) {
  const rows = { systems: [], planets: [], moons: [], stations: [], things: [], extras: [], wonders: [] };
  for (const sys of s.systems ?? []) {
    rows.systems.push([sys.id, sys.name, r(sys.at)]);
    for (const p of sys.planets ?? []) {
      rows.planets.push([p.id, p.name, p.type, r(p.at), r(p.centre), p.radius]);
      for (const m of p.moonList ?? []) rows.moons.push([m.id, m.name, m.type, m.radius, m.orbit]);
    }
  }
  for (const st of s.stations ?? []) rows.stations.push([st.id, st.name, r(st.at)]);
  for (let i = 0; i < (s.things?.count ?? 0); i++) {
    const t = thingRow(s, i);
    rows.things.push([t.id, t.kind, t.name, r(t.at)]);
  }
  for (const [list, lr] of Object.entries(s.extras ?? {})) if (list !== 'arrival') for (const e of lr) rows.extras.push([list, e.id, e.kind, e.name, r(e.at)]);
  for (const w of s.wonders ?? []) rows.wonders.push([w.id, w.kind, w.name, r(w.at)]);
  return Object.fromEntries(Object.entries(rows).map(([k, v]) => [k, hash(v)]));
}

describe('a shared link opens what it did on main', () => {
  it.each(Object.keys(MAIN))('%s: every system, planet, moon, station, thing, list row and wonder as main made it', (key) => {
    const [, sx, sz, sy = '0'] = /^E:(-?\d+),(-?\d+)(?:,(-?\d+))?$/.exec(key);
    const s = addBodies(fullSector(UNIVERSE, Number(sx), Number(sy), Number(sz)));
    expect(s.id).toBe(key);
    expect(digest(s)).toEqual(MAIN[key]);
  }, 60000);
  it.each(Object.keys(MAIN))('%s: the arrival’s one giant at w4 in the shared core, where main had none, and nothing elsewhere', (key) => {
    // (every sector the digests hold, as `extras` leaves the arrival's list out of each)
    const [, sx, sz, sy = '0'] = /^E:(-?\d+),(-?\d+)(?:,(-?\d+))?$/.exec(key);
    const arrival = (fullSector(UNIVERSE, Number(sx), Number(sy), Number(sz), { lattice: false }).extras.arrival ?? []).map((e) => [e.id, e.kind, e.name, r(e.at)]);
    expect(arrival).toEqual(key === 'E:0,0' ? [['E:0,0:w4', 'giant', 'Tempest', [-50000, -3500, -20000]]] : []);
  }, 60000);
});
