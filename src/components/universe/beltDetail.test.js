import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { createBelt } from './belt';
import { createBelt as nodeBelt } from './beltNodes';
import { detailSelection } from './beltDetail';

const matrix = new THREE.Matrix4();
const camera = new THREE.PerspectiveCamera(55, 1, 0.04, 45000);
const view = new THREE.Matrix4();
function pointAt(x, y, z, distance) {
  camera.position.set(x, y, z + distance);
  camera.lookAt(x, y, z);
  camera.updateMatrixWorld();
  return view.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
}

function instances(mesh, rock) {
  let n = 0;
  for (let i = 0; i < mesh.count; i++) {
    mesh.getMatrixAt(i, matrix);
    const m = matrix.elements;
    if ((m[0] || m[1] || m[2]) && m[12] === Math.fround(rock.x) && m[13] === Math.fround(rock.y) && m[14] === Math.fround(rock.z)) n++;
  }
  return n;
}

describe.each([['WebGL', createBelt], ['node materials', nodeBelt]])('close rocks on %s', (_, make) => {
  it('releases the close and distant buffers while freeing their shared material once', () => {
    const belt = make({ count: 200 });
    const parent = new THREE.Group();
    parent.add(belt.group);
    let buffers = 0;
    let geometries = 0;
    let materials = 0;
    belt.group.traverse((mesh) => {
      if (!mesh.isInstancedMesh) return;
      mesh.addEventListener('dispose', () => buffers++);
      mesh.geometry.addEventListener('dispose', () => geometries++);
    });
    belt.group.children[0].material.addEventListener('dispose', () => materials++);
    belt.dispose();
    expect(belt.group.parent).toBe(null);
    expect([buffers, geometries, materials]).toEqual([8, 8, 1]);
  });

  it('draws a large rock once with a seeded finer outline, and preserves its mining slot across jumps', () => {
    const belt = make({ count: 180, tier: 'low' });
    const id = belt.rocks.findIndex((r) => r.shape === 0 && r.sx > 1);
    const rock = belt.rocks[id];
    const coarse = belt.group.children[0];
    const close = coarse.children[0];
    expect(close).toBeDefined();
    expect(close.geometry.index.count / 3).toBe(720);
    expect(close.material).toBe(coarse.material);
    const near = pointAt(rock.x, rock.y, rock.z, rock.r * 6).clone();
    belt.update(0, near, 720);
    expect(instances(close, rock)).toBe(1);
    expect(instances(coarse, rock)).toBe(0);
    const mVersion = close.instanceMatrix.version;
    belt.update(0, near, 720);
    expect(close.instanceMatrix.version).toBe(mVersion);
    belt.hide(id);
    expect(instances(close, rock)).toBe(0);
    expect(instances(coarse, rock)).toBe(0);
    belt.update(0, pointAt(rock.x, rock.y, rock.z, 10000), 720);
    expect(belt.group.children.every((m) => !m.children[0].visible)).toBe(true);
    belt.show(id);
    expect(instances(coarse, rock)).toBe(1);
    belt.update(0, near, 720);
    expect(instances(close, rock)).toBe(1);
    expect(instances(coarse, rock)).toBe(0);
    const finePoints = close.geometry.attributes.position;
    const lowPoints = coarse.geometry.attributes.position;
    const point = new THREE.Vector3();
    const other = new THREE.Vector3();
    for (let i = 0; i < lowPoints.count; i++) {
      point.fromBufferAttribute(lowPoints, i);
      let min = Infinity;
      for (let j = 0; j < finePoints.count; j++) min = Math.min(min, point.distanceTo(other.fromBufferAttribute(finePoints, j)));
      expect(min).toBeLessThan(1e-5);
    }
  });
});

function selectAt(select, z, focal, kept = [], mined = []) {
  const projection = pointAt(0, 0, 0, z);
  const frustum = new THREE.Frustum().setFromProjectionMatrix(projection);
  return [...select(projection, frustum, focal, new Set(kept), new Set(mined))];
}

describe('the budget for foreground silhouettes', () => {
  it('holds a rock through the transition band and keeps the largest visible rocks when slots run out', () => {
    const rocks = Array.from({ length: 100 }, () => ({ x: 0, y: 0, z: 0 }));
    const radii = rocks.map((_, i) => 0.1 * (i + 1));
    const select = detailSelection(rocks, radii, 4);
    expect(selectAt(select, 10, 50)).toEqual([99, 98, 97, 96]);
    expect(selectAt(select, 10, 50, [], [99, 97])).toEqual([98, 96, 95, 94]);
    const one = detailSelection([rocks[0]], [1], 1);
    expect(selectAt(one, 10, 160)).toEqual([]);
    expect(selectAt(one, 10, 160, [0])).toEqual([0]);
    expect(selectAt(one, 10, 135, [0])).toEqual([]);
    expect(selectAt(one, 10, 190)).toEqual([0]);
  });

  it('rejects the whole distant belt before reading an individual rock', () => {
    let reads = 0;
    const rocks = Array.from({ length: 2000 }, (_, i) => ({ get x() { reads++; return i; }, y: 0, z: 0 }));
    const select = detailSelection(rocks, new Float64Array(rocks.length).fill(1), 24);
    reads = 0;
    expect(selectAt(select, 10000, 800)).toEqual([]);
    expect(reads).toBe(0);
    expect(selectAt(select, 10, 800).length).toBeGreaterThan(0);
    expect(reads).toBeLessThan(100);
  });
});
