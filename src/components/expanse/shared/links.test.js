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
// none renumbered, and every other list is main's: decisions/2026-12-06-every-world-goes-round-a-sun.md. And once
// more, 2026-12-08, the `planets`, `moons` and `extras` of every sector but the Core's: planets are formed and spread
// by their star's light, the owner's ask that their distances, sizes and kinds be real ones', so each goes round
// further out, of the kind that forms there, its size and moons that kind's; a system's fields go out with it. No
// planet, field or list count moved; `systems`, `stations`, `things` and `wonders` are main's still, the claim kept:
// decisions/2026-12-08-planets-form-by-their-stars-light.md.)
// So the arrival's list (w4, lane 4c's Tempest),
// which main left empty in every sector, is held by its own test below and
// left out of `extras`: main's list rows hash as they did.
const MAIN = {
  'E:0,0': { systems: '113:058430df10fc012b', planets: '433:00e4ce8de916cc17', moons: '776:e6a317964e0540ba', stations: '50:187434ea9b7e194d', things: '7883:a332d97bfc9ae0bd', extras: '64:67d8794d05471008', wonders: '0:4f53cda18c2baa0c' },
  'E:1,0': { systems: '276:1e83246db3f7c95d', planets: '1091:b5fde0cffeeac72b', moons: '1779:05c998e1b096003b', stations: '87:3183f747b9c06b28', things: '7957:6e23075e67158a66', extras: '256:96775fa44c8a9cd7', wonders: '0:4f53cda18c2baa0c' },
  'E:-1,0': { systems: '236:ec7e72a1089645b4', planets: '871:2f26c9c6e391c49d', moons: '1483:68c073df0f34a0f3', stations: '81:72b3f7c7d1dff1cb', things: '7962:041669aab5ec51db', extras: '256:c42ecb1a04afdb80', wonders: '2:029c8981959f055d' },
  'E:0,1': { systems: '302:b2b115f75fc5c9d7', planets: '1134:b0b4c99f2d0bd1f6', moons: '1865:e9582999d84d96fa', stations: '101:1dd6a3386aacc561', things: '7964:a368469751b90869', extras: '296:76654e22805ce85c', wonders: '0:4f53cda18c2baa0c' },
  'E:0,-1': { systems: '271:a54223419d508dc3', planets: '992:5f4b830293a32915', moons: '1685:a47738e7229329fc', stations: '90:7630cbf3560bb782', things: '7923:c445da68c56bd4f8', extras: '298:3f62d186a5fb5a47', wonders: '1:64add61391aa5bab' },
  'E:2,1': { systems: '297:a8e8e92488845ee4', planets: '1149:7dad3ff9a22baaee', moons: '1952:cb5f35f9b2ad90b4', stations: '106:bf963fedb5024bdc', things: '7953:c473afa19d122fb0', extras: '307:5894b894876ca171', wonders: '1:ca78423a69562a0a' },
  'E:1,0,1': { systems: '221:2906ba248fbdb0f3', planets: '858:8d4f2015b7d14e21', moons: '1415:662aa698096816a7', stations: '69:f79d44b12fe50d7f', things: '7961:3243414a41ed8d31', extras: '220:f84d72f4a921cf53', wonders: '0:4f53cda18c2baa0c' },
  'E:-3,2': { systems: '318:d039158540839bba', planets: '1246:e0cdec006509f0aa', moons: '2103:e7bacb8c7375b264', stations: '105:23899f6a0d6fdbd0', things: '7949:e9751f6aff76f08b', extras: '335:5415773ff9d89454', wonders: '2:8d8553754347c183' },
  'E:5,-3': { systems: '311:cce8929c2be1267b', planets: '1151:a2554a68c524f689', moons: '1795:609c81b3e5c3b80c', stations: '104:7c0fac07e3be2d19', things: '7943:1a8c891f374e9923', extras: '120:8dfeb5aba52d870c', wonders: '1:92b8f9cff61ea366' },
  'E:40,-3': { systems: '290:485738c30c27aada', planets: '1114:5bde431c360b72cd', moons: '1839:e099cdb63015a1a8', stations: '90:1a52a76f0078d3c9', things: '7954:06cb127d8bd9c13a', extras: '285:d6cd7d5158a5d738', wonders: '3:6b98801a15c5fb96' },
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
