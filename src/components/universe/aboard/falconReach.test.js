import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { createKit } from '../../falcon/hold/kit.js';
import { buildTable } from '../../falcon/hold/table.js';
import { buildStation } from '../../falcon/hold/station.js';
import { buildLayout } from '../../../lib/rooms/layout';
import { createBody, stepBody } from '../../../lib/rooms/walker';
import { FALCON, PARTS, USE_REACH, reachOf } from './falcon';

// the hold's table and station as falconBuild.js builds and measures them (the kit's own shapes, any finish), so the
// walker meets the same furniture the walk does
const measured = () => {
  const k = createKit({ bake: true });
  const mat = new THREE.MeshStandardMaterial();
  const m = new Proxy({}, { get: (_, key) => (key === 'led' ? () => mat : mat) });
  const box = (y1) => {
    const b = new THREE.Box3();
    for (const list of k.batches.values()) for (const g of list) (g.computeBoundingBox(), b.union(g.boundingBox));
    k.batches.clear();
    return { box: { x0: b.min.x, x1: b.max.x, z0: b.min.z, z1: b.max.z, y0: 0, y1: y1(b) } };
  };
  k.at(PARTS.table.x, 0, PARTS.table.z, PARTS.table.yaw, () => buildTable(k, m));
  const table = box((b) => Math.min(1.1, b.max.y));
  k.at(PARTS.station.x, 0, PARTS.station.z, PARTS.station.yaw, () => buildStation(k, m, { panel: () => {} }));
  return [table, box(() => 2.0)];
};

// a walker sent straight at a point from where it stands, for a few seconds
const walkTo = (layout, solids, from, to) => {
  const b = createBody({ x: from.x, y: 0, z: from.z, room: from.room });
  for (let i = 0; i < 360; i++) {
    const dx = to.x - b.x;
    const dz = to.z - b.z;
    const l = Math.hypot(dx, dz) || 1;
    stepBody(b, { dir: { x: dx / l, z: dz / l }, run: false, jump: false }, 1 / 60, { layout, open: () => true, solids });
  }
  return b;
};

describe('the hold’s things, in reach of a walker', () => {
  const layout = buildLayout(FALCON);
  const solids = [...FALCON.solids, ...measured()];
  it('lets a walker from the hold’s doors come near enough to work the table and the station', () => {
    for (const id of ['table', 'station']) {
      const u = FALCON.uses.find((v) => v.id === id);
      for (const from of [{ x: 1.6, z: -4.6, room: 'hold' }, { x: 3.4, z: -4.6, room: 'hold' }, { x: 5.6, z: -9.4, room: 'hold' }]) {
        const b = walkTo(layout, solids, from, u);
        expect(Math.hypot(u.x - b.x, u.z - b.z), `${id} from ${from.x}, ${from.z}`).toBeLessThanOrEqual(USE_REACH);
        expect(reachOf(b.x, 0, b.z, 'hold')?.id).toBe(id);
      }
    }
  });
  it('stands the hold’s spot on the open floor, out of the furniture', () => {
    const s = FALCON.spots.hold;
    const b = walkTo(layout, solids, s, s);
    expect(Math.hypot(b.x - s.x, b.z - s.z)).toBeLessThan(0.05);
  });
});
