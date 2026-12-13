import { describe, expect, it } from 'vitest';
import { USES, assign, coverCrop, fitIn, focusIn, grid, photoEntry, slotRect } from './photofit';

describe('photoEntry', () => {
  it('reads a bare caption, and nothing as a plain wall photo', () => {
    expect(photoEntry('At the beach')).toEqual({ caption: 'At the beach', use: ['wall'], focus: [0.5, 0.4], crop: null, leave: false });
    expect(photoEntry(undefined).use).toEqual(['wall']);
  });
  it('reads every setting, and drops a repeated use', () => {
    const e = photoEntry({ caption: 'x', use: ['portrait', 'portrait', 'wall'], focus: [0.3, 0.2], crop: [0, 0, 0.5, 1], leave: false });
    expect(e).toEqual({ caption: 'x', use: ['portrait', 'wall'], focus: [0.3, 0.2], crop: [0, 0, 0.5, 1], leave: false });
    expect(photoEntry({ use: 'kitchen' }).use).toEqual(['kitchen']);
    expect(photoEntry({ leave: true }).leave).toBe(true);
  });
  it('refuses a malformed setting, naming the setting and not the caption', () => {
    const say = (v) => {
      try {
        photoEntry(v);
      } catch (e) {
        return e.message;
      }
      return null;
    };
    expect(say({ caption: 'Private words', use: ['beach'] })).toMatch(/`use`/);
    expect(say({ caption: 'Private words', use: ['beach'] })).not.toMatch(/Private/);
    expect(say({ focus: [2, 0] })).toMatch(/`focus`/);
    expect(say({ crop: [0.6, 0, 0.6, 1] })).toMatch(/`crop`/);
    expect(say({ crop: [0, 0, 0, 1] })).toMatch(/`crop`/);
    expect(say(['a'])).toMatch(/caption or an object/);
    expect(USES).toContain('sticker');
  });
});

describe('focusIn', () => {
  it('re-reads the focus inside the part kept, held inside it', () => {
    expect(focusIn([0.5, 0.5], null)).toEqual([0.5, 0.5]);
    expect(focusIn([0.25, 0.5], [0, 0, 0.5, 1])).toEqual([0.5, 0.5]);
    expect(focusIn([0.9, 0.5], [0, 0, 0.5, 1])).toEqual([1, 0.5]);
  });
});

describe('coverCrop', () => {
  const inside = (r, w, h) => r.sx >= -1e-9 && r.sy >= -1e-9 && r.sx + r.sw <= w + 1e-9 && r.sy + r.sh <= h + 1e-9;
  it('takes the largest rectangle of the aspect inside the photo', () => {
    expect(coverCrop({ w: 1000, h: 500, focus: [0.5, 0.5] }, 1)).toEqual({ sx: 250, sy: 0, sw: 500, sh: 500 });
    const tall = coverCrop({ w: 600, h: 1200, focus: [0.5, 0.5] }, 4 / 3);
    expect(tall.sw).toBe(600);
    expect(tall.sh).toBeCloseTo(450);
  });
  it('keeps the focus inside, and the rectangle inside the photo, wherever the focus is', () => {
    for (const [w, h] of [[1400, 933], [800, 1400], [500, 500]])
      for (const a of [0.5, 0.75, 1, 1.6, 2.4])
        for (const fx of [0, 0.1, 0.5, 0.93, 1])
          for (const fy of [0, 0.2, 0.5, 1]) {
            const r = coverCrop({ w, h, focus: [fx, fy] }, a);
            expect(inside(r, w, h)).toBe(true);
            expect(r.sw / r.sh).toBeCloseTo(a, 6);
            expect(fx * w).toBeGreaterThanOrEqual(r.sx - 1e-9);
            expect(fx * w).toBeLessThanOrEqual(r.sx + r.sw + 1e-9);
            expect(fy * h).toBeGreaterThanOrEqual(r.sy - 1e-9);
            expect(fy * h).toBeLessThanOrEqual(r.sy + r.sh + 1e-9);
          }
  });
  it('centres on the focus where the edges allow', () => {
    const r = coverCrop({ w: 2000, h: 1000, focus: [0.3, 0.5] }, 1);
    expect(r.sx + r.sw / 2).toBeCloseTo(600);
  });
});

describe('the atlas', () => {
  it('lays slots in a grid as square as it goes', () => {
    expect(grid(20)).toEqual({ cols: 5, rows: 4 });
    expect(grid(9)).toEqual({ cols: 3, rows: 3 });
    expect(grid(1)).toEqual({ cols: 1, rows: 1 });
    expect(slotRect(7, 5, 256)).toEqual({ x: 512, y: 256, s: 256 });
  });
  it('fits a frame in its slot inside the padding, keeping its shape', () => {
    const f = fitIn(2.4, 1.5, 256, 4);
    expect(f.w).toBeCloseTo(248);
    expect(f.w / f.h).toBeCloseTo(1.6);
    expect(f.y).toBeCloseTo((256 - f.h) / 2);
  });
});

describe('assign', () => {
  const P = (w, h, use = ['wall']) => ({ w, h, use });
  it('leaves every frame its stand-in when no photo may show there', () => {
    expect(assign([{ w: 1, h: 1 }], [], ['wall'])).toEqual([-1]);
    expect(assign([{ w: 1, h: 1 }], [P(1, 1, ['kitchen'])], ['portrait'])).toEqual([-1]);
  });
  it('shows each photo before any again, a tall frame a tall photo first', () => {
    const photos = [P(1400, 900), P(900, 1400, ['portrait']), P(1400, 1000), P(1000, 1400, ['standing'])];
    const frames = [{ w: 0.9, h: 1.2 }, { w: 0.9, h: 1.2 }, { w: 2.4, h: 1.5 }, { w: 1.1, h: 0.8 }, { w: 0.9, h: 1.2 }];
    const got = assign(frames, photos, ['wall', 'portrait', 'standing']);
    expect(got.slice(0, 2).sort()).toEqual([1, 3]);
    expect(got.slice(2, 4).sort()).toEqual([0, 2]);
    expect([1, 3]).toContain(got[4]);
  });
  it('falls back to any shape when none matches the frame', () => {
    expect(assign([{ w: 0.9, h: 1.2 }], [P(1400, 900)], ['wall'])).toEqual([0]);
  });
  it('lets a frame name its own kinds, leaving it its stand-in when none fits', () => {
    const photos = [P(1400, 900, ['kitchen']), P(900, 1200, ['portrait'])];
    expect(assign([{ w: 0.6, h: 0.45, use: ['kitchen'] }, { w: 0.42, h: 0.52 }], photos, ['portrait'])).toEqual([0, 1]);
    expect(assign([{ w: 0.6, h: 0.45, use: ['sticker'] }], photos, ['portrait'])).toEqual([-1]);
  });
});
