import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { createRemnantShell, LINES, REMNANT_LINES, REMNANT_LOOK, REMNANT_SIZE, remnantGrid, remnantMember, remnantSize } from './remnant';

describe('a remnant shell behind its switch', () => {
  it('is off unless the page names a member, and the Veil unless it names a cloud', () => {
    expect(remnantMember('')).toBe(null);
    expect(remnantMember('?remnant=pillars-1')).toBe(null);
    expect(remnantMember('?remnant=remnant-1')).toEqual({ member: 'remnant-1', cloud: 'veil' });
    expect(remnantMember('?remnant=remnant-12@rem-3a')).toEqual({ member: 'remnant-12', cloud: 'rem-3a' });
    expect(remnantMember('?remnant=remnant-1@../x')).toBe(null);
  });

  it('draws the same sheet on every level, every other point on the lighter ones', () => {
    const tiers = [{ n: 513 }, { n: 257 }, { n: 129 }, { n: 65 }];
    expect(remnantSize('ultra', tiers)).toBe(513);
    expect(remnantSize('mid', tiers)).toBe(257);
    expect(remnantSize('low', tiers)).toBe(129);
    expect(remnantSize('ultra', [{ n: 257 }, { n: 129 }])).toBe(257);
    expect(remnantSize('low', [{ n: 257 }])).toBe(257);
    for (const n of Object.values(REMNANT_SIZE)) expect((n - 1) & (n - 2)).toBe(0); // (2^k + 1)
  });

  it('lays six faces of n by n points, each quad two triangles inside its face', () => {
    const n = 5;
    const { cells, index } = remnantGrid(n);
    expect(cells.length).toBe(6 * n * n * 3);
    expect(index.length).toBe(6 * (n - 1) * (n - 1) * 6);
    for (let t = 0; t < index.length; t += 3) {
      const faces = [0, 1, 2].map((k) => cells[index[t + k] * 3 + 2]);
      expect(new Set(faces).size).toBe(1);
    }
    expect(Math.max(...index)).toBe(6 * n * n - 1);
  });

  it('keeps its lines in order behind the front: oxygen at it, sulphur farthest', () => {
    expect(LINES.map((l) => l.lag)).toEqual([...LINES.map((l) => l.lag)].sort((a, b) => a - b));
    expect(LINES[0].lag).toBe(0);
    expect(REMNANT_LOOK.reach).toBeLessThan(1);
  });

  it('sets its lines apart by the cooling zone’s true depth, so a thread is one thread', () => {
    // (a reach of 42 ly, the Veil's mean radius; the zone about 10^16 cm, a hundredth of a light-year)
    const apartLy = REMNANT_LOOK.lag * Math.max(...LINES.map((l) => l.lag)) * 42;
    expect(apartLy).toBeGreaterThan(0.003);
    expect(apartLy).toBeLessThan(0.03);
  });

  it('lights oxygen only in the faster shocks, sulphur at 0.4 to 1 of hydrogen', () => {
    const { oxygen, sulphur } = REMNANT_LINES;
    expect(oxygen.from).toBeGreaterThan(0);
    expect(oxygen.to).toBeGreaterThan(oxygen.from);
    for (const s of [sulphur.slow, sulphur.fast]) expect(s >= 0.4 && s <= 1).toBe(true);
    expect(sulphur.slow).toBeGreaterThan(sulphur.fast);
  });

  it('holds no cloud and loads nothing with the switch off', () => {
    const shell = createRemnantShell(null, 'ultra', { fetchJson: () => Promise.reject(new Error('fetched')) });
    expect(shell.load()).toBe(null);
    expect(shell.holds('veil')).toBe(false);
    expect(shell.object.visible).toBe(false);
    shell.dispose();
  });

  it('holds its cloud only once it has landed, then sets the sheet where the cloud is drawn', async () => {
    const meta = { tiers: [{ n: 3 }], box: [[-1, -1, -1], [1, 1, 1]], centre: [0.1, 0, 0], reach: 0.5 };
    const texture = () => Promise.resolve({ dispose() {} });
    const shell = createRemnantShell({ member: 'remnant-1', cloud: 'veil' }, 'ultra', { fetchJson: () => Promise.resolve(meta), load: texture });
    expect(shell.holds('veil')).toBe(false);
    await shell.load();
    expect(shell.holds('veil')).toBe(true);
    expect(shell.holds('cradle')).toBe(false);
    expect(shell.object.children.length).toBe(LINES.length);
    shell.place(new THREE.Vector3(10, 0, 0), 2, 100);
    const s = (2 * 100 * REMNANT_LOOK.reach) / 0.5;
    expect(shell.object.scale.x).toBeCloseTo(s);
    expect(shell.object.position.x).toBeCloseTo(10 - 0.1 * s);
    expect(shell.object.visible).toBe(true);
    // (its light is added as it is: weighed by the fragment's alpha, which it leaves at 0, it would add nothing)
    for (const mesh of shell.object.children) {
      expect(mesh.material.blending).toBe(THREE.CustomBlending);
      expect([mesh.material.blendSrc, mesh.material.blendDst]).toEqual([THREE.OneFactor, THREE.OneFactor]);
    }
    shell.dispose();
  });
});
