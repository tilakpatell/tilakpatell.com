import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { stone } from '../../../lib/three/stone';
import { loneShape, loneTurn } from '../../expanse/shared/loneShape';
import { createThingDrawers } from '../things/drawers';
import { fieldRocksAt, rayHit } from './rocks';
import { OUTER, counts, fieldTurn, outerOf, shapeHit } from './rockShape';
import { fitted } from '../meshyProps';

const row = { id: 'E:0,0:w1', seed: 1234567n, size: 480, at: [1000, 0, 0] };
const T = 777;
const geoOf = { field: stone(7), icefield: stone(19, { ice: true }), rock: loneShape('rock'), ice: loneShape('ice') };

// (the rock as drawers.js puts it, its own instance's matrix read back, or as nearThings.js turns a lone one)
const drawnField = new Map();
function drawnMatrix(kind, k) {
  let mesh = drawnField.get(kind);
  if (!mesh) {
    const g = new THREE.Group();
    const d = createThingDrawers({ budget: () => ({ thingKinds: { rocks: 48 } }), tier: 'mid' }).drawers[kind](g, {});
    d.update([{ id: row.id, kind, at: row.at, size: row.size, d: 100, share: 0, row: { ...row, kind } }], new THREE.PerspectiveCamera(), T);
    mesh = g.getObjectByName(`things:${kind}:${kind === 'field' ? 'rocks' : 'shards'}`);
    mesh.updateMatrixWorld(true);
    drawnField.set(kind, mesh);
  }
  const m4 = new THREE.Matrix4();
  mesh.getMatrixAt(k, m4);
  return new THREE.Matrix4().multiplyMatrices(mesh.matrixWorld, m4);
}
function drawnMesh(rock) {
  const mesh = new THREE.Mesh(geoOf[rock.shape], new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }));
  mesh.matrixAutoUpdate = false;
  if (rock.lone) {
    mesh.position.set(...rock.at);
    loneTurn(rock.at, T, mesh.quaternion);
    mesh.scale.setScalar(rock.drawn);
    mesh.updateMatrix();
  } else mesh.matrix.copy(drawnMatrix(rock.shape, rock.k));
  mesh.matrixWorld.copy(mesh.matrix);
  return mesh;
}
// (rocks that turn: a rock of shape 1 holds still, drawers.js's rate 0.01 × (shape − 1))
const turning = fieldRocksAt(row, 48).filter((r) => r.turn.shape !== 1).map((r) => r.k);
const fieldRock = (kind, i) => {
  const r = fieldRocksAt(row, 48)[turning[i]];
  return { ...r, shape: kind, out: r.drawn * OUTER[kind] };
};
let seed = 11;
const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647) * 2 - 1;

