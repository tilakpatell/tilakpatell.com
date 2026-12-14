import { describe, expect, it } from 'vitest';
import { CRATES, GRAIN_OF, LOOKS, PAINTS, ROOM_SETS, surfacesOf, tileOf } from './looks';
import { STRUCTURE } from './surfaces';
import { ROOMS } from './surfacesRooms';
import { LEVELS, MIRROR, levelOf, mirrorShare } from './roomRules';

const SURFACES = { ...STRUCTURE, ...ROOMS };

describe('the kit’s looks', () => {
  it('every look wears a surface that is painted, or is a plain one with a colour and a roughness', () => {
    for (const [name, look] of Object.entries(LOOKS)) {
      if (look.surface) expect(SURFACES[look.surface], `${name}: ${look.surface}`).toBeTruthy();
      else {
        expect(look.plain, name).toBeTruthy();
        expect(look.colour, name).toMatch(/^#[0-9a-f]{6}$/);
        expect(look.roughness, name).toBeGreaterThan(0);
        expect(look.roughness, name).toBeLessThanOrEqual(1);
      }
      if (look.colour) expect(look.colour, name).toMatch(/^#[0-9a-f]{6}$/);
      if (look.coat) expect(look.coat.length, name).toBe(2);
    }
  });

  it('a recipe’s row says its tile, its size at High a power of two and its most no smaller', () => {
    for (const [name, s] of Object.entries(SURFACES)) {
      expect(typeof s.paint, name).toBe('function');
      expect(s.tile, name).toBeGreaterThanOrEqual(0);
      expect(Math.log2(s.design) % 1, name).toBe(0);
      expect(s.most, name).toBeGreaterThanOrEqual(s.design);
    }
  });

  it('every paint and crate has its look, and every kind of room its wall, floor and ceiling', () => {
    for (const k of Object.keys(PAINTS)) expect(LOOKS[`paint:${k}`].surface).toBe('paint');
    for (const k of Object.keys(CRATES)) expect(LOOKS[`crate:${k}`].surface).toBe('crate');
    for (const [kind, set] of Object.entries(ROOM_SETS)) {
      expect(LOOKS[set.floor].floor, kind).toBe(true);
      expect(LOOKS[set.wall].world, kind).toBe(true);
      expect(LOOKS[set.ceil].world, kind).toBe(true);
      expect(LOOKS[set.wall].floor, kind).toBeFalsy();
    }
  });

  it('only what is walked on takes the mirror, and a floor’s grain is fainter than a wall’s', () => {
    const floors = Object.entries(LOOKS)
      .filter(([, l]) => l.floor)
      .map(([n]) => n);
    expect(floors).toContain('deck');
    expect(floors).toContain('gloss');
    for (const n of floors) expect(n === 'deck' || n === 'gloss' || n.endsWith('.floor'), n).toBe(true);
    expect(GRAIN_OF(LOOKS.deck, 4)).toEqual([16, 0.1, 0.05]);
    expect(GRAIN_OF(LOOKS.wall, 4)).toEqual([16, 0.3, 0.12]);
    expect(GRAIN_OF(LOOKS.brushed, 0.5)[0]).toBe(3);
    expect(GRAIN_OF(LOOKS['studio.wall'], 2)).toEqual([10, 0.5, 0.1]);
    expect(GRAIN_OF(LOOKS.rubber)).toBe(null);
  });

  it('a look’s tile is its own, else its surface’s', () => {
    expect(tileOf(LOOKS.planking, 2)).toBe(1.2);
    expect(tileOf(LOOKS.deck, 4)).toBe(4);
    expect(tileOf(LOOKS.chrome)).toBe(1);
  });

  it('says which surfaces a set of looks needs painted, each once', () => {
    expect(surfacesOf(['deck', 'hull', 'hullLight', 'chrome', 'steel', 'rubber', 'paint:red']).sort()).toEqual(['deck', 'hull', 'micro', 'paint']);
    expect(() => surfacesOf(['nothing'])).toThrow();
  });
});

describe('the room’s rules', () => {
  it('a smooth floor shows all of the mirror, a rough one none, never more than its strength, never rising with roughness', () => {
    expect(mirrorShare(0, 1)).toBe(1);
    expect(mirrorShare(MIRROR.fade[0], 1)).toBe(1);
    expect(mirrorShare(MIRROR.fade[1], 1)).toBe(0);
    expect(mirrorShare(1, 1)).toBe(0);
    let last = 1;
    for (let r = 0; r <= 1.0001; r += 0.01) {
      const s = mirrorShare(r, 0.8);
      expect(s).toBeGreaterThanOrEqual(0);
      expect(s).toBeLessThanOrEqual(0.8);
      expect(s).toBeLessThanOrEqual(last + 1e-12);
      last = s;
    }
  });

  it('the taps’ weights sum to one', () => {
    expect(MIRROR.taps.reduce((s, t) => s + t[2], 0)).toBeCloseTo(1, 12);
  });

  it('every level has every effect, none dearer than the level above', () => {
    const order = ['low', 'mid', 'high', 'ultra'];
    for (const l of order) {
      const r = LEVELS[l];
      expect(r.cube, l).toBeGreaterThanOrEqual(32);
      expect(r.mirror, l).toBeGreaterThan(0);
      expect(r.shadow, l).toBeGreaterThanOrEqual(256);
      expect(r.occlusion.samples, l).toBeGreaterThan(0);
      expect(r.occlusion.scale, l).toBeGreaterThan(0);
    }
    for (let i = 1; i < order.length; i++) {
      const a = LEVELS[order[i - 1]];
      const b = LEVELS[order[i]];
      expect(a.cube).toBeLessThanOrEqual(b.cube);
      expect(a.mirror).toBeLessThanOrEqual(b.mirror);
      expect(a.mirrorEvery).toBeGreaterThanOrEqual(b.mirrorEvery);
      expect(a.shadow).toBeLessThanOrEqual(b.shadow);
      expect(a.shadowEvery).toBeGreaterThanOrEqual(b.shadowEvery);
      expect(a.occlusion.samples).toBeLessThanOrEqual(b.occlusion.samples);
      expect(a.occlusion.scale).toBeLessThanOrEqual(b.occlusion.scale);
    }
    expect(levelOf('nothing')).toBe(LEVELS.high);
  });
});
