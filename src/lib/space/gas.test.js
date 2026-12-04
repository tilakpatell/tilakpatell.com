import { describe, expect, it } from 'vitest';
import { KIND_COLOURS, KIND_GLOW, REGION_SPAN, gasNear, regionGas, regionLook, spaceColourAt } from './gas';
import { REGION_KINDS, generatedRegion } from './regions';
import { SECTOR } from './address';

const kindAt = (rx, rz) => generatedRegion([rx * 3 + 1, 0, rz * 3 + 1]).kind;
// the first few regions of a kind, looking out from the middle
function regionsOf(kind, want = 6) {
  const out = [];
  for (let r = 1; r < 40 && out.length < want; r++) for (let x = -r; x <= r && out.length < want; x++) for (const z of [-r, r]) if (kindAt(x, z) === kind) out.push([x, z]);
  return out;
}
const toSrgb = (c) => (c <= 0.0031308 ? c * 12.92 : 1.055 * c ** (1 / 2.4) - 0.055);

describe('the gas of space', () => {
  it('has a colour and a glow for every kind, the chart’s colours as they were', () => {
    for (const k of REGION_KINDS) {
      expect(KIND_COLOURS[k.id]).toMatch(/^#[0-9a-f]{6}$/);
      expect(KIND_GLOW[k.id]).toBeGreaterThan(0);
    }
    expect(KIND_COLOURS).toEqual({ deep: '#8a93b8', ice: '#bfe6ff', reef: '#c08cff', grave: '#b8a98a', cradle: '#ffd38a', haven: '#ff8a7a', forge: '#ffb45a' });
    expect(KIND_GLOW.deep).toBeLessThan(KIND_GLOW.ice);
    expect(Math.max(...Object.values(KIND_GLOW))).toBe(KIND_GLOW.reef);
  });

  it('gives a region the same look and the same gas every time', () => {
    expect(regionLook(7, -4)).toEqual(regionLook(7, -4));
    expect(regionGas(7, -4)).toEqual(regionGas(7, -4));
    expect(JSON.stringify(gasNear([5e5, 100, -3e5]))).toBe(JSON.stringify(gasNear([5e5, 100, -3e5])));
  });

  it('gives each region of a kind a shade of its own, near its kind’s', () => {
    const reefs = regionsOf('reef');
    const hexes = new Set(reefs.map(([x, z]) => regionLook(x, z).hex));
    expect(hexes.size).toBeGreaterThan(reefs.length - 2);
    const base = [1, 3, 5].map((i) => parseInt(KIND_COLOURS.reef.slice(i, i + 2), 16) / 255);
    for (const [x, z] of reefs) {
      const c = regionLook(x, z).colour.map(toSrgb);
      expect(Math.hypot(c[0] - base[0], c[1] - base[1], c[2] - base[2])).toBeLessThan(0.45);
    }
  });

  it('gives each region gas of its own: its bodies, their sizes and how fine they are', () => {
    const reefs = regionsOf('reef');
    const prints = new Set(reefs.map(([x, z]) => regionGas(x, z).map((b) => `${Math.round(b.r)}:${b.fine.toFixed(2)}:${b.form}`).join('|')));
    expect(prints.size).toBe(reefs.length);
    for (const [x, z] of reefs) {
      const gas = regionGas(x, z);
      expect(gas.length).toBeGreaterThan(0);
      expect(gas.length).toBeLessThanOrEqual(3);
      for (const b of gas) {
        expect(b.r).toBeGreaterThanOrEqual(REGION_SPAN / 6);
        expect(b.r).toBeLessThanOrEqual((REGION_SPAN * 2) / 3 + 1);
        expect(Math.abs(b.at[0] - (x * 3 + 1) * SECTOR)).toBeLessThanOrEqual(REGION_SPAN / 2);
        expect(Math.abs(b.at[2] - (z * 3 + 1) * SECTOR)).toBeLessThanOrEqual(REGION_SPAN / 2);
        expect(Math.abs(b.at[1])).toBeLessThanOrEqual(20000);
        expect(b.fine).toBeGreaterThanOrEqual(1);
        expect(b.fine).toBeLessThanOrEqual(3);
        expect(b.colours).toHaveLength(3);
        for (const c of b.colours) expect(c).toMatch(/^#[0-9a-f]{6}$/);
        expect(['cloud', 'shell', 'nursery']).toContain(b.form);
      }
    }
  });

  it('leaves the Quiet all but empty', () => {
    const quiet = regionsOf('deep', 24);
    const bodies = quiet.reduce((n, [x, z]) => n + regionGas(x, z).length, 0);
    expect(bodies).toBeLessThan(quiet.length * 0.6);
  });

  it('keeps the Core clear: no glow there, and no gas within a sector and a half of the sun', () => {
    expect(spaceColourAt(0, 0).glow).toBe(0);
    expect(spaceColourAt(SECTOR * 0.4, -SECTOR * 0.2).glow).toBe(0);
    for (let x = -2; x <= 2; x++) for (let z = -2; z <= 2; z++) for (const b of regionGas(x, z)) expect(Math.hypot(b.at[0], b.at[2]) - b.r).toBeGreaterThanOrEqual(SECTOR * 1.5 - 1);
  });

  it('flows: no step in the field across a region’s border or a sector’s', () => {
    for (const z of [0.3 * SECTOR, 7.7 * SECTOR, -11.2 * SECTOR])
      for (let x = -9 * SECTOR; x < 9 * SECTOR; x += 1000) {
        const a = spaceColourAt(x, z);
        const b = spaceColourAt(x + 1000, z);
        for (let i = 0; i < 3; i++) expect(Math.abs(a.colour[i] - b.colour[i])).toBeLessThan(0.02);
        expect(Math.abs(a.glow - b.glow)).toBeLessThan(0.02);
      }
  });

  it('lists the gas that counts from a point, the biggest on its sky first, finite anywhere', () => {
    const [rx, rz] = regionsOf('reef')[0];
    const body = regionGas(rx, rz)[0];
    const from = [body.at[0] + body.r * 0.2, 0, body.at[2]];
    const near = gasNear(from);
    expect(near.length).toBeGreaterThan(0);
    expect(near.length).toBeLessThanOrEqual(16);
    expect(gasNear(from, 4).length).toBeLessThanOrEqual(4);
    for (let i = 1; i < near.length; i++) expect(near[i - 1].weight).toBeGreaterThanOrEqual(near[i].weight);
    expect(near.slice(0, 3).map((b) => b.id)).toContain(body.id);
    for (const p of [[0, 0, 0], [1e9, -4e5, 3e8], [NaN, 0, 0]]) for (const b of gasNear(p)) expect(Number.isFinite(b.weight) && Number.isFinite(b.dist)).toBe(true);
  });
});
