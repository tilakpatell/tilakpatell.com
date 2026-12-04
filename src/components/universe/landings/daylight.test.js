import { describe, expect, it } from 'vitest';
import { DAYLIGHT, daylit } from './daylight';

// the home star's light as the crew stood in it on Middle-earth (linear):
// a lavender key, a blue fill, a blue-grey ambient
const LAVENDER = { key: { colour: [0.584, 0.392, 1] }, fill: { colour: [0.27, 0.36, 1] }, ambient: [0.19, 0.22, 0.4] };
// a day sky's colours (landings/sky.js's defaults, linear)
const SKY = { zenith: { r: 0.045, g: 0.212, b: 0.672 }, horizon: { r: 0.672, g: 0.791, b: 0.888 }, sun: { r: 1, g: 0.922, b: 0.76 } };
const luma = (c) => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];

describe('the light on a landing by day', () => {
  it('turns the key toward the sun’s colour under a full day sky: warm, not lavender', () => {
    const lit = daylit(LAVENDER, { day: 1, colours: SKY });
    // (more red than blue now: it was blue over red by far)
    expect(lit.key[0]).toBeGreaterThan(lit.key[2]);
    expect(lit.ambient[2]).toBeGreaterThan(lit.ambient[0]);
  });
  it('keeps each light as bright as it was: only its colour turns', () => {
    const lit = daylit(LAVENDER, { day: 1, colours: SKY });
    expect(luma(lit.key)).toBeCloseTo(luma(LAVENDER.key.colour), 6);
    expect(luma(lit.fill)).toBeCloseTo(luma(LAVENDER.fill.colour), 6);
    expect(luma(lit.ambient)).toBeCloseTo(luma(LAVENDER.ambient), 6);
  });
  it('goes only so far, and by how much day shows', () => {
    const toward = (day) => {
      const lit = daylit(LAVENDER, { day, colours: SKY });
      return LAVENDER.key.colour[2] - lit.key[2];
    };
    expect(toward(0.5)).toBeGreaterThan(0);
    expect(toward(0.5)).toBeLessThan(toward(1));
    // (never all the way: a share of the star's colour stays)
    const lit = daylit(LAVENDER, { day: 1, colours: SKY });
    const pure = (SKY.sun.b * luma(LAVENDER.key.colour)) / luma([SKY.sun.r, SKY.sun.g, SKY.sun.b]);
    expect(lit.key[2]).toBeCloseTo(LAVENDER.key.colour[2] + (pure - LAVENDER.key.colour[2]) * DAYLIGHT.share, 6);
  });
  it('leaves the stars’ light as it was by night, in space and with no sky', () => {
    for (const sky of [null, { day: 0, colours: SKY }, { day: 1 }]) {
      const lit = daylit(LAVENDER, sky);
      expect(lit.key).toEqual(LAVENDER.key.colour);
      expect(lit.fill).toEqual(LAVENDER.fill.colour);
      expect(lit.ambient).toEqual(LAVENDER.ambient);
    }
  });
  it('fills in what it’s handed, so a frame makes nothing new, and takes plain arrays too', () => {
    const out = { key: [0, 0, 0], fill: [0, 0, 0], ambient: [0, 0, 0] };
    const arrays = { zenith: [0.045, 0.212, 0.672], horizon: [0.672, 0.791, 0.888], sun: [1, 0.922, 0.76] };
    expect(daylit(LAVENDER, { day: 1, colours: arrays }, out)).toBe(out);
    expect(out.key).toEqual(daylit(LAVENDER, { day: 1, colours: SKY }).key);
  });
});
