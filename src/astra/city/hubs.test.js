import { describe, expect, it } from 'vitest';
import { hash } from './hash.js';
import { basinAt, districtAt, gridOf, hubAt, towerRoof, trenchAt } from './districts.js';
import { cubePoint } from './lattice.js';
import { HUB_SLOTS, TRENCH_SLOTS, castTower, frameAt, packHubs, towerTiers } from './hubs.js';

const g = gridOf({ extent: 'planet', seed: 7, age: 0.7, rise: 1 }, 6120);
const towers = [];
for (let k = 0; k < 600 && towers.length < 20; k++) {
  const h = hubAt(cubePoint(k % 6, 1 + (hash(k, 3) % (g.ns - 1)), 1 + (hash(k, 4) % (g.ns - 1)), g.ns), g);
  if (h && h.megatower) towers.push(h);
}

describe('a megatower as the walk meets it', () => {
  it('steps in and up like the rule, each tier narrower and higher', () => {
    for (const h of towers) {
      const tiers = towerTiers(h);
      for (let k = 1; k < tiers.length; k++) { expect(tiers[k][0]).toBeLessThan(tiers[k - 1][0]); expect(tiers[k][1]).toBeGreaterThan(tiers[k - 1][1]); }
      expect(tiers.at(-1)[1]).toBeCloseTo(h.tower, 9);
    }
  });
  it('meets, straight down, the roof towerRoof names, and nothing past its foot', () => {
    let met = 0;
    for (const h of towers) for (let r = 1; r < h.foot * 1.2; r += h.foot / 23) {
      const a = r * 7.3, x = 40 + Math.cos(a) * r, y = -25 + Math.sin(a) * r, hit = castTower(h, 40, -25, [x, y, 5000], [0, 0, -1]), roof = towerRoof(h, r);
      if (roof > 0) { expect(hit).not.toBeNull(); expect(5000 - hit.t).toBeCloseTo(roof, 6); expect(hit.normal).toEqual([0, 0, 1]); met++; } else expect(hit).toBeNull();
    }
    expect(met).toBeGreaterThan(300);
  });
  it('meets a wall square to the ray’s way in, never inside the tower', () => {
    for (const h of towers.slice(0, 6)) for (let k = 0; k < 40; k++) {
      const a = k * 0.61, o = [Math.cos(a) * 3000, Math.sin(a) * 3000, 40 + 25 * k], d = [-Math.cos(a), -Math.sin(a), 0];
      const hit = castTower(h, 0, 0, o, d);
      expect(hit).not.toBeNull();
      const p = o.map((x, n) => x + d[n] * hit.t), r = Math.hypot(p[0], p[1]);
      expect(r).toBeCloseTo(towerTiers(h)[hit.tier][0], 6);
      expect(hit.normal[0] * d[0] + hit.normal[1] * d[1]).toBeLessThan(0);
      expect(p[2]).toBeLessThanOrEqual(hit.top + 1e-6);
    }
  });
});

describe('the hubs and trenches round a visitor', () => {
  it('puts a hub where its direction falls on the visitor’s frame, and its trenches through the rule’s', () => {
    let lines = 0;
    for (const h of towers.slice(0, 10)) {
      // A visitor two kilometres past the basin's rim.
      const up = Math.abs(h.direction[2]) < 0.9 ? [0, 0, 1] : [1, 0, 0], c = [h.direction[1] * up[2] - h.direction[2] * up[1], h.direction[2] * up[0] - h.direction[0] * up[2], h.direction[0] * up[1] - h.direction[1] * up[0]], lc = Math.hypot(...c);
      const a = (h.basin + 2000) / g.radius, e = h.direction.map((x, n) => x * Math.cos(a) + c[n] / lc * Math.sin(a));
      const first = districtAt(e, g).district;
      const { uniforms, trenches, frame } = packHubs(g, e, first.e1, first.e2);
      expect(uniforms.uCtHub.length).toBe(4 * HUB_SLOTS); expect(uniforms.uCtTrench.length).toBe(4 * TRENCH_SLOTS);
      // The hub this visitor stands near is basin + 2 km away along the ground (a little more on the frame).
      const near = [0, 1, 2, 3].map((k) => Math.hypot(uniforms.uCtHub[4 * k], uniforms.uCtHub[4 * k + 1])).filter((r, k) => uniforms.uCtHubB[4 * k] > 0);
      expect(Math.min(...near)).toBeCloseTo(h.basin + 2000, -2);
      for (const t of trenches) {
        // A point a third of the way along the trench, off its middle by half its half-width, is in a trench by the rule.
        const at = [t.a[0] + (t.b[0] - t.a[0]) / 3, t.a[1] + (t.b[1] - t.a[1]) / 3], len = Math.hypot(t.b[0] - t.a[0], t.b[1] - t.a[1]), nx = -(t.b[1] - t.a[1]) / len, ny = (t.b[0] - t.a[0]) / len;
        const p = [at[0] + nx * t.half * 0.5, at[1] + ny * t.half * 0.5];
        const d = [0, 1, 2].map((n) => e[n] + (p[0] * frame.e1[n] + p[1] * frame.e2[n]) / g.radius), ld = Math.hypot(...d), dir = d.map((x) => x / ld);
        if (basinAt(dir, g)) continue;
        expect(trenchAt(dir, g)).not.toBeNull();
        lines++;
      }
    }
    expect(lines).toBeGreaterThan(3);
  });
  it('makes the frame square, so lengths on it are metres', () => {
    const e = [0.6, 0.8, 0], f = frameAt(e, [0.1, 0, 1], [-0.8, 0.6, 0.05], 6.12e6);
    expect(Math.hypot(...f.e1)).toBeCloseTo(1, 12); expect(Math.hypot(...f.e2)).toBeCloseTo(1, 12);
    expect(f.e1[0] * f.e2[0] + f.e1[1] * f.e2[1] + f.e1[2] * f.e2[2]).toBeCloseTo(0, 12);
    expect(f.place(e)).toEqual([0, 0]);
  });
});
