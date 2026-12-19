import { describe, expect, it } from 'vitest';
import '../../space/astraSwitches.js';
import { ELEVATE } from '../../space/astraSwitches.js';
import { astraSpecOf } from './astraSpec.js';
import { TERRAIN_VERSION } from './planetSpec.js';
import { fnv, printDirections, worldPrint } from './worldPrint.js';

// One world per seed (docs/decisions/2026-12-16-one-world-per-seed.md): each world's ground (what
// collision reads) and its map from orbit, hashed, for seven worlds of every solid kind. A change to
// Astra's ground or to the map's rule moves a print, and this fails until TERRAIN_VERSION is bumped
// and the new prints written beside it, as planetSpec.test.js's GROUND does for the specs. That one
// hashes what the specs say; this hashes the ground itself.
// (10: recorded 16 Dec on main 7b1a1ae0d with the visitors' switches of then, in Node 22 (V8 12.4):
// Chromium 158 gives the same maps and heights a few ulps apart, which move the height prints. A new Node
// whose maths moves a bit fails here too, as it should, until the ground's maths is the site's own.)
const PRINTS = {
  10: {
    'u1:mw:0:2': { heights: 'b2dedfe6', map: 'cef33f1c' }, // wet
    'u1:mw:0:1': { heights: '357a3a9c', map: '8b92157d' }, // dry
    'u1:mw:0:6': { heights: 'd5387fd2', map: '1ace71af' }, // ice
    'u1:mw:0:0': { heights: 'b4d64891', map: 'eda52fa3' }, // dry, hot
    'u1:mw:0:2:0': { heights: '9e21a9b5', map: '8ae84499' }, // airless moon
    'u1:mw:8:0': { heights: '82e72c21', map: 'e6e65498' }, // airless planet
    'u1:mw:0:3:0': { heights: '1d4b87aa', map: 'a52fa152' }, // ice moon
  },
  // (12: every switch on but streams (#3210), and exact-taps, which moves no CPU height; Node 22)
  12: {
    'u1:mw:0:2': { heights: 'f4d8d7dd', map: '33a3c2cd' },
    'u1:mw:0:1': { heights: '2650b60e', map: 'ddbc9993' },
    'u1:mw:0:6': { heights: '780bd9fe', map: '8cc05cf6' },
    'u1:mw:0:0': { heights: 'efa51bd2', map: '84cca5a2' },
    'u1:mw:0:2:0': { heights: '6014a65a', map: 'b965525b' },
    'u1:mw:8:0': { heights: '164848dc', map: '6cf98a71' },
    'u1:mw:0:3:0': { heights: '8b06514f', map: '17b5853c' },
  },
  // (13: dunefields, lavafields and true-ground on; the two dry worlds' heights move, no map does; Node 22)
  13: {
    'u1:mw:0:2': { heights: 'f4d8d7dd', map: '33a3c2cd' },
    'u1:mw:0:1': { heights: '1b966350', map: 'ddbc9993' },
    'u1:mw:0:6': { heights: '780bd9fe', map: '8cc05cf6' },
    'u1:mw:0:0': { heights: '5ddea053', map: '84cca5a2' },
    'u1:mw:0:2:0': { heights: '6014a65a', map: 'b965525b' },
    'u1:mw:8:0': { heights: '164848dc', map: '6cf98a71' },
    'u1:mw:0:3:0': { heights: '8b06514f', map: '17b5853c' },
  },
  // (14: gullies on; every solid world's heights move, no map does; Node 22)
  14: {
    'u1:mw:0:2': { heights: 'c4f9a0bf', map: '33a3c2cd' },
    'u1:mw:0:1': { heights: '27d08750', map: 'ddbc9993' },
    'u1:mw:0:6': { heights: 'b7433c25', map: '8cc05cf6' },
    'u1:mw:0:0': { heights: '559b19d4', map: '84cca5a2' },
    'u1:mw:0:2:0': { heights: '4bc766f4', map: 'b965525b' },
    'u1:mw:8:0': { heights: 'e1ff74ee', map: '6cf98a71' },
    'u1:mw:0:3:0': { heights: 'a04dca4c', map: '17b5853c' },
  },
  // (15: glaciers, icefalls and moraines on ice worlds; only the two ice worlds' heights move, no map does; Node 22)
  15: {
    'u1:mw:0:2': { heights: 'c4f9a0bf', map: '33a3c2cd' },
    'u1:mw:0:1': { heights: '27d08750', map: 'ddbc9993' },
    'u1:mw:0:6': { heights: 'dcd4edd3', map: '8cc05cf6' },
    'u1:mw:0:0': { heights: '559b19d4', map: '84cca5a2' },
    'u1:mw:0:2:0': { heights: '4bc766f4', map: 'b965525b' },
    'u1:mw:8:0': { heights: 'e1ff74ee', map: '6cf98a71' },
    'u1:mw:0:3:0': { heights: 'a9de3a74', map: '17b5853c' },
  },
  // (16: Coruscant's places at the planet's true size; no generated world or map moves; Node 22)
  16: {
    'u1:mw:0:2': { heights: 'c4f9a0bf', map: '33a3c2cd' },
    'u1:mw:0:1': { heights: '27d08750', map: 'ddbc9993' },
    'u1:mw:0:6': { heights: 'dcd4edd3', map: '8cc05cf6' },
    'u1:mw:0:0': { heights: '559b19d4', map: '84cca5a2' },
    'u1:mw:0:2:0': { heights: '4bc766f4', map: 'b965525b' },
    'u1:mw:8:0': { heights: 'e1ff74ee', map: '6cf98a71' },
    'u1:mw:0:3:0': { heights: 'a9de3a74', map: '17b5853c' },
  },
};
// The switches the prints were taken with: a switch that moves the ground changes them.
const PRINTED_WITH = ['plates', 'relief', 'drainage', 'cache', 'cover', 'plants', 'air', 'clouds', 'sea-optics', 'sea-spectrum', 'stars', 'lava',
  'variants', 'dunes', 'weather', 'landforms', 'dunefields', 'lavafields', 'true-ground', 'exact-taps', 'gullies', 'host-depth'];

