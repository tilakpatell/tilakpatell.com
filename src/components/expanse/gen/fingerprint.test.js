/* global process */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { PRINTED, digest, plainSector } from './fixtures/fingerprint';
import { makeSector } from './sector';
import { UNIVERSE } from './seed';

const FILE = new URL('./fixtures/fingerprint.json', import.meta.url);
const today = () => Object.fromEntries(PRINTED.map(([sx, sz]) => {
  const s = makeSector(UNIVERSE, sx, sz);
  return [s.id, { systems: s.systems.length, wonders: s.wonders.length, sha256: digest(plainSector(s)) }];
}));

describe('the middle layer, fingerprinted', () => {
  it('pins 25 sectors, the seeded planets’ five first', () => {
    expect(PRINTED).toHaveLength(25);
    expect(PRINTED.slice(0, 5)).toEqual([[1, 0], [0, 1], [-1, 0], [0, -1], [1, 1]]);
  });
  it('makeSector makes today’s sectors, field for field', () => {
    // (written once, from the generator as it was on main; never rewritten. The core sector's, E:0,0, taken again
    // 2026-12-09: its four beacons are the home system's, which moved out past its wider edge, 572 to 727, with
    // the home sun grown, scale.js's SUN_SCALE; its systems and wonders are as they were, field for field. And again
    // 2026-12-12: its beacons out with the home system's edge, 727 to 918, as the stations' ring moved out of the sun's
    // glow, layout.js's HOME_OUT; its systems and wonders as they were. And all 25 taken again 2026-12-15, at the owner's
    // word, "replace tilakpatells logic for astra for world generation completely": every generated system's planets
    // and moons are the Astra system its id opens (astraBodies.js), in number, kind, size and name, laid by the same
    // law round the same star; every system, its place, its star and every wonder are as they were, count for count)
    if (!existsSync(FILE) && process.env.FINGERPRINT_WRITE) writeFileSync(FILE, `${JSON.stringify(today(), null, 2)}\n`);
    expect(today()).toEqual(JSON.parse(readFileSync(FILE, 'utf8')));
  });
});
