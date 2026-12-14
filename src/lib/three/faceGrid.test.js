import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { faceGridOf } from './faceGrid';
import { stone } from './stone';
import { parseGlb } from './fixtures/glb.js';
import { fitted, fromScene } from '../../components/universe/meshyProps';

// (every face along the line from outside in to the middle, as three's raycaster meets them on the shape)
function raycastFaces(geometry, dir) {
  geometry.computeBoundingSphere();
  const mesh = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }));
  const d = new THREE.Vector3(...dir).normalize();
  const far = geometry.boundingSphere.radius * 4 + 4;
  return new THREE.Raycaster(d.clone().multiplyScalar(far), d.clone().negate(), 0, far)
    .intersectObject(mesh, false)
    .filter((h) => h.distance <= far)
    .map((h) => far - h.distance)
    .sort((a, b) => b - a);
}
// (a grid of directions over the whole sphere, the poles and the seam among them)
const DIRS = [[0, 1, 0], [0, -1, 0], [-1, 0, 1e-9], [-1, 0, -1e-9]];
for (let i = 0; i < 24; i++) for (let j = 0; j < 48; j++) {
  const th = ((i + 0.5) / 24) * Math.PI;
  const ph = ((j + 0.5) / 48) * 2 * Math.PI;
  DIRS.push([Math.sin(th) * Math.cos(ph), Math.cos(th), Math.sin(th) * Math.sin(ph)]);
}

describe('a shape’s face along a way, through its grid', () => {
  it('meets the outermost face three’s raycaster meets, every way, on the stone and on Meshy’s asteroid and ice', async () => {
    const base = stone(4242, { detail: 3, smooth: true });
    const shapes = { stone: base };
    // (as meteors.js draws them from the mid tier up: meshyProps.js's model fitted to the stone's box)
    for (const name of ['asteroid', 'ice']) shapes[name] = fitted(fromScene((await parseGlb(`public/models/universe/props/${name}.glb`)).scene).geometry, base);
    for (const [name, g] of Object.entries(shapes)) {
      const grid = faceGridOf(g);
      expect(faceGridOf(g), name).toBe(grid);
      for (const d of DIRS) {
        const want = raycastFaces(g, d);
        expect(want.length, `${name} ${d}`).toBeGreaterThan(0);
        expect(grid.face(...d), `${name} ${d}`).toBeCloseTo(want[0], 6);
        // (every face along it, outermost first, as many as the raycaster meets)
        const all = grid.faces(...d);
        expect(all.length, `${name} ${d}`).toBe(want.length);
        all.forEach((f, k) => expect(f).toBeCloseTo(want[k], 6));
      }
    }
  }, 120000);

  it('reads the furthest corner, the same for any length of way, and 0 where the way meets nothing', () => {
    const g = stone(4242, { detail: 3, smooth: true });
    const grid = faceGridOf(g);
    const pos = g.attributes.position;
    let most = 0;
    for (let i = 0; i < pos.count; i++) most = Math.max(most, Math.hypot(pos.getX(i), pos.getY(i), pos.getZ(i)));
    expect(grid.outer).toBeCloseTo(most, 9);
    expect(grid.face(0.3, 0.4, 0.5)).toBeCloseTo(grid.face(3, 4, 5), 9);
    // (a flat ring round the middle, seen from above, has no face that way)
    const ring = new THREE.RingGeometry(1, 2, 32);
    expect(faceGridOf(ring).face(0, 0, 1)).toBe(0);
  });
});
