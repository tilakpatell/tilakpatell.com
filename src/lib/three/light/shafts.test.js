import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { SHAFTS, SHAFTS_FRAG, ShaftsPass, frameFade, rimAt, seenOf, shaftAt, shaftSize, tapsAt, throughAt } from './shafts';

describe('the reads a pixel makes', () => {
  it('none on low, more the finer the detail, never past the loop’s bound', () => {
    expect(tapsAt('low')).toBe(0);
    expect(tapsAt('mid')).toBeGreaterThan(0);
    expect(tapsAt('high')).toBeGreaterThan(tapsAt('mid'));
    expect(tapsAt('ultra')).toBeGreaterThan(tapsAt('high'));
    for (const d of ['low', 'mid', 'high', 'ultra']) expect(tapsAt(d)).toBeLessThanOrEqual(SHAFTS.most);
    expect(tapsAt('nothing')).toBe(0);
  });
  it('fewer at the pace’s first step, none from its second', () => {
    expect(tapsAt('high', 1)).toBeLessThan(tapsAt('high', 0));
    expect(tapsAt('high', 1)).toBeGreaterThan(0);
    expect(tapsAt('high', 2)).toBe(0);
    expect(tapsAt('ultra', 4)).toBe(0);
  });
});

describe('the star’s own disc', () => {
  it('takes nothing but toward its limb, and all of it from the limb out', () => {
    expect(rimAt(0)).toBe(0);
    expect(rimAt(SHAFTS.rim)).toBe(0);
    expect(rimAt(1)).toBe(1);
    expect(rimAt(3)).toBe(1);
    let last = 0;
    for (let r = 0; r <= 1.2; r += 0.01) {
      const k = rimAt(r);
      expect(k).toBeGreaterThanOrEqual(last);
      expect(k).toBeLessThanOrEqual(1);
      last = k;
    }
  });
});

describe('how much of the star a pixel’s reads see', () => {
  it('is all of it with every read on the seen disc, none with none, and none with no reads', () => {
    expect(seenOf([1, 1, 1, 1])).toBe(1);
    expect(seenOf([0, 0, 0, 0])).toBe(0);
    expect(seenOf([])).toBe(0);
  });
  it('is a share whatever is read', () => {
    for (let seed = 1; seed < 60; seed++) {
      const reads = Array.from({ length: 20 }, (_, i) => ((seed * (i + 3) * 7919) % 5 < 2 ? 0 : 1));
      const c = seenOf(reads);
      expect(c).toBeGreaterThanOrEqual(0);
      expect(c).toBeLessThanOrEqual(1);
    }
  });
  it('is darker right behind a thing than far behind it', () => {
    const behind = seenOf([0, 0, 1, 1, 1, 1, 1, 1, 1, 1]);
    const farBehind = seenOf([1, 1, 1, 1, 1, 1, 1, 1, 0, 0]);
    expect(behind).toBeLessThan(farBehind);
  });
  it('never rises when one more read is blocked', () => {
    const reads = [1, 1, 1, 1, 1, 1];
    let last = seenOf(reads);
    for (let i = 0; i < reads.length; i++) {
      reads[i] = 0;
      const c = seenOf(reads);
      expect(c).toBeLessThan(last);
      last = c;
    }
  });
});

describe('the dust looked through', () => {
  it('is none at the eye, nearly all far off, and only grows', () => {
    expect(throughAt(0)).toBe(0);
    expect(throughAt(-3)).toBe(0);
    expect(throughAt(SHAFTS.depth * 6)).toBeGreaterThan(0.99);
    let last = 0;
    for (let d = 0; d < 2000; d += 7) {
      const t = throughAt(d);
      expect(t).toBeGreaterThanOrEqual(last);
      expect(t).toBeLessThan(1);
      last = t;
    }
  });
  it('leaves a hull at arm’s length almost clean', () => {
    expect(throughAt(2)).toBeLessThan(0.05);
  });
});

describe('the star leaving the frame', () => {
  it('is whole while its rim is on the frame', () => {
    expect(frameFade([0, 0], 0.2)).toBe(1);
    expect(frameFade([0.99, -0.4], 0.01)).toBe(1);
    expect(frameFade([1.15, 0], 0.2)).toBe(1); // (its middle off, its rim still on)
  });
  it('is gone once the rim is `off` past the edge, and only falls on the way out', () => {
    expect(frameFade([1 + 0.2 + SHAFTS.off, 0], 0.2)).toBe(0);
    expect(frameFade([0, -3], 0.1)).toBe(0);
    let last = 1;
    for (let x = 0; x < 3; x += 0.02) {
      const f = frameFade([x, 0.1], 0.15);
      expect(f).toBeLessThanOrEqual(last + 1e-12);
      expect(f).toBeGreaterThanOrEqual(0);
      last = f;
    }
  });
});

