import { describe, expect, it } from 'vitest';
import { OLD_RANGE, astraOfOld, heldBody, oldOfAstra, unzig, zig } from './oldIds';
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

  it('a sector out of the range, a system past 1,023, a wonder or a malformed id is no place', () => {
    for (const id of ['E:256,0:0', 'E:0,-257:0', 'E:0,0,16:0', 'E:0,0,-17:0', 'E:0,0:1024', 'E:0,0:w3', 'E:0,0', 'nowhere', null]) expect(astraOfOld(id), String(id)).toBeNull();
    for (const a of ['u1:mw:0', 'u1:mw:' + (2 ** 33 + 1), 'u1:mw:x', 's1:mw:0:0:0:1', 'h12', null]) expect(oldOfAstra(a), String(a)).toBeNull();
    expect(OLD_RANGE).toEqual({ systems: 1024, across: 512, updown: 32 });
  });
});

it('wraps only slots the legacy generator could save, and keeps new outer planets', () => {
  const moons = (p) => p.moons;
  const planets = [{ moons: ['a', 'b', 'c'] }, { moons: [] }, {}];
  expect(heldBody(planets, 6, 8, moons)).toEqual({ kind: 'moon', row: 'c' });
  expect(heldBody(planets, 4, 0, moons)).toEqual({ kind: 'planet', row: planets[1] });
  expect(heldBody(planets, 2, 0, moons)).toBeNull();
  expect(heldBody(planets, 7, undefined, moons)).toBeNull();
  expect(heldBody(planets, 0, 9, moons)).toBeNull();
  expect(heldBody([...planets, ...planets, ...planets], 8, undefined, moons)).toEqual({ kind: 'planet', row: planets[2] });
});

describe('the slots an old link may hold', () => {
  // The old generator made at most seven planets a system (measured on its last commit, 2026-12-15: 2,790
  // systems over the 169 sectors within six of home, the most 7) and at most nine moons a planet (six by its
  // table and three outer ones past a giant, its OUTER.most). So every slot it ever wrote wraps, and no saved
  // link dies; a slot it never wrote is not invented.
  const planets = [{ id: 'a' }, { id: 'b' }, { id: 'c' }];
  const moons = [{ id: 'm0' }, { id: 'm1' }];
  it('wraps every planet slot the old generator wrote, 0 to 6, and none past them', () => {
    for (let j = 0; j < 7; j++) expect(heldBody(planets, j, undefined, () => moons).row).toBe(planets[j % 3]);
    expect(heldBody(planets, 7, undefined, () => moons)).toBeNull();
  });
  it('wraps every moon slot it wrote, 0 to 8, onto a moon or, with none, the parent', () => {
    for (let k = 0; k < 9; k++) {
      expect(heldBody(planets, 1, k, () => moons)).toEqual({ kind: 'moon', row: moons[k % 2] });
      expect(heldBody(planets, 1, k, () => [])).toEqual({ kind: 'planet', row: planets[1] });
    }
    expect(heldBody(planets, 1, 9, () => moons)).toBeNull();
  });
});
