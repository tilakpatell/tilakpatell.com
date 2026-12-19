import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { MeshoptDecoder } from 'meshoptimizer';
import { landingOk } from '../../../lib/capital/hangar';
import { boxOf, ROOMS } from '../shipPlan';
import { FIGHTER, MOUTH } from './sortieRules';

// The bay's mouth read off the owner's hull (public/models/imperial/star-destroyer.glb), as ruled on
// 17 December (#3001, 7801614720, ruling 5): the opening on his hull wins and the rules follow it.
// Every face of the file's non-instanced meshes is laid on a grid seen from below, each cell keeping
// the lowest surface over it: under the keel's ventral well that surface is the well's roof, far up
// in the hull, and everywhere else it is the hull's underside. The owner's hangar (shipPlan.js's
// ROOMS.hangar) stands in the well, so its box is hull too for a fighter coming up.
const CELL = 0.5;
const X = [-120, 120];
const Z = [-260, -60];

async function underside() {
  await MeshoptDecoder.ready;
  const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder });
  // (a path on every system: a URL's pathname is /D:/… on Windows)
  const doc = await io.read(fileURLToPath(new URL('../../../../public/models/imperial/star-destroyer.glb', import.meta.url)));
  const nx = Math.round((X[1] - X[0]) / CELL) + 1;
  const nz = Math.round((Z[1] - Z[0]) / CELL) + 1;
  const low = new Float32Array(nx * nz).fill(Infinity);
  for (const node of doc.getRoot().listNodes()) {
    const mesh = node.getMesh();
    if (!mesh || node.getExtension('EXT_mesh_gpu_instancing')) continue;
    const m = node.getWorldMatrix();
    for (const prim of mesh.listPrimitives()) {
      const P = prim.getAttribute('POSITION');
      const n = P.getCount();
      const w = new Float32Array(n * 3);
      const v = [0, 0, 0];
      for (let i = 0; i < n; i++) {
        const [x, y, z] = P.getElement(i, v);
        w[i * 3] = m[0] * x + m[4] * y + m[8] * z + m[12];
        w[i * 3 + 1] = m[1] * x + m[5] * y + m[9] * z + m[13];
        w[i * 3 + 2] = m[2] * x + m[6] * y + m[10] * z + m[14];
      }
      const index = prim.getIndices()?.getArray();
      const tris = index ? index.length / 3 : n / 3;
      for (let t = 0; t < tris; t++) {
        const [a, b, c] = [0, 1, 2].map((k) => (index ? index[t * 3 + k] : t * 3 + k) * 3);
        const [ax, ay, az, bx, by, bz, cx, cy, cz] = [w[a], w[a + 1], w[a + 2], w[b], w[b + 1], w[b + 2], w[c], w[c + 1], w[c + 2]];
        const d = (bz - cz) * (ax - cx) + (cx - bx) * (az - cz);
        if (Math.abs(d) < 1e-9) continue;
        const [x0, x1] = [Math.min(ax, bx, cx), Math.max(ax, bx, cx)];
        const [z0, z1] = [Math.min(az, bz, cz), Math.max(az, bz, cz)];
        if (x1 < X[0] || x0 > X[1] || z1 < Z[0] || z0 > Z[1]) continue;
        for (let i = Math.max(0, Math.ceil((x0 - X[0]) / CELL)); i <= Math.min(nx - 1, Math.floor((x1 - X[0]) / CELL)); i++) {
          const x = X[0] + i * CELL;
          for (let k = Math.max(0, Math.ceil((z0 - Z[0]) / CELL)); k <= Math.min(nz - 1, Math.floor((z1 - Z[0]) / CELL)); k++) {
            const z = Z[0] + k * CELL;
            const l1 = ((bz - cz) * (x - cx) + (cx - bx) * (z - cz)) / d;
            const l2 = ((cz - az) * (x - cx) + (ax - cx) * (z - cz)) / d;
            if (l1 < -1e-6 || l2 < -1e-6 || 1 - l1 - l2 < -1e-6) continue;
            const y = l1 * ay + l2 * by + (1 - l1 - l2) * cy;
            if (y < low[i * nz + k]) low[i * nz + k] = y;
          }
        }
      }
    }
  }
  const room = boxOf(ROOMS.hangar);
  // the lowest of the hull over a point (Infinity off the grid or with nothing over it)
  const hull = (x, z) => {
    const i = Math.round((x - X[0]) / CELL);
    const k = Math.round((z - Z[0]) / CELL);
    return i < 0 || k < 0 || i >= nx || k >= nz ? Infinity : low[i * nz + k];
  };
  // ... and the owner's room as hull too, its floor the lowest of it
  const over = (x, z) => (Math.abs(x - room.x) <= room.w / 2 && Math.abs(z - room.z) <= room.d / 2 ? Math.min(room.y, hull(x, z)) : hull(x, z));
  return { hull, over, room };
}

