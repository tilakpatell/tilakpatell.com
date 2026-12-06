import { describe, expect, it } from 'vitest';
import { DRESS, DRUMMER, TROUPE, dressRow, guestOf } from './herodress';

describe('herodress', () => {
  it('dresses the flag dancers as the video has them: white lehenga, red band, gold butas, a veil', () => {
    const r = dressRow({ x: 0, z: 0, ...TROUPE });
    expect(r).toMatchObject({ skirt: 'bell', veil: true, bun: true, gold: true, cloth: 0xf7f2e6, border: 0xc8102e, buta: true, shirt: 0xc8102e });
    // (the legs under a floor-length skirt are the skirt's colour)
    expect(r.legs).toBe(r.cloth);
  });

  it('gives the drummers a white kurta to the knee and a green strap', () => {
    const r = dressRow({ ...DRUMMER });
    expect(r).toMatchObject({ skirt: 'tube', len: 0.5, strap: 0x1f9a3c, legs: 0xfaf6ee });
    expect(r.veil).toBeUndefined();
  });

  it('leaves a row without a dress as it was', () => {
    const row = { x: 1, shirt: 0x123456 };
    expect(dressRow(row)).toBe(row);
    expect(dressRow({ dress: 'shirt', shirt: 1 })).toMatchObject({ skirt: null, shirt: 1 });
  });

  it('keeps what a row says over its dress', () => {
    expect(dressRow({ dress: 'saree', cloth: 5, border: 6, len: 0.4 })).toMatchObject({ cloth: 5, border: 6, len: 0.4, pallu: true });
  });

  it('seeds a crowd of about half women in silk, the same each time', () => {
    const guests = Array.from({ length: 400 }, (_, k) => guestOf(k));
    expect(guestOf(17)).toEqual(guestOf(17));
    const women = guests.filter((g) => ['saree', 'halfsaree', 'lehenga'].includes(g.dress));
    expect(women.length / guests.length).toBeGreaterThan(0.4);
    expect(women.length / guests.length).toBeLessThan(0.6);
    expect(women.filter((g) => g.dress === 'saree').length).toBeGreaterThan(women.length / 2);
    for (const g of guests) expect(DRESS[g.dress]).toBeTruthy();
    for (const g of women) expect(g.cloth).toBeTypeOf('number');
  });
});
