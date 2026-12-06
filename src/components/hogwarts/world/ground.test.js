import { describe, expect, it } from 'vitest';
import { cellJob, farGeometry, underAll } from './ground';
import { DROWNED, HALF, LAKE, SKIRT, heightAt } from './terrain';

const land = { heightAt };
const tris = (g) => g.index.count / 3;
const built = (job) => {
  let r;
  do r = job.next();
  while (!r.done);
  return r.value;
};
// the highest point a triangle’s corners stand at
const tops = (g) => {
  const p = g.attributes.position.array;
  const ix = g.index.array;
  const out = [];
  for (let t = 0; t < g.index.count; t += 3) out.push(Math.max(p[ix[t] * 3 + 1], p[ix[t + 1] * 3 + 1], p[ix[t + 2] * 3 + 1]));
  return out;
};

describe('the ground under the water on low', () => {
  it('leaves out of the far ground only what lies deep under the water, and only on low', () => {
    const low = farGeometry(land, { tier: 'low' });
    const mid = farGeometry(land, { tier: 'mid' });
    const n = Math.sqrt(low.attributes.position.count);
    expect(tris(low)).toBeLessThan(2 * (n - 1) * (n - 1) * 0.9);
    const m = Math.sqrt(mid.attributes.position.count);
    expect(tris(mid)).toBe(2 * (m - 1) * (m - 1));
    // (everything still drawn on low that the water does not hide is there: no triangle near the surface went)
    const full = farGeometry({ heightAt: (x, z) => Math.max(LAKE + 1, heightAt(x, z)) }, { tier: 'low' });
    expect(tris(full)).toBe(2 * (n - 1) * (n - 1));
  });

  it('leaves out of a near cell over the lake its deep squares, and keeps every square near the surface', () => {
    // (the cell the boats cross, south of the castle)
    const low = built(cellJob(land, 3, 5, { tier: 'low' }));
    const high = built(cellJob(land, 3, 5, { tier: 'high' }));
    expect(tris(low)).toBeLessThan(50 * 50 * 2 * 0.7);
    expect(tris(high)).toBe(100 * 100 * 2);
    expect(Math.max(...tops(high))).toBeGreaterThan(LAKE - DROWNED);
    // (a cell all of it deep has nothing left on low; one all of it at the surface keeps every square)
    expect(tris(built(cellJob({ heightAt: () => LAKE - DROWNED - 1 }, 3, 5, { tier: 'low' })))).toBe(0);
    expect(tris(built(cellJob({ heightAt: () => LAKE - 0.5 }, 3, 5, { tier: 'low' })))).toBe(50 * 50 * 2);
  });

  it('calls a rectangle drowned only when all of it is deep', () => {
    expect(underAll({ heightAt: () => -10 }, 0, 0, 20, 20)).toBe(true);
    expect(underAll({ heightAt: (x, z) => (x === 10 && z === 10 ? -1 : -10) }, 0, 0, 20, 20)).toBe(false);
    expect(underAll({ heightAt: () => LAKE - DROWNED }, 0, 0, 20, 20)).toBe(false);
  });

  it('floors the glasshouses: no grass inside, a damp strip under the benches, nothing outside', async () => {
    const { underGlass } = await import('./ground');
    const { PLAN } = await import('./castle/plan');
    for (const g of PLAN.filter((p) => p.kind === 'glasshouse')) {
      expect(underGlass(g.at[0], g.at[1]).inside).toBe(1);
      expect(underGlass(g.at[0], g.at[1]).damp).toBe(0);
      expect(underGlass(g.at[0] + 30, g.at[1])).toBeNull();
    }
    // (greenhouse three's benches run along its length, 3.25 m either side of its middle line)
    const g = PLAN.find((p) => p.id === 'greenhouse-3');
    const [x, z] = g.at;
    // (whichever way the glasshouse is turned, one of the two offsets lands on a bench's strip)
    expect(Math.max(underGlass(x + 3.25, z)?.damp ?? 0, underGlass(x, z + 3.25)?.damp ?? 0)).toBeGreaterThan(0.9);
  });
});


describe('the distant Highland ridge', () => {
  it.each([['low', 25], ['high', 20]])('samples the crest on %s without refining the whole skirt', (tier, spacing) => {
    const mesh = farGeometry({ heightAt: () => 1 }, { tier });
    const position = mesh.attributes.position;
    const north = [];
    const axis = [];
    for (let i = 0; i < position.count; i++) {
      if (position.getZ(i) === -SKIRT) north.push(position.getX(i));
      if (position.getX(i) === 0) axis.push(position.getZ(i));
    }
    expect(north[0]).toBe(-SKIRT);
    expect(north.at(-1)).toBe(SKIRT);
    // The horizon has no long facets at the corners of the mesh.
    for (let i = 1; i < north.length; i++) expect(north[i] - north[i - 1]).toBeLessThan(30);
    for (let i = 1; i < axis.length; i++) {
      const middle = Math.abs((axis[i] + axis[i - 1]) / 2);
      if (middle <= HALF) continue;
      expect(axis[i] - axis[i - 1]).toBe(middle > SKIRT - 200 ? spacing : 100);
    }
    mesh.dispose();
  });
});
