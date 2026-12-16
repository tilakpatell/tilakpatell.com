import { describe, expect, it } from 'vitest';
import { ROLES, roleSlot, slopeAt, splatGrid } from './splat';
import { createRegistry, defineZone } from '../zones/registry';

const gridOf = (n, step, f) => {
  const half = ((n - 1) * step) / 2;
  const heights = new Float32Array(n * n);
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) heights[j * n + i] = f(i * step - half, j * step - half);
  return { n, step, half, heights };
};
const weightsAt = (g, w, x, z) => {
  const k = Math.round((z + g.half) / g.step) * g.n + Math.round((x + g.half) / g.step);
  return Array.from(w.slice(k * 4, k * 4 + 4));
};

describe('the splat', () => {
  it('paints with four of the site’s scans', () => {
    expect(ROLES).toEqual(['grass', 'gravel', 'rock', 'sand']);
    expect(roleSlot('rock')).toBe(2);
    expect(roleSlot('snow')).toBe(0);
  });

  it('reads the slope in degrees', () => {
    const g = gridOf(5, 10, (x) => x);
    expect(slopeAt(g, 2, 2)).toBeCloseTo(45, 5);
    expect(slopeAt(gridOf(5, 10, () => 3), 2, 2)).toBe(0);
  });

  it('is grass on the flat, rock on the steep, and always sums to one', () => {
    const g = gridOf(21, 10, (x) => (x > 0 ? x * 1.5 : 0));
    const w = splatGrid(g, createRegistry([]).masksOf(), createRegistry([]));
    expect(weightsAt(g, w, -50, 0)[0]).toBeCloseTo(1, 5);
    expect(weightsAt(g, w, 50, 0)[2]).toBeCloseTo(1, 5);
    for (let k = 0; k < g.n * g.n; k++) expect(w[k * 4] + w[k * 4 + 1] + w[k * 4 + 2] + w[k * 4 + 3]).toBeCloseTo(1, 5);
  });

  it('paints a path gravel and a plaza what its zone says', () => {
    const g = gridOf(41, 10, () => 0);
    const zone = defineZone({ id: 'z', centre: [100, 100], plaza: { shape: 'disc', radius: 40, level: 0, edge: 10 }, surface: { plaza: 'sand' }, paths: [{ points: [[-200, -100], [200, -100]], width: 8 }] });
    const r = createRegistry([zone]);
    const w = splatGrid(g, r.masksOf(), r);
    expect(weightsAt(g, w, 0, -100)[1]).toBeCloseTo(1, 5);
    expect(weightsAt(g, w, 100, 100)[3]).toBeCloseTo(1, 5);
    expect(weightsAt(g, w, -100, 100)[0]).toBeCloseTo(1, 5);
  });

  it('puts sand under water', () => {
    const g = gridOf(41, 10, () => 0);
    const masks = { plazas: [], paths: [], water: [{ shape: 'disc', centre: [0, 0], radius: 30, depth: 2 }] };
    const w = splatGrid(g, masks, createRegistry([]));
    expect(weightsAt(g, w, 0, 0)[3]).toBeCloseTo(1, 5);
  });
});
