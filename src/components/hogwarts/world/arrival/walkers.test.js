import { describe, expect, it } from 'vitest';
import { GAP, walkOn } from './walkers';

const platform = (n = 22) => Array.from({ length: n }, (_, i) => ({ x: -40 + i * 2.6 + (i % 3) * 0.5, v: 1 + (i % 5) * 0.05 }));

describe('the first-years up the platform', () => {
  it('never leave the picture while the line holds: they stand at it, one behind another', () => {
    const ws = walkOn(platform(), 0, 15);
    let was = ws.map((w) => w.x);
    for (let t = 0; t < 28; t += 1 / 60) {
      walkOn(ws, 1 / 60, 15);
      ws.forEach((w, i) => {
        // (forward only, never a jump)
        expect(w.x - was[i]).toBeGreaterThanOrEqual(-1e-9);
        expect(w.x - was[i]).toBeLessThan(0.05);
        expect(w.x).toBeLessThanOrEqual(15 + 1e-9);
      });
      was = ws.map((w) => w.x);
    }
    const stood = ws.filter((w) => w.stood).sort((a, b) => b.x - a.x);
    expect(stood.length).toBeGreaterThan(5);
    expect(stood[0].x).toBeCloseTo(15);
    for (let i = 1; i < stood.length; i++) expect(stood[i - 1].x - stood[i].x).toBeGreaterThanOrEqual(GAP - 1e-9);
  });

  it('sends whoever is past a line moved back down the platform, and walks on when it moves up again', () => {
    const ws = [{ x: 14, v: 1 }, { x: 5, v: 1 }];
    walkOn(ws, 0.1, 10.5);
    expect(ws[0].x).toBeLessThan(-30);
    expect(ws[1].x).toBeCloseTo(5.1);
    const stood = [{ x: 10.5, v: 1, stood: true }];
    walkOn(stood, 0.1, 15);
    expect(stood[0].stood).toBe(false);
    expect(stood[0].x).toBeCloseTo(10.6);
  });

  it('walks the stair’s climbers up along z to the top and stands them there, the lead never falling back', () => {
    const cs = Array.from({ length: 9 }, (_, i) => ({ z: i * 1.6, x: 0, v: 0.9 }));
    let lead = Math.max(...cs.map((c) => c.z));
    for (let t = 0; t < 20; t += 1 / 30) {
      walkOn(cs, 1 / 30, 14, { key: 'z' });
      const now = Math.max(...cs.map((c) => c.z));
      expect(now).toBeGreaterThanOrEqual(lead - 1e-9);
      lead = now;
    }
    expect(lead).toBeCloseTo(14);
    expect(cs.every((c) => c.x === 0)).toBe(true);
  });
});
