import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { UNIVERSE, fullSector, placeIn, thingRow } from './gen';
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
// more; none other moved or was renumbered: decisions/2026-12-08-the-maw-is-traced.md. And, 2026-12-08, the
// `planets`, `moons` and `extras` of every sector but the Core's, at the owner's word that planets stand at a real
// system's distances and are the kind their star's light makes: each planet goes round further out on the line it
// always had, two in three are another kind, so their moons are another number, and a field goes out with its
// system's edge; no planet or list row is renumbered, and `systems`, `stations`, `things` and `wonders` are main's:
// decisions/2026-12-08-planets-form-by-their-stars-light.md. And, 2026-12-14, sector E:-1,0's `things` and `extras`
// alone: the home system became the Solar System at the owner's word (“Put the home system things around our solar
// system earth etc”, the placement approved the same day), the Sun went out to Earth's orbit, 150,000 from home in
// that sector, and the 23 things and 2 fields that lay within the room kept round it (keepOuts.js's SUN_KEEP, as
// home's) are made no more; no system, planet, moon, station or wonder moved, and no other sector's row changed.)
// (And, 2026-12-16, sectors E:0,0's and E:0,-1's `things` alone: the Curve's ten worlds were drawn at their own
// worlds' sizes at the owner's word (“sizing needs a fix overall for all thigns in the universe”, one true scale:
// universes.js's MOONS, the size audit), ten times as big, and their spiral spread to keep them apart; the 1 and 4
// things that lay in the room now kept round them are made no more. No system, planet, moon, station, list row or
// wonder moved, and no other sector's row changed.)
// (And, 2026-12-16, sector E:-1,0's `systems`, `planets`, `things` and `extras`: the Solar System was laid at the
// ecliptic's real 60.2° to the galactic plane, the orchestrator's ruling on the owner's dark ships (lib/space/
// milkyway.js's eclipticToMap), and the Sun stands 130,000 over the map's plane. Its keep crowds nothing in this
// sector now: the system it pushed off, E:-1,0:0, stands where the generator lays it again, its planets with it, and
// 22 things and 3 field rows are made again. No count of systems, planets, moons or stations moved, nothing was
// renumbered, and no other sector's row changed.)
// So the arrival's list (w4, lane 4c's Tempest),
// which main left empty in every sector, is held by its own test below and
// left out of `extras`: main's list rows hash as they did.
// 2026-12-15. Astra supplies the numbered stars, planets and moons. Their
// names, extents and station poles changed. The lattice and field lists
// exclude the new orbital envelopes. These ten sectors retain the same
// system and station counts and the original wonder digests. Check saved
// planet and moon slots independently of the new chart below.
const MAIN = {
  'E:0,0': { systems: '113:7ba2c347eafd29e6', planets: '688:25f6bec247633540', moons: '774:ca8df0ca7679c106', stations: '50:61f159682ab0d4e4', things: '7852:61f5041791e06082', extras: '53:8ef8ecef54d3fd3e', wonders: '0:4f53cda18c2baa0c' },
  'E:1,0': { systems: '276:35bf6e9f92239c85', planets: '1677:080e5ca82ffec0bb', moons: '1727:8ce3406192df02e6', stations: '87:74461b65515512c5', things: '7882:6d44a281006b2c4e', extras: '235:3f532ce6fe4e7af0', wonders: '0:4f53cda18c2baa0c' },
  'E:-1,0': { systems: '236:7401f21a7a238c73', planets: '1420:47d462c72b8761ed', moons: '1353:6702a304d3976210', stations: '81:1bc5add852d0bda9', things: '7907:3d40365fe42a7bc5', extras: '249:b1771544b01ad925', wonders: '2:029c8981959f055d' },
  'E:0,1': { systems: '302:77cd6d7593fca717', planets: '1856:2e22f3397adbb075', moons: '2034:dabcff204c71079f', stations: '101:6750c62c11d0b528', things: '7871:c4991b10734bd4b7', extras: '271:bb09b7282ef2ec08', wonders: '0:4f53cda18c2baa0c' },
  'E:0,-1': { systems: '271:4a02f5893336a8dc', planets: '1626:d715bbd6afe7bc2d', moons: '1635:c61e34d68f31b15b', stations: '90:b870641ef927a13a', things: '7854:edd4de9107313bd3', extras: '278:9d1ee90ff5c0f7c1', wonders: '1:64add61391aa5bab' },
  'E:2,1': { systems: '297:0a3e144e15d78e9c', planets: '1802:957e31dc2e406a33', moons: '1869:51f4e89d24cc5f8f', stations: '106:f9890995dbe0a318', things: '7875:7813e01e47e9e0a2', extras: '296:ad8fb62a42b1fd17', wonders: '1:ca78423a69562a0a' },
  'E:1,0,1': { systems: '221:df4fb2a7b467fb35', planets: '1326:eea46a761cea6160', moons: '1352:85465d3cb6e3fb84', stations: '69:6d34fdbd7f57cf42', things: '7899:a73ffa96f3cb054c', extras: '210:1077808d867b2109', wonders: '0:4f53cda18c2baa0c' },
  'E:-3,2': { systems: '318:67ac95296167dd34', planets: '1958:cbe59ab3ac5b9566', moons: '1943:a5363453475efa86', stations: '105:261f463d9e312c66', things: '7860:f1905cc9acd2023f', extras: '318:6172069c629c67d3', wonders: '2:8d8553754347c183' },
  'E:5,-3': { systems: '311:768000fd2bd5d896', planets: '1824:032767563f844c9c', moons: '1683:3e2cd7c1c257e34f', stations: '104:31848222e910d2c4', things: '7868:6778f05e98b5966f', extras: '114:ada632c83d67e444', wonders: '1:92b8f9cff61ea366' },
  'E:40,-3': { systems: '290:f8f7031c5c0bf022', planets: '1758:096f518f85e678b1', moons: '1844:3d0d9869079caef2', stations: '90:0ea26ca794631858', things: '7890:e6cc9c6721b0e200', extras: '270:961c3a837ca12b0f', wonders: '3:6b98801a15c5fb96' },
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

describe('shared links on the Astra chart', () => {
  it.each(Object.keys(MAIN))('%s: every system, planet, moon, station, thing, list row and wonder as charted', (key) => {
    const [, sx, sz, sy = '0'] = /^E:(-?\d+),(-?\d+)(?:,(-?\d+))?$/.exec(key);
    const s = addBodies(fullSector(UNIVERSE, Number(sx), Number(sy), Number(sz)));
    expect(s.id).toBe(key);
    expect(digest(s)).toEqual(MAIN[key]);
    // Every old system could have seven planets and nine moon slots each.
    // Check even the last address in each range against the live resolver.
    for (const system of s.systems.filter((row) => row.address)) {
      const p = system.planets[6 % system.planets.length];
      const saved = { system: system.i, planet: 6 };
      expect(placeIn(s, saved)?.row).toBe(p);
      expect(placeIn(s, { ...saved, moon: 8 })?.row).toBe(p.moonList.length ? p.moonList[8 % p.moonList.length] : p);
    }
  }, 60000);
  it.each(Object.keys(MAIN))('%s: the arrival’s one giant at w4 in the shared core, where main had none, and nothing elsewhere', (key) => {
    // (every sector the digests hold, as `extras` leaves the arrival's list out of each)
    const [, sx, sz, sy = '0'] = /^E:(-?\d+),(-?\d+)(?:,(-?\d+))?$/.exec(key);
    const arrival = (fullSector(UNIVERSE, Number(sx), Number(sy), Number(sz), { lattice: false }).extras.arrival ?? []).map((e) => [e.id, e.kind, e.name, r(e.at)]);
    expect(arrival).toEqual(key === 'E:0,0' ? [['E:0,0:w4', 'giant', 'Tempest', [-50000, -3500, -20000]]] : []);
  }, 60000);
});
