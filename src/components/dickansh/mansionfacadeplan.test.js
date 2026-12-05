import { describe, expect, it } from 'vitest';
import { HOUSE, LEVEL, OUTER } from './granbyplan';
import { CHIMNEYS, GUTTERS, ROOFS, SHUTTER, UPLIGHTS, facadeWindows, roofAt, shutters } from './mansionfacadeplan';

const windows = facadeWindows();

describe('the mansion’s façade', () => {
  it('finds every window the house is built with, on the outside of its wall', () => {
    const want = OUTER.reduce((n, w) => n + (w.windows ?? []).reduce((k, { at, floors }) => k + at.length * floors.length, 0), 0);
    expect(windows).toHaveLength(want);
    for (const w of windows) {
      const wall = OUTER[w.wall];
      const [x0, x1, z0, z1] = wall.box;
      // (on the outer face: a step out from it is out of the wall's box, a step in is in it)
      const inBox = (x, z) => x >= x0 - 1e-6 && x <= x1 + 1e-6 && z >= z0 - 1e-6 && z <= z1 + 1e-6;
      expect(inBox(w.x, w.z), `window ${w.x}, ${w.z}`).toBe(true);
      expect(inBox(w.x + w.ox * 0.01, w.z + w.oz * 0.01)).toBe(false);
      expect(inBox(w.x - w.ox * 0.01, w.z - w.oz * 0.01)).toBe(true);
      expect(w.y).toBeCloseTo(LEVEL.ground + w.floor * 4.2 + 2.1);
    }
  });

  it('hangs the shutters beside the windows, clear of each other and of the corners', () => {
    const list = shutters(windows);
    expect(list.length).toBeGreaterThan(windows.length);
    const along = (s) => (s.ox ? s.z : s.x);
    for (const s of list) {
      const wall = OUTER[s.wall];
      const [a0, a1] = wall.along === 'x' ? [wall.box[0], wall.box[1]] : [wall.box[2], wall.box[3]];
      expect(along(s) - SHUTTER.w / 2 - a0).toBeGreaterThan(0.85);
      expect(a1 - along(s) - SHUTTER.w / 2).toBeGreaterThan(0.85);
      for (const w of windows.filter((o) => o.wall === s.wall && o.floor === s.floor)) expect(Math.abs(along(s) - (w.ox ? w.z : w.x))).toBeGreaterThan(0.95 + SHUTTER.w / 2 - 1e-6);
      for (const o of list) if (o !== s && o.wall === s.wall && o.floor === s.floor) expect(Math.abs(along(o) - along(s))).toBeGreaterThanOrEqual(SHUTTER.w);
    }
  });

  it('puts the gutters at the eaves and never inside the middle block', () => {
    expect(GUTTERS.length).toBeGreaterThan(6);
    for (const g of GUTTERS) {
      expect([LEVEL.eaves, LEVEL.second].some((y) => Math.abs(g.a[1] - (y - 0.12)) < 1e-6)).toBe(true);
      // (a wing's gutter stops at the middle block's wall)
      for (const p of [g.a, g.b]) if (p[1] < LEVEL.eaves - 1) expect(Math.abs(p[0]) >= HOUSE.mid - 1e-6 || p[2] > HOUSE.front).toBe(true);
    }
  });

  it('builds the chimneys up through the roofs and out of them', () => {
    expect(CHIMNEYS.length).toBeGreaterThanOrEqual(3);
    for (const c of CHIMNEYS) {
      const r = roofAt(c.x, c.z);
      expect(r, `a chimney at ${c.x}, ${c.z}`).not.toBeNull();
      expect(c.y0).toBeLessThan(r - 0.5);
      expect(c.y1).toBeGreaterThan(r + 1);
    }
    // (the roof's height: the eaves at its edge, the ridge's along the middle)
    const [mid] = ROOFS;
    expect(roofAt(mid.x, mid.z)).toBeCloseTo(mid.y + mid.h);
    expect(roofAt(mid.x + mid.w / 2 + 0.8, mid.z)).toBeCloseTo(mid.y, 1);
    expect(roofAt(100, 0)).toBeNull();
  });

  it('stands the uplighters on the porch, between the front windows', () => {
    for (const [x, y, z] of UPLIGHTS) {
      expect(y).toBeCloseTo(LEVEL.ground);
      expect(z).toBeGreaterThan(HOUSE.wingFront);
      for (const w of windows) if (w.oz > 0 && w.floor === 0 && Math.abs(w.z - z) < 1) expect(Math.abs(w.x - x)).toBeGreaterThan(1);
    }
  });
});
