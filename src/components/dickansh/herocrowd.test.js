import { describe, expect, it } from 'vitest';
import { CLIP, PACE_JUMP, WALKS, crowdOf, handOver, paceOf } from './herocrowd';
import { DRUMMER, TROUPE, guestOf } from './herodress';
import { CLIPS } from '../../lib/three/clipLibrary';
import { FOLK, SWATCHES } from '../../lib/three/folk';

describe('herocrowd', () => {
  it('dances every hand-made dance as one of the library’s clips', () => {
    // (a layered clip's every part: lib/three/crowd.js LAYER)
    for (const [kind, clip] of Object.entries(CLIP)) for (const part of clip.split('|')) expect(CLIPS[part], `${kind} → ${part}`).toBeTruthy();
  });

  it('paces a walker from how far it went, eased, and ignores a jump', () => {
    expect(paceOf(undefined, 0.125, 0, 0.1)).toBeCloseTo(1.25);
    // (eased toward a new pace, not snapped to it)
    const p = paceOf(1.25, 0.05, 0, 0.1);
    expect(p).toBeLessThan(1.25);
    expect(p).toBeGreaterThan(0.5);
    // (no time passed: the pace kept)
    expect(paceOf(1.1, 0.3, 0, 0)).toBe(1.1);
    // (put somewhere new: not a pace)
    expect(paceOf(1.1, PACE_JUMP + 1, 0, 0.05)).toBe(1.1);
    for (const k of WALKS) expect(CLIP[k]).toMatch(/^walk/);
  });

  it('gives the flag dancers the dancer’s body, a flag in hand, her red kept red', () => {
    const c = crowdOf({ kind: 'wave', seed: 1, hold: 'flag', ...TROUPE });
    expect(c.body).toBe('dancer');
    expect(c.cloth).toBe(TROUPE.border);
    expect(c.legs).toBe(0xf4f2ee); // (her lehenga's own white)
    expect(c.hold.map((h) => h.prop)).toEqual(['pole', 'flag']);
    for (const h of c.hold) expect(h.upright).toBe(true);
  });

  it('gives the drummers their body and a dhol, and the tigers the showman painted', () => {
    const d = crowdOf({ kind: 'dhol', seed: 5, hold: 'dhol', ...DRUMMER });
    expect(d.body).toBe('drummer');
    expect(d.hold.map((h) => h.prop)).toEqual(['dhol']);
    expect(crowdOf({ kind: 'tiger', seed: 2, tiger: true })).toMatchObject({ body: 'showman', paint: 'tiger' });
    expect(crowdOf({ kind: 'theenmaar', seed: 3, towel: true, shirt: 0xc81e2c }).hold.map((h) => h.prop)).toEqual(['towel']);
  });

  it('dresses the guests from their rows: sarees, lehengas, kurtas and shirts', () => {
    let saree = 0;
    for (let k = 0; k < 60; k++) {
      const g = guestOf(k);
      const c = crowdOf({ kind: 'disco', seed: k, ...g });
      expect(Object.hasOwn(FOLK, c.body), `${k}`).toBe(true);
      if (g.dress === 'saree') {
        saree++;
        expect(c).toMatchObject({ body: 'aunty', cloth: g.cloth });
      }
      if (g.dress === 'lehenga' || g.dress === 'halfsaree') expect(c.body).toBe('dancer');
      if (g.dress === 'kurta') expect(c).toMatchObject({ body: 'man', shirt: g.shirt, legs: g.legs });
      if (g.dress === 'shirt') {
        expect(['man', 'woman']).toContain(c.body);
        expect(SWATCHES[c.shirt]).toBeTypeOf('number');
      }
    }
    expect(saree).toBeGreaterThan(5);
  });

  it('leaves the marble dancers and his own row hand-made, and marks the rest', () => {
    expect(crowdOf({ kind: 'statue', marble: true })).toBeNull();
    expect(crowdOf({ kind: 'walk', scale: 0 })).toBeNull();
    const rows = [{ kind: 'walk', scale: 0 }, { kind: 'disco', seed: 1 }, { kind: 'statue', marble: true }, { kind: 'bolly', seed: 2, ...TROUPE }];
    expect(handOver(rows)).toEqual([1, 3]);
    expect(rows.map((r) => r.drawn)).toEqual([undefined, false, undefined, false]);
    expect(crowdOf(rows[1])).toBeNull(); // (handed over once)
  });
});
