import { describe, expect, it } from 'vitest';
import { carve, lineDistance, smoothstep } from './carve';

const flat = (n, step, f) => {
  const half = ((n - 1) * step) / 2;
  const heights = new Float32Array(n * n);
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) heights[j * n + i] = f(i * step - half, j * step - half);
  return { n, step, half, heights };
};
const at = (g, x, z) => g.heights[Math.round((z + g.half) / g.step) * g.n + Math.round((x + g.half) / g.step)];
const slope = (x) => 0.2 * x;

describe('the carving', () => {
  it('has a smoothstep and a distance to a line', () => {
    expect(smoothstep(0, 1, -1)).toBe(0);
    expect(smoothstep(0, 1, 0.5)).toBe(0.5);
    expect(smoothstep(0, 1, 2)).toBe(1);
    expect(lineDistance(5, 3, [[0, 0], [10, 0]]).d).toBeCloseTo(3);
    expect(lineDistance(-4, 3, [[0, 0], [10, 0]]).d).toBeCloseTo(5);
    expect(lineDistance(5, 3, [[0, 0], [10, 0]]).t).toBeCloseTo(0.5);
  });

  it('levels a plaza inside its radius and leaves the ground past its edge', () => {
    const g = flat(41, 10, slope);
    const out = carve(g, { plazas: [{ shape: 'disc', centre: [0, 0], radius: 60, level: 3, edge: 40 }] });
    for (const [x, z] of [[0, 0], [50, 0], [-40, 30]]) expect(at(out, x, z)).toBeCloseTo(3, 5);
    expect(at(out, 120, 0)).toBeCloseTo(slope(120), 5);
    expect(at(out, 80, 0)).toBeGreaterThan(3);
    expect(at(out, 80, 0)).toBeLessThan(slope(80));
    expect(at(g, 0, 0)).toBe(slope(0));
  });

  it('levels a box plaza too', () => {
    const g = flat(41, 10, slope);
    const out = carve(g, { plazas: [{ shape: 'box', centre: [0, 0], half: [80, 20], level: -1, edge: 20 }] });
    expect(at(out, 70, 10)).toBeCloseTo(-1, 5);
    expect(at(out, 70, 60)).toBeCloseTo(slope(70), 5);
  });

  it('runs a path smoothly along its line, with no step across it', () => {
    const bumpy = (x, z) => 8 * Math.sin(x / 7) + 0.1 * z;
    const g = flat(61, 5, bumpy);
    const out = carve(g, { paths: [{ points: [[-140, 0], [140, 0]], width: 10 }] });
    let worst = 0;
    for (let x = -120; x < 120; x += 5) worst = Math.max(worst, Math.abs(at(out, x + 5, 0) - at(out, x, 0)));
    expect(worst).toBeLessThan(1);
    expect(at(out, 0, 100)).toBeCloseTo(bumpy(0, 100), 5);
  });

  it('lets a plaza stand where a path runs into it', () => {
    const g = flat(41, 10, slope);
    const out = carve(g, { plazas: [{ shape: 'disc', centre: [0, 0], radius: 50, level: 7, edge: 20 }], paths: [{ points: [[0, 0], [190, 0]], width: 8 }] });
    expect(at(out, 0, 0)).toBeCloseTo(7, 5);
    expect(at(out, 40, 0)).toBeCloseTo(7, 5);
  });

  it('cuts water below its banks', () => {
    const g = flat(41, 10, () => 4);
    const out = carve(g, {
      water: [
        { shape: 'disc', centre: [-100, -100], radius: 30, depth: 3 },
        { shape: 'line', points: [[0, -200], [0, 200]], width: 20, depth: 2 },
      ],
    });
    expect(at(out, -100, -100)).toBeCloseTo(1, 5);
    expect(at(out, 0, 50)).toBeCloseTo(2, 5);
    expect(at(out, 100, 100)).toBeCloseTo(4, 5);
  });
});
