import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { DEPTH, SLACK, facesIn, inside, mapped, nearest, placeIn } from './nozzleFaces';

const bell = { at: [10, 0, 100], aft: [0, 0, 1], r: 5 };

describe('the faces of a model inside its nozzles', () => {
  it('places a point in a bell: its radius in mouth radii, its depth down it', () => {
    expect(placeIn([10, 0, 100], bell)).toEqual({ rho: 0, down: -0, span: 0 });
    expect(placeIn([15, 0, 100], bell).rho).toBeCloseTo(1);
    expect(placeIn([10, 0, 95], bell).down).toBeCloseTo(1); // (a radius forward of the mouth: a radius down the bell)
    expect(placeIn([10, 0, 105], bell).down).toBeCloseTo(-1); // (aft of the lip: out of it)
    const leaning = { at: [0, 0, 0], aft: [Math.SQRT1_2, 0, Math.SQRT1_2], r: 2 };
    const p = placeIn([-Math.SQRT2, 0, -Math.SQRT2], leaning);
    expect(p.rho).toBeCloseTo(0);
    expect(p.down).toBeCloseTo(1);
  });

  it('takes a point in the bell, and none beside it, past its lip or behind its throat', () => {
    expect(inside([10, 2, 97], bell)).toBe(true);
    expect(inside([10 + 5 * (SLACK.rho + 0.01), 0, 97], bell)).toBe(false);
    expect(inside([10, 0, 100 + 5 * (SLACK.out + 0.05)], bell)).toBe(false);
    expect(inside([10, 0, 100 - 5 * (DEPTH + SLACK.in + 0.05)], bell)).toBe(false);
    // (a nozzle that says how deep it is, is that deep)
    expect(inside([10, 0, 80], { ...bell, depth: 4 })).toBe(true);
  });

  it('takes a slot by its height across it and its length along it', () => {
    const slot = { at: [0, 0, 10], aft: [0, 0, 1], r: 0.5, depth: 0.2, side: [1, 0, 0], wide: 3 };
    expect(placeIn([2, 0.25, 10], slot)).toMatchObject({ rho: 0.5, span: 2 / 3 });
    expect(inside([2.9, 0.4, 9.95], slot)).toBe(true);
    expect(inside([3.2, 0, 9.95], slot)).toBe(false); // (past its end)
    expect(inside([0, 0.6, 9.95], slot)).toBe(false); // (over it)
    // a round nozzle of its height would not hold a point two units along it
    expect(inside([2, 0, 9.95], { ...slot, wide: 0 })).toBe(false);
  });

  it('finds the triangles whose middle is in a nozzle, each with its nozzle, through a matrix too', () => {
    // two triangles: one across the throat of the bell, one out on the hull
    const positions = [9, 0, 96, 11, 0, 96, 10, 1, 96, 40, 0, 96, 41, 0, 96, 40, 1, 96];
    const other = { at: [-30, 0, 100], aft: [0, 0, 1], r: 5 };
    const found = facesIn(positions, null, [other, bell]);
    expect([...found.faces]).toEqual([0]);
    expect([...found.of]).toEqual([1]);
    expect(found.count).toEqual([0, 1]);
    expect(mapped([other, bell], found)).toEqual([0]);
    // the same through an index, and with the geometry a tenth the size under a matrix that brings it back
    const small = positions.map((v) => v / 10);
    const scale = [10, 0, 0, 0, 0, 10, 0, 0, 0, 0, 10, 0, 0, 0, 0, 1];
    expect([...facesIn(small, [0, 1, 2, 3, 4, 5], [bell], { matrix: scale }).faces]).toEqual([0]);
    expect(nearest([10, 0, 97], [other, bell])).toBe(1);
    expect(nearest([0, 0, 0], [])).toBe(-1);
  });

  it('names every nozzle of a table that no face answers', () => {
    const table = [bell, { at: [500, 0, 0], aft: [0, 0, 1], r: 3 }];
    const found = facesIn([9, 0, 96, 11, 0, 96, 10, 1, 96], null, table);
    expect(mapped(table, found)).toEqual([1]);
    expect(readFileSync(new URL('./nozzleFaces.js', import.meta.url), 'utf8')).not.toMatch(/from 'three'/); // (pure: no three)
  });
});
