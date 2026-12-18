import { describe, expect, it } from 'vitest';
import { THAW, PERIOD, noiseAt, thawShare, thawGLSL } from './thaw.js';
import { groundGLSL } from './ground.js';

describe('the thaw’s noise, anchored to the ground', () => {
  it('is smooth: no step at any lattice line, so no patch has a square edge', () => {
    let worst = 0;
    for (let x = -20; x < 20; x += 0.013) {
      const p = [x, 3.7, -1.3 * x], q = [x + 0.001, 3.7, -1.3 * x];
      worst = Math.max(worst, Math.abs(noiseAt(q) - noiseAt(p)));
    }
    // a slope of at most about 1 a metre at the finest scale: a millimetre moves it at most a few thousandths
    expect(worst).toBeLessThan(0.004);
  });
  it('varies within every few metres, and is not one value over a block', () => {
    const v = [];
    for (let i = 0; i < 64; i += 1) v.push(noiseAt([0.1 + (i % 8) * 0.8, 0, 0.1 + Math.floor(i / 8) * 0.8]));
    expect(Math.max(...v) - Math.min(...v)).toBeGreaterThan(0.2);
  });
  it('stays in 0..1 with its middle near a half', () => {
    let sum = 0, n = 0;
    for (let i = 0; i < 4000; i += 1) {
      const v = noiseAt([i * 1.37 % 300, (i * 0.71) % 40, (i * 2.31) % 500]);
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThanOrEqual(1);
      sum += v; n += 1;
    }
    expect(Math.abs(sum / n - 0.5)).toBeLessThan(0.06);
  });
  it('repeats at the engine’s wrap, so the tile coordinate’s seam is not seen', () => {
    for (const p of [[1.3, 2.2, 7.9], [4095.5, 10, 0.25], [12, 4000.1, 3]]) {
      expect(noiseAt([p[0] + PERIOD, p[1], p[2]])).toBeCloseTo(noiseAt(p), 5);
      expect(noiseAt([p[0], p[1], p[2] + PERIOD])).toBeCloseTo(noiseAt(p), 5);
    }
  });
});

describe('where the snow thaws first', () => {
  const at = [10.3, 0, 22.9];
  it('a deep pack covers everything and none covers nothing', () => {
    for (const h of [0, 0.5, 1]) {
      expect(thawShare(1, at, h, 0, 0.01)).toBe(1);
      expect(thawShare(0, at, h, 0, 0.01)).toBe(0);
    }
  });
  it('opens round stones first: the higher the scan there, the less snow on it', () => {
    let last = Infinity;
    for (const h of [0, 0.25, 0.5, 0.75, 1]) {
      const s = thawShare(0.45, at, h, 0, 0.01);
      expect(s).toBeLessThanOrEqual(last + 1e-12);
      last = s;
    }
    expect(thawShare(0.45, at, 1, 0, 0.01)).toBeLessThan(thawShare(0.45, at, 0, 0, 0.01));
  });
  it('opens on bumps that face the sun before those that face away', () => {
    let toward = 0, away = 0;
    for (let i = 0; i < 400; i += 1) {
      const p = [i * 0.53, 0, i * 0.29];
      const a = thawShare(0.45, p, 0.5, 1, 0.01), b = thawShare(0.45, p, 0.5, -1, 0.01);
      expect(a).toBeLessThanOrEqual(b + 1e-12);
      toward += a; away += b;
    }
    expect(toward).toBeLessThan(0.8 * away);
  });
  it('holds more of a deeper pack, everywhere', () => {
    for (let i = 0; i < 200; i += 1) {
      const p = [i * 0.37, 0, i * 0.91], h = (i * 0.123) % 1;
      expect(thawShare(0.6, p, h, 0, 0.01)).toBeGreaterThanOrEqual(thawShare(0.4, p, h, 0, 0.01) - 1e-12);
    }
  });
  it('the bare patches’ edges run every way, not along the lattice', () => {
    // the edge’s direction where the snow is half there, over a field of a thinning pack
    const bins = new Array(36).fill(0), d = 0.05;
    let n = 0;
    for (let i = 0; i < 160; i += 1) for (let j = 0; j < 160; j += 1) {
      const x = i * 0.25, z = j * 0.25, s = thawShare(0.5, [x, 0, z], 0.5, 0, 0.05);
      if (s < 0.1 || s > 0.9) continue;
      const gx = thawShare(0.5, [x + d, 0, z], 0.5, 0, 0.05) - thawShare(0.5, [x - d, 0, z], 0.5, 0, 0.05);
      const gz = thawShare(0.5, [x, 0, z + d], 0.5, 0, 0.05) - thawShare(0.5, [x, 0, z - d], 0.5, 0, 0.05);
      if (Math.hypot(gx, gz) < 1e-6) continue;
      bins[Math.floor(((Math.atan2(gz, gx) + Math.PI) / (2 * Math.PI)) * 36) % 36] += 1; n += 1;
    }
    expect(n).toBeGreaterThan(500);
    // the four lattice directions (and their neighbours) hold about their share of the edges, no more
    const axes = [0, 9, 18, 27].reduce((s, k) => s + bins[k] + bins[(k + 35) % 36], 0) / n;
    expect(axes).toBeLessThan(0.36);
  });
  it('softens its edge to the pixel, so a far thaw is not a hard speckle', () => {
    const near = thawShare(0.5, at, 0.5, 0, 0.01), far = thawShare(0.5, at, 0.5, 0, 50);
    expect(Math.abs(far - 0.5)).toBeLessThanOrEqual(Math.abs(near - 0.5) + 1e-9);
  });
});

describe('the GLSL twin', () => {
  it('declares the noise and the share, with the same constants', () => {
    expect(thawGLSL).toContain('float twNoise(vec3 p)');
    expect(thawGLSL).toContain('float twThaw(float depth,vec3 tile,float scan,float sunward,float foot)');
    for (const k of ['stone', 'sunBump', 'deep', 'edge']) expect(thawGLSL).toContain(String(THAW[k]).replace(/^0\./, '0.'));
    expect(thawGLSL.replace(/\/\/.*$/gm, '')).not.toMatch(/\b(patch|sample|filter|input|output|common|partition|active|resource)\b/);
  });
});

describe('in the ground’s composite', () => {
  it('jitters the snow and the splat by the smooth noise, not a hash of 7 m cells (the square thaw holes)', () => {
    expect(groundGLSL).toContain('twNoiseAt(g.tile,g.footprint,');
    expect(groundGLSL).not.toMatch(/floor\(g\.tile\/7\.\)/);
    expect(groundGLSL.indexOf('float gnGradient(')).toBeLessThan(groundGLSL.indexOf('float twNoiseAt('));
  });
  it('thaws the snow’s joined share round the stones of the layer under it, after the height join', () => {
    const body = groundGLSL.slice(groundGLSL.indexOf('GroundOut groundSurface('));
    expect(body).toMatch(/float s2=twThaw\(s,g\.tile,cu\.a,/);
    expect(body.indexOf('j/=j.x+j.y+j.z;')).toBeLessThan(body.indexOf('twThaw('));
    expect(body.indexOf('twThaw(')).toBeLessThan(body.indexOf('vec3 albedo=pow('));
  });
});
