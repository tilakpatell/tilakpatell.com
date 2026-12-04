import { describe, expect, it } from 'vitest';
import { createMesh } from './mesh';
import { grotesque, lantern, paving, vane } from './dressing';
import { LAMPS } from './plan';
import { PATHS } from '../terrain';

const flat = () => 44;

describe('the castle’s dressing', () => {
  it('a lantern: iron and a lit pane, on a standard or a bracket, nothing in any other bucket', () => {
    for (const kind of ['post', 'bracket']) {
      const m = createMesh();
      const l = LAMPS.find((o) => o.kind === kind);
      lantern(m, l);
      const g = m.geometries();
      expect(Object.keys(g).sort()).toEqual(['glass', 'iron']);
      // (the pane lit first of anything at dusk: its threshold just over nothing)
      const lit = g.glass.attributes.aLit.array;
      expect(Math.min(...lit)).toBeGreaterThan(0);
      expect(Math.max(...lit)).toBeLessThan(0.05);
      expect(m.count('iron')).toBeLessThan(400);
    }
  });

  it('a grotesque in stone with a lead spout, a vane in iron: small, so dozens cost nothing', () => {
    const m = createMesh();
    grotesque(m, { at: [0, 70, 0], turn: 0, k: 0.3 });
    vane(m, [0, 200, 0], 1);
    expect(m.count('ashlar')).toBeGreaterThan(40);
    expect(m.count('ashlar')).toBeLessThan(300);
    expect(m.count('lead')).toBeGreaterThan(0);
    expect(m.count('iron')).toBeGreaterThan(0);
  });

  it('paving: flags along each named way, near only, the same stones every build', () => {
    const lay = () => {
      const m = createMesh();
      paving({ mesh: m, ground: flat, far: false }, { ways: ['courtyard', 'fountain', 'cloister'] });
      return m.geometries().ashlar.attributes.position.array;
    };
    const a = lay();
    expect(a.length).toBeGreaterThan(0);
    expect(Array.from(lay())).toEqual(Array.from(a));
    // (each stone a hair over or under the ground, never floating or sunk)
    for (let i = 1; i < a.length; i += 3) expect(Math.abs(a[i] - 44)).toBeLessThan(0.1);
    // (within its ways: every corner within a way’s half width of its line)
    const ways = PATHS.filter((p) => ['courtyard', 'fountain', 'cloister'].includes(p.id));
    expect(ways.length).toBe(3);
    const off = (x, z) => {
      let best = Infinity;
      for (const w of ways)
        for (let i = 1; i < w.points.length; i++) {
          const [ax, az] = w.points[i - 1];
          const [bx, bz] = w.points[i];
          const dx = bx - ax;
          const dz = bz - az;
          const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz)));
          best = Math.min(best, Math.hypot(x - ax - dx * t, z - az - dz * t) - w.width / 2);
        }
      return best;
    };
    for (let i = 0; i < a.length; i += 3) expect(off(a[i], a[i + 2])).toBeLessThan(0.3);
    const far = createMesh();
    paving({ mesh: far, ground: flat, far: true }, { ways: ['courtyard'] });
    expect(far.count('ashlar')).toBe(0);
  });
});
