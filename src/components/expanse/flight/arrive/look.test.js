import { describe, expect, it } from 'vitest';
import { DUST_PALE, FURROW_DARK, SMOKE, lookOf } from './look.js';

const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const lum = (hex) => [1, 3, 5].reduce((s, i) => s + parseInt(hex.slice(i, i + 2), 16), 0);
const SPEC = { seed: 3, palette: { low: '#6a5a40', rock: '#555555', skyLow: '#c8a070', skyHigh: '#4070b0' }, sky: null };

describe('a generated planet’s arrival in its own colours', () => {
  it('comes out of the cloud the ship dove through, else its sky’s', () => {
    expect(lookOf(SPEC, { cover: '#a1b2c3' }).cloud).toBe('#a1b2c3');
    expect(lookOf(SPEC, { cover: 'red' }).cloud).toBe('#4070b0');
    expect(lookOf({ ...SPEC, sky: { clouds: 0.5, cloudColour: '#ddeeff' } }).cloud).toBe('#ddeeff');
    expect(lookOf({}).cloud).toBe('#ffffff');
  });

  it('throws up its ground’s own colour, paler, where it strikes', () => {
    const painted = lookOf(SPEC, { ground: [100, 40, 20, 1] }).dust;
    const k = DUST_PALE;
    expect(painted).toBe(`#${[100, 40, 20].map((v) => Math.round(v + (255 - v) * k).toString(16).padStart(2, '0')).join('')}`);
    // (no paint there: the palette's low)
    expect(lum(lookOf(SPEC, { ground: [0, 0, 0, 0] }).dust)).toBeGreaterThan(lum('#6a5a40'));
    expect(lookOf(SPEC).dust).toBe(lookOf(SPEC, { ground: null }).dust);
  });

  it('ploughs a furrow of its ground’s own paint where it strikes, darkened: not brown on snow', () => {
    const k = FURROW_DARK;
    expect(lookOf(SPEC, { ground: [240, 242, 250, 1] }).furrow).toBe(`#${[240, 242, 250].map((v) => Math.round(v * (1 - k)).toString(16).padStart(2, '0')).join('')}`);
    const snow = rgb(lookOf(SPEC, { ground: [240, 242, 250, 1] }).furrow);
    expect(snow[2]).toBeGreaterThanOrEqual(snow[0]); // (a cold grey, no red in it)
    // (no paint there: the palette's low, darkened)
    expect(lookOf(SPEC).furrow).toBe('#4a3f2d');
    expect(lum(lookOf(SPEC).furrow)).toBeLessThan(lum(lookOf(SPEC).dust));
  });

  it('smokes a grey, never a black hole in pale ground, a little of its sky in it; sprays its water’s colour, paler', () => {
    const { smoke } = lookOf(SPEC);
    const plain = lookOf({ palette: {} }).smoke;
    expect(smoke).not.toBe(plain);
    expect(lum(plain)).toBeGreaterThan(lum(SMOKE) + 120);
    expect(lum(plain)).toBeLessThan(lum('#a0a0a0'));
    expect(lum(lookOf({ ...SPEC, water: { level: 0, colour: '#204060' } }).spray)).toBeGreaterThan(lum('#204060'));
  });

  it('is the same for the same planet', () => {
    expect(lookOf(SPEC, { cover: '#123456', ground: [1, 2, 3, 1] })).toEqual(lookOf(SPEC, { cover: '#123456', ground: [1, 2, 3, 1] }));
  });
});