describe('a shot against a rock as it’s drawn', () => {
  it('reads each shape’s furthest lump: a field’s rock and shard stand past their ball, a lone one within it', () => {
    expect(OUTER.field).toBeCloseTo(1.37, 2);
    expect(OUTER.icefield).toBeCloseTo(1.61, 2);
    // (in the 0.9 ball a field rock was hit at: 1.52 and 1.79 of it)
    expect(OUTER.field / 0.9).toBeCloseTo(1.52, 2);
    expect(OUTER.icefield / 0.9).toBeCloseTo(1.79, 2);
    expect(OUTER.rock).toBeCloseTo(1, 6);
    expect(OUTER.ice).toBeCloseTo(1, 6);
  });

  it('meets the face three’s raycaster meets on the drawn rock, every kind, any shot through its outer ball', () => {
    const lone = (shape) => ({ k: 0, at: [-300, 40, 220], r: 62, drawn: 62, lone: true, shape, out: 62 });
    const rocks = [fieldRock('field', 0), fieldRock('field', 5), fieldRock('icefield', 2), lone('rock'), lone('ice')];
    expect(turning.length).toBeGreaterThan(10);
    let hits = 0;
    let misses = 0;
    for (const rock of rocks) {
      const mesh = drawnMesh(rock);
      for (let n = 0; n < 300; n++) {
        // (from outside its outer ball, aimed at a point inside it)
        const way = new THREE.Vector3(rand(), rand(), rand()).normalize();
        const from = new THREE.Vector3(...rock.at).addScaledVector(way, rock.out * 3);
        const aim = new THREE.Vector3(...rock.at).add(new THREE.Vector3(rand(), rand(), rand()).multiplyScalar(rock.out));
        const u = aim.clone().sub(from).normalize();
        const far = rock.out * 6;
        const want = new THREE.Raycaster(from, u, 0, far).intersectObject(mesh, false)[0];
        const got = shapeHit(rock, from.toArray(), u.toArray(), far, T);
        if (!want) {
          expect(got, `${rock.shape} ${n}`).toBeNull();
          misses++;
          continue;
        }
        expect(got, `${rock.shape} ${n}`).not.toBeNull();
        // (to a thousandth of its drawn radius: drawers.js's instance matrix is stored in 32-bit floats)
        expect(got.t / rock.drawn).toBeCloseTo(want.distance / rock.drawn, 3);
        // (its normal faces the gun)
        expect(got.normal[0] * u.x + got.normal[1] * u.y + got.normal[2] * u.z).toBeLessThan(0);
        hits++;
      }
    }
    expect(hits).toBeGreaterThan(500);
    expect(misses).toBeGreaterThan(100);
  });

  it('hits a lump past the old ball and passes through air inside it', () => {
    const rock = fieldRock('field', 3);
    const mesh = drawnMesh(rock);
    const narrow = (r, from, u, far) => shapeHit(r, from, u, far, T);
    let lump = 0;
    let air = 0;
    for (let n = 0; n < 4000 && (lump < 5 || air < 5); n++) {
      const way = new THREE.Vector3(rand(), rand(), rand()).normalize();
      const from = new THREE.Vector3(...rock.at).addScaledVector(way, rock.out * 3);
      const aim = new THREE.Vector3(...rock.at).add(new THREE.Vector3(rand(), rand(), rand()).multiplyScalar(rock.out));
      const to = from.clone().addScaledVector(aim.clone().sub(from).normalize(), rock.out * 6);
      const drawn = new THREE.Raycaster(from, aim.clone().sub(from).normalize(), 0, rock.out * 6).intersectObject(mesh, false)[0];
      const ball = rayHit([rock], from.toArray(), to.toArray());
      const shot = rayHit([rock], from.toArray(), to.toArray(), narrow);
      expect(Boolean(shot), String(n)).toBe(Boolean(drawn));
      if (drawn && !ball) lump++;
      if (ball && !drawn) air++;
    }
    // (the ball missed lumps the rock shows, and hit air where it shows none: both happen, and now neither)
    expect(lump).toBeGreaterThanOrEqual(5);
    expect(air).toBeGreaterThanOrEqual(5);
  });

  it('meets a field rock drawn with another model where that model is, not where the stone would be', () => {
    // (from the mid tier up drawers.js draws Meshy's asteroid fitted to the stone's box, meshyProps.js's fitted: a
    // different rock in the same place. Here another stone so fitted stands in for it, the drawn mesh given it)
    const other = fitted(stone(91, { detail: 3 }), stone(7));
    const rock = { ...fieldRock('field', 0) };
    const drawn = drawnMesh(rock);
    drawn.geometry = other;
    const asDrawn = { ...rock, geometry: other, out: rock.drawn * outerOf(other) };
    let differ = 0;
    let hits = 0;
    for (let n = 0; n < 400; n++) {
      const way = new THREE.Vector3(rand(), rand(), rand()).normalize();
      const from = new THREE.Vector3(...rock.at).addScaledVector(way, asDrawn.out * 3);
      const aim = new THREE.Vector3(...rock.at).add(new THREE.Vector3(rand(), rand(), rand()).multiplyScalar(asDrawn.out));
      const u = aim.clone().sub(from).normalize();
      const far = asDrawn.out * 6;
      const want = new THREE.Raycaster(from, u, 0, far).intersectObject(drawn, false)[0];
      const got = shapeHit(asDrawn, from.toArray(), u.toArray(), far, T);
      const stone7 = shapeHit(rock, from.toArray(), u.toArray(), far, T);
      expect(Boolean(got), String(n)).toBe(Boolean(want));
      if (want) {
        expect(got.t / rock.drawn).toBeCloseTo(want.distance / rock.drawn, 3);
        hits++;
      }
      // (and the stone's own shape, read in its place, would have been wrong for some)
      if (Boolean(stone7) !== Boolean(want) || (want && Math.abs(stone7.t - want.distance) > rock.drawn * 0.01)) differ++;
    }
    expect(hits).toBeGreaterThan(100);
    expect(differ).toBeGreaterThan(20);
  });

  it('turns a field rock as drawers.js does, by the shared clock', () => {
    const r = fieldRocksAt(row, 48)[3].turn;
    expect(fieldTurn(r, 0)).toEqual([r.x, r.y, r.z]);
    expect(fieldTurn(r, 100)[1]).toBeCloseTo(r.y + 100 * 0.01 * (r.shape - 1), 9);
  });

  it('counts its rays and triangles', () => {
    const before = { ...counts };
    shapeHit(fieldRock('field', 3), [2000, 0, 0], [-1, 0, 0], 5000, T);
    expect(counts.narrow).toBe(before.narrow + 1);
    expect(counts.triangles).toBe(before.triangles + 320);
  });
});
