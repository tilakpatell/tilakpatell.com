import { describe, expect, it } from 'vitest';
import { FLAG, createFlags, flagSites } from './flags';
import { PLAN } from './plan';

describe('the castle’s pennants', () => {
  it('flies one over each lesser tower’s cone, none on a great tower (it has a vane)', () => {
    const sites = flagSites();
    const lesser = PLAN.filter((p) => p.kind === 'tower' && p.r + (p.stage?.out ?? 0) <= 5.5);
    expect(sites.length).toBe(lesser.length);
    expect(sites.map((s) => s.id)).not.toContain('astronomy');
    for (const s of sites) {
      const p = PLAN.find((q) => q.id === s.id);
      // (over the tower’s cone: its wall’s top and its cone’s height under the pole’s foot)
      expect(s.at[1]).toBeGreaterThan((p.base ?? 44) + p.h + (p.cone?.h ?? 0));
    }
  });

  it('is one mesh, its cloth along a strip from the pole and the pole standing still', () => {
    const { mesh, dispose } = createFlags();
    const along = mesh.geometry.getAttribute('aAlong');
    const per = (FLAG.segs + 1) * 4 + 8;
    expect(along.count).toBe(flagSites().length * per);
    expect(Math.max(...along.array)).toBe(1);
    expect(mesh.material.side).toBe(2);
    dispose();
  });
});
