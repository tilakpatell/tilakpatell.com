import { describe, expect, it } from 'vitest';
import { lookup } from '../../astra/expedition.js';
import { AIR, jetSpeed, windAt } from './jet';
import { jetOf, windOf, worldOf } from './world';

const dir = (lat, lon) => {
  const a = (lat * Math.PI) / 180, b = (lon * Math.PI) / 180;
  return [Math.cos(a) * Math.cos(b), Math.sin(a), Math.cos(a) * Math.sin(b)];
};
const mean = (xs) => xs.reduce((a, b) => a + b, 0) / xs.length;

describe('the wind on a generated world, at the ground and aloft', () => {
  it('gives Earth’s winds: the trades at the ground, a jet of 30 to 60 m/s at the tropopause', () => {
    const earth = lookup('s3');
    // (Astra's own surface wind, through its climate, on Earth at its real size)
    const trades = [5, 10, 15, 20, 25].flatMap((lat) => [0, 60, 120, 180, 240, 300].map((lon) => windOf(earth, dir(lat, lon), { dayNumber: 9600 }).surface));
    expect(mean(trades)).toBeGreaterThan(4);
    expect(mean(trades)).toBeLessThan(12);
    const { jet, top } = jetOf(earth);
    expect(jet).toBeGreaterThan(30);
    expect(jet).toBeLessThan(60);
    expect(top).toBeGreaterThan(10_000);
    expect(top).toBeLessThan(14_000);
  });

  it('climbs from the surface wind to the jet and stays between them', () => {
    expect(windAt(6, 40, 12_000, AIR.ground)).toBe(6);
    expect(windAt(6, 40, 12_000, 12_000)).toBe(40);
    expect(windAt(6, 40, 12_000, 30_000)).toBe(40);
    let last = 6;
    for (let h = 10; h <= 12_000; h += 250) {
      const w = windAt(6, 40, 12_000, h);
      expect(w).toBeGreaterThanOrEqual(last);
      expect(w).toBeLessThanOrEqual(40);
      last = w;
    }
    expect(windAt(6, 40, 0, 500)).toBe(6);
  });

  it('weakens with a faster turn and a gentler contrast, and is held to what a contrast can drive', () => {
    const base = { g: 9.81, T: 288, dT: 40, radius: 6.371e6, omega: 7.29e-5, top: 11_800 };
    const { jet } = jetSpeed(base);
    expect(jetSpeed({ ...base, omega: base.omega * 2 }).jet).toBeLessThan(jet);
    expect(jetSpeed({ ...base, dT: 20 }).jet).toBeLessThan(jet);
    // a world that hardly turns: held to √(g Δz ΔT / T)
    const slow = jetSpeed({ ...base, omega: 1e-9 }).jet;
    expect(slow).toBeCloseTo(Math.sqrt((9.81 * 11_800 * 40) / 288), 9);
    expect(jetSpeed({ ...base, omega: 0 }).jet).toBe(slow);
    for (const bad of [{ g: 0 }, { T: 0 }, { dT: 0 }, { radius: 0 }, { top: 0 }]) expect(jetSpeed({ ...base, ...bad }).jet).toBe(0);
  });

  it('has none where there is no air, and a jet of a real size on Astra’s worlds that have it', () => {
    let seen = 0;
    for (let n = 5000; n < 5200 && seen < 20; n++)
      for (const p of lookup(`u1:mw:${n}`).planets) {
        const w = worldOf(p.id);
        if (!w) continue;
        const { jet } = jetOf(w);
        if (!w.air) expect(jet).toBe(0);
        else if (w.k === 1) {
          expect(jet).toBeGreaterThan(5);
          expect(jet).toBeLessThan(250);
          seen++;
        }
      }
    expect(seen).toBeGreaterThan(5);
  });
});
