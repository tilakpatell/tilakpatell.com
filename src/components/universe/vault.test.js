import { describe, expect, it } from 'vitest';
import { BAND, HOOPS, hoopAxis, lampAt } from './vault';

const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const len = (a) => Math.hypot(a[0], a[1], a[2]);
const R = 120;

describe('the Vault’s hoops', () => {
  it('are three, each about a unit axis', () => {
    expect(HOOPS).toHaveLength(3);
    for (let i = 0; i < HOOPS.length; i++) expect(len(hoopAxis(i)), `hoop ${i}`).toBeCloseTo(1, 12);
  });

  it('stand well apart: no two planes within forty degrees of each other, so they never read as one band', () => {
    const least = Math.cos((40 * Math.PI) / 180);
    for (let i = 0; i < HOOPS.length; i++) for (let j = i + 1; j < HOOPS.length; j++) expect(Math.abs(dot(hoopAxis(i), hoopAxis(j))), `${i} and ${j}`).toBeLessThan(least);
  });

  it('cross the face from any side: one lies near level and two stand steep', () => {
    const up = HOOPS.map((_, i) => Math.abs(hoopAxis(i)[1]));
    expect(up.filter((u) => u > 0.9)).toHaveLength(1);
    expect(up.filter((u) => u < 0.4)).toHaveLength(2);
  });

  it('carry their lamps on the band, square to the axis, evenly round it, at every hour', () => {
    for (let i = 0; i < HOOPS.length; i++) {
      for (const t of [0, 1, 77.7, 3600, 86400 * 3]) {
        const lamps = Array.from({ length: BAND.lamps }, (_, j) => lampAt(i, j, t, R));
        for (const p of lamps) {
          expect(len(p)).toBeCloseTo(R + BAND.off, 9);
          expect(dot(p, hoopAxis(i))).toBeCloseTo(0, 9);
        }
        const step = Math.cos((Math.PI * 2) / BAND.lamps) * (R + BAND.off) ** 2;
        for (let j = 0; j < BAND.lamps; j++) expect(dot(lamps[j], lamps[(j + 1) % BAND.lamps])).toBeCloseTo(step, 6);
      }
    }
  });

  it('turn their lamps slowly, each hoop at its own rate, not all the same way round', () => {
    const rates = HOOPS.map((h) => h.rate);
    expect(new Set(rates.map(Math.abs)).size).toBe(HOOPS.length);
    expect(rates.some((r) => r > 0) && rates.some((r) => r < 0)).toBe(true);
    // (a lap in four minutes at the quickest: a binding turning, not a fairground)
    for (const r of rates) expect((Math.PI * 2) / Math.abs(r)).toBeGreaterThan(240);
    // (and a lamp has moved after a second, by its rate round the band)
    const a = lampAt(0, 0, 0, R);
    const b = lampAt(0, 0, 1, R);
    expect(Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2])).toBeCloseTo(2 * (R + BAND.off) * Math.sin(Math.abs(HOOPS[0].rate) / 2), 9);
  });

  it('hug the skin: the band is thin beside it and stands only just off it', () => {
    expect(BAND.tube).toBeLessThan(R / 20);
    expect(BAND.off).toBeLessThan(BAND.tube);
    expect(BAND.lamp).toBeLessThan(BAND.tube);
  });
});
