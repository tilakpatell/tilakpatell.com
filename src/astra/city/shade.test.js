import { describe, expect, it } from 'vitest';
import { cityWalkGLSL } from './glsl.js';
import { wallView } from './lights.js';
import { AIR, SKY, cityShadeGLSL, exposureOf } from './shade.js';

describe('what a canyon’s wall sees', () => {
  it('splits the view into sky, ground and facing wall that sum to one, each in [0, 1]', () => {
    for (const [z, H, W] of [[0, 0, 15], [3, 24, 15], [20, 24, 15], [80, 24, 15], [5, 300, 18], [400, 110, 30]]) {
      const v = wallView(z, H, W);
      expect(v.sky + v.ground + v.wall).toBeCloseTo(1, 12);
      for (const share of [v.sky, v.ground, v.wall]) { expect(share).toBeGreaterThanOrEqual(0); expect(share).toBeLessThanOrEqual(1); }
    }
  });
  it('sees more sky the higher it is, and no facing wall on open ground', () => {
    let last = -1;
    for (let z = 0; z <= 200; z += 5) { const { sky } = wallView(z, 60, 16); expect(sky).toBeGreaterThan(last); last = sky; }
    expect(wallView(12, 0, 15).wall).toBeCloseTo(0, 12);
    // At the foot of a deep canyon, about half the view is the facing wall and little is sky.
    const foot = wallView(0, 120, 15);
    expect(foot.wall).toBeGreaterThan(0.45);
    expect(foot.sky).toBeLessThan(0.01);
  });
  it('is what the shader writes', () => {
    expect(cityShadeGLSL(1)).toMatch(/vec3 csWallView\(float z, float H, float W\)/);
  });
});

describe('the city’s light', () => {
  it('exposes a day frame near one and a night frame some eleven stops up, rising as the sun sinks', () => {
    expect(exposureOf(0.6)).toBeCloseTo(1.15, 6);
    expect(exposureOf(-0.6)).toBeCloseTo(2400, 6);
    expect(Math.log2(exposureOf(-0.6) / exposureOf(0.6))).toBeGreaterThan(10.5);
    let last = 0;
    for (let s = 1; s >= -1; s -= 0.02) { const e = exposureOf(s); expect(e).toBeGreaterThanOrEqual(last); last = e; }
  });
  it('holds the air and the sky to physical sizes', () => {
    // An urban haze of about 25 km visibility (Koschmieder: 3.9 / extinction), a gas bluer than it is red.
    expect(3.9 / AIR.haze / 1000).toBeGreaterThan(15);
    expect(3.9 / AIR.haze / 1000).toBeLessThan(40);
    expect(AIR.rayleigh[2]).toBeGreaterThan(AIR.rayleigh[0]);
    expect(SKY.gas[2] / SKY.gas[0]).toBeGreaterThan(4);
  });
  it('declares what it reads of the walk, and nothing the walk lacks', () => {
    const walk = cityWalkGLSL(3), shade = cityShadeGLSL(3);
    for (const name of ['ctNear', 'ctRect', 'ctSpan', 'uCtLook', 'uCtTurn', 'ctMix']) expect(walk).toContain(name);
    for (const name of ['csShade', 'csFacade', 'csRoom', 'csGround', 'csMirror', 'csAir', 'csSky']) expect(shade).toContain(`${name}(`);
    expect(shade).toContain('const float CS_MEDIAN[');
  });
});
