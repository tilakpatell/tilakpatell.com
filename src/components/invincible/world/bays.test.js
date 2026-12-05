import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { BAY, BAYS, CELL, SHEET, bayRect, baysOf } from './bays';

const manifest = JSON.parse(readFileSync(new URL('../../../../public/kit/city/index.json', import.meta.url), 'utf8'));

describe('the bays', () => {
  it('builds every bay from models the kit has, inside its 4 m by 3 m', () => {
    for (const b of BAYS)
      for (const [model, x, y = 0] of b.parts) {
        expect(manifest.models[model], model).toBeTruthy();
        expect(Math.abs(x)).toBeLessThanOrEqual(BAY.w / 2);
        expect(y).toBeGreaterThanOrEqual(0);
        expect(y).toBeLessThan(BAY.h);
      }
  });

  it('gives each set a ground floor, storeys and a plain wall', () => {
    for (const set of ['brick', 'trim', 'metal']) for (const role of ['ground', 'floor', 'plain']) expect(baysOf(set, role).length, `${set} ${role}`).toBeGreaterThan(0);
    expect(baysOf('all', 'cornice')).toHaveLength(1);
  });

  it('lays them on the sheet without overlap, at the pixels a metre', () => {
    expect(SHEET.w).toBe(SHEET.cols * BAY.w * CELL);
    expect(Math.ceil(BAYS.length / SHEET.cols) * BAY.h * CELL).toBeLessThanOrEqual(SHEET.h);
    const rects = BAYS.map((_, i) => bayRect(i));
    for (const [u, v, du, dv] of rects) {
      expect(u).toBeGreaterThanOrEqual(0);
      expect(v).toBeGreaterThanOrEqual(-1e-9);
      expect(u + du).toBeLessThanOrEqual(1 + 1e-9);
      expect(v + dv).toBeLessThanOrEqual(1 + 1e-9);
    }
    for (let i = 0; i < rects.length; i++)
      for (let j = i + 1; j < rects.length; j++) {
        const [a, b] = [rects[i], rects[j]];
        expect(a[0] < b[0] + b[2] - 1e-9 && b[0] < a[0] + a[2] - 1e-9 && a[1] < b[1] + b[3] - 1e-9 && b[1] < a[1] + a[3] - 1e-9).toBe(false);
      }
  });
});
