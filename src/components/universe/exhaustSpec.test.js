import { describe, expect, it } from 'vitest';
import { CREWS } from './crews';
import { BUILT } from './shipModels';
import { ENGINES, FLAME_STYLES, HERO_ENGINES, MOUNTED_ENGINES, enginesFor } from './engines';
import { DRIVES, SHIPS, coreOf, exhaustOf, flicker, lightOf, plumeIn, rgbOf } from './exhaustSpec';

const FLYABLE = CREWS.map((c) => c.id);
const lum = ([r, g, b]) => 0.2126 * r + 0.7152 * g + 0.0722 * b;
const sat = ([r, g, b]) => Math.max(r, g, b) - Math.min(r, g, b);

describe('every ship’s exhaust', () => {
  it('gives every flyable hull its ports and an exhaust spec', () => {
    for (const kind of FLYABLE) {
      expect(SHIPS[kind], kind).toBeTruthy();
      expect(HERO_ENGINES[kind]?.length, kind).toBeGreaterThan(0);
      for (const e of HERO_ENGINES[kind]) {
        expect(e.at, kind).toHaveLength(3);
        expect(e.r, kind).toBeGreaterThan(0);
        // (on the hull: within half its length of its middle)
        for (const v of e.at) expect(Math.abs(v), kind).toBeLessThanOrEqual(BUILT / 2); // (the Star Destroyer's middle bell is at its stern's face)
      }
    }
    // (the models that take over measured their own: the X-wing's and the Falcon's; the cruiser's cans come with its model, the RV's are its own)
    for (const kind of ['xwing', 'falcon']) expect(MOUNTED_ENGINES[kind]?.length, kind).toBeGreaterThan(0);
  });

  it('gives every traffic and hunter kind with engines a spec, and a guess for the rest', () => {
    for (const [kind, list] of Object.entries(ENGINES)) {
      if (!list.length) continue; // (a balloon, a Meeseeks: no jets)
      expect(SHIPS[kind], kind).toBeTruthy();
      expect(SHIPS[kind].rim, kind).toBe(list[0].colour); // (one colour, the spec's and the ports')
    }
    expect(exhaustOf('a ship nobody listed')).toMatchObject({ drive: 'ion', rim: '#ffc080' });
    expect(enginesFor('a ship nobody listed', { x: 1, y: 1, z: 2 })).toHaveLength(1);
  });

  it('names every drive’s style as one the flames know, and its spool as real time', () => {
    for (const [name, d] of Object.entries(DRIVES)) {
      expect(FLAME_STYLES[d.style], name).toBeTruthy();
      expect(d.spool.up, name).toBeGreaterThanOrEqual(0.15);
      expect(d.spool.down, name).toBeGreaterThan(d.spool.up); // (a drive lights quicker than it dies)
    }
    for (const s of Object.values(SHIPS)) {
      expect(DRIVES[s.drive], s.screen).toBeTruthy();
      expect(s.screen.length, s.drive).toBeGreaterThan(20);
    }
  });

  it('spools a big ship slower than a fighter', () => {
    expect(exhaustOf('destroyer').spool.up).toBeGreaterThan(exhaustOf('tie').spool.up * 2);
    expect(exhaustOf('corvette').spool.down).toBeGreaterThan(exhaustOf('xwing').spool.down);
  });
});

describe('the physics of a plume', () => {
  it('a rocket stands its shock diamonds in air, tight, and has none in vacuum, wide and faint', () => {
    const sea = plumeIn('rocket', 1);
    const vac = plumeIn('rocket', 0);
    expect(sea.diamonds).toBe(1);
    expect(vac.diamonds).toBe(0);
    expect(vac.spread).toBeGreaterThan(1.5);
    expect(sea.spread).toBeLessThan(1);
    expect(vac.visible).toBeLessThan(0.3);
    expect(vac.length).toBeLessThan(sea.length);
    expect(vac.ragged).toBeLessThan(sea.ragged); // (nothing to mix with: no billowing)
  });

  it('every drive is faint past its mouth in vacuum and brightest in air', () => {
    for (const name of Object.keys(DRIVES)) {
      const vac = plumeIn(name, 0);
      expect(vac.visible, name).toBeLessThan(0.6);
      expect(vac.diamonds, name).toBe(0);
      expect(plumeIn(name, 1).visible, name).toBe(1);
    }
  });

  it('pulls a vacuum plume in quickest in the first thin air, and changes smoothly', () => {
    const at = (air) => plumeIn('rocket', air).spread;
    expect(at(0.25)).toBeLessThan(at(0) + (at(1) - at(0)) * 0.25 - 0.2); // (well past a straight line's quarter)
    for (let a = 0; a < 1; a += 0.05) expect(at(a + 0.05)).toBeLessThanOrEqual(at(a) + 1e-12);
    expect(plumeIn('rocket', -3)).toEqual(plumeIn('rocket', 0));
    expect(plumeIn('rocket', 9)).toEqual(plumeIn('rocket', 1));
  });

  it('burns near white in the core, its colour at the rim, whiter the hotter', () => {
    for (const s of Object.values(SHIPS)) {
      const rim = rgbOf(s.rim);
      const idle = coreOf(s.rim, 0);
      const full = coreOf(s.rim, 1);
      expect(lum(full), s.rim).toBeGreaterThan(lum(rim));
      expect(sat(full), s.rim).toBeLessThan(sat(rim) + 1e-9);
      expect(lum(full), s.rim).toBeGreaterThan(lum(idle));
      expect(Math.min(...coreOf(s.rim, 3)), s.rim).toBeGreaterThan(0.85); // (boosting: near white)
    }
  });

  it('lights what’s near with the flame, by how hot it burns', () => {
    const off = lightOf('#ffb060', 0, 'rocket');
    const full = lightOf('#ffb060', 1, 'rocket');
    expect(off.strength).toBe(0);
    expect(full.strength).toBeGreaterThan(0);
    expect(lightOf('#ffb060', 1.5, 'ion').strength).toBeGreaterThan(full.strength);
    expect(full.colour.every((c) => c >= 0 && c <= 1)).toBe(true);
  });
});

describe('the flicker', () => {
  it('stays within its depth', () => {
    for (let t = 0; t < 20; t += 0.013) {
      const f = flicker(t, 3, 0.1);
      expect(f).toBeGreaterThanOrEqual(0.9 - 1e-12);
      expect(f).toBeLessThanOrEqual(1.1 + 1e-12);
    }
  });

  it('is turbulence, not a loop: no lag from a quarter of a second to two brings it back to itself', () => {
    const dt = 1 / 120;
    const n = 2400; // (20 seconds of it)
    const xs = Array.from({ length: n }, (_, i) => flicker(i * dt, 7, 1) - 1);
    const mean = xs.reduce((a, b) => a + b, 0) / n;
    const v = xs.reduce((a, b) => a + (b - mean) ** 2, 0);
    let most = 0;
    for (let lag = 30; lag <= 240; lag++) {
      let c = 0;
      for (let i = 0; i + lag < n; i++) c += (xs[i] - mean) * (xs[i + lag] - mean);
      most = Math.max(most, c / v);
    }
    expect(most).toBeLessThan(0.35); // (a loop comes back to 1 at its period)
  });

  it('flickers each engine on its own', () => {
    const a = Array.from({ length: 50 }, (_, i) => flicker(i * 0.05, 1, 1));
    const b = Array.from({ length: 50 }, (_, i) => flicker(i * 0.05, 2, 1));
    expect(a).not.toEqual(b);
  });
});
