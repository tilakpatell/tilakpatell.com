import { describe, expect, it } from 'vitest';
import { ASTRA, astraStrong, astraUltra, siteUltra, strongCard, ultra4kRatio, ultraRatio } from './resolution';

const drawn = (w, h, r) => [Math.floor(w * r), Math.floor(h * r)];
const RTX5090 = 'ANGLE (NVIDIA, NVIDIA GeForce RTX 5090 (0x00002B85) Direct3D11 vs_5_0 ps_5_0, D3D11)';
const M3 = 'ANGLE (Apple, ANGLE Metal Renderer: Apple M3 Max, Unspecified Version)';

describe('Astra’s Ultra', () => {
  it('holds Astra’s own numbers', () => {
    expect(ASTRA).toMatchObject({ side: 4096, least: 1.8, over: 1.25, long: 3840 });
  });
  it('draws 3456 × 1944 on a 1920 × 1080 window, as the audit recomputed', () => {
    expect(astraUltra(1920, 1080, 1)).toBe(1.8);
    expect(drawn(1920, 1080, astraUltra(1920, 1080, 1))).toEqual([3456, 1944]);
  });
  it('is a quarter over a Retina screen’s own pixels, and never past 4096 a side', () => {
    expect(astraUltra(1512, 982, 2)).toBe(2.5);
    expect(astraUltra(2560, 1440, 1)).toBe(1.6);
    expect(drawn(2560, 1440, astraUltra(2560, 1440, 1))).toEqual([4096, 2304]);
    expect(astraUltra(3840, 2160, 1) * 3840).toBeCloseTo(4096, 6);
    expect(astraUltra(1080, 1920, 1) * 1920).toBeLessThanOrEqual(4096);
  });
  it('fits a 4K long edge to landscape and portrait screens without stretching the world', () => {
    for (const [w, h, target] of [[1920, 1080, [3840, 2160]], [1280, 720, [3840, 2160]], [1024, 768, [3840, 2880]], [768, 1024, [2880, 3840]]]) {
      expect(drawn(w, h, ultra4kRatio({ w, h }))).toEqual(target);
    }
    expect(ultra4kRatio({ w: 1, h: 1 })).toBe(0);
    expect(ultra4kRatio(null)).toBe(0);
  });
  it('draws 3840 on the long edge for the cards Astra names', () => {
    expect(strongCard(RTX5090)).toBe(true);
    expect(strongCard('NVIDIA GeForce RTX 4090')).toBe(true);
    expect(strongCard('NVIDIA RTX 6000 Ada Generation')).toBe(true);
    expect(strongCard('NVIDIA GeForce RTX 4080')).toBe(false);
    expect(strongCard(M3)).toBe(false);
    expect(strongCard(null)).toBe(false);
    expect(drawn(1920, 1080, astraStrong(1920, 1080))).toEqual([3840, 2160]);
  });
});

describe('Ultra’s ratio: Astra’s, or the site’s where that is more', () => {
  it('rises to Astra’s on a 1080p and a 1440p monitor', () => {
    expect(siteUltra(1)).toBe(1.5);
    expect(ultraRatio({ w: 1920, h: 1080, dpr: 1 })).toBe(1.8);
    expect(ultraRatio({ w: 2560, h: 1440, dpr: 1 })).toBe(1.6);
  });
  it('draws a true 3840 × 2160 on a 1080p monitor with an RTX 5090', () => {
    expect(drawn(1920, 1080, ultraRatio({ w: 1920, h: 1080, dpr: 1, renderer: RTX5090 }))).toEqual([3840, 2160]);
  });
  it('keeps the site’s own where it is more: a 4K monitor at 1× and a 5K Retina display', () => {
    expect(ultraRatio({ w: 3840, h: 2160, dpr: 1, renderer: RTX5090 })).toBe(1.5);
    expect(drawn(3840, 2160, ultraRatio({ w: 3840, h: 2160, dpr: 1 }))).toEqual([5760, 3240]);
    expect(ultraRatio({ w: 2560, h: 1440, dpr: 2, renderer: M3 })).toBe(2);
    expect(drawn(2560, 1440, 2)).toEqual([5120, 2880]);
  });
  it('supersamples a laptop’s Retina screen a quarter over, as Astra does', () => {
    expect(ultraRatio({ w: 1512, h: 982, dpr: 2, renderer: M3 })).toBe(2.5);
    expect(drawn(1512, 982, 2.5)).toEqual([3780, 2455]);
  });
  it('is never under the site’s row, whatever the window, and the row’s own with no window yet', () => {
    for (const [w, h, dpr] of [[800, 600, 1], [1280, 720, 1.5], [5120, 1440, 1], [7680, 4320, 1], [390, 844, 3]]) {
      expect(ultraRatio({ w, h, dpr })).toBeGreaterThanOrEqual(siteUltra(dpr));
    }
    expect(ultraRatio({ dpr: 1 })).toBe(1.5);
    expect(ultraRatio()).toBe(1.5);
  });
});
