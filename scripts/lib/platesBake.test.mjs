import { describe, expect, it } from 'vitest';
import { panelLayout, plateFields, seamDepth } from './platesBake.mjs';

describe('panelLayout', () => {
  it('covers the square once, every panel at least `min` a side', () => {
    const n = 256;
    const panels = panelLayout({ n, seed: 't', min: 16 });
    const cover = new Uint8Array(n * n);
    for (const p of panels) {
      expect(Math.min(p.w, p.h)).toBeGreaterThanOrEqual(16);
      for (let y = p.y; y < p.y + p.h; y++) for (let x = p.x; x < p.x + p.w; x++) cover[y * n + x]++;
    }
    expect(cover.every((c) => c === 1)).toBe(true);
  });
  it('is the same for the same seed, another for another', () => {
    expect(panelLayout({ n: 256, seed: 'a', min: 16 })).toEqual(panelLayout({ n: 256, seed: 'a', min: 16 }));
    expect(panelLayout({ n: 256, seed: 'a', min: 16 })).not.toEqual(panelLayout({ n: 256, seed: 'b', min: 16 }));
  });
});

describe('seamDepth', () => {
  it('is the seam’s floor at the edge, the panel’s face past the bevel, and falls between', () => {
    expect(seamDepth(0.5)).toBe(1);
    expect(seamDepth(10)).toBe(0);
    expect(seamDepth(2.2)).toBeGreaterThan(seamDepth(2.8));
  });
});

describe('plateFields', () => {
  const n = 1024; // (its texel sizes are given at 1,024: smaller, the seams are under a texel)
  const panels = panelLayout({ n, seed: 'f', min: 48 });
  const f = plateFields({ n, panels, seed: 'f' });
  it('darkens and shuts the seams: a seam texel is more occluded and darker than a panel’s middle', () => {
    const p = panels.find((q) => q.w >= 96 && q.h >= 96) ?? panels[0];
    const mid = (p.y + (p.h >> 1)) * n + p.x + (p.w >> 1);
    const edge = (p.y + (p.h >> 1)) * n + p.x;
    expect(f.ao[edge]).toBeLessThan(f.ao[mid]);
    expect(f.colour[edge * 3]).toBeLessThan(f.colour[mid * 3]);
  });
  it('gives unit normals, facing out, and every value in range', () => {
    let bad = 0;
    for (let i = 0; i < n * n; i++) {
      const l = Math.hypot(f.normal[i * 3], f.normal[i * 3 + 1], f.normal[i * 3 + 2]);
      if (Math.abs(l - 1) > 1e-4 || f.normal[i * 3 + 2] <= 0 || !(f.rough[i] > 0 && f.rough[i] <= 0.95) || !(f.ao[i] >= 0.25 && f.ao[i] <= 1)) bad++;
    }
    expect(bad).toBe(0);
  });
  it('tips the normal toward the panel above a seam below it (OpenGL: +y up the picture)', () => {
    const p = panels.find((q) => q.y + q.h < n && q.h >= 24);
    const x = p.x + (p.w >> 1);
    const above = (p.y + p.h - 3) * n + x; // (on the bevel down into the seam at the panel's foot)
    expect(f.normal[above * 3 + 1]).toBeLessThan(0);
  });
});