describe('a pixel’s shaft', () => {
  const reads = Array.from({ length: 12 }, () => 1);
  it('is never more than the dust looked through, and nothing where no read sees the star', () => {
    expect(shaftAt({ reads, d: 1e6 })).toBeCloseTo(1, 6);
    expect(shaftAt({ reads, d: 40 })).toBeCloseTo(throughAt(40), 12);
    expect(shaftAt({ reads: reads.map(() => 0), d: 1e6 })).toBe(0);
    expect(shaftAt({ reads, d: 0 })).toBe(0);
    for (let seed = 1; seed < 40; seed++) {
      const some = reads.map((_, i) => ((seed * (i + 5) * 104729) % 7 < 3 ? 0 : 1));
      const d = seed * 9;
      expect(shaftAt({ reads: some, d })).toBeGreaterThanOrEqual(0);
      expect(shaftAt({ reads: some, d })).toBeLessThanOrEqual(throughAt(d));
    }
  });
  it('is whole on the sky beside the star, and none on the middle of the star’s own disc', () => {
    expect(shaftAt({ reads, sky: true, r: 1.5 })).toBe(1);
    expect(shaftAt({ reads, sky: true, r: 0.3 })).toBe(0);
    expect(shaftAt({ reads, sky: true, r: 0.95 })).toBeGreaterThan(0);
    expect(shaftAt({ reads, sky: true, r: 0.95 })).toBeLessThan(1);
  });
});

describe('the picture’s size', () => {
  it('is a quarter of the frame, its long side capped, never tiny', () => {
    expect(shaftSize(1280, 720)).toEqual([320, 180]);
    const [w, h] = shaftSize(3840, 2160);
    expect(w).toBe(SHAFTS.cap);
    expect(h).toBe(270);
    expect(shaftSize(100, 60)).toEqual([SHAFTS.least, SHAFTS.least]);
  });
});

describe('the pass', () => {
  const camera = new THREE.PerspectiveCamera(50, 16 / 9, 0.08, 45000);
  it('is off until it is aimed, and off again with no star or no reads', () => {
    const pass = new ShaftsPass();
    expect(pass.enabled).toBe(false);
    expect(pass.needsSwap).toBe(false);
    expect(pass.aim({ camera, ndc: [0.5, -0.5], size: 0.2, dist: 400, radius: 110, taps: 20 })).toBe(true);
    expect(pass.enabled).toBe(true);
    expect(pass.aim(null)).toBe(false);
    expect(pass.enabled).toBe(false);
    pass.aim({ camera, ndc: [0, 0], size: 0.2, dist: 400, radius: 110, taps: 0 });
    expect(pass.enabled).toBe(false);
    pass.dispose();
  });
  it('reads the star in the frame’s own terms', () => {
    const pass = new ShaftsPass();
    pass.aim({ camera, ndc: [0.5, -0.5], size: 0.2, dist: 400, radius: 110, taps: 99 });
    const u = pass.uniforms;
    expect(u.uSun.value.toArray()).toEqual([0.75, 0.25]);
    expect(u.uSunR.value).toBeCloseTo(0.1, 6);
    expect(u.uSunDepth.value).toBeCloseTo(400 - 110 * SHAFTS.clearance, 6);
    expect(u.uTaps.value).toBe(SHAFTS.most);
    expect(u.uNearCut.value).toBeCloseTo(0.08 * SHAFTS.nearCut, 6);
    // (a star past what the camera draws is read against the far plane)
    pass.aim({ camera, ndc: [0, 0], size: 0.01, dist: 9e5, radius: 110, taps: 12 });
    expect(u.uSunDepth.value).toBeLessThan(camera.far);
    pass.dispose();
  });
  it('sizes its picture for the frame, one channel in half floats', () => {
    const pass = new ShaftsPass();
    pass.setSize(1920, 1080);
    expect([pass.target.width, pass.target.height]).toEqual([480, 270]);
    expect(pass.texture.format).toBe(THREE.RedFormat);
    expect(pass.texture.type).toBe(THREE.HalfFloatType);
    pass.dispose();
  });
  it('marches by a uniform count under a fixed bound, so a pace step compiles nothing', () => {
    expect(SHAFTS_FRAG).toContain(`i < ${SHAFTS.most}`);
    expect(SHAFTS_FRAG).toContain('if (i >= uTaps) break;');
  });
});
