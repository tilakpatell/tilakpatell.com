// (the switched-on state: Astra's worlds, lib/space/astraWorlds.js, mocked on for this file)
import { vi } from 'vitest';
vi.mock('../../../lib/space/astraWorlds.js', () => ({ ASTRA_WORLDS: true }));

import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { UNIVERSE, fullSector, thingRow } from './gen';
import { addBodies } from '../gen/systems';
import { addressOf, worldOf } from '../../../lib/space/world.js';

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
// more; none other moved or was renumbered: decisions/2026-12-08-the-maw-is-traced.md. And, 2026-12-08, the
// `planets`, `moons` and `extras` of every sector but the Core's, at the owner's word that planets stand at a real
// system's distances and are the kind their star's light makes: each planet goes round further out on the line it
// always had, two in three are another kind, so their moons are another number, and a field goes out with its
// system's edge; no planet or list row is renumbered, and `systems`, `stations`, `things` and `wonders` are main's:
// decisions/2026-12-08-planets-form-by-their-stars-light.md.)
// So the arrival's list (w4, lane 4c's Tempest),
// which main left empty in every sector, is held by its own test below and
// left out of `extras`: main's list rows hash as they did. (And, 2026-12-15, every sector's `planets` and `moons` alone,
// at the owner's word, "replace tilakpatells logic for astra for world generation completely": a generated system's
// planets and moons are the Astra system its id opens (gen/astraBodies.js, made when first read, systems.js's
// astraBodiesOf), so the planet a link names is the world the flight opens there. `systems`, `stations`, `things`,
// `extras` and `wonders` are main's still, hash for hash: nothing placed round a system moved, and no row was lost,
// added or renumbered. The test after the digests holds that a link to a planet opens the same slot of the same system.)
const MAIN = {
  'E:0,0': { systems: '113:058430df10fc012b', planets: '688:0d20b95f4fb8ea1a', moons: '774:3574fdb6d6b78dd8', stations: '50:187434ea9b7e194d', things: '7877:54e75f4eb64c99bc', extras: '64:67d8794d05471008', wonders: '0:4f53cda18c2baa0c' },
  'E:1,0': { systems: '276:1e83246db3f7c95d', planets: '1677:74b318b712ce6127', moons: '1727:378569693ba0709a', stations: '87:3183f747b9c06b28', things: '7957:6e23075e67158a66', extras: '256:4026a80a4cfc8cbe', wonders: '0:4f53cda18c2baa0c' },
  'E:-1,0': { systems: '236:ec7e72a1089645b4', planets: '1420:3bd6d6daafc7668a', moons: '1353:644f61c11c828c61', stations: '81:72b3f7c7d1dff1cb', things: '7939:bacec5c1dcca1844', extras: '254:010da073055b8811', wonders: '2:029c8981959f055d' },
  'E:0,1': { systems: '302:b2b115f75fc5c9d7', planets: '1856:dead8e1bbf233ccf', moons: '2034:6571e264eea39876', stations: '101:1dd6a3386aacc561', things: '7964:a368469751b90869', extras: '296:e435006b190a0cd2', wonders: '0:4f53cda18c2baa0c' },
  'E:0,-1': { systems: '271:a54223419d508dc3', planets: '1626:f739a98d6ae30748', moons: '1635:5386d263ef82f592', stations: '90:7630cbf3560bb782', things: '7923:c445da68c56bd4f8', extras: '298:b1d21855f93e9960', wonders: '1:64add61391aa5bab' },
  'E:2,1': { systems: '297:a8e8e92488845ee4', planets: '1802:ef9b10eeb2657107', moons: '1869:bcdba2ade84e99a4', stations: '106:bf963fedb5024bdc', things: '7953:c473afa19d122fb0', extras: '307:be9580c0e445046e', wonders: '1:ca78423a69562a0a' },
  'E:1,0,1': { systems: '221:2906ba248fbdb0f3', planets: '1326:48d30dd91d575d6b', moons: '1352:33428f78938d8073', stations: '69:f79d44b12fe50d7f', things: '7961:3243414a41ed8d31', extras: '220:0b0645e5cfd9c0f4', wonders: '0:4f53cda18c2baa0c' },
  'E:-3,2': { systems: '318:d039158540839bba', planets: '1958:f2077bfe3f427023', moons: '1943:ae91604096923ed2', stations: '105:23899f6a0d6fdbd0', things: '7949:e9751f6aff76f08b', extras: '335:f94d2f8d6d867acb', wonders: '2:8d8553754347c183' },
  'E:5,-3': { systems: '311:cce8929c2be1267b', planets: '1824:11f14045b05c6fee', moons: '1683:4983d1c8d3b54daa', stations: '104:7c0fac07e3be2d19', things: '7943:1a8c891f374e9923', extras: '120:9d510b696ba6eccc', wonders: '1:92b8f9cff61ea366' },
  'E:40,-3': { systems: '290:485738c30c27aada', planets: '1758:7e1a9bda980754a2', moons: '1844:750db56d0b90ab7b', stations: '90:1a52a76f0078d3c9', things: '7954:06cb127d8bd9c13a', extras: '285:dbdd9289483f2419', wonders: '3:6b98801a15c5fb96' },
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

describe('an old link to a planet or a moon opens the same slot of the same system, now Astra’s world', () => {
  it.each(Object.keys(MAIN))('%s: every planet and moon the sector lists', (key) => {
    const [, sx, sz, sy = '0'] = /^E:(-?\d+),(-?\d+)(?:,(-?\d+))?$/.exec(key);
    const s = addBodies(fullSector(UNIVERSE, Number(sx), Number(sy), Number(sz), { things: false }));
    let n = 0;
    for (const sys of s.systems) {
      if (sys.host) continue;
      sys.planets.forEach((p, j) => {
        n++;
        // (its id names its system and its slot, as it always did, and opens Astra's world in that slot)
        expect(p.id).toBe(`${sys.id}:${j}`);
        expect(worldOf(p.id)?.id, p.id).toBe(`${addressOf(sys.id)}:${j}`);
        p.moonList.forEach((m, k) => expect(worldOf(m.id)?.id, m.id).toBe(`${addressOf(sys.id)}:${j}:${k}`));
      });
    }
    expect(n).toBeGreaterThan(100);
  }, 60000);
});
