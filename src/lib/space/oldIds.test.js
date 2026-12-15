import { describe, expect, it } from 'vitest';
import { OLD_RANGE, astraOfOld, oldOfAstra, rogueOfOld, unzig, zig } from './oldIds';
import { parseSpaceId, sameSpaceId } from './address.js';

describe('an old generated id, an Astra system for ever', () => {
  it('folds a signed sector onto the naturals and back', () => {
    expect([0, -1, 1, -2, 2, -256, 255].map(zig)).toEqual([0, 1, 2, 3, 4, 511, 510]);
    for (let k = -300; k <= 300; k++) expect(unzig(zig(k)) + 0).toBe(k);
  });

  it('gives the rule’s number, never 0 (Asterin), under 2³³', () => {
    expect(astraOfOld('E:0,0:0')).toBe('u1:mw:1');
    expect(astraOfOld('E:0,0:5')).toBe('u1:mw:6');
    expect(astraOfOld('E:-1,0:0')).toBe('u1:mw:' + (1 + 1024 * 1));
    expect(astraOfOld('E:0,1:0')).toBe('u1:mw:' + (1 + 1024 * 512 * 2));
    expect(astraOfOld('E:0,0,-1:0')).toBe('u1:mw:' + (1 + 1024 * 512 * 512 * 1));
    // the corner of the range is the most there is, and still inside 2³³
    const most = Number(astraOfOld('E:-256,-256,-16:1023').split(':')[2]);
    expect(most).toBe(2 ** 33);
  });

  it('carries a planet and a moon on as Astra’s suffix', () => {
    expect(astraOfOld('E:2,1:40:3')).toBe(astraOfOld('E:2,1:40') + ':3');
    expect(astraOfOld('E:2,1:40:3:1')).toBe(astraOfOld('E:2,1:40') + ':3:1');
  });

  it('is one to one, and undone, across the range: every system number, the family systems among them, near and far, up and down', () => {
    const seen = new Set();
    const sectors = [[0, 0, 0], [-1, 0, 0], [1, 0, 0], [0, 0, 1], [0, 0, -1], [40, 0, -3], [-3, 0, 2], [5, 0, -3], [1, 1, 0], [-256, 15, 255], [255, -16, -256]];
    for (const [sx, sy, sz] of sectors) {
      for (const i of [0, 1, 2, 51, 512, 801, 806, 812, 1023]) {
        const id = sy === 0 ? `E:${sx},${sz}:${i}` : `E:${sx},${sz},${sy}:${i}`;
        const a = astraOfOld(id);
        expect(a, id).toMatch(/^u1:mw:\d+$/);
        expect(seen.has(a), id).toBe(false);
        seen.add(a);
        expect(sameSpaceId(oldOfAstra(a), id), id).toBe(true);
      }
    }
    // and every number under the most is some old id's, which takes it back
    for (const n of [1, 2, 1024, 1025, 123456789, 2 ** 32 + 7, 2 ** 33]) {
      const old = oldOfAstra('u1:mw:' + n);
      expect(parseSpaceId(old), String(n)).not.toBeNull();
      expect(astraOfOld(old)).toBe('u1:mw:' + n);
    }
    expect(oldOfAstra('u1:mw:12:3:1')).toBe(oldOfAstra('u1:mw:12') + ':3:1');
  });

  it('a system past 1,023, a wonder or a malformed id is no place', () => {
    for (const id of ['E:0,0:1024', 'E:0,0:w3', 'E:0,0', 'nowhere', null]) expect(astraOfOld(id), String(id)).toBeNull();
    for (const a of ['u1:mw:0', 'u1:mw:' + (2 ** 33 + 1), 'u1:mw:x', 's1:mw:0:0:0:1', 'h12', null]) expect(oldOfAstra(a), String(a)).toBeNull();
    expect(OLD_RANGE).toEqual({ systems: 1024, across: 512, updown: 32 });
  });

  it('gives a sector past the range a system too, past 2³³ by a hash, the same every time and never one in the range (the map goes on without end)', () => {
    const seen = new Set();
    for (const id of ['E:256,0:0', 'E:0,-257:0', 'E:0,0,16:0', 'E:0,0,-17:0', 'E:100000,-3:5', 'E:-99999999,7,40:812', 'E:256,0:1']) {
      const a = astraOfOld(id);
      expect(a, id).toMatch(/^u1:mw:\d+$/);
      const n = Number(a.split(':')[2]);
      expect(Number.isSafeInteger(n) && n > 2 ** 33 + 2 ** 40, id).toBe(true); // (past the rogues' numbers too)
      expect(astraOfOld(id)).toBe(a);
      expect(seen.has(a), id).toBe(false);
      seen.add(a);
      expect(oldOfAstra(a), id).toBeNull();
    }
    expect(astraOfOld('E:256,0:0:2:1')).toBe(astraOfOld('E:256,0:0') + ':2:1');
  });

  it('opens a rogue world as planet 0 of a numbered system past 2³³, the same every time and in any case, and nothing else', () => {
    const a = rogueOfOld('E:3,-2:w51');
    expect(a).toMatch(/^u1:mw:\d+:0$/);
    const n = Number(a.split(':')[2]);
    expect(n).toBeGreaterThan(2 ** 33);
    expect(n).toBeLessThanOrEqual(2 ** 33 + 2 ** 40);
    expect(rogueOfOld('e:3,-2:w51')).toBe(a);
    expect(rogueOfOld('E:3,-2,0:w51')).toBe(a);
    expect(rogueOfOld('E:3,-2:w52')).not.toBe(a);
    expect(rogueOfOld('E:3,-2,1:w51')).not.toBe(a);
    expect(oldOfAstra(a.replace(/:0$/, ''))).toBeNull();
    for (const id of ['E:3,-2:51', 'E:3,-2', 'nowhere', null]) expect(rogueOfOld(id), String(id)).toBeNull();
  });
});