describe('worldPrint', () => {
  it('reads the same directions in every engine: unit vectors from + − × ÷ and √, six faces of n × n', () => {
    const d = printDirections(4);
    expect(d).toHaveLength(6 * 16 * 3);
    for (let i = 0; i < d.length; i += 3) expect(Math.abs(Math.hypot(d[i], d[i + 1], d[i + 2]) - 1)).toBeLessThan(1e-15);
    // (the face centres' neighbours, not the corners: no two directions alike)
    expect(new Set(Array.from({ length: d.length / 3 }, (_, i) => `${d[3 * i]},${d[3 * i + 1]},${d[3 * i + 2]}`)).size).toBe(96);
    expect(fnv(new Uint8Array([97]))).toBe(0xe40c292c);
  });

  it('is the same asked twice, and asked in another order of worlds', () => {
    const ids = ['u1:mw:0:2', 'u1:mw:0:6', 'u1:mw:0:2:0'];
    const first = ids.map((id) => worldPrint(astraSpecOf(id)));
    const again = [...ids].reverse().map((id) => worldPrint(astraSpecOf(id))).reverse();
    expect(again).toEqual(first);
  }, 120_000);

  it('is each world’s as recorded for this ground version', () => {
    expect([...ELEVATE].sort(), 'the visitors’ switches changed: take the prints again (and bump TERRAIN_VERSION if a ground moved)').toEqual([...PRINTED_WITH].sort());
    const now = Object.fromEntries(Object.keys(PRINTS[TERRAIN_VERSION] ?? {}).map((id) => [id, worldPrint(astraSpecOf(id))]));
    expect(now, `a world's ground or map moved: bump TERRAIN_VERSION (planetSpec.js) and add PRINTS[${TERRAIN_VERSION + 1}]`).toEqual(PRINTS[TERRAIN_VERSION]);
  }, 120_000);
});
