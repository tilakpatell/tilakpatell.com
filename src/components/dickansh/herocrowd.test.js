import { describe, expect, it } from 'vitest';
import { CLIP, crowdOf, handOver } from './herocrowd';
import { DRUMMER, TROUPE, guestOf } from './herodress';
import { CLIPS } from '../../lib/three/clipLibrary';
import { FOLK, SWATCHES } from '../../lib/three/folk';

describe('herocrowd', () => {
  it('dances every hand-made dance as one of the library’s clips', () => {
    for (const [kind, clip] of Object.entries(CLIP)) expect(CLIPS[clip], `${kind} → ${clip}`).toBeTruthy();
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
