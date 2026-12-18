import { describe, expect, it } from 'vitest';
import { sign } from '../../src/lib/light/roomSignature.js';
import { checkRoom, layoutRoom, roomSignature } from './room-light.mjs';

const I = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
const at = (x, y, z, s = 1) => [s, 0, 0, 0, 0, s, 0, 0, 0, 0, s, 0, x, y, z, 1];
// a 2 m by 1 m panel, two triangles
const panel = (name, copies = [I]) => ({
  name,
  positions: new Float32Array([0, 0, 0, 2, 0, 0, 2, 1, 0, 0, 1, 0]),
  index: new Uint32Array([0, 1, 2, 0, 2, 3]),
  copies,
});
// a curved strip: eight faces round a quarter of a cylinder, sharing corners
const curve = () => {
  const p = [],
    ix = [];
  for (let i = 0; i <= 8; i++) {
    const a = (i / 8) * (Math.PI / 2);
    p.push(Math.cos(a), Math.sin(a), 0, Math.cos(a), Math.sin(a), 1);
  }
  for (let i = 0; i < 8; i++) ix.push(2 * i, 2 * i + 2, 2 * i + 1, 2 * i + 1, 2 * i + 2, 2 * i + 3);
  return { name: 'pipe', positions: new Float32Array(p), index: new Uint32Array(ix), copies: [I] };
};

describe('a room’s signature', () => {
  it('is the same for the same room, and plain hex', () => {
    const a = roomSignature([panel('desk'), panel('rail', [at(0, 0, 0), at(3, 0, 0)])]);
    const b = roomSignature([panel('desk'), panel('rail', [at(0, 0, 0), at(3, 0, 0)])]);
    expect(a).toEqual(b);
    expect(a.signature).toMatch(/^[0-9a-f]{8}$/);
    expect(a.meshes[1]).toMatchObject({ name: 'rail', vertices: 4, indices: 6, copies: 2 });
  });

  it('does not see a tenth of a millimetre, and sees a millimetre', () => {
    const m = panel('desk');
    const nudged = panel('desk');
    nudged.positions[3] += 0.0001;
    const { hints } = roomSignature([m]).meshes[0];
    expect(sign(nudged, hints)).toBe(sign(m, hints));
    nudged.positions[3] += 0.002;
    expect(sign(nudged, hints)).not.toBe(sign(m, hints));
  });
});

describe('checkRoom refuses a room built differently from its bake', () => {
  const baked = roomSignature([panel('desk'), panel('rail', [at(0, 0, 0), at(3, 0, 0)])]);

  it('passes the room as baked', () => {
    expect(checkRoom(baked, [panel('desk'), panel('rail', [at(0, 0, 0), at(3, 0, 0)])])).toEqual([]);
  });

  it('names a copy moved', () => {
    expect(checkRoom(baked, [panel('desk'), panel('rail', [at(0, 0, 0), at(3.5, 0, 0)])])).toEqual([
      'mesh 1 (rail): signature ' + sign(panel('rail', [at(0, 0, 0), at(3.5, 0, 0)]), baked.meshes[1].hints) + ', baked ' + baked.meshes[1].signature,
    ]);
  });

  it('names a copy added, a mesh renamed, a mesh lost and the order changed', () => {
    expect(checkRoom(baked, [panel('desk'), panel('rail', [at(0, 0, 0), at(3, 0, 0), at(6, 0, 0)])])[0]).toBe('mesh 1 (rail): copies 3, baked 2');
    expect(checkRoom(baked, [panel('table'), panel('rail', [at(0, 0, 0), at(3, 0, 0)])])[0]).toBe('mesh 0 (desk): name table, baked desk');
    expect(checkRoom(baked, [panel('desk')])[0]).toBe('1 meshes, baked with 2');
    expect(checkRoom(baked, [panel('rail', [at(0, 0, 0), at(3, 0, 0)]), panel('desk')])[0]).toBe('mesh 0 (desk): name rail, baked desk');
  });
});

describe('layoutRoom', () => {
  const stretched = (x, sx, sy, sz) => [sx, 0, 0, 0, 0, sy, 0, 0, 0, 0, sz, 0, x, 0, 0, 1];

  it('lays every copy in its own shape, none overlapping, every corner in the map', () => {
    const { meshes, report } = layoutRoom([panel('desk'), panel('rail', [at(0, 0, 0), stretched(3, 4, 0.1, 1), at(9, 0, 0, 2)])], { size: 256 });
    expect(meshes.map((m) => m.light)).toEqual(['map', 'map']);
    expect(meshes[1].uv).toHaveLength(3);
    for (const m of meshes)
      for (const uv of m.uv) {
        expect(Math.min(...uv)).toBeGreaterThanOrEqual(0);
        expect(Math.max(...uv)).toBeLessThanOrEqual(1);
      }
    expect(report.overlap).toBe(0);
    expect(report.copies).toBe(4);
    // the stretched copy is 8 m by 0.1 m in the room, and its chart has that shape
    const [u, v] = [0, 1].map((k) => {
      const c = meshes[1].uv[1].filter((_, i) => i % 2 === k);
      return Math.max(...c) - Math.min(...c);
    });
    expect(Math.max(u, v) / Math.min(u, v)).toBeGreaterThan(40);
    expect(report.mapArea).toBeCloseTo(2 + 2 + 0.8 + 8, 3);
  });

  it('joins coplanar copies that touch into one chart', () => {
    const tiles = layoutRoom([panel('tile', [at(0, 0, 0), at(2, 0, 0), at(4, 0, 0)])], { size: 128 });
    expect(tiles.report.charts).toBe(1);
  });

  it('sends a curved, indexed mesh to the probes and keeps the flat ones', () => {
    const { meshes, report } = layoutRoom([panel('desk'), curve()], { size: 128 });
    expect(meshes.map((m) => m.light)).toEqual(['map', 'probes']);
    expect(report).toMatchObject({ maps: 1, probes: 1 });
  });

  it('lightmaps a curved mesh drawn with no index: no corner is shared, so nothing folds', () => {
    const c = curve();
    const p = [];
    for (const i of c.index) p.push(c.positions[3 * i], c.positions[3 * i + 1], c.positions[3 * i + 2]);
    const { meshes, report } = layoutRoom([{ ...c, positions: new Float32Array(p), index: null }], { size: 128 });
    expect(meshes[0].light).toBe('map');
    expect(report.overlap).toBe(0);
  });
});