const read = underside();
// the well is open where nothing hangs below the owner's deck
const OPEN_ABOVE = boxOf(ROOMS.hangar).y;
// the craft's reach about its middle: half its length, the largest of its sizes
const HALF = FIGHTER.length / 2;

describe('the bay’s mouth, read off the owner’s hull', () => {
  it('stands in the well’s opening fore of the owner’s room, at the opening’s lip', async () => {
    const { hull, over, room } = await read;
    const [x, y, z] = MOUTH.at;
    expect(x).toBe(0);
    expect(MOUTH.axis).toEqual([0, -1, 0]);
    // the opening's fore edge on the keel's line, and the room's fore wall behind it
    let fore = z;
    while (hull(0, fore - CELL) > OPEN_ABOVE) fore -= CELL;
    const aft = room.z - room.d / 2;
    expect(fore).toBeGreaterThan(-205);
    expect(fore).toBeLessThan(-198);
    // the mouth halfway between them, to the metre
    expect(Math.abs(z - (fore + aft) / 2)).toBeLessThanOrEqual(1);
    // and in the plane of the lip there: the hull's underside a cell fore of the opening
    expect(Math.abs(y - hull(0, fore - CELL))).toBeLessThanOrEqual(2);
    // the room's floor and the hull over the mouth are above it
    expect(over(x, z)).toBeGreaterThan(y);
  }, 60000);

  it('is as wide as the opening less the craft, so the funnel is the true opening', async () => {
    const { over } = await read;
    const [x, , z] = MOUTH.at;
    // the clear round of the opening about the mouth's axis: the nearest hull below the deck
    let clear = Infinity;
    for (let dx = -100; dx <= 100; dx += CELL)
      for (let dz = -100; dz <= 100; dz += CELL) if (over(x + dx, z + dz) <= OPEN_ABOVE) clear = Math.min(clear, Math.hypot(dx, dz));
    // with the axis straight down, landingOk reads the side off the axis round it (across), so the
    // funnel is round: its width and height are one diameter, the opening's less the craft's reach
    // (the opening's edge lies within a cell short of the nearest hull cell, so a cell is taken off)
    expect(MOUTH.width).toBe(MOUTH.height);
    expect(MOUTH.width).toBe(Math.floor(2 * (clear - CELL - HALF)));
    expect(clear).toBeGreaterThan(25);
  }, 60000);

  it('lets no landing through that would strike the hull or the owner’s room', async () => {
    const { over } = await read;
    const [mx, my, mz] = MOUTH.at;
    const up = [0, 20, 0];
    let allowed = 0;
    for (const along of [0, 1, 2, 4, 8, 16, 32])
      for (let dx = -60; dx <= 60; dx += 1)
        for (let dz = -60; dz <= 60; dz += 1) {
          const at = [mx + dx, my - along, mz + dz];
          if (!landingOk(MOUTH, { at, velocity: up }).ok) continue;
          allowed++;
          // every column the craft covers is clear of hull to above its top
          for (let a = -HALF; a <= HALF; a += CELL)
            for (let b = -HALF; b <= HALF; b += CELL) {
              if (Math.hypot(a, b) > HALF) continue;
              const roof = over(at[0] + a, at[2] + b);
              if (roof <= at[1] + HALF) expect.fail(`a landing allowed at ${at.map((v) => v.toFixed(1))} meets the hull at ${(at[0] + a).toFixed(1)}, ${(at[2] + b).toFixed(1)} (y ${roof.toFixed(1)})`);
            }
        }
    expect(allowed).toBeGreaterThan(1000);
  }, 60000);
});
