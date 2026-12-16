import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { T, at, faceIn, point, room, segs, spot } from './shell';

// a library of plain materials, enough for a room to be built with no painted maps
const plainL = () => new Proxy({}, { get: (t, k) => (t[k] ??= new THREE.MeshStandardMaterial()) });
const zone = () => ({ name: 'test', group: new THREE.Group(), tick: [] });

describe('the shell’s sums', () => {
  it('covers a wall but for its holes: beside, under and over each, in order along the wall', () => {
    expect(segs(0, 10, 0, 5, [])).toEqual([[0, 10, 0, 5]]);
    // a door from the floor: the wall either side, and over it
    expect(segs(0, 10, 0, 5, [{ a: 4, b: 6, y1: 3 }])).toEqual([
      [0, 4, 0, 5],
      [4, 6, 3, 5],
      [6, 10, 0, 5],
    ]);
    // a window off the floor: under it too; holes given out of order are taken in order
    expect(segs(0, 10, 0, 5, [{ a: 7, b: 8, y1: 4 }, { a: 1, b: 3, y0: 1, y1: 4 }])).toEqual([
      [0, 1, 0, 5],
      [1, 3, 0, 1],
      [1, 3, 4, 5],
      [3, 7, 0, 5],
      [7, 8, 4, 5],
      [8, 10, 0, 5],
    ]);
    // a hole the wall’s full height and past its ends leaves nothing there, and nothing thinner than a centimetre
    expect(segs(0, 10, 0, 5, [{ a: -2, b: 4, y1: 5 }])).toEqual([[4, 10, 0, 5]]);
    expect(segs(0, 10, 0, 5, [{ a: 0.005, b: 10, y1: 5 }])).toEqual([]);
  });

  it('finds a point along a side and faces a thing into the room from it', () => {
    const B = { x0: -4, x1: 6, z0: 2, z1: 12, h: 3 };
    expect(at('n', B, 1)).toEqual([1, 2]);
    expect(at('s', B, 1, 0.5)).toEqual([1, 12.5]);
    expect(at('w', B, 7, -1)).toEqual([-3, 7]);
    expect(at('e', B, 7, 2)).toEqual([8, 7]);
    // a +z-facing thing on the north side already faces in; on the south it is turned round
    for (const [side, into] of [
      ['n', [0, 1]],
      ['s', [0, -1]],
      ['w', [1, 0]],
      ['e', [-1, 0]],
    ]) {
      const r = faceIn(side);
      expect([Math.sin(r), Math.cos(r)].map((v) => Math.round(v * 1e9) / 1e9 + 0), side).toEqual(into);
    }
  });

  it('writes a lamp of the pool from plain numbers, his defaults where none is said', () => {
    expect(spot([0, 4, 0], [0, 0, 0], 300)).toEqual({ p: [0, 4, 0], t: [0, 0, 0], c: 0xfff1de, i: 300, a: 0.7, pen: 0.8, d: 16 });
    expect(spot([0, 4, 0], [0, 0, 0], 300, { c: 0xff0000, a: 1, pen: 0.2, d: 9 })).toMatchObject({ c: 0xff0000, a: 1, pen: 0.2, d: 9 });
    expect(point([1, 2, 3], 40)).toEqual({ p: [1, 2, 3], c: 0xfff1de, i: 40, d: 12 });
    expect(point([1, 2, 3], 40, { c: 0x00ff00, d: 6 })).toEqual({ p: [1, 2, 3], c: 0x00ff00, i: 40, d: 6 });
  });
});

describe('a room', () => {
  it('keeps its box and openings for the hull, its floor for the mirror, and where the camera may walk', () => {
    const ctx = { L: plainL(), floors: [], noAO: [], rooms: [] };
    const M = { wall: new THREE.MeshStandardMaterial(), floor: new THREE.MeshStandardMaterial(), ceil: new THREE.MeshStandardMaterial() };
    const B = { x0: 0, x1: 10, z0: 0, z1: 8, h: 4 };
    const Z = zone();
    room(ctx, Z, M, B, { open: { s: [{ a: 4, b: 6, y1: 3, kind: 'door' }], e: [{ a: 2, b: 6, y0: 1, y1: 3, kind: 'window' }] } });
    expect(ctx.rooms).toHaveLength(1);
    expect(ctx.rooms[0]).toMatchObject({ Z, B, roof: true });
    expect(ctx.floors).toHaveLength(1);
    // the window’s glass is kept out of the contact shade
    expect(ctx.noAO).toHaveLength(1);
    // the room, and the way through its door into the next, 2 T on
    expect(ctx.walk).toContainEqual([0.7, 9.3, 0.7, 7.3]);
    const door = ctx.walk.find((r) => r[3] > B.z1);
    expect(door).toEqual([4.45, 5.55, 7, B.z1 + 2 * T + 1]);
  });
});
