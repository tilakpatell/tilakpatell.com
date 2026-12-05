import { describe, expect, it } from 'vitest';
import { SECTOR } from '../../../lib/space/address';
import { STAR_CELL, STAR_LOOK, starCatalogue, starFrame, starSeen } from './stars';

const N = 4000;
const cat = starCatalogue(N);
const HOME = { core: [-0.94, 0, 0.35], near: 0.46, side: 0, inside: 0 };
const seen = (i, at, v = HOME) => starSeen(cat, i, starFrame(at), v);
const angle = (a, b) => Math.acos(Math.min(1, a[0] * b[0] + a[1] * b[1] + a[2] * b[2]));

describe('the stars of a place', () => {
  it('are the same catalogue every time, on every machine', () => {
    const again = starCatalogue(N);
    expect(Array.from(again.at)).toEqual(Array.from(cat.at));
    expect(Array.from(again.look)).toEqual(Array.from(cat.look));
    expect(cat.at.length).toBe(N * 3);
    expect(cat.look.length).toBe(N * 4);
    expect(cat.kind.length).toBe(N * 2);
    for (const v of cat.at) expect(v >= 0 && v < 1).toBe(true);
  });

  it('keeps the first stars it made when more are asked for (a tier up is the same sky, fuller)', () => {
    const more = starCatalogue(N * 2);
    expect(Array.from(more.at.subarray(0, N * 3))).toEqual(Array.from(cat.at));
  });

  it('has a spread of colour: most near white, some blue, some gold, a few deep orange', () => {
    let blue = 0;
    let warm = 0;
    let deep = 0;
    for (let i = 0; i < N; i++) {
      const [r, g, b] = cat.look.subarray(i * 4, i * 4 + 3);
      expect(Math.max(r, g, b)).toBeCloseTo(1, 5);
      if (b > r + 0.08) blue++;
      if (r > b + 0.12) warm++;
      if (r > b + 0.4) deep++;
    }
    expect(blue / N).toBeGreaterThan(0.12);
    expect(blue / N).toBeLessThan(0.45);
    expect(warm / N).toBeGreaterThan(0.15);
    expect(warm / N).toBeLessThan(0.5);
    expect(deep / N).toBeGreaterThan(0.02);
    expect(deep / N).toBeLessThan(0.15);
  });

  it('has a spread of brightness: most faint, a few bright, as a sky is', () => {
    const b = [];
    for (let i = 0; i < N; i++) b.push(seen(i, [0, 0, 0]).bright);
    const lit = b.filter((v) => v > 0);
    expect(lit.length).toBeGreaterThan(N * 0.45);
    const over = (x) => lit.filter((v) => v > x).length / lit.length;
    // (each doubling of light has about half the stars the one under it has)
    expect(over(0.5)).toBeLessThan(0.5);
    expect(over(0.8)).toBeLessThan(0.2);
    expect(over(0.8)).toBeGreaterThan(0.05);
    expect(over(1.1)).toBeLessThan(0.06);
    expect(over(1.1)).toBeGreaterThan(0.005);
    // (the biggest are the few with a halo: STAR_LOOK.big)
    const big = [];
    for (let i = 0; i < N; i++) big.push(seen(i, [0, 0, 0]).size);
    expect(big.filter((s) => s > STAR_LOOK.big[0]).length / N).toBeLessThan(0.12);
    expect(big.filter((s) => s > STAR_LOOK.big[0]).length).toBeGreaterThan(3);
  });

  it('lie thickest along the band', () => {
    let low = 0;
    let lit = 0;
    for (let i = 0; i < N; i++) {
      const s = seen(i, [0, 0, 0]);
      if (s.bright <= 0) continue;
      lit++;
      if (Math.abs(s.dir[1]) < 0.2) low++;
    }
    // (a fifth of the sphere lies within 0.2 of the level: far more than a fifth of the stars do)
    expect(low / lit).toBeGreaterThan(0.4);
  });

  it('are another sky a long way off, and nearly the same sky a little way off', () => {
    let near = 0;
    let far = 0;
    let lit = 0;
    for (let i = 0; i < N; i++) {
      const a = seen(i, [0, 0, 0]);
      if (a.bright < 0.3) continue;
      lit++;
      near += angle(a.dir, seen(i, [900, 0, 0]).dir);
      const b = seen(i, [24 * SECTOR, 0, 10 * SECTOR]);
      if (b.bright < 0.05 || angle(a.dir, b.dir) > 0.5) far++;
    }
    // (a second at super speed: no star you can see moves a pixel's worth, two thousandths of a radian)
    expect(near / lit).toBeLessThan(0.002);
    // (a couple of dozen sectors on, most of the stars you knew are gone or elsewhere)
    expect(far / lit).toBeGreaterThan(0.7);
  });

  it('never blinks: a star is out before it wraps to the cell’s other side', () => {
    // (flown the whole way across a cell in small steps: no star's light jumps)
    const step = STAR_CELL / 400;
    for (let i = 0; i < 60; i++) {
      let was = seen(i, [0, 0, 0]);
      for (let k = 1; k <= 400; k++) {
        const now = seen(i, [k * step, 0, 0]);
        expect(Math.abs(now.bright - was.bright)).toBeLessThan(0.12);
        if (now.bright > 0.02 && was.bright > 0.02) expect(angle(now.dir, was.dir)).toBeLessThan(0.35);
        was = now;
      }
    }
  });

  it('keeps its numbers small wherever the ship is', () => {
    const f = starFrame([1e9 + 12345.5, -3e8, 7e9]);
    for (const v of f.cam) expect(v >= 0 && v < 1).toBe(true);
    for (const v of f.cell) expect(Number.isInteger(v)).toBe(true);
    expect(f.cam[0]).toBeCloseTo((((1e9 + 12345.5) / STAR_CELL) % 1), 9);
    expect(starFrame([NaN, 0, 0])).toEqual(starFrame([0, 0, 0]));
  });

  it('is thicker and warmer toward the heart, and thin on the empty side at the rim', () => {
    const toward = { core: [1, 0, 0], near: 0.9, side: 0, inside: 0 };
    const rim = { core: [1, 0, 0], near: 0.05, side: 0.9, inside: 0 };
    let heart = 0;
    let plain = 0;
    let front = 0;
    let back = 0;
    for (let i = 0; i < N; i++) {
      const s = starSeen(cat, i, starFrame([0, 0, 0]), toward);
      const p = starSeen(cat, i, starFrame([0, 0, 0]), { ...toward, near: 0 });
      if (s.dir[0] > 0.6) {
        heart += s.bright;
        plain += p.bright;
      }
      const r = starSeen(cat, i, starFrame([0, 0, 0]), rim);
      if (r.dir[0] > 0.5) front += r.bright;
      if (r.dir[0] < -0.5) back += r.bright;
    }
    expect(heart).toBeGreaterThan(plain * 1.1);
    expect(back).toBeLessThan(front * 0.6);
    // (and at the heart itself the way to it means nothing: its light is all round)
    const inside = { core: [1, 0, 0], near: 1, side: 0, inside: 1 };
    let a = 0;
    let b = 0;
    for (let i = 0; i < N; i++) {
      const s = starSeen(cat, i, starFrame([0, 0, 0]), inside);
      if (s.dir[0] > 0.5) a += s.bright;
      if (s.dir[0] < -0.5) b += s.bright;
    }
    expect(Math.abs(a - b) / (a + b)).toBeLessThan(0.2);
  });
});
