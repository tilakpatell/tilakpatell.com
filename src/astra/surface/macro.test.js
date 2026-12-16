import { describe, expect, it } from 'vitest';
import { MACRO, macroAt, macroGLSL } from './macro.js';
import { groundGLSL } from './ground.js';

const field = (fn, n = 80, step = 5) => {
  const out = [];
  for (let i = 0; i < n; i += 1) for (let j = 0; j < n; j += 1) out.push(fn([i * step + 0.3, 0, j * step + 0.7]));
  return out;
};
const mean = (a) => a.reduce((s, x) => s + x, 0) / a.length;
const sd = (a) => { const m = mean(a); return Math.sqrt(mean(a.map((x) => (x - m) ** 2))); };

describe('the flats’ variation at 20 to 50 m', () => {
  it('moves the turf’s tone across a field, so it is not one olive', () => {
    const tone = field((p) => macroAt(p, 0.5, 0.55, 0.05).macro);
    expect(sd(tone)).toBeGreaterThan(0.06);
    expect(Math.abs(mean(tone) - 1)).toBeLessThan(0.05);
  });
  it('is a broad variation: alike at 5 m apart, unalike at 150 m', () => {
    const pairs = (gap) => {
      const a = [], b = [];
      for (let i = 0; i < 400; i += 1) { const p = [i * 37.1, 0, i * 11.3]; a.push(macroAt(p, 0.5, 0.55, 0.05).macro); b.push(macroAt([p[0] + gap, 0, p[2]], 0.5, 0.55, 0.05).macro); }
      const ma = mean(a), mb = mean(b);
      return mean(a.map((x, i) => (x - ma) * (b[i] - mb))) / (sd(a) * sd(b));
    };
    expect(pairs(5)).toBeGreaterThan(0.8);
    expect(Math.abs(pairs(150))).toBeLessThan(0.35);
  });
  it('dries the turf toward straw on the drier ground', () => {
    const wet = field((p) => macroAt(p, 0.5, 0.8, 0.05).dry), dry = field((p) => macroAt(p, 0.5, 0.2, 0.05).dry);
    expect(mean(dry)).toBeGreaterThan(mean(wet) + 0.2);
    for (const d of [...wet, ...dry]) { expect(d).toBeGreaterThanOrEqual(0); expect(d).toBeLessThanOrEqual(1); }
  });
});

describe('clumps, the darks between them and bare patches', () => {
  it('the low parts of the scan, between the clumps, go dark and see less sky; the clumps’ tops do not', () => {
    const low = macroAt([3, 0, 4], 0, 0.55, 0.005), top = macroAt([3, 0, 4], 1, 0.55, 0.005);
    expect(low.cavity).toBeLessThan(0.55);
    expect(low.ao).toBeLessThan(0.7);
    expect(top.cavity).toBeGreaterThan(0.9);
    let last = 0;
    for (const h of [0, 0.2, 0.4, 0.6, 0.8, 1]) { const c = macroAt([3, 0, 4], h, 0.55, 0.005).cavity; expect(c).toBeGreaterThanOrEqual(last); last = c; }
  });
  it('far off the darks keep their mean: the ground does not brighten as the clumps go under the pixel', () => {
    const spots = Array.from({ length: 60 }, (_, i) => [i * 3.7 + 0.2, 0, i * 1.9 + 0.4]);
    const near = mean(spots.flatMap((p) => [0, 0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9, 1].map((h) => macroAt(p, h, 0.55, 0.005).cavity)));
    const far = mean(spots.map((p) => macroAt(p, 0.5, 0.55, 40).cavity));
    expect(Math.abs(far - near)).toBeLessThan(0.03);
  });
  it('opens bare patches, more of them on dry ground, with soft round edges', () => {
    const share = (m) => mean(field((p) => macroAt(p, 0.5, m, 0.05).bare, 60, 1.3));
    expect(share(0.55)).toBeGreaterThan(0.05);
    expect(share(0.55)).toBeLessThan(0.4);
    expect(share(0.2)).toBeGreaterThan(share(0.55));
    expect(share(0.9)).toBeLessThan(share(0.55));
  });
  it('gathers bare ground in some sweeps and leaves others lush, so it is not one size of blob everywhere', () => {
    const region = (ox, oz) => { const v = []; for (let i = 0; i < 12; i += 1) for (let j = 0; j < 12; j += 1) v.push(macroAt([ox + i * 3.3, 0, oz + j * 3.3], 0.5, 0.55, 0.05).bare); return mean(v); };
    const shares = Array.from({ length: 30 }, (_, k) => region(k * 97.3, k * 41.9));
    // the bare share’s spread from sweep to sweep, against its mean (one octave of blobs gave 0.15)
    expect(sd(shares) / mean(shares)).toBeGreaterThan(0.35);
  });
  it('repeats at the engine’s wrap', () => {
    const a = macroAt([12.5, 3, 40.25], 0.4, 0.5, 0.1), b = macroAt([12.5 + 4096, 3, 40.25 - 4096], 0.4, 0.5, 0.1);
    for (const k of Object.keys(a)) expect(b[k]).toBeCloseTo(a[k], 5);
  });
});

describe('the GLSL twin', () => {
  it('declares the macro layer with the same constants', () => {
    expect(macroGLSL).toContain('vec4 mcMacro(vec3 tile,float scan,float moisture,float foot,out float bare)');
    for (const k of ['amp', 'dark', 'sky']) expect(macroGLSL).toContain(String(MACRO[k]));
    expect(macroGLSL.replace(/\/\/.*$/gm, '')).not.toMatch(/\b(patch|sample|filter|input|output|common|partition|active|resource)\b/);
  });
});

describe('in the ground’s composite', () => {
  it('gives bare patches to the sediment’s earth, and the tone, clumps and darks to the cover’s share', () => {
    expect(groundGLSL).toContain('w[3]+=w[4]*bare;w[4]*=1.-bare;');
    expect(groundGLSL).toContain('vec4 mc=mcMacro(g.tile,height,moisture,g.footprint,');
    expect(groundGLSL).toContain('o.ao=mix(1.,mc.w,cover)*');
  });
});
