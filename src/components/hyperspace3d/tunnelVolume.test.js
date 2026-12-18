import { describe, expect, it } from 'vitest';
import { BAKE, DETAIL, LEVELS, STEPS_MOST, TUNNEL_VOLUME_GLSL, detailRound, loadTunnelVolume, segmentOf, volumeOf, volumeUniforms } from './tunnelVolume';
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
    const center = (row) => (row + 0.5) / (4 * n);
    expect(segmentOf(center(0), 4, n)).toMatchObject({ seg: 0, y: 0, next: 0, after: 1 });
    expect(segmentOf(0.25 + center(0), 4, n)).toMatchObject({ seg: 1, y: 0, next: 0 });
    expect(segmentOf(0, 4, n)).toMatchObject({ seg: 3, y: n - 0.5, next: 0.5, after: 0 });
    expect(segmentOf(0.999, 4, n).seg).toBe(3);
    expect(segmentOf(0.999, 4, n).after).toBe(0); // the period's end runs into its start
    expect(segmentOf(1.1, 4, n).seg).toBe(segmentOf(0.1, 4, n).seg);
    expect(segmentOf(1.1, 4, n).y).toBeCloseTo(segmentOf(0.1, 4, n).y, 9);
    expect(segmentOf(-0.1, 4, n).seg).toBe(3);
  });

  it('mixes a segment’s last row into the next one’s first cleanly across the 1-voxel boundary', () => {
    const n = 256;
    const at = (row) => segmentOf((row + 0.5) / (4 * n), 4, n); // voxel coordinate in segment 0
    expect(at(100).next).toBe(0);
    expect(at(n - 1).next).toBeCloseTo(0, 6);
    expect(at(n - 0.5).next).toBeCloseTo(0.5, 6);
    expect(at(n - 0.25).next).toBeCloseTo(0.75, 6);
    // continuous across the join: just past it, segment 1's first voxel centre, unmixed
    expect(at(n).seg).toBe(1);
    expect(at(n).y).toBeCloseTo(0, 6);
    expect(at(n).next).toBe(0);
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

describe('the near walls’ detail block', () => {
  it('lays whole blocks round the wall, so the angle’s wrap meets itself', () => {
    const k = detailRound();
    expect(Number.isInteger(k)).toBe(true);
    expect(Math.abs(k * DETAIL.block - 2 * Math.PI * ((BAKE.rhoIn + BAKE.rhoOut) / 2))).toBeLessThanOrEqual(DETAIL.block / 2 + 1e-9);
    expect(volumeUniforms().uDetailMap.value.x).toBe(k);
  });
  it('is read near the camera only, at two sizes, its mips from the unwrapped angle, and skips empty voxels and segment blends unless needed', () => {
    expect(volumeUniforms().uDetailOn.value).toBe(0);
    expect(TUNNEL_VOLUME_GLSL).toMatch(/smoothstep\(0\.18, 0\.85, rr\)/);
    expect(TUNNEL_VOLUME_GLSL).toContain('if (near > 0.01 && s.r > 0.06)');
    expect(TUNNEL_VOLUME_GLSL).toContain('if (next > 0.001)');
    expect(TUNNEL_VOLUME_GLSL).toContain('textureGrad(uDetail');
    expect(TUNNEL_VOLUME_GLSL).toContain('dAng -= TAU * floor(dAng / TAU + 0.5)');
    expect(DETAIL.wide).toBeGreaterThan(2);
  });
  it('fetches nothing for it when not ready, and binds it when ready and published', async () => {
    const asked = [];
    const load = (href, size) => {
      asked.push(href);
      return { promise: Promise.resolve({ dispose() {}, needsUpdate: false, size }), cancel() {} };
    };
    const json = async (href) => (href.includes('detail') ? { mean: 0.5 } : { densityMax: 1, lightMax: 1 });
    const u = volumeUniforms();
    await loadTunnelVolume(u, { level: 'low', load, json, url: (x) => x, detail: { ...DETAIL, ready: false } }).done;
    expect(asked.some((h) => h.includes('detail'))).toBe(false);
    expect(DETAIL.ready).toBe(true);
    const v = volumeUniforms();
    await loadTunnelVolume(v, { level: 'low', load, json, url: (x) => x }).done;
    expect(v.uDetailOn.value).toBe(1);
    expect(v.uDetailMap.value.z).toBeCloseTo(2, 6);
  });
});
