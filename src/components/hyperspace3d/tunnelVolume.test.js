import { describe, expect, it } from 'vitest';
import { BAKE, LEVELS, STEPS_MOST, TUNNEL_VOLUME_GLSL, segmentOf, volumeOf, volumeUniforms } from './tunnelVolume';
import { TUNNEL_FRAG, TUNNEL_LOOK, tunnelUniforms } from './tunnel';

describe('the tunnel’s walls made ahead', () => {
  it('draws the same walls at every level: a smaller cube and fewer steps, never none', () => {
    for (const level of ['low', 'mid', 'high', 'ultra']) {
      const v = volumeOf(level);
      expect(v.size).toBeGreaterThanOrEqual(128);
      expect(v.steps).toBeGreaterThanOrEqual(8);
      expect(v.steps).toBeLessThanOrEqual(STEPS_MOST);
      expect(v.url).toBe(`/hyperspace/tunnel-${v.size}.webp`);
    }
    expect(volumeOf('ultra').steps).toBeGreaterThan(volumeOf('low').steps);
    expect(volumeOf('nonsense')).toEqual(volumeOf('mid'));
    // a cube's depth splits whole into its segments
    for (const { size } of Object.values(LEVELS)) expect(size % BAKE.segments).toBe(0);
  });

  it('reads down the period segment after segment, and wraps', () => {
    const n = 256;
    expect(segmentOf(0, 4, n)).toMatchObject({ seg: 0, y: 0, next: 0, after: 1 });
    expect(segmentOf(0.25, 4, n)).toMatchObject({ seg: 1, next: 0 });
    expect(segmentOf(0.999, 4, n).seg).toBe(3);
    expect(segmentOf(0.999, 4, n).after).toBe(0); // the period's end runs into its start
    expect(segmentOf(1.1, 4, n)).toEqual(segmentOf(0.1, 4, n));
    expect(segmentOf(-0.1, 4, n).seg).toBe(3);
  });

  it('mixes a segment’s last half-voxel into the next one’s first, and nowhere else', () => {
    const n = 256;
    const at = (row) => segmentOf((row / n) / 4, 4, n); // a row of segment 0
    expect(at(100).next).toBe(0);
    expect(at(n - 0.5).next).toBeCloseTo(0, 5);
    expect(at(n - 0.25).next).toBeCloseTo(0.25, 5);
    // continuous across the join: just past it, segment 1's first row, unmixed
    expect(segmentOf(0.25 + 1e-6, 4, n)).toMatchObject({ seg: 1, next: 0 });
  });

  it('binds a stand-in until the cube is here, so the noise walls draw and nothing waits', () => {
    const u = volumeUniforms();
    expect(u.uVolOn.value).toBe(0);
    expect(u.uVol.value.image.width).toBe(1);
    expect(u.uVolShell.value.toArray()).toEqual([BAKE.rhoIn, BAKE.rhoOut, BAKE.segments, BAKE.period]);
  });

  it('lays no streak map on the near walls: the owner, “I don’t like the white streaks”', () => {
    expect(Object.keys(volumeUniforms()).some((k) => /streak/i.test(k))).toBe(false);
    expect(TUNNEL_VOLUME_GLSL).not.toMatch(/streak/i);
  });

  it('is part of the tunnel’s one program (no second program to link at a jump)', () => {
    expect(TUNNEL_FRAG).toContain(TUNNEL_VOLUME_GLSL);
    expect(TUNNEL_FRAG).toMatch(/if \(uVolOn > 0\.5\)/);
    const u = tunnelUniforms(TUNNEL_LOOK, { x: 1, y: 1 });
    for (const name of ['uVol', 'uVolOn', 'uVolSize', 'uVolSteps', 'uVolTop', 'uVolShell']) expect(u[name]).toBeTruthy();
    expect(TUNNEL_VOLUME_GLSL).toContain(`i < ${STEPS_MOST}`);
  });
});
