import { describe, expect, it } from 'vitest';
import { BAKE, LEVELS, STEPS_MOST, STREAKS, TUNNEL_VOLUME_GLSL, segmentOf, streakAt, streaksOf, volumeOf, volumeUniforms } from './tunnelVolume';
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

  it('lays the near walls’ streaks at every level: narrower on the lighter ones, never none', () => {
    for (const level of ['low', 'mid', 'high', 'ultra']) {
      const s = streaksOf(level);
      expect(s.w).toBeGreaterThanOrEqual(2048);
      expect(s.url).toBe(`/hyperspace/streaks-${s.w}.webp`);
      expect(s.meta).toBe('/hyperspace/streaks.json');
    }
    expect(streaksOf('ultra').w).toBe(8192);
    expect(streaksOf('low').w).toBeLessThan(streaksOf('ultra').w);
    expect(streaksOf('nonsense')).toEqual(streaksOf('mid'));
    // the map's period is a whole share of the solve's, so the two come on together
    expect(BAKE.period % STREAKS.period).toBe(0);
  });

  it('reads the streaks where the volume reads its gas: the same turn, the same travel, a quarter the period', () => {
    const look = { wind: 0.16, turn: 0.3, flow: 4.2 };
    const at = (ang, depth, time) => streakAt(ang, depth, time, look);
    // down the map as the cube goes down its period, four times as fast (6 radii to its 24)
    const [, v0] = at(0, 1, 0);
    const [, v1] = at(0, 1, 1);
    expect(v1 - v0).toBeCloseTo(((4.2 * 0.3) / STREAKS.period), 6);
    expect(v1 - v0).toBeCloseTo(((4.2 * 0.3) / BAKE.period) * (BAKE.period / STREAKS.period), 6);
    // laid REPEAT times round: a whole turn is that many maps
    expect(at(2 * Math.PI, 1, 0)[0] - at(0, 1, 0)[0]).toBeCloseTo(STREAKS.repeat, 6);
    // the helix: deeper is further round, as the cube's
    expect(at(0, 2, 0)[0]).toBeGreaterThan(at(0, 1, 0)[0]);
    // one frame's travel at the flow is the exposure baked into the map (~4.5 rows of 1024)
    const rows = (v1 - v0) * (1 / 60) * 1024;
    expect(rows).toBeGreaterThan(3);
    expect(rows).toBeLessThan(6);
  });

  it('binds no streaks till they come: the walls draw from the cube alone meanwhile', () => {
    const u = volumeUniforms();
    expect(u.uStreakOn.value).toBe(0);
    expect(u.uStreak.value.image.width).toBe(1);
    expect(TUNNEL_VOLUME_GLSL).toMatch(/uStreakOn > 0\.5/);
    // a mip level chosen from the unwrapped angle's slope, so atan's seam draws no line
    expect(TUNNEL_VOLUME_GLSL).toContain('textureGrad(uStreak');
  });

  it('is part of the tunnel’s one program (no second program to link at a jump)', () => {
    expect(TUNNEL_FRAG).toContain(TUNNEL_VOLUME_GLSL);
    expect(TUNNEL_FRAG).toMatch(/if \(uVolOn > 0\.5\)/);
    const u = tunnelUniforms(TUNNEL_LOOK, { x: 1, y: 1 });
    for (const name of ['uVol', 'uVolOn', 'uVolSize', 'uVolSteps', 'uVolTop', 'uVolShell']) expect(u[name]).toBeTruthy();
    expect(TUNNEL_VOLUME_GLSL).toContain(`i < ${STEPS_MOST}`);
  });
});
