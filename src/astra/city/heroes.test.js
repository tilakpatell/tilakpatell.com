import { describe, expect, it } from 'vitest';
import { cityHeroGLSL, heroBounds, heroCamera, heroSun } from './heroes.js';
import { matrixOf } from './kit.js';

const times = (m, [x, y, z]) => [0, 1, 2, 3].map((r) => m[r] * x + m[4 + r] * y + m[8 + r] * z + m[12 + r]);
const norm = (a) => { const l = Math.hypot(...a); return a.map((x) => x / l); };

describe('the kit drawn', () => {
  it('rasterises a point where the march casts the ray through it', () => {
    const eye = [3, -4, 120], look = 0.7, pitch = -0.2, tan = [0.6, 0.35];
    const fwd = [Math.cos(look) * Math.cos(pitch), Math.sin(look) * Math.cos(pitch), Math.sin(pitch)], right = [Math.sin(look), -Math.cos(look), 0];
    const up = [right[1] * fwd[2] - right[2] * fwd[1], right[2] * fwd[0] - right[0] * fwd[2], right[0] * fwd[1] - right[1] * fwd[0]];
    const cam = heroCamera(eye, fwd, right, up, tan);
    for (const [x, y] of [[0, 0], [0.5, -0.25], [-0.9, 0.8]]) {
      const d = norm([0, 1, 2].map((k) => fwd[k] + right[k] * x * tan[0] + up[k] * y * tan[1])), p = eye.map((e, k) => e + d[k] * 350);
      const v = times(cam.view, p), c = times(cam.proj, v.slice(0, 3));
      expect(c[0] / c[3]).toBeCloseTo(x, 9);
      expect(c[1] / c[3]).toBeCloseTo(y, 9);
    }
  });

  it('sees the kit from the sun: its middle in the middle, nearer the sun nearer in depth', () => {
    const sun = norm([0.4, 0.3, 0.6]), centre = [100, -50, 40], { matrix, metre } = heroSun(sun, centre, 300, 500);
    const at = (p) => { const c = times(matrix, p); return [c[0], c[1], c[2] * 0.5 + 0.5]; };
    expect(at(centre).map((x) => Math.round(x * 1e9) / 1e9)).toEqual([0, 0, 0.5]);
    const up = at(centre.map((x, k) => x + sun[k] * 10));
    expect(up[0]).toBeCloseTo(0, 9);
    expect(up[1]).toBeCloseTo(0, 9);
    expect(0.5 - up[2]).toBeCloseTo(10 * metre, 9);
  });

  it('bounds the heroes it is given', () => {
    const sizes = { a: { w: 20, d: 10, h: 30 } }, heroes = [{ model: 'a', scale: 1, matrix: matrixOf(0, 0, 0, 1) }, { model: 'a', scale: 1, matrix: matrixOf(100, 40, 0, 1) }];
    const box = heroBounds(heroes, sizes);
    expect(box.top).toBe(30);
    expect(box.centre[0]).toBeCloseTo(50, 9);
    expect(box.half).toBeGreaterThan(50);
  });

  it('defines every hook shade.js declares under CS_HEROES', () => {
    const glsl = cityHeroGLSL();
    for (const name of ['csHeroDist', 'csHeroShadow', 'csHeroAt', 'csHeroGlass']) expect(glsl).toMatch(new RegExp(`\\b${name}\\(`));
  });
});
