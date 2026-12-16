import { describe, expect, it } from 'vitest';
import { MOTTLE, mottleAt, mottleGLSL } from './wetmottle.js';
import { groundGLSL } from './ground.js';

const mean = (a) => a.reduce((s, x) => s + x, 0) / a.length;
const sd = (a) => { const m = mean(a); return Math.sqrt(mean(a.map((x) => (x - m) ** 2))); };
const spots = Array.from({ length: 900 }, (_, i) => [(i % 30) * 0.37 + 0.1, 0, Math.floor(i / 30) * 0.41 + 0.2]);
const scanAt = (p) => 0.5 + 0.45 * Math.sin(p[0] * 2.1 + Math.sin(p[2] * 1.3) * 2) * Math.cos(p[2] * 1.7);

describe('where the water stays on wet rock', () => {
  it('dry ground holds none, and a soaking leaves level ground wet all over', () => {
    for (const p of spots.slice(0, 50)) {
      expect(mottleAt(0, p, scanAt(p), 0, 0.5, 0.01).water).toBe(0);
      expect(mottleAt(1, p, scanAt(p), 0, 0.5, 0.01).water).toBeGreaterThan(0.95);
    }
  });
  it('as it dries, the high spots dry first and the hollows of the scan stay dark and wet', () => {
    const p = [1.3, 0, 2.2];
    let last = Infinity;
    for (const h of [0, 0.2, 0.4, 0.6, 0.8, 1]) { const w = mottleAt(0.5, p, h, 0.3, 0.5, 0.01).water; expect(w).toBeLessThanOrEqual(last + 1e-12); last = w; }
    expect(mottleAt(0.5, p, 0.05, 0.3, 0.5, 0.01).water).toBeGreaterThan(0.8);
    expect(mottleAt(0.5, p, 0.95, 0.3, 0.5, 0.01).water).toBeLessThan(0.2);
  });
  it('is mottled, not an even sheen over the slope', () => {
    const w = spots.map((p) => mottleAt(0.5, p, scanAt(p), 0.4, 0.5, 0.01).water);
    expect(sd(w)).toBeGreaterThan(0.25);
  });
  it('a steeper slope sheds more of it', () => {
    const at = (steep) => mean(spots.map((p) => mottleAt(0.5, p, scanAt(p), steep, 0.5, 0.01).water));
    expect(at(1.2)).toBeLessThan(at(0.1));
  });
  it('far off, the mottle becomes the share of the ground that is wet, not a flicker', () => {
    const near = mean(spots.map((p) => mottleAt(0.5, p, scanAt(p), 0.3, 0.5, 0.01).water));
    const far = mean(spots.slice(0, 30).map((p) => mottleAt(0.5, p, 0.5, 0.3, 0.5, 30).water));
    expect(Math.abs(far - near)).toBeLessThan(0.12);
  });
});

describe('glints only where the surface is smooth', () => {
  it('the film that smooths the surface is no more than the water, and little on rough rock', () => {
    const p = [2, 0, 3];
    for (const s of [0, 0.25, 0.5, 0.75, 1]) {
      const m = mottleAt(0.8, p, 0.3, 0.3, s, 0.01);
      expect(m.film).toBeLessThanOrEqual(m.water + 1e-12);
    }
    expect(mottleAt(0.8, p, 0.3, 0.3, 0.09, 0.01).film).toBeLessThan(0.1);
    expect(mottleAt(0.8, p, 0.3, 0.3, 0.26, 0.01).film).toBeGreaterThan(0.6);
  });
});

describe('the GLSL twin', () => {
  it('declares the mottle with the same constants', () => {
    expect(mottleGLSL).toContain('vec2 wmMottle(float wet,vec3 tile,float scan,float steep,float smoothness,float foot)');
    for (const k of ['shed', 'edge', 'glint', 'glintFull']) expect(mottleGLSL).toContain(String(MOTTLE[k]));
    expect(mottleGLSL.replace(/\/\/.*$/gm, '')).not.toMatch(/\b(patch|sample|filter|input|output|common|partition|active|resource)\b/);
  });
});

describe('in the ground’s composite', () => {
  it('wets the ground by the mottle, not by one sheen, and smooths it only where it glints', () => {
    expect(groundGLSL).toContain('vec2 wm=wmMottle(cav.z*(1.-w[5]),g.tile,height,steep,1.-rough,g.footprint);');
    expect(groundGLSL).toContain('gsWet(albedo,rough,wm.x,pool,porosity,sheen*wm.y/max(wm.x,1e-3));');
    expect(groundGLSL).toContain('o.wet=max(wm.x,pool);');
  });
});
